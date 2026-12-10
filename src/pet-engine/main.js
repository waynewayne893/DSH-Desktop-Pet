/**
 * dsh-desktop-pet independent engine — Electron main process.
 *
 * Capabilities (GOAL-01 M2): transparent always-on-top frameless window, manual
 * drag, optional click-through (tray switch-off guaranteed), tray control,
 * single instance, multi-display position restore/clamp, DPI-aware canvas,
 * atlas animation state machine (draw-then-advance), pointer gaze, settings
 * persistence with corruption recovery, managed-mode stdin lifecycle (D1).
 *
 * The DSH plugin is NOT required: without it the engine runs in manual mode.
 */
import { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage } from 'electron';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createAnimMachine } from '../shared/anim.js';
import { loadSettings, saveSettings } from './settings.js';
import { parseManagedArgs, writeOwnershipFile, watchParentStdin } from './managed.js';
import { createTrayIconPng } from './trayicon.js';
import { scanPackRoots, groupByCharacter } from './characters.js';
import { createPetController } from './petcontroller.js';
import { createDshPoller } from './dshpoll.js';
import { createLogger } from './logger.js';

app.disableHardwareAcceleration(); // spike-proven: required for capturePage + stable transparent windows here
// Pin userData BEFORE Electron resolves it (dev `npx electron script` otherwise resolves to
// Roaming/Electron and setName alone does not retroactively move an already-resolved path).
app.setName('dsh-desktop-pet');
// FINAL-HOTFIX test seam: DSH_PET_USERDATA gives a short-run closed-loop test
// its own lock domain (never touches the long-running 8h soak instance).
app.setPath('userData', process.env.DSH_PET_USERDATA || join(app.getPath('appData'), 'dsh-desktop-pet'));

const DIR = dirname(fileURLToPath(import.meta.url)); // engine dir (ESM: no __dirname)
const ROOT = join(DIR, '..', '..');
const CELL_W = 192, CELL_H = 208; // protocol canvas; manifest cells override per character
const TICK_MS = 80;               // ~12.5 fps scheduler
const GAZE_POLL_MS = 80;
// Unattended diagnostic runs (soak/verify/func) disable the tray quit item —
// two unattended soaks were killed by tray-menu clicks seconds after boot
// (diagnosed via graceful-quit reason logging); production mode keeps plain quit.
const DIAGNOSTIC_MODE = process.env.DSH_PET_PERF === '1' || process.env.DSH_PET_VERIFY === '1' || process.env.DSH_PET_FUNC === '1';
const FPS = 10;                   // matches anim.js frame math

const log = createLogger({ dir: join(app.getPath('userData'), 'logs'), name: 'engine' });
// G02-F05: never log raw argv — managed-mode args carry an ownership token and
// could carry auth-looking values. Log only the mode flag.
log.write('engine-start', {
  mode: process.argv.includes('--managed') ? 'MANAGED(experimental)' : 'INDEPENDENT',
  versions: process.versions,
});

const SETTINGS_PATH = join(app.getPath('userData'), 'settings.json');
let settings = loadSettings(SETTINGS_PATH).settings;
// Plugin/managed env overrides (t42u). Env wins for linkage so a plugin-launched
// pet always polls the live host, even if a previous independent run saved "manual".
if (typeof process.env.DSH_PET_STATE_URL === 'string' && process.env.DSH_PET_STATE_URL.length > 0) {
  settings.stateUrl = process.env.DSH_PET_STATE_URL;
}
if (process.env.DSH_PET_STATE_SOURCE === 'dsh' || process.env.DSH_PET_MANAGED_BY === 'plugin') {
  settings.stateSource = 'dsh';
}
if (typeof process.env.DSH_PET_FORM_ID === 'string' && /^[a-z0-9-]{2,32}$/.test(process.env.DSH_PET_FORM_ID)) {
  settings.formId = process.env.DSH_PET_FORM_ID;
}
if (typeof process.env.DSH_PET_CHARACTER_ID === 'string' && /^[a-z0-9-]{2,32}$/.test(process.env.DSH_PET_CHARACTER_ID)) {
  settings.characterId = process.env.DSH_PET_CHARACTER_ID;
}
if (typeof process.env.DSH_PET_SCALE === 'string' && Number.isFinite(Number(process.env.DSH_PET_SCALE))) {
  const sc = Number(process.env.DSH_PET_SCALE);
  if (sc >= 0.5 && sc <= 2.0) settings.scale = sc;
}
log.write('settings-loaded', { path: SETTINGS_PATH, formId: settings.formId, characterId: settings.characterId, stateSource: settings.stateSource, managedBy: process.env.DSH_PET_MANAGED_BY || null });
let win = null;
let tray = null;
let machine = null;
let activePack = null;
let registry = [];
let controller = null; // F01: costume/animation decoupling owner
let dshPoller = null; // G02-F01/F02: generation-guarded polling chain
let tickTimer = null;
let gazeTimer = null;
let dragSession = null; // {startX, startY, winX, winY}
let lastFrameKey = '';
let lastFramePushAt = null;
let perfFrameGaps = null; // non-null while DSH_PET_PERF sampling is active
let quitRequested = false;
let dshDegradeObserved = false; // verify-hook evidence: degradation path was exercised
const failedFallbackPacks = new Set(); // F04: broken-pack fallback loop guard

