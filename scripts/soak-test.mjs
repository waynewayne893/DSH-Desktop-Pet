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
const HOURS = Number(process.argv.find((a) => a === '--hours')?.split('=')[1] ?? 8);
const OUT = process.argv.includes('--check') ? null : (process.argv.find((a) => a.startsWith('--out='))?.split('=')[1] ?? join(ROOT, 'artifacts', 'goal03', 'soak8h'));

const electronExe = join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');

if (process.argv.includes('--check')) {
  const dir = process.argv.find((a) => a.startsWith('--out='))?.split('=')[1] ?? join(ROOT, 'artifacts', 'goal03', 'soak8h');
  const resultFile = join(dir, 'perf-result.json');
  if (!existsSync(resultFile)) {
    console.error('[soak-check] FAIL: no perf-result.json found in', dir);
    process.exit(1);
  }
  const data = JSON.parse(readFileSync(resultFile, 'utf8'));
  const startedAt = Date.parse(data.startedAt);
  const finishedAt = data.finishedAt ? Date.parse(data.finishedAt) : Date.now();
  const durationH = (finishedAt - startedAt) / 3600000;
  const rss = data.samples.map((s) => s.rssMB);
  const growth = rss.length ? +(rss[rss.length - 1] - rss[0]).toFixed(1) : null;
  const peak = rss.length ? Math.max(...rss) : null;
  const logDir = join(process.env.APPDATA ?? '', 'dsh-desktop-pet', 'logs');
  let uncaught = 'unknown';
  try {
    const { readdirSync } = await import('node:fs');
    // match THIS soak instance's own log file by its exact boot timestamp
    const stamp = data.startedAt.slice(0, 19).replace(/[:]/g, '-'); // engine-2026-11-28T06-14-03-…
    const soakLogs = readdirSync(logDir).filter((f) => f.startsWith('engine-') && stamp && data.startedAt && f.includes(stamp.slice(0, 16)));
    uncaught = soakLogs.length === 0 ? 'no-logs-found' : soakLogs.filter((f) => {
      try { return readFileSync(join(logDir, f), 'utf8').includes('uncaught-exception'); } catch { return false; }
    }).length;
  } catch { /* keep unknown */ }

  const verdicts = {
    duration8h: durationH >= 8,
    noCrash: uncaught === 0,
    rssGrowth: growth !== null && growth <= 100,
    rssPeak: peak !== null && peak <= 500,
  };
  const pass = Object.values(verdicts).every(Boolean);
  console.log(JSON.stringify({
    verdict: pass ? 'PASS' : (durationH >= 8 ? 'FAIL' : 'UNVERIFIED(incomplete)'),
    durationHours: +durationH.toFixed(3),
    samples: data.samplesSoFar,
    rssGrowthMB: growth,
    rssPeakMB: peak,
    uncaughtExceptions: uncaught,
    thresholds: { duration8h: true, noCrash: true, rssGrowthMaxMB: 100, rssPeakMaxMB: 500 },
    verdicts,
  }, null, 2));
  process.exit(pass ? 0 : 1);
}

// ---- start mode: detached engine, survives this CLI session ----
if (!existsSync(electronExe)) {
  console.error('[soak] electron.exe missing — run install first');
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
    DSH_PET_PERF_DIR: OUT ?? join(ROOT, 'artifacts', 'goal03', 'soak8h'),
  },
});
child.unref();
console.log(`[soak] engine launched detached (pid ${child.pid}), target ${HOURS}h`);
console.log(`[soak] live samples: ${OUT ?? 'artifacts/goal03/soak8h'}\\perf-result.json`);
console.log(`[soak] when finished (or any time), judge with: node scripts/soak-test.mjs --check`);
