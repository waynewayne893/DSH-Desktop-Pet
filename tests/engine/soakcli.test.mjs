// GOAL-03 FINAL-PATCH T1 — CLI end-to-end tests for the soak verdict tool.
// Spawns the real CLI (`node scripts/soak-test.mjs --check`) against fixture
// runs and asserts the verdict + exit codes, including log-association
// (old-log contamination must not leak into this instance's verdict).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLI = join(ROOT, 'scripts', 'soak-test.mjs');
const SAMPLE_INTERVAL = 5000;

function makeRun({ hours = 8, finishedAt = '2026-11-28T14:45:53.745Z', startedAt = '2026-11-28T06:45:53.745Z' } = {}) {
  const count = Math.ceil((hours * 3600000) / SAMPLE_INTERVAL);
  const samples = [];
  for (let i = 0; i < count; i++) {
    samples.push({
      tMs: i * SAMPLE_INTERVAL,
      rssMB: +(130 + (i % 10) * 0.1).toFixed(1),
      heapUsedMB: 4,
      procs: [{ type: 'GPU', memMB: 50 }, { type: 'Utility', memMB: 45 }],
    });
  }
  return { startedAt, finishedAt, durationTargetMs: hours * 3600000, samplesSoFar: samples.length, samples };
}

function makeLog(dir, startedAt, { quitReason = 'perf-duration-reached', finishedAt = null, uncaught = 0 } = {}) {
  const stamp = startedAt.slice(0, 19).replace(/:/g, '-');
  const file = join(dir, `engine-${stamp}-test.jsonl`);
  const lines = [`{"ts":"${startedAt}","event":"engine-start","mode":"INDEPENDENT"}`];
  for (let i = 0; i < uncaught; i++) lines.push(`{"ts":"${startedAt}","event":"uncaught-exception","error":"synthetic-${i}"}`);
  lines.push(`{"ts":"${quitReason === "perf-duration-reached" ? finishedAt : startedAt}","event":"graceful-quit","reason":"${quitReason}"}`);
  writeFileSync(file, lines.join('\n') + '\n', 'utf8');
  return file;
}

function runCheck(dir, logDir) {
  const res = spawnSync('node', [CLI, '--check', '--out', dir], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, DSH_PET_LOG_DIR: logDir },
    timeout: 30000,
  });
  let verdict = null;
  try { verdict = JSON.parse(res.stdout); } catch { /* stderr path */ }
  return { res, verdict };
}

test('T1 CLI e2e: normal 8h completion -> verdict PASS, exit 0', () => {
  const dir = mkdtempSync(join(tmpdir(), 'soakcli-pass-'));
  const logs = mkdtempSync(join(tmpdir(), 'soakcli-logs-'));
  try {
    writeFileSync(join(dir, 'perf-result.json'), JSON.stringify(makeRun({ hours: 8 })), 'utf8');
    makeLog(logs, '2026-11-28T06:45:53.745Z', { quitReason: 'perf-duration-reached', finishedAt: '2026-11-28T14:45:53.745Z', uncaught: 0 });
    const { res, verdict } = runCheck(dir, logs);
    assert.equal(res.status, 0, res.stderr || res.stdout);
    assert.equal(verdict.verdict, 'PASS');
    assert.equal(verdict.uncaughtExceptions, 0);
    assert.equal(verdict.finalQuitReason, 'perf-duration-reached');
    assert.ok(verdict.childPeakMB >= 95, 'child processes accounted: ' + verdict.childPeakMB);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(logs, { recursive: true, force: true });
  }
});

test('T1 CLI e2e: early exit (no finishedAt, tray-menu quit) -> UNVERIFIED, exit 2, no Date.now() substitute', () => {
  const dir = mkdtempSync(join(tmpdir(), 'soakcli-early-'));
  const logs = mkdtempSync(join(tmpdir(), 'soakcli-logs-'));
  try {
    const run = makeRun({ hours: 0.01, finishedAt: null });
    writeFileSync(join(dir, 'perf-result.json'), JSON.stringify(run), 'utf8');
    makeLog(logs, run.startedAt, { quitReason: 'tray-menu', finishedAt: null, uncaught: 0 });
    const { res, verdict } = runCheck(dir, logs);
    assert.equal(res.status, 2);
    assert.equal(verdict.verdict, 'UNVERIFIED');
    assert.match(verdict.reason, /not-finished/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(logs, { recursive: true, force: true });
  }
});

test('T1 CLI e2e: old/other logs with uncaught exceptions do NOT contaminate this instance', () => {
  const dir = mkdtempSync(join(tmpdir(), 'soakcli-mix-'));
  const logs = mkdtempSync(join(tmpdir(), 'soakcli-logs-'));
  try {
    writeFileSync(join(dir, 'perf-result.json'), JSON.stringify(makeRun({ hours: 8 })), 'utf8');
    // a different run's log, full of crashes — must not affect our verdict
    makeLog(logs, '2026-11-27T10:00:00.000Z', { quitReason: 'tray-menu', uncaught: 5 });
    makeLog(logs, '2026-11-28T06:45:53.745Z', { quitReason: 'perf-duration-reached', finishedAt: '2026-11-28T14:45:53.745Z', uncaught: 0 });
    const { res, verdict } = runCheck(dir, logs);
    assert.equal(res.status, 0, res.stdout);
    assert.equal(verdict.uncaughtExceptions, 0, 'old-log crashes must not leak into this instance');
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(logs, { recursive: true, force: true });
  }
});

test('T1 CLI e2e: abnormal quit reason (tray-menu) fails an otherwise-complete 8h run', () => {
  const dir = mkdtempSync(join(tmpdir(), 'soakcli-abort-'));
  const logs = mkdtempSync(join(tmpdir(), 'soakcli-logs-'));
  try {
    writeFileSync(join(dir, 'perf-result.json'), JSON.stringify(makeRun({ hours: 8 })), 'utf8');
    makeLog(logs, '2026-11-28T06:45:53.745Z', { quitReason: 'tray-menu', finishedAt: '2026-11-28T14:45:53.745Z', uncaught: 0 });
    const { res, verdict } = runCheck(dir, logs);
    assert.equal(res.status, 1);
    assert.equal(verdict.verdict, 'FAIL');
    assert.match(verdict.reason, /exitNormal/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(logs, { recursive: true, force: true });
  }
});
