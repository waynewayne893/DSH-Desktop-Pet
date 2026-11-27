import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPlugin } from '../../src/plugin/src/plugin.js';

function makeMockCtx() {
  const registered = [];
  const unregistered = [];
  const disposers = [];
  const ctx = {
    webServer: {
      register(route) {
        registered.push(route);
        return () => unregistered.push(route);
      },
    },
    effect(fn) {
      const d = fn();
      if (typeof d === 'function') disposers.push(d);
      return d;
    },
  };
  return { ctx, registered, unregistered, disposers };
}

function findMount(registered) {
  return registered.find((r) => r.kind === 'prefix' && r.path === '/dsh-desktop-pet');
}

async function getJson(mount, suffix) {
  const url = `http://127.0.0.1${mount.path}${suffix}`;
  const response = await mount.resource(new Request(url));
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return response.json();
}

test('registers one prefix mount (eva-skins proven pattern)', () => {
  const { ctx, registered } = makeMockCtx();
  const api = applyPlugin(ctx, { stateSource: 'MOCK' });
  assert.equal(api.configured, true);
  assert.equal(api.mounted, 1);
  const mount = findMount(registered);
  assert.ok(mount, 'prefix mount for /dsh-desktop-pet missing');
  assert.deepEqual(api.endpoints, ['/health', '/version', '/state', '/probe']);
});

test('health dispatch returns minimal fields only', async () => {
  const { ctx, registered } = makeMockCtx();
  applyPlugin(ctx, {});
  const mount = findMount(registered);
  const health = await getJson(mount, '/health');
  assert.equal(health.ok, true);
  assert.equal(health.name, '@local/dsh-desktop-pet');
  assert.equal(health.version, '0.2.0-alpha.2');
  assert.deepEqual(
    Object.keys(health).sort(),
    ['name', 'ok', 'pid', 'stateSource', 'uptimeSec', 'version'],
  );
});

test('unknown suffix returns 404, root returns index', async () => {
  const { ctx, registered } = makeMockCtx();
  applyPlugin(ctx, {});
  const mount = findMount(registered);
  const notFound = await mount.resource(new Request('http://127.0.0.1/dsh-desktop-pet/nope'));
  assert.equal(notFound.status, 404);
  const index = await getJson(mount, '/');
  assert.deepEqual(index.endpoints, ['/health', '/version', '/state', '/probe']);
});

test('probe endpoint returns type names only (read-only service probe)', async () => {
  const { ctx, registered } = makeMockCtx();
  applyPlugin(ctx, {});
  const mount = findMount(registered);
  const probe = await getJson(mount, '/probe');
  assert.equal(probe.note.includes('typeof'), true);
  assert.ok(probe.ctxOwnKeys.includes('webServer'));
  assert.equal(typeof probe.serviceProbe.electron, 'string');
});

test('version endpoint exposes protocol and ctx service names (probe A/B evidence)', async () => {
  const { ctx, registered } = makeMockCtx();
  applyPlugin(ctx, {});
  const mount = findMount(registered);
  const version = await getJson(mount, '/version');
  assert.equal(version.protocol, 'dsh-desktop-pet-state/v1');
  assert.equal(version.states.length, 10);
  assert.deepEqual(version.ctxServices.sort(), ['effect', 'webServer']);
});

test('state endpoint: initial UNAVAILABLE then MOCK update via ops hook', async () => {
  const { ctx, registered } = makeMockCtx();
  const api = applyPlugin(ctx, { stateSource: 'MOCK' });
  const mount = findMount(registered);

  const initial = await getJson(mount, '/state');
  assert.equal(initial.state, 'UNAVAILABLE');
  assert.equal(initial.source, 'UNAVAILABLE');

  api.setState({ state: 'WORKING', source: 'MOCK', note: 'mock exercise' });
  const after = await getJson(mount, '/state');
  assert.equal(after.state, 'WORKING');
  assert.equal(after.source, 'MOCK');
  assert.equal(after.protocolVersion, 'dsh-desktop-pet-state/v1');
});

test('responses never contain sensitive content markers', async () => {
  const { ctx, registered } = makeMockCtx();
  applyPlugin(ctx, {});
  const mount = findMount(registered);
  for (const suffix of ['/health', '/version', '/state', '/']) {
    const body = JSON.stringify(await getJson(mount, suffix));
    for (const banned of ['session', 'credential', 'token', 'apikey', 'password', 'conversation']) {
      assert.ok(!body.toLowerCase().includes(banned), `${suffix} leaked "${banned}"`);
    }
  }
});

test('duplicate application to same ctx is rejected', () => {
  const { ctx } = makeMockCtx();
  applyPlugin(ctx, {});
  assert.throws(() => applyPlugin(ctx, {}), /ALREADY_APPLIED/);
});

test('apply rejects missing webServer service', () => {
  assert.throws(() => applyPlugin({ effect: () => {} }, {}), /WEBSERVER_UNAVAILABLE/);
  assert.throws(() => applyPlugin(null, {}), /a Cordis context/);
});

test('dispose clears the mount (no residue)', () => {
  const { ctx, registered, unregistered, disposers } = makeMockCtx();
  applyPlugin(ctx, {});
  for (const dispose of disposers) dispose();
  assert.equal(unregistered.length, registered.length);
});