// ---------- managed mode (D1) ----------
let managed = null;
try {
  managed = parseManagedArgs(process.argv.slice(2));
} catch (err) {
  log.write('managed-args-invalid', { error: String(err?.message ?? err) });
  app.quit();
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  log.write('single-instance-second-exit', {});
  app.quit();
} else {
  app.on('second-instance', () => {
    // user launched a second copy: reveal the existing pet instead of duplicating
    if (win) { win.show(); win.focus(); }
  });
  app.whenReady().then(boot);
}

app.on('window-all-closed', () => {
  if (!managed?.managed) app.quit(); // tray-less engines exit; managed handled via stdin
});

process.on('uncaughtException', (err) => {
  log.write('uncaught-exception', { error: String(err?.stack ?? err) });
  app.quit();
});

function boot() {
  // managed mode: ownership write-back + parent-death self-exit (D1)
  if (managed?.managed) {
    const dir = managed.ownershipDir || join(tmpdir(), 'dsh-desktop-pet');
    const file = writeOwnershipFile(dir, managed, process.pid);
    log.write('managed-mode', { owner: managed.ownerId, ownershipDir: dir }); // F04: no token in logs
    watchParentStdin(process.stdin, {
      onEof: () => {
        log.write('parent-stdin-eof', {});
        gracefulQuit('parent-stdin-eof');
      },
    });
  }

  // closeout T3: bundled repo packs are trusted; user/imported packs must carry verified integrity
  registry = scanPackRoots([
    { path: join(ROOT, 'characters'), trusted: true },
    { path: join(app.getPath('userData'), 'characters'), trusted: false },
    { path: join(ROOT, 'assets', 'characters'), trusted: false },
  ], log);
  log.write('registry', { packs: registry.map((p) => ({ id: p.packId, integrity: p.integrity })) });

  createWindow();
  createTray();
  initController();
  startTimers();
  runVerifyHookIfRequested();
  runFuncHookIfRequested();
  runDualHookIfRequested();
  runPerfHookIfRequested();
}

// Performance sampling hook (DSH_PET_PERF=1): collects appMetrics + frame-interval
// stats for M4-T2 per docs/p4/P4_PERF_PLAN.md, writes JSON, self-quits. No-op otherwise.
function runPerfHookIfRequested() {
  if (process.env.DSH_PET_PERF !== '1') return;
  const durationMs = Number(process.env.DSH_PET_PERF_MS) > 0 ? Number(process.env.DSH_PET_PERF_MS) : 60000;
  const outDir = process.env.DSH_PET_PERF_DIR || join(ROOT, 'artifacts', 'm4');
  mkdirSync(outDir, { recursive: true });
  const samples = [];
  const t0 = Date.now();
  perfFrameGaps = [];
  const startedAtIso = new Date().toISOString();
  const iv = setInterval(() => {
    const mem = process.memoryUsage();
    samples.push({
      tMs: Date.now() - t0,
      rssMB: +(mem.rss / 1048576).toFixed(1),
      heapUsedMB: +(mem.heapUsed / 1048576).toFixed(1),
      procs: app.getAppMetrics().map((m) => ({ type: m.type, cpuPct: +(m.cpu?.percentCPUUsage ?? 0).toFixed(2), memMB: +(m.memory?.workingSetSize / 1024).toFixed(1) })),
    });
    // M5 soak: incremental persistence — a crash/quit mid-run never loses samples
    writeFileSync(join(outDir, 'perf-result.json'), JSON.stringify({
      startedAt: startedAtIso, durationTargetMs: durationMs, samplesSoFar: samples.length, samples,
    }, null, 2));
  }, 5000);
  setTimeout(() => {
    clearInterval(iv);
    const frameGaps = perfFrameGaps;
    perfFrameGaps = null;
    const rssSeries = samples.map((s) => s.rssMB);
    const cpuSeries = samples.map((s) => +s.procs.reduce((a, p) => a + p.cpuPct, 0).toFixed(2));
    const sorted = [...frameGaps].sort((a, b) => a - b);
    const p95 = sorted.length ? sorted[Math.floor(sorted.length * 0.95)] : null;
    const result = {
      startedAt: startedAtIso,
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - t0,
      samples,
      summary: {
        rssFirstMB: rssSeries[0] ?? null,
        rssLastMB: rssSeries[rssSeries.length - 1] ?? null,
        rssGrowthMB: rssSeries.length ? +(rssSeries[rssSeries.length - 1] - rssSeries[0]).toFixed(1) : null,
        cpuAvgPct: cpuSeries.length ? +(cpuSeries.reduce((a, b) => a + b, 0) / cpuSeries.length).toFixed(2) : null,
        frameGapCount: frameGaps.length,
        frameGapP95Ms: p95,
      },
    };
    writeFileSync(join(outDir, 'perf-result.json'), JSON.stringify(result, null, 2));
    console.log('[perf] ' + JSON.stringify(result.summary));
    gracefulQuit('perf-duration-reached'); // FINAL-HOTFIX T1: unified with soakverdict.SOAK_NORMAL_EXIT
  }, durationMs);
}

