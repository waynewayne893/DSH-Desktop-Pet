import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseManagedArgs, writeOwnershipFile, watchParentStdin } from '../../src/pet-engine/managed.js';
import { readFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('independent mode: no flags -> managed=false, no stdin watch required', () => {
  const a = parseManagedArgs([]);
  assert.equal(a.managed, false);
  assert.equal(a.ownerId, null);
});

test('managed mode parses owner/token/ownership-dir', () => {
  const a = parseManagedArgs(['--managed', '--owner', 'plug-1', '--token', 'abc-123', '--ownership-dir', 'C:/tmp/x']);
  assert.equal(a.managed, true);
  assert.equal(a.ownerId, 'plug-1');
  assert.equal(a.token, 'abc-123');
  assert.equal(a.ownershipDir, 'C:/tmp/x');
});

test('managed mode without owner/token throws (fail fast)', () => {
  assert.throws(() => parseManagedArgs(['--managed']));
  assert.throws(() => parseManagedArgs(['--managed', '--owner', 'x']));
});

test('ownership file roundtrip (D1 verification contract)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dshpet-test-'));
  const file = writeOwnershipFile(dir, { ownerId: 'plug-1', token: 'tok-9' }, 4242);
  const data = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(data.ownerId, 'plug-1');
  assert.equal(data.token, 'tok-9');
  assert.equal(data.pid, 4242);
  assert.equal(data.mode, 'MANAGED');
});

test('stdin EOF triggers onEof once (parent-death self-exit path)', async () => {
  const listeners = new Map();
  const fakeStdin = {
    isTTY: false,
    on(ev, fn) { listeners.set(ev, fn); return this; },
    removeListener() {},
  };
  let calls = 0;
  const detach = watchParentStdin(fakeStdin, { onEof: () => { calls++; } });
  assert.equal(listeners.has('end'), true);
  listeners.get('end')();
  listeners.get('close')(); // second event must not double-fire
  assert.equal(calls, 1);
  detach();
});

test('independent mode (TTY console stdin) attaches nothing', () => {
  const fakeStdin = { isTTY: true, on: () => { throw new Error('should not attach'); } };
  const detach = watchParentStdin(fakeStdin, { onEof: () => {} });
  assert.equal(typeof detach, 'function');
  detach();
});
