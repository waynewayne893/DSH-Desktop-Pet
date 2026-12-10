import test from 'node:test';
import assert from 'node:assert/strict';
import { createStateStore, STATES, PROTOCOL_VERSION } from '../../src/plugin/src/state.js';

test('initial snapshot is UNAVAILABLE', () => {
  const s = createStateStore();
  const snap = s.snapshot();
  assert.equal(snap.state, 'UNAVAILABLE');
  assert.equal(snap.source, 'UNAVAILABLE');
  assert.equal(snap.protocolVersion, PROTOCOL_VERSION);
});

test('all ten protocol states accepted', () => {
  const s = createStateStore();
  for (const state of STATES) {
    const snap = s.setState({ state, source: 'MOCK' });
    assert.equal(snap.state, state);
    assert.equal(snap.source, state === 'UNAVAILABLE' ? 'UNAVAILABLE' : 'MOCK');
  }
});

test('unknown state degrades to IDLE/UNAVAILABLE without throwing', () => {
  const s = createStateStore();
  const snap = s.setState({ state: 'NOT_A_REAL_STATE', source: 'WEIRD' });
  assert.equal(snap.state, 'IDLE');
  assert.equal(snap.source, 'UNAVAILABLE');
});

test('same-state update is deduplicated (updatedAt stable)', () => {
  let now = 1000;
  const s = createStateStore({ clock: () => now });
  const a = s.setState({ state: 'WORKING', source: 'MOCK' });
  now += 5000;
  const b = s.setState({ state: 'WORKING', source: 'MOCK' });
  assert.equal(a.updatedAt, b.updatedAt);
});

test('ttl expiry returns UNAVAILABLE', () => {
  let now = 1000;
  const s = createStateStore({ clock: () => now });
  s.setState({ state: 'WORKING', source: 'MOCK', ttlSec: 10 });
  now += 9000;
  assert.equal(s.snapshot().state, 'WORKING');
  now += 2000; // past ttl
  const snap = s.snapshot();
  assert.equal(snap.state, 'UNAVAILABLE');
  assert.equal(snap.source, 'UNAVAILABLE');
});

test('state change updates timestamp and resets ttl', () => {
  let now = 1000;
  const s = createStateStore({ clock: () => now });
  s.setState({ state: 'WORKING', source: 'MOCK', ttlSec: 5 });
  now += 10_000; // expired
  assert.equal(s.snapshot().state, 'UNAVAILABLE');
  s.setState({ state: 'IDLE', source: 'MOCK', ttlSec: 60 });
  assert.equal(s.snapshot().state, 'IDLE');
});

test('payload carries no free-form content fields beyond note', () => {
  const s = createStateStore();
  const snap = s.setState({ state: 'WORKING', source: 'MOCK', note: 'test only' });
  assert.deepEqual(Object.keys(snap).sort(), ['expiresAt', 'note', 'protocolVersion', 'source', 'state', 'updatedAt']);
});