// Functional-chain hook (DSH_PET_FUNC=1, GOAL-03 M2): exercises the full user
// path on a real window — pause/resume, click-through toggle, show/hide, scale,
// local actions, gaze — capturing PNG evidence at each step, then quits.
function runFuncHookIfRequested() {
  if (process.env.DSH_PET_FUNC !== '1') return;
  const outDir = process.env.DSH_PET_FUNC_DIR || join(ROOT, 'artifacts', 'func');
  mkdirSync(outDir, { recursive: true });
  const steps = [];
  const grab = async (label) => {
    if (!win || win.isDestroyed()) return;
    try {
      const img = await win.webContents.capturePage();
      writeFileSync(join(outDir, `func-${label}.png`), img.toPNG());
      steps.push({ label, ok: true });
    } catch (err) {
      steps.push({ label, ok: false, error: String(err?.message ?? err) });
    }
  };
  const doStep = (label, fn) => {
    try { fn(); steps.push({ label, ok: true, action: true }); }
    catch (err) { steps.push({ label, ok: false, error: String(err?.message ?? err) }); }
  };
  setTimeout(() => grab('01-idle'), 3000);
  setTimeout(() => doStep('02-pause', () => { controller.setPaused(true); settings.paused = true; }), 3500);
  setTimeout(() => grab('03-paused'), 4000);
  setTimeout(() => doStep('04-resume', () => { controller.setPaused(false); settings.paused = false; }), 4500);
  setTimeout(() => doStep('05-wave', () => controller.applyLocalAction('waving')), 5000);
  setTimeout(() => grab('06-wave-frame'), 5500);
  setTimeout(() => doStep('07-clickthrough-on', () => { settings.clickThrough = true; applyClickThrough(); }), 6000);
  setTimeout(() => grab('08-clickthrough'), 6500);
  setTimeout(() => doStep('09-clickthrough-off-recover', () => { settings.clickThrough = false; applyClickThrough(); }), 7000);
  setTimeout(() => doStep('10-hide', () => { win.hide(); }), 7500);
  setTimeout(() => doStep('11-show', () => { win.show(); }), 8500);
  setTimeout(() => doStep('12-scale', () => setScale(1.5)), 9000);
  setTimeout(() => grab('13-scale-1-5'), 9800);
  setTimeout(() => doStep('14-jump', () => controller.applyLocalAction('jumping')), 10200);
  setTimeout(() => grab('15-jump-frame'), 10800);
  setTimeout(() => doStep('16-scale-back', () => setScale(1.0)), 11200);
  setTimeout(() => grab('17-final'), 12000);
  setTimeout(() => {
    log.write('func-hook-done', { steps });
    console.log('[func] ' + JSON.stringify({ steps, pack: activePack?.packId }));
    gracefulQuit('func-hook-done');
  }, 13000);
}

