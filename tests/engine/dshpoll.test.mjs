import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDshPoller } from '../../src/pet-engine/dshpoll.js';
import { PROTOCOL_VERSION } from '../../src/pet-engine/stateclient.js';

const SNAP = (state, note = 'n', overrides = {}) => ({
  protocolVersion: PROTOCOL_VERSION,
  state,
  source: state === 'UNAVAILABLE' ? 'UNAVAILABLE' : 'REAL',
  note,
  updatedAt: '2026-11-28T00:00:00.000Z',
  expiresAt: null,
  ...overrides,
});
const okResponse = (state) => ({ ok: true, json: async () => SNAP(state) }); // fetch Response-like

/** Advancing epoch clock: every call jumps 10s forward — defeats the poller's
 *  and the client's rate limiting in fast pump loops while staying epoch-real. */
function advancingClock() {
  let t = 1_700_000_000_000;
  return () => (t += 10000);
}

test('F01: response arriving after stop() writes nothing (generation invalidation)', async () => {
  let i = 0;
  const applied = [];
  const p = createDshPoller({
    url: 'x',
    fetchFn: async () => {
      const s = ['WORKING', 'IDLE'][i++] ?? 'IDLE';
      await new Promise((r) => setTimeout(r, 5)); // request in flight across stop()
      return okResponse(s);
    },
    clock: advancingClock(),
    applyState: (s) => applied.push(s),
    scheduleFn: () => 0,
    cancelFn: () => {},
  });
  p.start();
  const inflight = p.tick(); // old chain, slow response
  p.stop('user');            // user disables linkage while the request is in flight
  await inflight;
  assert.equal(applied.length, 0, 'stale in-flight result must not be applied after stop');
  assert.equal(p.running, false);
});

test('F01: restart creates a fresh generation; old chain result never lands', async () => {
  let call = 0;
  const applied = [];
  const p = createDshPoller({
    url: 'x',
    fetchFn: async () => {
      call += 1;
      if (call === 1) { await new Promise((r) => setTimeout(r, 8)); return okResponse('WORKING'); } // old chain, slow
      return okResponse('IDLE'); // new chain, fast
    },
    clock: advancingClock(),
    applyState: (s) => applied.push(s),
    scheduleFn: () => 0,
    cancelFn: () => {},
  });
  p.start();
  const oldChain = p.tick();
  p.stop('user');
  p.start(); // new generation + new client
  const newChain = p.tick();      // hysteresis count 1 -> no apply yet
  await Promise.all([oldChain, newChain]);
  assert.deepEqual(applied, []); // old chain never lands; new chain still confirming
  await p.tick();                // second poll confirms IDLE on the new chain
  assert.deepEqual(applied.map((s) => s.state), ['IDLE']); // only the new-chain result lands
});

test('F02: reconnect with IDENTICAL state clears degraded (changed=false does not block recovery)', async () => {
  const states = ['WORKING', 'WORKING', 'WORKING', 'WORKING'];
  let i = 0;
  const applied = [];
  const events = [];
  const p = createDshPoller({
    url: 'x',
    fetchFn: async () => {
      const s = states[i++] ?? 'WORKING';
      if (i <= 3) throw new Error('down'); // three failures -> client degraded
      return okResponse(s);                // recovery returns the SAME state (changed=false)
    },
    clock: advancingClock(),
    applyState: (s) => applied.push(s),
    onDegrade: () => events.push('degrade'),
    onReconnect: () => events.push('reconnect'),
    scheduleFn: () => 0,
    cancelFn: () => {},
  });
  p.start();
  await p.tick();
  await p.tick();
  await p.tick(); // third failure -> degraded fires
  assert.equal(events.includes('degrade'), true);
  await p.tick(); // success, SAME state (no confirmed snapshot yet -> changed=false)
  assert.equal(events.includes('reconnect'), true, 'identical-state recovery must clear degraded');
  assert.equal(applied.length, 0); // recovery ≠ animation change
});

