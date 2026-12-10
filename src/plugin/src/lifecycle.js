import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { failIf } from './errors.js';

/**
 * Managed-mode lifecycle helpers (GOAL_01_DECISION_LOG D1).
 *
 * Contract (D1): the plugin spawns the pet engine with stdio pipe + args
 * `--managed --owner <ownerId> --token <uuid>`; the engine writes back an
 * ownership file; the plugin disposes ONLY its own ChildProcess handle. No
 * system-wide process scanning, no kill-by-name — a user-launched independent
 * pet is never touched.
 */

export function newOwnerSession(ownerId) {
  failIf(typeof ownerId !== 'string' || ownerId.length === 0, 'INVALID_OWNER', 'ownerId required');
  return { ownerId, token: randomUUID(), startedAt: new Date().toISOString() };
}

export function buildManagedArgs(session) {
  return ['--managed', '--owner', session.ownerId, '--token', session.token];
}

export function writeOwnershipFile(dir, session, pid) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `owned-${session.token}.json`);
  const payload = {
    ownerId: session.ownerId,
    token: session.token,
    pid,
    startedAt: session.startedAt,
    mode: 'MANAGED',
  };
  writeFileSync(file, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return file;
}

export function verifyOwnershipFile(file, session) {
  let data;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
  if (data.token !== session.token) return { ok: false, reason: 'token-mismatch' };
  if (data.ownerId !== session.ownerId) return { ok: false, reason: 'owner-mismatch' };
  if (!Number.isInteger(data.pid) || data.pid <= 0) return { ok: false, reason: 'pid-invalid' };
  return { ok: true, pid: data.pid };
}