// Dual-character sequence hook (DSH_PET_FUNC_DUAL=1, GOAL-REI-01 M4):
// exercises the T01-T14 acceptance chain on a real window - Asuka school ->
// Rei school -> Rei white -> Asuka work (MOCK working state) -> back to idle,
// with captures at each stage. Quit after completion.
function runDualHookIfRequested() {
  if (process.env.DSH_PET_FUNC_DUAL !== '1') return;
  const outDir = process.env.DSH_PET_FUNC_DIR || join(ROOT, 'artifacts', 'dual');
  mkdirSync(outDir, { recursive: true });
  const steps = [];
  const grab = async (label) => {
    if (!win || win.isDestroyed()) return;
    try {
      const img = await win.webContents.capturePage();
      writeFileSync(join(outDir, `dual-${label}.png`), img.toPNG());
      steps.push({ label, ok: true, pack: controller?.activePackId });
    } catch (err) {
      steps.push({ label, ok: false, error: String(err?.message ?? err) });
    }
  };
  const switchTo = (packId, label) => {
    const r = controller.setManualForm(packId);
    syncFromController(r.switched);
    steps.push({ label, ok: r.switched, pack: controller.activePackId });
  };
  const mockDsh = (state) => {
    applyDshState({ state, source: 'MOCK', note: 'dual-sequence mock' });
    steps.push({ label: `mock-${state}`, ok: true, pack: controller.activePackId });
  };
  setTimeout(() => grab('T01-asuka-school-idle'), 3000);
  setTimeout(() => switchTo('rei-school', 'T02-switch-to-rei'), 3500);
  setTimeout(() => grab('T03-rei-school-idle'), 4000);
  setTimeout(() => doStepLocal('T04-rei-wave', () => controller.applyLocalAction('waving')), 4500);
  setTimeout(() => grab('T04b-rei-wave-frame'), 5000);
  setTimeout(() => switchTo('asuka-school', 'T05-switch-back-asuka'), 5500);
  setTimeout(() => grab('T05b-asuka-idle'), 6000);
  setTimeout(() => doStepLocal('T06-asuka-work-form', () => switchTo('asuka-work', 'T06b')), 6500);
  setTimeout(() => grab('T06c-asuka-work'), 7000);
  setTimeout(() => mockDsh('WORKING'), 7500);            // MOCK state - explicitly labeled
  setTimeout(() => switchTo('rei-white', 'T07-work-form-default-white'), 8000);
  setTimeout(() => grab('T07b-rei-white-working'), 8500); // preference default = white
  setTimeout(() => switchTo('asuka-work', 'T08-rei-to-asuka-work'), 9000);
  setTimeout(() => grab('T08b-asuka-work-mock-working'), 9500);
  setTimeout(() => mockDsh('IDLE'), 10000);              // T09: task end -> idle + school
  setTimeout(() => grab('T09b-after-task-idle'), 10500);
  // T07-preference: user selects black as the Rei work form (persisted), then a
  // fresh WORKING edge must switch to rei-black (default would be white).
  setTimeout(() => {
    controller.setWorkFormPreference('rei-black');
    if (win && !win.isDestroyed()) {
      settings.workFormPref = controller.exportWorkFormPreference();
    }
    steps.push({ label: 'pref-rei-black-set', ok: true });
  }, 11000);
  setTimeout(() => switchTo('rei-school', 'T07-pre-enter-rei-group'), 11500); // be in the Rei group before the working edge
  setTimeout(() => mockDsh('WORKING'), 12000);           // new working edge -> preference rei-black
  setTimeout(() => grab('T07c-rei-black-working-preference'), 12500);
  setTimeout(() => switchTo('asuka-work', 'T08-rei-to-asuka-work'), 9000);
  setTimeout(() => grab('T08b-asuka-work-mock-working'), 9500);
  setTimeout(() => mockDsh('IDLE'), 10000);              // T09: task end -> idle + school
  setTimeout(() => grab('T09b-after-task-idle'), 10500);
  setTimeout(() => doStepLocal('T12-rapid-toggle-1', () => switchTo('rei-school', 'x')), 13500);
  setTimeout(() => doStepLocal('T12-rapid-toggle-2', () => switchTo('asuka-school', 'x')), 13700);
  setTimeout(() => doStepLocal('T12-rapid-toggle-3', () => switchTo('rei-white', 'x')), 13900);
  setTimeout(() => grab('T12c-rapid-result'), 14300);
  // DUAL-HOTFIX T4: restart-restore assertion (settings.json formId must match the
  // pre-quit selection) - recorded for the acceptance report, verified on next boot.
  setTimeout(() => {
    const persisted = JSON.parse(readFileSync(SETTINGS_PATH, 'utf8'));
    steps.push({ label: 'T10-restart-restore-check', ok: persisted.formId === controller.activePackId, formId: persisted.formId, activePackId: controller.activePackId });
  }, 14800);
  // DUAL-HOTFIX T4: corrupted-resource fallback - the renderer reports a broken
  // atlas and the engine must land on a healthy pack (placeholder is bundled).
  setTimeout(() => {
    const before = controller.activePackId;
    handleSpriteError({ synthetic: true }); // direct call: simulate renderer decode failure
    steps.push({ label: 'T11-corruption-fallback-triggered', ok: true, activePackBefore: before, activePackAfter: controller.activePackId });
  }, 15000);
  setTimeout(() => grab('T11b-fallback-result'), 15500);
  setTimeout(() => {
    log.write('dual-hook-done', { steps });
    console.log('[dual] ' + JSON.stringify({ steps, finalPack: controller?.activePackId, workFormPref: controller?.exportWorkFormPreference?.() ?? null }));
    gracefulQuit('dual-hook-done');
  }, 16500);
  function doStepLocal(label, fn) {
    try { fn(); steps.push({ label, ok: true, action: true }); }
    catch (err) { steps.push({ label, ok: false, error: String(err?.message ?? err) }); }
  }
}

// Diagnostic hook (DSH_PET_VERIFY=1): captures real window frames for GUI
// acceptance evidence (GOAL-01 M2 T6), then exits. No-op unless the env var is set.
function runVerifyHookIfRequested() {
  if (process.env.DSH_PET_VERIFY !== '1') return;
  const outDir = process.env.DSH_PET_VERIFY_DIR || join(ROOT, 'artifacts', 'm2');
  mkdirSync(outDir, { recursive: true });
  const captures = [];
  const grab = async (label) => {
    if (!win || win.isDestroyed()) return;
    try {
      const img = await win.webContents.capturePage();
      writeFileSync(join(outDir, `gui-${label}.png`), img.toPNG());
      captures.push({ label, ok: true });
    } catch (err) {
      captures.push({ label, ok: false, error: String(err?.message ?? err) });
    }
  };
  setTimeout(() => grab('t4s'), 4000);        // gaze active (stationary cursor) -> gaze frame
  setTimeout(() => {
    settings.gazeEnabled = false;             // gazeTimer re-derives the angle every 80 ms —
    if (machine) machine.setGazeAngle(null);  // turning the setting off is the durable way to release gaze
  }, 4500);
  setTimeout(() => grab('t6s'), 6000);        // idle loop frame (bobbing)
  setTimeout(() => {
    settings.stateSource = 'dsh';             // DSH degrade drill: no plugin running on this port
    setDshPolling(true);
  }, 6200);
  setTimeout(() => {
    if (machine) machine.playOnce('waving');  // transient override (12 ticks ≈ 0.96 s)
  }, 7500);
  setTimeout(() => grab('t8s'), 8000);        // waving frame (row 3), inside the transient window
  setTimeout(() => {
    log.write('verify-hook-done', { captures, dshDegradeObserved });
    console.log('[verify] ' + JSON.stringify({
      captures, pack: activePack?.packId,
      userData: app.getPath('userData'),
      settings: { characterId: settings.characterId, formId: settings.formId, stateSource: settings.stateSource },
      registryIds: registry.map((p) => p.packId),
      dshDegradeObserved,
      machineState: machine ? { base: machine.currentBase, paused: machine.paused } : null,
    }));
    gracefulQuit('verify-hook-done');
  }, 9500);
}

