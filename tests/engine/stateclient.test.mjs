import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDshStateClient, mapDshState, DSH_STATE_MAP } from '../../src/pet-engine/stateclient.js';

const SNAP = (state, note = 'n', updatedAt = '2026-11-27T00:00:00Z') => ({ protocolVersion: 'dsh-desktop-pet-state/v1', state, note, updatedAt });

function clientWith(seq, opts = {}) {
  let i = 0;
  let t = 0;
  return createDshStateClient({
    url: 'http://127.0.0.1:3080/dsh-desktop-pet/state',
    fetchFn: async () => ({ ok: true, json: async () => (typeof seq[i] === 'function' ? seq[i++]() : seq[i++]) }),
    clock: () => (t += 10000), // always past the rate window
    ...opts,
  });
}

test('rate limit: second poll inside the window is skipped', async () => {
  let t = 0;
  const c = createDshStateClient({ url: 'x', fetchFn: async () => ({ ok: true, json: async () => SNAP('IDLE') }), clock: () => t });
  const r1 = await c.pollOnce();
  const r2 = await c.pollOnce(); // same clock tick
  assert.equal(r1.polled, true);
  assert.equal(r2.polled, false);
});

test('hysteresis: WORKING switch requires two consecutive polls', async () => {
  const c = clientWith([SNAP('IDLE'), SNAP('IDLE'), SNAP('WORKING'), SNAP('WORKING')]);
  await c.pollOnce();
  await c.pollOnce();
  const r3 = await c.pollOnce();
  assert.equal(r3.changed, false);
  assert.equal(r3.confirming, 1);
  const r4 = await c.pollOnce();
  assert.equal(r4.changed, true);
  assert.equal(r4.snapshot.state, 'WORKING');
  assert.equal(r4.from, 'IDLE');
});

test('first observation requires confirmation before changed=true', async () => {
  const c = clientWith([SNAP('IDLE'), SNAP('IDLE')]);
  const r1 = await c.pollOnce();
  assert.equal(r1.changed, false);
  assert.equal(r1.confirming, 1);
  const r2 = await c.pollOnce();
  assert.equal(r2.changed, true);
  assert.equal(r2.snapshot.state, 'IDLE');
});

test('same-state dedup: identical note+state -> changed=false', async () => {
  const c = clientWith([SNAP('IDLE', 'n'), SNAP('IDLE', 'n'), SNAP('IDLE', 'n')]);
  await c.pollOnce();
  const r2 = await c.pollOnce();
  assert.equal(r2.changed, true); // confirming run reaches threshold
  const r3 = await c.pollOnce();
  assert.equal(r3.changed, false); // dedup
});

test('alternating states never confirm (hysteresis blocks flapping)', async () => {
  const c = clientWith([SNAP('WORKING'), SNAP('IDLE'), SNAP('WORKING'), SNAP('IDLE'), SNAP('WORKING'), SNAP('IDLE')]);
  for (let i = 0; i < 6; i++) {
    const r = await c.pollOnce();
    if (i >= 1) assert.notEqual(r.changed, true, `unexpected confirm on poll ${i}`);
  }
});

test('malformed snapshot discarded (stale/garbage tolerated)', async () => {
  const c = clientWith([{ garbage: true }, 'not-an-object', SNAP('IDLE'), SNAP('IDLE')]);
  const r1 = await c.pollOnce();
  assert.equal(r1.ok, false);
  const r2 = await c.pollOnce();
  assert.equal(r2.ok, false);
  const r3 = await c.pollOnce();
  assert.equal(r3.ok, true);
});

test('failures degrade after K consecutive errors; recovery clears', async () => {
  let fail = true;
  const c = createDshStateClient({
    url: 'x',
    fetchFn: async () => {
      if (fail) throw new Error('ECONNREFUSED');
      return { ok: true, json: async () => SNAP('IDLE') };
    },
    clock: () => 1, // static clock past window? rate limit uses intervalMs compare — use increasing
    maxFailures: 3,
  });
  // use real advancing clock
  let t = 0;
  const c2 = createDshStateClient({
    url: 'x',
    fetchFn: async () => { if (fail) throw new Error('ECONNREFUSED'); return { ok: true, json: async () => SNAP('IDLE') }; },
    clock: () => (t += 10000),
    maxFailures: 3,
  });
  await c2.pollOnce();
  await c2.pollOnce();
  assert.equal(c2.degraded, false);
  await c2.pollOnce();
  assert.equal(c2.degraded, true); // 3 consecutive failures
  fail = false;
  const r = await c2.pollOnce();
  assert.equal(r.ok, true);
  assert.equal(c2.degraded, false); // recovery clears degradation
});

test('timeout aborts hanging fetch (counted as failure)', async () => {
  let t = 0;
  const c = createDshStateClient({
    url: 'x',
    fetchFn: async (_url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')));
      setTimeout(() => resolve({ ok: true, json: async () => SNAP('IDLE') }), 100);
    }),
    clock: () => (t += 10000),
    timeoutMs: 5,
  });
  const r = await c.pollOnce();
  assert.equal(r.ok, false);
  assert.equal(c.failures, 1);
});

test('mapDshState covers all ten protocol states', () => {
  for (const state of Object.keys(DSH_STATE_MAP)) {
    const m = mapDshState({ state });
    assert.equal(m.known, true, state);
    assert.equal(typeof m.anim, 'string');
  }
  assert.equal(mapDshState({ state: 'WARP' }).known, false);
  assert.equal(mapDshState(null).anim, 'idle');
  assert.equal(mapDshState({ state: 'WORKING' }).working, true);
  assert.equal(mapDshState({ state: 'ERROR' }).anim, 'error');
});
