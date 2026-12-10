#!/usr/bin/env node
/**
 * 8-hour stability soak runner + verdict CLI (GOAL-03 CLOSEOUT T1 / FINAL-HOTFIX T1).
 *
 * START mode (default): spawns the engine DETACHED with DSH_PET_PERF=1 and the
 * target duration; the engine samples itself (main.js perf hook) and writes
 * perf-result.json incrementally. This script exits after spawn — the run
 * survives agent sessions. Normal completion is marked by the engine's own
 * graceful-quit reason 'perf-duration-reached' (main.js perf hook).
 *
 * CHECK mode (--check): judges a recorded run via judgeSoak (soakverdict.js) —
 * NO Date.now() substitute for the end time: a run without finishedAt and the
 * normal-exit marker can never PASS. Log association uses this instance's exact
 * boot timestamp (second precision — two boots in the same minute must not
 * collide). Resource verdicts cover main + children (peak of per-sample sums).
 *
 * Usage:
 *   node scripts/soak-test.mjs [--hours=8] [--out=<dir>]
 *   node scripts/soak-test.mjs --check [--out=<dir>]
 * Test seam: DSH_PET_LOG_DIR overrides the engine-log directory for --check.
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function argVal(name) {
  const idx = process.argv.indexOf(name);
  if (idx >= 0 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  const eq = process.argv.find((a) => a.startsWith(name + '='));
  return eq ? eq.slice(name.length + 1) : undefined;
}

const HOURS = Number(argVal('--hours')) > 0 ? Number(argVal('--hours')) : 8;
const OUT = argVal('--out') ?? join(ROOT, 'artifacts', 'goal03', 'soak8h');
const electronExe = join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
const isCheck = process.argv.includes('--check');

if (isCheck) {
  const resultFile = join(OUT, 'perf-result.json');
  if (!existsSync(resultFile)) {
    console.error('[soak-check] FAIL: no perf-result.json found in', OUT);
    process.exit(1);
  }
  let data;
  try {
    data = JSON.parse(readFileSync(resultFile, 'utf8'));
  } catch (err) {
    console.error('[soak-check] FAIL: perf-result.json unreadable:', String(err?.message ?? err));
    process.exit(1);
  }

  // associate the run with THIS instance's own engine log: exact boot timestamp,
  // SECOND precision (FINAL-HOTFIX: minute-level matching collided on fast boots)
  const logDir = process.env.DSH_PET_LOG_DIR ?? join(process.env.APPDATA ?? '', 'dsh-desktop-pet', 'logs');
  let uncaughtExceptions = 0; // 0 unless uncaught-exception events are actually found
  let finalQuitReason = null;
  let ownLogFile = null;
  try {
    // FINAL-HOTFIX T1: semantic association — parse each engine log's engine-start
    // timestamp and take the one closest to perf.startedAt (within 60s). Filename
    // prefixes alone mismatch because perf.startedAt (hook ready) trails boot by <1s.
    const startedMs = Date.parse(data.startedAt);
    const all = readdirSync(logDir).filter((f) => f.startsWith('engine-') && f.endsWith('.jsonl'));
    let best = null;
    for (const f of all) {
      try {
        const first = JSON.parse(readFileSync(join(logDir, f), 'utf8').split(String.fromCharCode(10))[0]);
        if (first.event !== 'engine-start') continue;
        const d = Math.abs(Date.parse(first.ts) - startedMs);
        if (d <= 60000 && (best === null || d < best.diff)) best = { file: f, diff: d };
      } catch { /* unreadable candidate skipped */ }
    }
    ownLogFile = best?.file ?? null;
  } catch (err) {
    console.error('[soak-check] FAIL: engine log scan error:', String(err?.message ?? err));
    process.exit(1);
  }
  if (!ownLogFile) {
    console.error('[soak-check] FAIL: engine log for', data.startedAt, 'not found in', logDir);
    process.exit(1);
  }
  const lines = readFileSync(join(logDir, ownLogFile), 'utf8').split(String.fromCharCode(10)).filter(Boolean);
  for (const line of lines) {
    try {
      const ev = JSON.parse(line);
      if (ev.event === 'uncaught-exception') uncaughtExceptions += 1;
      if (ev.event === 'graceful-quit') finalQuitReason = ev.reason ?? null;
    } catch { /* ignore malformed lines */ }
  }

  const { judgeSoak } = await import('../src/pet-engine/soakverdict.js');
  const verdict = judgeSoak(data, { uncaughtExceptions, finalQuitReason }, {
    hours: HOURS, rssGrowthMaxMB: 100, rssPeakMaxMB: 500, childPeakMaxMB: 500, // P4_PERF_PLAN pre-fixed: full-tree peak during animation <=500MB
  });
  console.log(JSON.stringify(verdict, null, 2));
  process.exit(verdict.verdict === 'PASS' ? 0 : (verdict.verdict === 'UNVERIFIED' ? 2 : 1));
}

// ---- start mode: spawn the engine detached with the perf hook enabled ----
if (!existsSync(electronExe)) {
  console.error('[soak] electron.exe missing - run install first');
  process.exit(1);
}
const durationMs = Math.round(HOURS * 3600000);
const child = spawn(electronExe, [join(ROOT, 'src', 'pet-engine', 'main.js')], {
  cwd: ROOT,
  detached: true,
  stdio: 'ignore',
  env: {
    ...process.env,
    DSH_PET_PERF: '1',
    DSH_PET_PERF_MS: String(durationMs),
    DSH_PET_PERF_DIR: OUT,
  },
});
child.unref();
console.log(`[soak] engine launched detached (pid ${child.pid}), target ${HOURS}h`);
console.log(`[soak] live samples: ${join(OUT, 'perf-result.json')}`);
console.log(`[soak] completion marker: engine logs graceful-quit reason=perf-duration-reached`);
console.log(`[soak] judge with: node scripts/soak-test.mjs --check --out "${OUT}"`);
