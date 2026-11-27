import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildManagedArgs, newOwnerSession, verifyOwnershipFile, writeOwnershipFile } from '../../src/plugin/src/lifecycle.js';

test('managed args follow D1 contract', () => {
  const session = { ownerId: 'plugin-instance-1', token: 'abcd-1234', startedAt: 't' };
  assert.deepEqual(buildManagedArgs(session), ['--managed', '--owner', 'plugin-instance-1', '--token', 'abcd-1234']);
});

test('ownership file roundtrip verifies', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pet-owner-'));
  try {
    const session = newOwnerSession('instance-a');
    const file = writeOwnershipFile(dir, session, 4242);
    const verdict = verifyOwnershipFile(file, session);
    assert.equal(verdict.ok, true);
    assert.equal(verdict.pid, 4242);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ownership verification rejects mismatched token/owner and bad pid', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pet-owner-'));
  try {
    const session = newOwnerSession('instance-a');
    const file = writeOwnershipFile(dir, session, 4242);
    assert.equal(verifyOwnershipFile(file, { ...session, token: 'nope' }).reason, 'token-mismatch');
    assert.equal(verifyOwnershipFile(file, { ...session, ownerId: 'other' }).reason, 'owner-mismatch');
    assert.equal(verifyOwnershipFile(join(dir, 'missing.json'), session).reason, 'unreadable');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('newOwnerSession requires non-empty ownerId and yields uuid token', () => {
  assert.throws(() => newOwnerSession(''), /ownerId required/);
  const s = newOwnerSession('x');
  assert.match(s.token, /^[0-9a-f-]{36}$/);
});