function pickPack(characterId, formId) {
  if (registry.length === 0) return null;
  const byForm = registry.find((p) => p.packId === formId);
  if (byForm) return byForm;
  const byChar = registry.find((p) => p.characterId === characterId);
  return byChar ?? registry[0];
}

/** Sync main-process view (activePack/machine + renderer) from the controller. */
function syncFromController(packSwitched) {
  machine = controller.machine;
  const pack = registry.find((p) => p.packId === controller.activePackId);
  if (pack) activePack = pack;
  settings.characterId = activePack.characterId;
  settings.formId = activePack.packId;
  if (packSwitched) {
    log.write('pack-active', { packId: activePack.packId, integrity: activePack.integrity });
    if (win && !win.isDestroyed()) {
      win.webContents.send('pet:sprite', { url: pathToFileURL(activePack.spritePath).href, width: activePack.atlasWidth, height: activePack.atlasHeight });
      win.webContents.send('pet:config', configForRenderer());
    }
    persistSettings();
    rebuildTrayMenu();
  }
}

/** Initialize (or re-initialize) the PetController over the scanned registry (F01). */
function initController() {
  const initial = pickPack(settings.characterId, settings.formId);
  if (!initial) {
    log.write('no-pack-available', {});
    return;
  }
  controller = createPetController({
    packs: registry.map((p) => ({ packId: p.packId, characterId: p.characterId, characterLabel: p.characterLabel, formLabel: p.formLabel, isWorkForm: p.isWorkForm === true, manifest: p.manifest, layout: p.layout })),
    initialPackId: initial.packId,
    log,
  });
  controller.setPaused(settings.paused === true);
  // DUAL-HOTFIX T1: restore persisted work-form preferences
  for (const [cid, pid] of Object.entries(settings.workFormPref ?? {})) {
    if (registry.some((p) => p.packId === pid && p.characterId === cid)) controller.setWorkFormPreference(pid);
  }
  syncFromController(true);
}

function configForRenderer() {
  return {
    scale: settings.scale,
    opacity: settings.opacity,
    paused: settings.paused,
    clickThrough: settings.clickThrough,
    cell: activePack ? { w: activePack.layout.cellWidth, h: activePack.layout.cellHeight } : { w: CELL_W, h: CELL_H },
  };
}

