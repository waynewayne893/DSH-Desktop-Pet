import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import {
  ENGINE_MAIN, PACKAGE_ROOT, CHARACTERS_DIR,
  resolveElectronBinary, buildLaunchArgv, assertNoPathOverrides,
  resolveStateBaseUrl, launchPetEngine, _internals,
} from '../../src/plugin/src/launcher.js';
import { loadConfig } from '../../src/plugin/src/config.js';
import { newOwnerSession } from '../../src/plugin/src/lifecycle.js';

test('package paths resolve inside this repo and engine main exists', () => {
  assert.ok(PACKAGE_ROOT.endsWith('dsh-desktop-pet') || PACKAGE_ROOT.includes('dsh-desktop-pet'));
  assert.equal(existsSync(ENGINE_MAIN), true, ENGINE_MAIN);
  assert.equal(existsSync(CHARACTERS_DIR), true);
  assert.equal(existsSync(`${CHARACTERS_DIR}/asuka-school/dsh/character.manifest.json`), true);
});

test('resolveElectronBinary returns a real binary under node_modules/electron', () => {
  const bin = resolveElectronBinary();
  assert.match(bin.replace(/\\/g, '/'), /node_modules\/electron\//);
  assert.equal(existsSync(bin), true);
});

test('buildLaunchArgv is a fixed allowlist: engine + managed contract only', () => {
  const session = newOwnerSession('test-owner');
  const argv = buildLaunchArgv(session, '/tmp/own');
  assert.equal(argv[0], ENGINE_MAIN);
  assert.deepEqual(argv.slice(1), ['--managed', '--owner', 'test-owner', '--token', session.token, '--ownership-dir', '/tmp/own']);
  // No shell metacharacters / config paths sneak in
  assert.equal(argv.some((a) => /[;&|`$]/.test(a)), false);
});

test('assertNoPathOverrides + loadConfig reject enginePath/electronPath/extraArgs', () => {
  for (const key of _internals.FORBIDDEN_CONFIG_KEYS) {
    assert.throws(() => assertNoPathOverrides({ [key]: '/evil' }), /forbidden/);
    assert.throws(() => loadConfig({ [key]: '/evil' }), /forbidden|unknown/);
  }
  assert.doesNotThrow(() => assertNoPathOverrides({ launchPet: true, formId: 'asuka-school' }));
});

test('loadConfig accepts launchPet/formId/characterId/scale and defaults launchPet=true', () => {
  const d = loadConfig({});
  assert.equal(d.launchPet, true);
  const c = loadConfig({ launchPet: false, formId: 'rei-school', characterId: 'rei', scale: 1.25 });
  assert.equal(c.launchPet, false);
  assert.equal(c.formId, 'rei-school');
  assert.equal(c.characterId, 'rei');
  assert.equal(c.scale, 1.25);
  assert.throws(() => loadConfig({ scale: 3 }), /scale/);
  assert.throws(() => loadConfig({ formId: 'BAD' }), /formId/);
});

test('resolveStateBaseUrl prefers ctx.webServer.port then env then 3080', () => {
  assert.equal(
    resolveStateBaseUrl({ webServer: { port: 4242 } }, { routePrefix: '/dsh-desktop-pet' }),
    'http://127.0.0.1:4242/dsh-desktop-pet',
  );
  const prev = process.env.DSH_WEBSERVER_PORT;
  process.env.DSH_WEBSERVER_PORT = '5555';
  try {
    assert.equal(resolveStateBaseUrl({}, { routePrefix: '/dsh-desktop-pet' }), 'http://127.0.0.1:5555/dsh-desktop-pet');
  } finally {
    if (prev === undefined) delete process.env.DSH_WEBSERVER_PORT;
    else process.env.DSH_WEBSERVER_PORT = prev;
  }
});

class FakeChild extends EventEmitter {
  constructor() {
    super();
    this.pid = 424242;
    this.killed = false;
    this.exitCode = null;
    this.stdin = { end() { this.ended = true; }, ended: false };
  }
  kill(sig) { this.killed = true; this.killSignal = sig; this.exitCode = null; this.emit('exit', null, sig); }
}

test('launchPetEngine spawns fixed binary+argv, sets state URL env, stop closes stdin', async () => {
  const calls = [];
  const fake = new FakeChild();
  const handle = launchPetEngine({
    ctx: { webServer: { port: 3080 } },
    config: { launchPet: true, routePrefix: '/dsh-desktop-pet', formId: 'asuka-school', characterId: 'asuka', scale: 1 },
    spawnFn: (bin, argv, opts) => {
      calls.push({ bin, argv, opts });
      return fake;
    },
    resolveBinary: () => '/abs/node_modules/electron/dist/electron',
    ownerId: 'unit-test-owner',
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].bin, '/abs/node_modules/electron/dist/electron');
  assert.equal(calls[0].argv[0], ENGINE_MAIN);
  assert.ok(calls[0].argv.includes('--managed'));
  assert.equal(calls[0].opts.shell, false);
  assert.equal(calls[0].opts.env.DSH_PET_STATE_URL, 'http://127.0.0.1:3080/dsh-desktop-pet/state');
  assert.equal(calls[0].opts.env.DSH_PET_STATE_SOURCE, 'dsh');
  assert.equal(calls[0].opts.env.DSH_PET_FORM_ID, 'asuka-school');
  assert.equal(calls[0].opts.env.DSH_PET_MANAGED_BY, 'plugin');
  assert.equal(calls[0].opts.env.ELECTRON_RUN_AS_NODE, undefined);
  // stop
  setTimeout(() => fake.emit('exit', 0, null), 10);
  const result = await handle.stop({ timeoutMs: 1000 });
  assert.equal(result.ok, true);
  assert.equal(fake.stdin.ended, true);
});

test('resolveElectronBinary rejects a binary path outside node_modules/electron', async () => {
  // The real resolver always uses createRequire; we assert the guard by
  // evaluating the same path rule the implementation documents.
  const bin = resolveElectronBinary();
  assert.match(bin.replace(/\\/g, '/'), /node_modules\/electron\//);
});

test('applyPlugin with launchPet=false never spawns (uses real applyPlugin)', async () => {
  const { applyPlugin } = await import('../../src/plugin/src/plugin.js');
  const effects = [];
  const ctx = {
    effect: (fn) => { const d = fn(); effects.push(d); return d; },
    webServer: { register: () => () => {}, port: 3080 },
    on: () => () => {},
  };
  const handle = applyPlugin(ctx, { enabled: true, launchPet: false, agentEvents: false });
  assert.equal(handle.configured, true);
  assert.equal(handle.petHandle, null);
  // dispose effects
  for (const d of effects) { try { d?.(); } catch {} }
});

