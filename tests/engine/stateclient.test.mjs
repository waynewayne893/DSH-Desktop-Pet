import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDshStateClient, validateSnapshot, mapDshState, DSH_STATE_MAP, PROTOCOL_VERSION } from '../../src/pet-engine/stateclient.js';

const SNAP = (state, note = 'n', overrides = {}, updatedAt = '2026-11-27T00:00:00.000Z') => ({
  protocolVersion: PROTOCOL_VERSION,
  state,
  source: state === 'UNAVAILABLE' ? 'UNAVAILABLE' : 'REAL',
  note,
  updatedAt,
  expiresAt: null,
  ...overrides,
});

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

// ---------- F02: snapshot validation ----------
test('validateSnapshot accepts a compliant snapshot', () => {
  const v = validateSnapshot(SNAP('IDLE'));
  assert.equal(v.ok, true);
});
test('validateSnapshot rejects wrong protocol version / bad enums / bad timestamps', () => {
  assert.equal(validateSnapshot({ ...SNAP('IDLE'), protocolVersion: 'other/v9' }).reason, 'protocol-version');
  assert.equal(validateSnapshot({ ...SNAP('WARP') }).reason, 'state-enum');
  assert.equal(validateSnapshot({ ...SNAP('IDLE'), source: 'REALISH' }).reason, 'source-enum');
  assert.equal(validateSnapshot({ ...SNAP('IDLE'), updatedAt: 'not-a-date' }).reason, 'updated-at');
  assert.equal(validateSnapshot({ ...SNAP('IDLE'), expiresAt: 'garbage' }).reason, 'expires-at');
  assert.equal(validateSnapshot({ ...SNAP('IDLE'), note: 42 }).reason, 'note-type');
  assert.equal(validateSnapshot(null).reason, 'not-an-object');
});
test('validateSnapshot rejects UNAVAILABLE with a non-UNAVAILABLE source (MOCK cannot fake it)', () => {
  assert.equal(validateSnapshot({ ...SNAP('UNAVAILABLE'), source: 'REAL' }).reason, 'unavailable-source-mismatch');
});
test('validateSnapshot discards expired snapshots (time boundary)', () => {
  const past = new Date(Date.now() - 1000).toISOString();
  const future = new Date(Date.now() + 60000).toISOString();
  assert.equal(validateSnapshot({ ...SNAP('WORKING'), expiresAt: past }).reason, 'expired');
  assert.equal(validateSnapshot({ ...SNAP('WORKING'), expiresAt: future }).ok, true);
});

// ---------- polling semantics ----------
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

test('F02: same state with a refreshed TTL lands without a switch (ttlRefreshed)', async () => {
  const future1 = new Date(Date.now() + 60000).toISOString();
  const future2 = new Date(Date.now() + 120000).toISOString();
  const c = clientWith([
    SNAP('WORKING', 'running', { expiresAt: future1 }),
    SNAP('WORKING', 'running', { expiresAt: future1 }),
    SNAP('WORKING', 'running', { expiresAt: future2 }), // TTL refreshed, same state/note
  ]);
  await c.pollOnce();
  const r2 = await c.pollOnce();
  assert.equal(r2.changed, true);
  const r3 = await c.pollOnce();
  assert.equal(r3.changed, false);
  assert.equal(r3.ttlRefreshed, true);
  assert.equal(r3.snapshot.expiresAt, future2);
  assert.equal(c.confirmed.expiresAt, future2); // local view carries the new expiry
});

test('alternating states never confirm (hysteresis blocks flapping)', async () => {
  const c = clientWith([SNAP('WORKING'), SNAP('IDLE'), SNAP('WORKING'), SNAP('IDLE'), SNAP('WORKING'), SNAP('IDLE')]);
  for (let i = 0; i < 6; i++) {
    const r = await c.pollOnce();
    if (i >= 1) assert.notEqual(r.changed, true, `unexpected confirm on poll ${i}`);
  }
});

test('F02: malformed/incompatible snapshots count toward failures and degrade', async () => {
  let t = 0;
  let mode = 'bad';
  const c = createDshStateClient({
    url: 'x',
    fetchFn: async () => ({
      ok: true,
      json: async () => (mode === 'bad' ? { garbage: true } : SNAP('IDLE')),
    }),
    clock: () => (t += 10000),
    maxFailures: 3,
  });
  const r1 = await c.pollOnce();
  assert.equal(r1.ok, false);
  assert.equal(r1.error, 'invalid-snapshot:protocol-version');
  await c.pollOnce();
  assert.equal(c.degraded, false);
  await c.pollOnce();
  assert.equal(c.degraded, true); // 3 consecutive malformed responses degrade
  mode = 'good';
  const r = await c.pollOnce();
  assert.equal(r.ok, true);
  assert.equal(c.degraded, false); // recovery clears
});

test('F02: expired snapshot discarded as invalid (counts toward failures)', async () => {
  let t = 0;
  const past = new Date(Date.now() - 5000).toISOString();
  const c = createDshStateClient({
    url: 'x',
    fetchFn: async () => ({ ok: true, json: async () => SNAP('WORKING', 'n', { expiresAt: past }) }),
    clock: () => Date.now() + (t += 10000), // real epoch (expiry compare) + advancing (rate limit)
    maxFailures: 2,
  });
  const r = await c.pollOnce();
  assert.equal(r.ok, false);
  assert.equal(r.error, 'invalid-snapshot:expired');
  await c.pollOnce();
  assert.equal(c.degraded, true);
});

test('failures degrade after K consecutive errors; recovery clears', async () => {
  let fail = true;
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