function createWindow() {
  const w = Math.round(CELL_W * settings.scale);
  const h = Math.round(CELL_H * settings.scale);
  win = new BrowserWindow({
    width: w,
    height: h,
    x: clampX(settings.position.x, w),
    y: clampY(settings.position.y, h),
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    webPreferences: {
      preload: join(DIR, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setMenuBarVisibility(false);
  applyClickThrough();
  win.loadFile(join(DIR, 'renderer', 'index.html'));
  win.on('closed', () => { win = null; });
}

function applyClickThrough() {
  if (!win) return;
  if (settings.clickThrough) win.setIgnoreMouseEvents(true, { forward: true });
  else win.setIgnoreMouseEvents(false);
}

// F08: multi-monitor position restore — clamp into the work area of the display
// the point actually lies on (or the nearest one), not blindly into the primary.
function workAreaFor(x, y) {
  try {
    const displays = screen.getAllDisplays();
    const point = { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 };
    const hit = screen.getDisplayMatching({
      x: point.x, y: point.y, width: 1, height: 1,
    });
    return (hit ?? displays[0] ?? screen.getPrimaryDisplay()).workArea;
  } catch {
    return screen.getPrimaryDisplay().workArea;
  }
}

function clampX(x, w) {
  if (typeof x !== 'number') return null; // let the OS place it
  const wa = workAreaFor(x, settings.position?.y);
  return Math.min(Math.max(x, wa.x - w + 40), wa.x + wa.width - 40);
}
function clampY(y, h) {
  if (typeof y !== 'number') return null;
  const wa = workAreaFor(settings.position?.x, y);
  return Math.min(Math.max(y, wa.y), wa.y + wa.height - 40);
}

// ---------- tray ----------
function createTray() {
  const icon = nativeImage.createFromBuffer(createTrayIconPng(), { scaleFactor: 1.0 }); // F08: real visible icon
  tray = new Tray(icon);
  tray.setToolTip('DSH Desktop Pet');
  rebuildTrayMenu();
}

// F08: show/hide from tray (click-through cannot hide the tray itself, so the
// pet is always recoverable).
function toggleVisible() {
  if (!win || win.isDestroyed()) return;
  if (win.isVisible()) {
    win.hide();
    log.write('window-hidden', {});
  } else {
    win.show();
    log.write('window-shown', {});
  }
  rebuildTrayMenu();
}

function rebuildTrayMenu() {
  if (!tray) return;
  const groups = groupByCharacter(registry);
  const characterItems = [];
  for (const [characterId, packs] of groups) {
    // DUAL-HOTFIX T1: group header uses the declared character label; each item
    // shows its form label. Work forms get a preference marker when selected.
    const groupLabel = packs[0]?.characterLabel ?? characterId;
    characterItems.push({ label: `${groupLabel} ─`, enabled: false });
    for (const pack of packs) {
      characterItems.push({
        label: `  ${pack.formLabel}${pack.isWorkForm ? '（工作形态）' : ''}`,
        type: 'checkbox',
        checked: activePack?.packId === pack.packId,
        click: () => {
        controller?.setManualForm(pack.packId);
        // DUAL-HOTFIX T1: a manual pick of a WORK form sets the work-form preference
        // for that character (white vs black while DSH is working), persisted on quit.
        if (pack.isWorkForm) controller?.setWorkFormPreference(pack.packId);
        syncFromController(controller?.activePackId === pack.packId);
        rebuildTrayMenu();
      }, // manual wins immediately (F01)
      });
    }
  }
  const scaleItems = [0.5, 0.75, 1.0, 1.5].map((s) => ({
    label: `${Math.round(s * 100)}%`,
    type: 'checkbox',
    checked: Math.abs(settings.scale - s) < 0.01,
    click: () => { setScale(s); },
  }));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: settings.paused ? '恢复动画' : '暂停动画', click: togglePause },
    { label: settings.clickThrough ? '关闭点击穿透' : '开启点击穿透', click: toggleClickThrough },
    { label: settings.gazeEnabled ? '关闭注视线' : '开启注视线', click: toggleGaze },
    { label: dshPoller && dshPoller.degraded ? '状态来源：DSH 联动（重连中）' : '状态来源：DSH 联动', type: 'checkbox', checked: settings.stateSource === 'dsh',
      click: () => { settings.stateSource = settings.stateSource === 'dsh' ? 'manual' : 'dsh'; setDshPolling(settings.stateSource === 'dsh'); persistSettings(); rebuildTrayMenu(); } },
    { type: 'separator' },
    { label: '动作', submenu: [
      { label: '挥手', click: () => controller?.applyLocalAction('waving') },
      { label: '跳跃', click: () => controller?.applyLocalAction('jumping') },
    ] },
    { label: '尺寸', submenu: scaleItems },
    { label: '角色 / 形态', submenu: characterItems.length > 0 ? characterItems : [{ label: '（未发现可用角色包）', enabled: false }] },
    { type: 'separator' },
    DIAGNOSTIC_MODE
      ? { label: '退出（诊断运行中禁用）', enabled: false }
      : { label: '退出', click: () => gracefulQuit('tray-menu') },
  ]));
}

function togglePause() {
  settings.paused = !settings.paused;
  controller?.setPaused(settings.paused);
  win?.webContents.send('pet:config', configForRenderer());
  persistSettings();
  rebuildTrayMenu();
}
function toggleClickThrough() {
  settings.clickThrough = !settings.clickThrough;
  applyClickThrough();
  win?.webContents.send('pet:config', configForRenderer());
  persistSettings();
  rebuildTrayMenu();
  log.write('click-through', { enabled: settings.clickThrough });
}
function toggleGaze() {
  settings.gazeEnabled = !settings.gazeEnabled;
  persistSettings();
  rebuildTrayMenu();
}
function setScale(s) {
  settings.scale = s;
  if (win) {
    const [x, y] = win.getPosition();
    win.setContentSize(Math.round(CELL_W * s), Math.round(CELL_H * s));
    win.setPosition(x, y);
  }
  win?.webContents.send('pet:config', configForRenderer());
  persistSettings();
  rebuildTrayMenu();
}