test('F02: reconnect with DIFFERENT state applies the new state after recovery', async () => {
  const states = ['WORKING', 'WORKING', 'WORKING', 'IDLE', 'IDLE'];
  let i = 0;
  const applied = [];
  const events = [];
  const p = createDshPoller({
    url: 'x',
    fetchFn: async () => {
      const s = states[i++] ?? 'IDLE';
      if (i <= 3) throw new Error('down');
      return okResponse(s);
    },
    clock: advancingClock(),
    applyState: (s) => applied.push(s.state),
    onDegrade: () => events.push('degrade'),
    onReconnect: () => events.push('reconnect'),
    scheduleFn: () => 0,
    cancelFn: () => {},
  });
  p.start();
  await p.tick();
  await p.tick();
  await p.tick(); // degraded
  await p.tick(); // recovery: IDLE (hysteresis count 1 -> changed=false, reconnect still fires)
  assert.equal(events.includes('reconnect'), true);
  await p.tick(); // second IDLE poll -> hysteresis confirms -> applied
  assert.deepEqual(applied, ['IDLE']);
});

test('F02: safe-state fallback after prolonged degradation (no stale WORKING forever)', async () => {
  let t = 1_700_000_000_000;
  let safeCalls = 0;
  const p = createDshPoller({
    url: 'x',
    fetchFn: async () => { throw new Error('down'); },
    clock: () => (t += 10000),
    safeStateAfterMs: 300000,
    applySafeState: () => { safeCalls += 1; },
    scheduleFn: () => 0,
    cancelFn: () => {},
  });
  p.start();
  for (let k = 0; k < 3; k++) await p.tick(); // degrade
  assert.equal(safeCalls, 0);
  t += 300001; // jump past the safe-state window
  await p.tick();
  assert.equal(safeCalls, 1);
  await p.tick();
  assert.equal(safeCalls, 1); // applied once, not repeatedly
});

test('F02: consecutive-failure cap gives up (no endless dead linkage)', async () => {
  const events = [];
  const p = createDshPoller({
    url: 'x',
    fetchFn: async () => { throw new Error('down'); },
    clock: advancingClock(),
    maxReconnectFailures: 5,
    onGiveUp: () => events.push('give-up'),
    scheduleFn: () => 0,
    cancelFn: () => {},
  });
  p.start();
  for (let i = 0; i < 10; i++) await p.tick();
  assert.equal(events.includes('give-up'), true);
  assert.equal(p.running, false); // the chain stopped itself
});

test('F02: repeated interruption and recovery cycles stay bounded and coherent', async () => {
  let i = 0;
  const events = [];
  const applied = [];
  const pattern = ['down', 'down', 'down', 'ok:IDLE', 'down', 'down', 'down', 'ok:IDLE'];
  const p = createDshPoller({
    url: 'x',
    fetchFn: async () => {
      const item = pattern[i++ % pattern.length];
      if (item === 'down') throw new Error('down');
      return okResponse(item.split(':')[1]);
    },
    clock: advancingClock(),
    onDegrade: () => events.push('degrade'),
    onReconnect: () => events.push('reconnect'),
    applyState: (s) => applied.push(s),
    scheduleFn: () => 0,
    cancelFn: () => {},
  });
  p.start();
  for (let k = 0; k < 16; k++) await p.tick();
  assert.equal(events.filter((e) => e === 'degrade').length >= 2, true);
  assert.equal(events.filter((e) => e === 'reconnect').length >= 2, true);
  assert.equal(p.running, true); // recoveries kept resetting the failure counter — never gave up
});

test('F01: quit during in-flight request — no writes and no crash', async () => {
  const applied = [];
  const p = createDshPoller({
    url: 'x',
    fetchFn: async () => { await new Promise((r) => setTimeout(r, 10)); return okResponse('WORKING'); },
    clock: advancingClock(),
    applyState: (s) => applied.push(s),
    scheduleFn: () => 0,
    cancelFn: () => {},
  });
  p.start();
  const inflight = p.tick();
  p.stop('quit'); // gracefulQuit path
  await assert.doesNotReject(inflight);
  assert.equal(applied.length, 0);
});
