/**
 * Managed pet-engine launcher (owner authorization t42u; relaxes GOAL-03 D1).
 *
 * Security contract — FIXED PATH ONLY:
 *  - The Electron binary comes from the `electron` package resolved relative to
 *    THIS plugin module (createRequire(import.meta.url)), never from config.
 *  - The engine script is `<packageRoot>/src/pet-engine/main.js`, also resolved
 *    from this module's location, never from config.
 *  - Args are a fixed allowlist: [engineMain, --managed, --owner, --token,
 *    --ownership-dir]. No shell, no config-supplied argv, no PATH lookup of a
 *    user-named executable.
 *  - Config may toggle launch on/off and pass skin/scale via ENV only
 *    (DSH_PET_*); it MUST NOT accept enginePath / electronPath / extraArgs.
 *
 * Lifecycle: spawn with stdin pipe; dispose closes stdin then SIGTERM; the
 * engine's watchParentStdin exits on EOF. Only the ChildProcess we spawned is
 * ever touched (never kill-by-name).
 */
import { spawn } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { buildManagedArgs, newOwnerSession, writeOwnershipFile } from './lifecycle.js';

const HERE = dirname(fileURLToPath(import.meta.url));
// src/plugin/src -> package root of the fat plugin (…/src/plugin/src -> …/)
// Dev layout:     <repo>/src/plugin/src  -> packageRoot = <repo>
// Bundled layout: <pkg>/src/plugin/src   -> wait, if we keep plugin at src/plugin
//                 with launcher at src/plugin/src/launcher.js:
//                 HERE = <root>/src/plugin/src
//                 packageRoot = join(HERE, '..', '..', '..') = <root> ✓
export const PACKAGE_ROOT = join(HERE, '..', '..', '..');
export const ENGINE_MAIN = join(PACKAGE_ROOT, 'src', 'pet-engine', 'main.js');
export const CHARACTERS_DIR = join(PACKAGE_ROOT, 'characters');

const FORBIDDEN_CONFIG_KEYS = Object.freeze([
  'enginePath', 'electronPath', 'executable', 'command', 'cmd', 'args', 'extraArgs', 'shell', 'cwd',
]);

/** Resolve the Electron binary shipped with the `electron` npm package next to this module. */
export function resolveElectronBinary(requireFrom = import.meta.url) {
  const require = createRequire(requireFrom);
  let electronPkg;
  try {
    electronPkg = require.resolve('electron');
  } catch (err) {
    throw new Error(`electron package not resolvable from plugin: ${err.message}`);
  }
  // require('electron') returns the path string to the binary (index.js exports it)
  const binary = require(electronPkg);
  if (typeof binary !== 'string' || binary.length === 0) {
    throw new Error('electron package did not export a binary path string');
  }
  if (!existsSync(binary)) {
    throw new Error(`electron binary missing at ${binary} (run the package's postinstall / electron install)`);
  }
  // Defense: binary must live under a node_modules/electron tree (no arbitrary path).
  const real = realpathSync(binary);
  const norm = real.replace(/\\/g, '/').toLowerCase();
  if (!norm.includes('/node_modules/electron/') && !norm.endsWith('/node_modules/electron/dist/electron')
      && !norm.includes('/node_modules/electron/dist/')) {
    // Also allow Windows: ...\node_modules\electron\dist\electron.exe
    if (!/node_modules[/\\]electron[/\\]/.test(real)) {
      throw new Error(`refusing electron binary outside node_modules/electron: ${real}`);
    }
  }
  return real;
}

/** Build the exact argv the child will receive (engine script + managed contract). */
export function buildLaunchArgv(session, ownershipDir) {
  const args = [ENGINE_MAIN, ...buildManagedArgs(session)];
  if (ownershipDir) args.push('--ownership-dir', ownershipDir);
  return args;
}

/**
 * Validate that raw plugin config does not attempt to override launch paths.
 * loadConfig already rejects unknown keys; this is a defense-in-depth assert
 * used by tests and by the launcher entry.
 */
export function assertNoPathOverrides(raw = {}) {
  for (const key of FORBIDDEN_CONFIG_KEYS) {
    if (Object.prototype.hasOwnProperty.call(raw, key)) {
      throw new Error(`config key "${key}" is forbidden (fixed-path launcher; see ASSET_RIGHTS / decision log)`);
    }
  }
}