// ---------- scheduler ----------
function startTimers() {
  setDshPolling(settings.stateSource === 'dsh'); // G02-F01/F02: poller chain
  tickTimer = setInterval(() => {
    if (!controller || !win || win.isDestroyed()) return;
    const f = controller.tick(); // G02-F03: advances machine + syncs transient desire
    if (!f) return;
    const r = f.rect;            // G02-F03: rect computed from the SAME frame
    const key = `${r.x},${r.y},${f.flip},${f.row},${f.col}`;
    if (key !== lastFrameKey) {
      const now = Date.now();
      if (perfFrameGaps && lastFramePushAt !== null) perfFrameGaps.push(now - lastFramePushAt);
      lastFramePushAt = now;
      lastFrameKey = key;
      win.webContents.send('pet:frame', {
        sx: r.x, sy: r.y, sw: r.width, sh: r.height,
        row: f.row, col: f.col, flip: f.flip, state: f.state, gaze: f.gaze,
        scale: settings.scale,
      });
    }
  }, TICK_MS);

  gazeTimer = setInterval(() => {
    if (!win || win.isDestroyed()) return;
    try {
      const p = screen.getCursorScreenPoint();
      const [wx, wy] = win.getPosition();
      const [ww, wh] = win.getContentSize();
      const cx = wx + ww / 2, cy = wy + wh / 2;
      if (dragSession) {
        const dx = p.x - dragSession.cursorX;
        const dy = p.y - dragSession.cursorY;
        win.setPosition(dragSession.winX + dx, dragSession.winY + dy);
        return;
      }
      if (settings.gazeEnabled && machine) {
        const deg = Math.atan2(-(p.y - cy), p.x - cx) * 180 / Math.PI;
        machine.setGazeAngle((deg + 360) % 360);
      } else if (machine) {
        machine.setGazeAngle(null);
      }
    } catch {}
  }, GAZE_POLL_MS);
}

// ---------- DSH state polling (GOAL-03 M1: G02-F01/F02 via dshpoll) ----------
const DEFAULT_STATE_URL = 'http://127.0.0.1:3080/dsh-desktop-pet/state';
const DSH_POLL_MS = 5000;
const DSH_RECONNECT_MS = 30000;

/** Resolve the configured state URL. Security default: loopback-only http. */
function configuredStateUrl() {
  const raw = (typeof process.env.DSH_PET_STATE_URL === 'string' && process.env.DSH_PET_STATE_URL.length > 0)
    ? process.env.DSH_PET_STATE_URL
    : (typeof settings.stateUrl === 'string' && settings.stateUrl.length > 0 ? settings.stateUrl : DEFAULT_STATE_URL);
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    const loopback = host === '127.0.0.1' || host === 'localhost' || host === '::1';
    if (u.protocol !== 'http:' || !loopback) {
      log.write('state-url-rejected', { host, protocol: u.protocol }); // never fetch non-loopback
      return null;
    }
    return u.toString();
  } catch {
    log.write('state-url-invalid', { raw });
    return null;
  }
}

/** no-redirect fetch: a loopback endpoint must not bounce us off-host (F04). */
async function loopbackFetch(url, init = {}) {
  return globalThis.fetch(url, { ...init, redirect: 'error' });
}

/** Start/stop polling per USER intent. Fault degradation never flips intent (F03/G02-F02). */
function setDshPolling(enabled) {
  if (enabled && !dshPoller) {
    const url = configuredStateUrl();
    if (!url) {
      log.write('dsh-polling-blocked', { reason: 'url-not-allowed' });
      settings.stateSource = 'manual';
      return;
    }
    // verify/diagnostic modes compress cycles so degrade/reconnect/recovery is
    // demonstrable in seconds (env-gated; production values are the defaults)
    const verify = process.env.DSH_PET_VERIFY === '1';
    const pollMs = Number(process.env.DSH_PET_POLL_MS) > 0 ? Number(process.env.DSH_PET_POLL_MS) : (verify ? 300 : DSH_POLL_MS);
    const reconnectMs = Number(process.env.DSH_PET_RECONNECT_MS) > 0 ? Number(process.env.DSH_PET_RECONNECT_MS) : (verify ? 600 : DSH_RECONNECT_MS);
    dshPoller = createDshPoller({
      url,
      fetchFn: loopbackFetch,
      intervalMs: pollMs,
      reconnectMs,
      maxReconnectFailures: Number(process.env.DSH_PET_MAX_RECONNECT_FAILURES) > 0 ? Number(process.env.DSH_PET_MAX_RECONNECT_FAILURES) : (verify ? 20 : 12),
      safeStateAfterMs: Number(process.env.DSH_PET_SAFE_STATE_MS) > 0 ? Number(process.env.DSH_PET_SAFE_STATE_MS) : (verify ? 5000 : 300000),
      applyState: (snapshot) => applyDshState(snapshot),
      applySafeState: () => {
        // closeout T2: safe idle must go through the SAME apply path as real
        // states so machine/activePack/renderer all stay in sync (incl. any
        // working->idle costume edge).
        applyDshState({ state: 'IDLE', source: 'UNAVAILABLE', note: 'safe-state after prolonged outage' });
        log.write('dsh-safe-state-applied', {});
      },
      onDegrade: () => {
        dshDegradeObserved = true;
        rebuildTrayMenu();
      },
      onReconnect: () => {
        log.write('dsh-reconnected', {});
        rebuildTrayMenu();
      },
      onGiveUp: () => {
        // F02 + closeout T2: give-up STOPS the chain — release the poller object
        // so a later user re-enable (setDshPolling(true)) actually starts a new one.
        dshPoller = null;
        settings.stateSource = 'manual';
        persistSettings();
        rebuildTrayMenu();
        log.write('dsh-give-up', { mode: 'manual-restored' });
      },
      log,
    });
    dshPoller.start();
  } else if (!enabled && dshPoller) {
    dshPoller.stop('user-disabled');
    dshPoller = null;
  }
}

