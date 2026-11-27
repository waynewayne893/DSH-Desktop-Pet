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
import { scanPackRoots, groupByCharacter } from './characters.js';
import { createDshStateClient, mapDshState } from './stateclient.js';
import { createLogger } from './logger.js';

app.disableHardwareAcceleration(); // spike-proven: required for capturePage + stable transparent windows here
// Pin userData BEFORE Electron resolves it (dev `npx electron script` otherwise resolves to
// Roaming/Electron and setName alone does not retroactively move an already-resolved path).
app.setName('dsh-desktop-pet');
app.setPath('userData', join(app.getPath('appData'), 'dsh-desktop-pet'));

const DIR = dirname(fileURLToPath(import.meta.url)); // engine dir (ESM: no __dirname)
const ROOT = join(DIR, '..', '..');
const CELL_W = 192, CELL_H = 208; // protocol canvas; manifest cells override per character
const TICK_MS = 80;               // ~12.5 fps scheduler
const GAZE_POLL_MS = 80;
const FPS = 10;                   // matches anim.js frame math

const log = createLogger({ dir: join(app.getPath('userData'), 'logs'), name: 'engine' });
log.write('engine-start', { argv: process.argv.slice(2), versions: process.versions });

const SETTINGS_PATH = join(app.getPath('userData'), 'settings.json');
let settings = loadSettings(SETTINGS_PATH).settings;
log.write('settings-loaded', { path: SETTINGS_PATH, formId: settings.formId, characterId: settings.characterId });
let win = null;
let tray = null;
let machine = null;
let activePack = null;
let registry = [];
let tickTimer = null;
let gazeTimer = null;
let dshTimer = null;
let dshClient = null;
let dshWorking = false;      // DSH working-state lock (form follows agent state, GOAL M2 T4)
let dshFormLock = false;     // true while the form was auto-switched by DSH state (manual switch clears it)
let dragSession = null; // {startX, startY, winX, winY}
let lastFrameKey = '';
let lastFramePushAt = null;
let perfFrameGaps = null; // non-null while DSH_PET_PERF sampling is active
let quitRequested = false;
let dshDegradeObserved = false; // verify-hook evidence: degradation path was exercised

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
    log.write('managed-mode', { owner: managed.ownerId, ownershipFile: file });
    watchParentStdin(process.stdin, {
      onEof: () => {
        log.write('parent-stdin-eof', {});
        gracefulQuit();
      },
    });
  }

  registry = scanPackRoots([join(ROOT, 'characters'), join(app.getPath('userData'), 'characters'), join(ROOT, 'assets', 'characters')], log);
  log.write('registry', { packs: registry.map((p) => ({ id: p.packId, integrity: p.integrity })) });

  createWindow();
  createTray();
  activatePack(pickPack(settings.characterId, settings.formId));
  startTimers();
  runVerifyHookIfRequested();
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
  const iv = setInterval(() => {
    const mem = process.memoryUsage();
    samples.push({
      tMs: Date.now() - t0,
      rssMB: +(mem.rss / 1048576).toFixed(1),
      heapUsedMB: +(mem.heapUsed / 1048576).toFixed(1),
      procs: app.getAppMetrics().map((m) => ({ type: m.type, cpuPct: +(m.cpu?.percentCPUUsage ?? 0).toFixed(2), memMB: +(m.memory?.workingSetSize / 1024).toFixed(1) })),
    });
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
    gracefulQuit();
  }, durationMs);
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
    gracefulQuit();
  }, 9500);
}

function pickPack(characterId, formId) {
  if (registry.length === 0) return null;
  const byForm = registry.find((p) => p.packId === formId);
  if (byForm) return byForm;
  const byChar = registry.find((p) => p.characterId === characterId);
  return byChar ?? registry[0];
}