/** Discover the host webServer loopback base URL. Never trusts config for host/port alone without validation. */
export function resolveStateBaseUrl(ctx, { routePrefix, fallbackPort = 3080 } = {}) {
  let port = fallbackPort;
  try {
    const ws = ctx?.webServer;
    if (ws && typeof ws === 'object') {
      if (Number.isInteger(ws.port) && ws.port > 0 && ws.port < 65536) port = ws.port;
      else if (typeof ws.address === 'function') {
        const addr = ws.address();
        if (addr && Number.isInteger(addr.port) && addr.port > 0) port = addr.port;
      } else if (ws.server && typeof ws.server.address === 'function') {
        const addr = ws.server.address();
        if (addr && Number.isInteger(addr.port) && addr.port > 0) port = addr.port;
      }
    }
  } catch {
    // keep fallback
  }
  if (typeof process.env.DSH_WEBSERVER_PORT === 'string' && /^\d+$/.test(process.env.DSH_WEBSERVER_PORT)) {
    const p = Number(process.env.DSH_WEBSERVER_PORT);
    if (p > 0 && p < 65536) port = p;
  }
  const prefix = typeof routePrefix === 'string' && routePrefix.startsWith('/') ? routePrefix : '/dsh-desktop-pet';
  return `http://127.0.0.1:${port}${prefix}`;
}

/**
 * Spawn the bundled engine. Returns a handle { child, session, stop }.
 * `spawnFn` is injectable for tests.
 */
export function launchPetEngine({
  ctx,
  config,
  log = { write() {} },
  spawnFn = spawn,
  resolveBinary = resolveElectronBinary,
  ownerId = `dsh-desktop-pet-${process.pid}`,
} = {}) {
  assertNoPathOverrides(config || {});
  if (!existsSync(ENGINE_MAIN)) {
    throw new Error(`bundled engine missing: ${ENGINE_MAIN}`);
  }
  const electronBin = resolveBinary();
  const session = newOwnerSession(ownerId);
  const ownershipDir = config.ownershipDir || join(tmpdir(), 'dsh-desktop-pet-ownership');
  writeOwnershipFile(ownershipDir, session, 0); // placeholder; engine overwrites with real pid
  const argv = buildLaunchArgv(session, ownershipDir);
  const base = resolveStateBaseUrl(ctx, { routePrefix: config.routePrefix });
  const env = {
    ...process.env,
    DSH_PET_STATE_URL: `${base}/state`,
    DSH_PET_STATE_SOURCE: 'dsh',
    DSH_PET_MANAGED_BY: 'plugin',
  };
  if (typeof config.formId === 'string' && config.formId) env.DSH_PET_FORM_ID = config.formId;
  if (typeof config.characterId === 'string' && config.characterId) env.DSH_PET_CHARACTER_ID = config.characterId;
  if (typeof config.scale === 'number' && Number.isFinite(config.scale)) env.DSH_PET_SCALE = String(config.scale);
  // ELECTRON_RUN_AS_NODE must not be set — we need the real Electron binary.
  delete env.ELECTRON_RUN_AS_NODE;

  const child = spawnFn(electronBin, argv, {
    stdio: ['pipe', 'ignore', 'ignore'],
    env,
    windowsHide: true,
    shell: false,
    cwd: PACKAGE_ROOT,
  });
  log.write('pet-launch', {
    pid: child.pid ?? null,
    ownerId: session.ownerId,
    engine: ENGINE_MAIN.replace(/\\/g, '/').split('/src/pet-engine/')[1] ? 'src/pet-engine/main.js' : 'bundled',
    stateUrlHost: '127.0.0.1',
  });

  let stopping = false;
  const stop = ({ timeoutMs = 5000 } = {}) => new Promise((resolve) => {
    if (stopping) return resolve({ ok: true, already: true });
    stopping = true;
    if (!child || child.killed || child.exitCode !== null) return resolve({ ok: true, exited: true });
    try { child.stdin.end(); } catch {}
    const t = setTimeout(() => {
      try { child.kill('SIGTERM'); } catch {}
      setTimeout(() => { try { child.kill('SIGKILL'); } catch {} resolve({ ok: true, forced: true }); }, 1500);
    }, timeoutMs);
    child.once('exit', (code, signal) => {
      clearTimeout(t);
      log.write('pet-exit', { code, signal: signal ?? null });
      resolve({ ok: true, code, signal });
    });
  });

  child.on('error', (err) => {
    log.write('pet-spawn-error', { error: String(err?.message ?? err) });
  });

  return { child, session, ownershipDir, stop, electronBin, argv, env: { DSH_PET_STATE_URL: env.DSH_PET_STATE_URL } };
}

export const _internals = { FORBIDDEN_CONFIG_KEYS, HERE };
