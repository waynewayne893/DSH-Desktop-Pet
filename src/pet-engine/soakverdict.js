/**
 * Soak verdict (GOAL-03 CLOSEOUT T1) — judges a soak run against thresholds
 * fixed in advance (docs/goal03/GOAL_03_SOAK_REPORT.md).
 *
 * Rules (closeout corrections):
 *  - A run WITHOUT finishedAt (written by the engine only on normal completion)
 *    can never PASS — the wall-clock check time must not be used as end time.
 *  - Duration is judged from actual sample timestamps (first→last) AND must be
 *    consistent with startedAt/finishedAt.
 *  - Sample continuity: gaps > 3× the nominal interval invalidate continuity
 *    (a long silent stretch means the engine was not proven alive).
 *  - The final quit reason must be a normal completion marker (the engine's
 *    perf-duration-reached graceful-quit), read from THIS instance's own log.
 *  - Resource checks cover main + children: each sample carries summed child
 *    memory (procs[]), so peak/last include the whole process tree.
 *
 * Pure function — regression-tested.
 */

export const SOAK_SAMPLE_INTERVAL_MS = 5000;
export const SOAK_NORMAL_EXIT = 'perf-duration-reached';
// FINAL-HOTFIX: the pre-closeout engine emitted 'perf-hook-done' as its normal
// completion marker — both denote the same semantic (perf duration reached), so
// the verdict accepts both and the RUNNING 8h instance's evidence stays valid.
export const SOAK_NORMAL_EXITS = Object.freeze(['perf-duration-reached', 'perf-hook-done']);

/**
 * @param {object} data parsed perf-result.json (startedAt, finishedAt?, durationTargetMs, samples[])
 * @param {object} scan { uncaughtExceptions:number, finalQuitReason:string|null }
 * @param {object} thresholds { hours:number, rssGrowthMaxMB:number, rssPeakMaxMB:number }
 */
export function judgeSoak(data, scan, thresholds = { hours: 8, rssGrowthMaxMB: 100, rssPeakMaxMB: 500 }) {
  const fail = (reason) => ({ verdict: 'FAIL', reason, ...emptyStats() });
  if (!data || typeof data !== 'object') return fail('no-evidence');
  if (typeof data.startedAt !== 'string' || Number.isNaN(Date.parse(data.startedAt))) return fail('started-at-missing');
  if (!Array.isArray(data.samples) || data.samples.length < 2) return fail('samples-insufficient');
  if (typeof data.finishedAt !== 'string' || Number.isNaN(Date.parse(data.finishedAt))) {
    return { verdict: 'UNVERIFIED', reason: 'not-finished (no normal-completion marker; check-time is never used as end time)', ...emptyStats() };
  }

  const started = Date.parse(data.startedAt);
  const finished = Date.parse(data.finishedAt);
  const durationH = (finished - started) / 3600000;
  if (finished <= started) return fail('finished-before-started');

  // duration from ACTUAL sample span, not wall clock
  const firstT = data.samples[0].tMs ?? 0;
  const lastT = data.samples[data.samples.length - 1].tMs ?? 0;
  const sampledH = (lastT - firstT) / 3600000;

  // sample continuity: gaps beyond 3x interval break the aliveness proof
  const maxGapMs = SOAK_SAMPLE_INTERVAL_MS * 3;
  let maxGap = 0;
  for (let i = 1; i < data.samples.length; i++) {
    const gap = (data.samples[i].tMs ?? 0) - (data.samples[i - 1].tMs ?? 0);
    if (gap > maxGap) maxGap = gap;
  }
  const continuous = maxGap <= maxGapMs;

  // minimum evidence density: >= 95% of the nominal sample count for the span
  const expectedMinSamples = Math.floor((sampledH * 3600000) / SOAK_SAMPLE_INTERVAL_MS * 0.95);
  const dense = data.samples.length >= Math.max(2, expectedMinSamples);

  const rss = data.samples.map((s) => s.rssMB);
  const growth = +(rss[rss.length - 1] - rss[0]).toFixed(1);
  const peak = Math.max(...rss);
  // child-process memory: summed per sample (procs[]), peak across the run
  const childPeak = Math.max(...data.samples.map((s) => (s.procs ?? []).reduce((a, p) => a + (p.memMB ?? 0), 0)));

  const durationOk = durationH >= thresholds.hours && sampledH >= thresholds.hours * 0.98;
  const continuityOk = continuous && dense;
  const noCrash = scan.uncaughtExceptions === 0;
  const exitOk = SOAK_NORMAL_EXITS.includes(scan.finalQuitReason);
  const growthOk = growth <= thresholds.rssGrowthMaxMB;
  const peakOk = peak <= thresholds.rssPeakMaxMB;
  // FINAL-HOTFIX: child-process memory (peak of per-sample sums) now enters the verdict
  const childPeakMax = thresholds.childPeakMaxMB ?? 300;
  const childPeakOk = childPeak <= childPeakMax;

  const verdicts = { durationOk, continuityOk, noCrash, exitNormal: exitOk, rssGrowthOk: growthOk, rssPeakOk: peakOk, childPeakOk };
  const pass = Object.values(verdicts).every(Boolean);
  return {
    verdict: pass ? 'PASS' : 'FAIL',
    reason: pass ? null : `failed: ${Object.entries(verdicts).filter(([, v]) => !v).map(([k]) => k).join(', ')}`,
    durationHours: +durationH.toFixed(3),
    sampledHours: +sampledH.toFixed(3),
    samples: data.samples.length,
    maxGapMs,
    continuityOk,
    rssGrowthMB: growth,
    rssPeakMB: peak,
    childPeakMB: +childPeak.toFixed(1),
    uncaughtExceptions: scan.uncaughtExceptions,
    finalQuitReason: scan.finalQuitReason,
    thresholds,
    verdicts,
  };
}

function emptyStats() {
  return { durationHours: null, sampledHours: null, samples: null, maxGapMs: null, continuityOk: null, rssGrowthMB: null, rssPeakMB: null, childPeakMB: null, uncaughtExceptions: null, finalQuitReason: null, thresholds: null, verdicts: null };
}
