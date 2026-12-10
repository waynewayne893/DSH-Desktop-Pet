/**
 * Managed Mode (GOAL_01_DECISION_LOG D1 contract, engine side).
 *
 * Contract: the DSH plugin spawns the engine with
 *   --managed --owner <ownerId> --token <uuid> [--ownership-dir <dir>]
 * with stdio pipe. The engine:
 *  1. writes {ownerId, token, pid, startedAt, mode} to the ownership dir,
 *  2. watches stdin — EOF (parent exit/crash/kill) -> graceful self-exit within 3 s,
 *  3. in Independent Mode (no --managed) NEVER self-exits and touches nothing.
 *
 * No system process scanning, no kill-by-name — a user-launched pet is never touched.
 * Pure logic + injectable I/O — unit-tested with node --test.
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function parseManagedArgs(argv = []) {
  const out = { managed: false, ownerId: null, token: null, ownershipDir: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--managed') out.managed = true;
    else if (argv[i] === '--owner') out.ownerId = argv[++i] ?? null;
    else if (argv[i] === '--token') out.token = argv[++i] ?? null;
    else if (argv[i] === '--ownership-dir') out.ownershipDir = argv[++i] ?? null;
  }
  if (out.managed && (!out.ownerId || !out.token)) {
    throw new Error('managed mode requires --owner and --token');
  }
  return out;
}

export function writeOwnershipFile(dir, { ownerId, token }, pid, now = new Date().toISOString(), io = { writeFileSync, mkdirSync }) {
  if (!dir) return null;
  io.mkdirSync(dir, { recursive: true });
  const file = join(dir, `owned-${token}.json`);
  io.writeFileSync(file, JSON.stringify({ ownerId, token, pid, startedAt: now, mode: 'MANAGED' }, null, 2) + '\n', 'utf8');
  return file;
}

/**
 * Attach stdin watcher. Returns detach().
 * `onEof` fires once when stdin closes (parent gone). No timers spun in
 * Independent Mode (stdin is a console there — we simply never attach).
 */
export function watchParentStdin(stdin, { onEof } = {}) {
  if (!stdin || typeof stdin.on !== 'function' || stdin.isTTY === true) {
    return () => {}; // Independent Mode: console stdin, never attach, never self-exit
  }
  let fired = false;
  const handler = () => {
    if (fired) return;
    fired = true;
    cleanup();
    if (typeof onEof === 'function') onEof();
  };
  const cleanup = () => {
    try { stdin.removeListener('end', handler); } catch {}
    try { stdin.removeListener('close', handler); } catch {}
    try { stdin.removeListener('error', handler); } catch {}
  };
  stdin.on('end', handler);
  stdin.on('close', handler);
  stdin.on('error', handler);
  try { stdin.resume(); } catch {} // paused-mode pipes never emit 'end' — force flowing mode
  return cleanup;
}
