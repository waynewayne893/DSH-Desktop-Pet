#!/usr/bin/env node
/**
 * 8-hour stability soak (GOAL-03 M5 T4) — runs the engine DETACHED from this
 * CLI session so it survives agent logout; `--check` judges a finished run
 * against thresholds fixed BEFORE the run (docs/goal03/GOAL_03_SOAK_REPORT.md):
 *
 *   PASS: duration >= 8h, zero uncaught-exception entries in the engine log,
 *         RSS growth (last-first) <= 100 MB, peak RSS <= 500 MB.
 *
 * Usage:
 *   node scripts/soak-test.mjs            # start detached 8h run
 *   node scripts/soak-test.mjs --check    # evaluate the recorded run
 *   node scripts/soak-test.mjs --hours 8 --out artifacts/goal03/soak8h
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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
const OUT = process.argv.includes('--check') ? null : (argVal('--out') ?? join(ROOT, 'artifacts', 'goal03', 'soak8h'));

const electronExe = join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');

// ---- check mode: judge a recorded run via judgeSoak (GOAL-03 FINAL-PATCH T1) ----
if (process.argv.includes('--check')) {
  // CLI arg parsing: support both --key=value and --key value forms
  function argVal(name) {
    const idx = process.argv.indexOf(name);
    if (idx >= 0) return process.argv[idx + 1];
    const eq = process.argv.find((a) => a.startsWith(name + '='));
    return eq ? eq.slice(name.length + 1) : undefined;
  }
  const dir = argVal('--out') ?? join(ROOT, 'artifacts', 'goal03', 'soak8h');
  const resultFile = join(dir, 'perf-result.json');
  if (!existsSync(resultFile)) {
    console.error('[soak-check] FAIL: no perf-result.json found in', dir);
    process.exit(1);
  }
  let data;
  try {
    data = JSON.parse(readFileSync(resultFile, 'utf8'));
  } catch (err) {
    console.error('[soak-check] FAIL: perf-result.json unreadable:', String(err?.message ?? err));
    process.exit(1);
  }

  // locate THIS instance's own engine log by its exact boot timestamp
  // (test seam: DSH_PET_LOG_DIR overrides the real log directory)
  const logDir = process.env.DSH_PET_LOG_DIR ?? join(process.env.APPDATA ?? '', 'dsh-desktop-pet', 'logs');
  let uncaughtExceptions = 0; // G03-PATCH: 0 unless uncaught-exception events are actually found
  let finalQuitReason = null;
  try {
    const { readdirSync } = await import('node:fs');
    const stamp = data.startedAt.slice(0, 19).replace(/:/g, '-'); // engine-2026-11-28T06-45-53-…
    const own = readdirSync(logDir)
      .filter((f) => f.startsWith('engine-') && f.includes(stamp.slice(0, 16)))
      .sort()
      .pop(); // the instance's log file (unique boot time)
    if (!own) {
      console.error('[soak-check] FAIL: engine log for', data.startedAt, 'not found in', logDir);
      process.exit(1);
    }
    const lines = readFileSync(join(logDir, own), 'utf8').split(String.fromCharCode(10)).filter(Boolean);
    for (const line of lines) {
      try {
        const ev = JSON.parse(line);
        if (ev.event === 'uncaught-exception') uncaughtExceptions += 1;
        if (ev.event === 'graceful-quit') finalQuitReason = ev.reason ?? null;
      } catch { /* ignore malformed lines */ }
    }
  } catch (err) {
    console.error('[soak-check] FAIL: log scan error:', String(err?.message ?? err));
    process.exit(1);
  }

  const { judgeSoak } = await import('../src/pet-engine/soakverdict.js');
  const verdict = judgeSoak(data, { uncaughtExceptions, finalQuitReason }, { hours: HOURS, rssGrowthMaxMB: 100, rssPeakMaxMB: 500 });
  console.log(JSON.stringify(verdict, null, 2));
  process.exit(verdict.verdict === 'PASS' ? 0 : (verdict.verdict === 'UNVERIFIED' ? 2 : 1));
}