function activatePack(pack) {
  if (!pack) {
    log.write('no-pack-available', {});
    return;
  }
  activePack = pack;
  machine = createAnimMachine({ states: pack.manifest.states, layout: pack.layout });
  machine.setBase('idle');
  if (!settings.paused) machine.setPaused(false); else machine.setPaused(true);
  settings.characterId = pack.characterId;
  settings.formId = pack.packId;
  log.write('pack-active', { packId: pack.packId, integrity: pack.integrity });
  if (win) {
    win.webContents.send('pet:sprite', { url: pathToFileURL(pack.spritePath).href });
    win.webContents.send('pet:config', configForRenderer());
  }
  persistSettings();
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

function clampX(x, w) {
  const wa = screen.getPrimaryDisplay().workArea;
  if (typeof x !== 'number') return null; // let the OS place it
  return Math.min(Math.max(x, wa.x - w + 40), wa.x + wa.width - 40);
}
function clampY(y, h) {
  const wa = screen.getPrimaryDisplay().workArea;
  if (typeof y !== 'number') return null;
  return Math.min(Math.max(y, wa.y), wa.y + wa.height - 40);
}

// ---------- tray ----------
function createTray() {
  const icon = nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip('DSH Desktop Pet');
  rebuildTrayMenu();
}

function rebuildTrayMenu() {
  if (!tray) return;
  const groups = groupByCharacter(registry);
  const characterItems = [];
  for (const [characterId, packs] of groups) {
    for (const pack of packs) {
      characterItems.push({
        label: `${pack.formLabel}（${pack.packId}）`,
        type: 'checkbox',
        checked: activePack?.packId === pack.packId,
        click: () => { dshFormLock = false; activatePack(pack); rebuildTrayMenu(); }, // manual switch clears the DSH form lock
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
    { label: '状态来源：DSH 联动', type: 'checkbox', checked: settings.stateSource === 'dsh',
      click: () => { settings.stateSource = settings.stateSource === 'dsh' ? 'manual' : 'dsh'; setDshPolling(settings.stateSource === 'dsh'); persistSettings(); rebuildTrayMenu(); } },
    { type: 'separator' },
    { label: '动作', submenu: [
      { label: '挥手', click: () => machine?.playOnce('waving') },
      { label: '跳跃', click: () => machine?.playOnce('jumping') },
    ] },
    { label: '尺寸', submenu: scaleItems },
    { label: '角色 / 形态', submenu: characterItems.length > 0 ? characterItems : [{ label: '（未发现可用角色包）', enabled: false }] },
    { type: 'separator' },
    { label: '退出', click: gracefulQuit },
  ]));
}

function togglePause() {
  settings.paused = !settings.paused;
  machine?.setPaused(settings.paused);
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
  setDshPolling(settings.stateSource === 'dsh');
  tickTimer = setInterval(() => {
    if (!machine || !win || win.isDestroyed()) return;
    const f = machine.tick();
    const r = machine.currentRect();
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

// ---------- DSH state polling (M3 T3) ----------
const DSH_STATE_URL = 'http://127.0.0.1:3080/dsh-desktop-pet/state';
const DSH_POLL_MS = 5000;

function setDshPolling(enabled) {
  if (enabled && !dshClient) {
    // verify mode compresses the cycle (300 ms) so the degradation path is demonstrable in seconds
    const pollMs = process.env.DSH_PET_VERIFY === '1' ? 300 : DSH_POLL_MS;
    dshClient = createDshStateClient({
      url: DSH_STATE_URL,
      fetchFn: (...args) => globalThis.fetch(...args), // Electron 45 main has global fetch
      intervalMs: pollMs,
    });
    dshTimer = setInterval(() => { dshTick(); }, pollMs);
    log.write('dsh-polling-on', { url: DSH_STATE_URL, intervalMs: pollMs });
  } else if (!enabled && dshClient) {
    clearInterval(dshTimer);
    dshTimer = null;
    dshClient = null;
    dshWorking = false;
    dshFormLock = false;
    log.write('dsh-polling-off', {});
  }
}

async function dshTick() {
  if (!dshClient || !machine) return;
  let result;
  try {
    result = await dshClient.pollOnce();
  } catch {
    return; // defensive: pollOnce already guards; never crash the scheduler
  }
  if (result && result.ok && result.changed && result.snapshot) {
    applyDshState(result.snapshot);
  } else if (dshClient.degraded) {
    log.write('dsh-degraded', { failures: dshClient.failures });
    degradeToManual();
  }
}

function applyDshState(snapshot) {
  const mapped = mapDshState(snapshot);
  log.write('dsh-state-applied', { state: snapshot.state, source: snapshot.source, anim: mapped.anim, working: mapped.working });
  // Animation base (transient states ERROR/SUCCESS handled as once-animations on top of base)
  if (snapshot.state === 'ERROR') {
    machine.setBase('idle');
    machine.playOnce('error');
  } else if (snapshot.state === 'SUCCESS') {
    machine.setBase('idle');
    machine.playOnce('review');
  } else {
    machine.setBase(mapped.anim);
  }
  // Form follows working state — only for characters that actually have both forms.
  if (mapped.working !== dshWorking) {
    dshWorking = mapped.working;
    switchFormForWorking(dshWorking);
  }
}

function switchFormForWorking(working) {
  const forms = registry.filter((p) => p.characterId === activePack?.characterId);
  const hasSchool = forms.find((p) => /school|校服|default/.test(p.packId));
  const hasWork = forms.find((p) => /work|战斗/.test(p.packId));
  if (!hasSchool || !hasWork) return; // single-form character: nothing to lock
  const target = working ? hasWork : hasSchool;
  if (target && target.packId !== activePack.packId) {
    dshFormLock = true;
    activatePack(target);
    log.write('dsh-form-switch', { working, packId: target.packId });
  }
}

function degradeToManual() {
  if (!dshClient) return;
  dshDegradeObserved = true;
  setDshPolling(false);
  settings.stateSource = 'manual';
  machine?.setBase('idle');
  win?.webContents.send('pet:config', configForRenderer());
  persistSettings();
  rebuildTrayMenu();
  log.write('dsh-manual-fallback', {});
}

// ---------- IPC ----------
ipcMain.on('pet:ready', () => {
  if (activePack) {
    win.webContents.send('pet:sprite', { url: pathToFileURL(activePack.spritePath).href });
    win.webContents.send('pet:config', configForRenderer());
  }
});
ipcMain.on('pet:drag-start', (_e, { cursorX, cursorY }) => {
  const [wx, wy] = win.getPosition();
  const p = screen.getCursorScreenPoint();
  dragSession = { cursorX: p.x, cursorY: p.y, winX: wx, winY: wy };
});
ipcMain.on('pet:drag-end', () => {
  if (dragSession && win) {
    const [x, y] = win.getPosition();
    settings.position = { x, y };
    persistSettings();
  }
  dragSession = null;
});
ipcMain.on('pet:click', () => { machine?.playOnce('waving'); });
ipcMain.on('pet:dblclick', () => { machine?.playOnce('jumping'); });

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
function gracefulQuit() {
  if (quitRequested) return;
  quitRequested = true;
  clearTimeout(quitTimer);
  quitTimer = setTimeout(() => app.exit(0), 3000); // D1: ≤3s self-exit guard
  try { clearInterval(tickTimer); clearInterval(gazeTimer); if (dshTimer) clearInterval(dshTimer); } catch {}
  try { tray?.destroy(); } catch {}
  try { win?.destroy(); } catch {}
  app.quit();
}