function applyDshState(snapshot) {
  if (!controller) return;
  const r = controller.applyDshState(snapshot);
  log.write('dsh-state-applied', {
    state: r.state,
    base: r.animDesire.base,
    transient: r.animDesire.transientKey,
    pack: r.packId,
    switched: r.packSwitched,
  });
  syncFromController(r.packSwitched);
}

function degradeToManual() {
  // superseded by F03 reconnect semantics (kept for verify-hook compat)
  dshDegradeObserved = true;
  log.write('dsh-manual-fallback', { mode: 'superseded-by-F03-reconnect' });
}

// ---------- IPC ----------
// F04 closeout: only our own sandboxed renderer may drive these channels.
function trustedIpcSender(event) {
  try {
    const url = event.senderFrame?.url ?? '';
    return url.startsWith('file:') && url.includes('/src/pet-engine/renderer/index.html');
  } catch {
    return false;
  }
}
ipcMain.on('pet:ready', (event) => {
  if (!trustedIpcSender(event)) return;
  if (activePack) {
    win.webContents.send('pet:sprite', { url: pathToFileURL(activePack.spritePath).href, width: activePack.atlasWidth, height: activePack.atlasHeight });
    win.webContents.send('pet:config', configForRenderer());
  }
});
ipcMain.on('pet:drag-start', (event, payload) => {
  if (!trustedIpcSender(event)) return;
  // F04: renderer-originated IPC — validate shape, ignore anything unexpected
  if (!payload || typeof payload !== 'object') return;
  const [wx, wy] = win.getPosition();
  const p = screen.getCursorScreenPoint();
  dragSession = { cursorX: p.x, cursorY: p.y, winX: wx, winY: wy }; // cursor taken from the OS, not the payload
});
ipcMain.on('pet:drag-end', (event) => {
  if (!trustedIpcSender(event)) return;
  if (dragSession && win) {
    const [x, y] = win.getPosition();
    settings.position = { x, y };
    persistSettings();
  }
  dragSession = null;
});
ipcMain.on('pet:click', (event) => { if (!trustedIpcSender(event)) return; controller?.applyLocalAction('waving'); });
ipcMain.on('pet:dblclick', (event) => { if (!trustedIpcSender(event)) return; controller?.applyLocalAction('jumping'); });
// F05: broken/foreign atlas image -> drop the pack, fall back to another one
function handleSpriteError(info) {
  if (!info || typeof info !== 'object') return; // F04: payload validation
  log.write('sprite-load-failed', { packId: activePack?.packId });
  const current = controller?.activePackId;
  failedFallbackPacks.add(current); // F04: remember broken packs — no infinite fallback hopping
  const alternative = registry.find((p) => p.packId !== current && !failedFallbackPacks.has(p.packId));
  if (alternative && controller) {
    controller.setManualForm(alternative.packId);
    syncFromController(true);
    log.write('sprite-fallback', { packId: alternative.packId });
  } else {
    log.write('sprite-no-safe-fallback', { broken: [...failedFallbackPacks] }); // stay on current; never loop
  }
}
ipcMain.on('pet:sprite-error', (event, info) => {
  if (!trustedIpcSender(event)) return;
  handleSpriteError(info);
});

// ---------- settings persistence ----------
let saveTimer = null;
function persistSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      saveSettings(join(app.getPath('userData'), 'settings.json'), settings, { writeFileSync, mkdirSync });
    } catch (err) {
      log.write('settings-save-failed', { error: String(err?.message ?? err) });
    }
  }, 300);
}

// ---------- shutdown ----------
let quitTimer = null;
function gracefulQuit(reason = 'unspecified') {
  if (quitRequested) return;
  quitRequested = true;
  // GOAL-03 M5: every quit must be diagnosable — log the reason + caller stack
  log.write('graceful-quit', { reason, stack: String(new Error().stack).split(String.fromCharCode(10)).slice(1, 6).join(' | ') });
  clearTimeout(quitTimer);
  quitTimer = setTimeout(() => app.exit(0), 3000); // D1: ≤3s self-exit guard
  try { clearInterval(tickTimer); clearInterval(gazeTimer); dshPoller?.stop('quit'); } catch {}
  // F08: persist the latest settings (incl. current position) SYNCHRONOUSLY
  // before teardown so a quit never loses the last drag position.
  try {
    if (win && !win.isDestroyed()) {
      const [x, y] = win.getPosition();
      if (Number.isFinite(x) && Number.isFinite(y)) settings.position = { x, y };
    }
    if (controller) settings.workFormPref = controller.exportWorkFormPreference();
    saveSettings(SETTINGS_PATH, settings); // synchronous node:fs write
    log.write('settings-saved-on-quit', { path: SETTINGS_PATH });
  } catch (err) {
    log.write('settings-save-on-quit-failed', { error: String(err?.message ?? err) });
  }
  try { tray?.destroy(); } catch {}
  try { win?.destroy(); } catch {}
  app.quit();
}
