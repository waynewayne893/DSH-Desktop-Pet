import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judgeSoak } from '../../src/pet-engine/soakverdict.js';

const H = 3600000;
// samples every 5s for N hours of tMs span
function run(hours, { started = '2026-11-28T06:14:03.645Z', finished = null, uncaught = 0, quitReason = null, gapAt = -1 } = {}) {
  const interval = 5000;
  const count = Math.ceil(hours * H / interval);
  const samples = [];
  for (let i = 0; i < count; i++) {
    samples.push({ tMs: i * interval + (i > gapAt && gapAt >= 0 ? 2 * H : 0), rssMB: 130 + i * 0.001, procs: [{ type: 'GPU', memMB: 50 }] });
  }
  const lastT = samples[samples.length - 1].tMs;
  const end = finished ?? new Date(Date.parse(started) + lastT).toISOString();
  return {
    data: { startedAt: started, finishedAt: end, durationTargetMs: hours * H, samples },
    scan: { uncaughtExceptions: uncaught, finalQuitReason: quitReason },
  };
}

test('T1: normal completion with all thresholds met -> PASS', () => {
  const { data, scan } = run(8, { finished: '2026-11-28T14:14:03.645Z', quitReason: 'perf-duration-reached' });
  const v = judgeSoak(data, scan);
  assert.equal(v.verdict, 'PASS', JSON.stringify(v.reason || v));
});

test('T1: missing finishedAt can never PASS (check time is not end time)', () => {
  const { data, scan } = run(8);
  data.finishedAt = null; // engine never wrote a completion marker
  const v = judgeSoak(data, scan);
  assert.equal(v.verdict, 'UNVERIFIED');
  assert.match(v.reason, /not-finished/);
});

test('T1: abnormal quit reason fails even with 8h of samples', () => {
  const { data, scan } = run(8, { finished: '2026-11-28T14:14:03.645Z', quitReason: 'tray-menu' });
  assert.equal(judgeSoak(data, scan).verdict, 'FAIL');
  assert.match(judgeSoak(data, scan).reason, /exitNormal/);
});

test('T1: uncaught exceptions fail the verdict', () => {
  const { data, scan } = run(8, { finished: '2026-11-28T14:14:03.645Z', quitReason: 'perf-duration-reached', uncaught: 2 });
  assert.equal(judgeSoak(data, scan).verdict, 'FAIL');
});

test('T1: short duration fails (<=8h required)', () => {
  const { data, scan } = run(7.9, { finished: '2026-11-28T14:08:03.645Z', quitReason: 'perf-duration-reached' });
  const v = judgeSoak(data, scan);
  assert.equal(v.verdict, 'FAIL');
  assert.match(v.reason, /durationOk/);
});

test('T1: continuity broken by a silent 2h gap -> FAIL (early-exit + delayed check scenario)', () => {
  const { data, scan } = run(8, { finished: '2026-11-28T14:14:03.645Z', quitReason: 'perf-duration-reached', gapAt: 100 });
  const v = judgeSoak(data, scan);
  assert.equal(v.verdict, 'FAIL');
  assert.match(v.reason, /continuityOk/);
});

test('T1: old-log contamination guarded by quit-reason requirement', () => {
  // a previous run's log (tray-menu quit) cannot satisfy the exit requirement
  const { data, scan } = run(8, { finished: '2026-11-28T14:14:03.645Z', quitReason: 'tray-menu' });
  assert.equal(judgeSoak(data, scan).verdict, 'FAIL');
});

test('T1: finishedAt before startedAt rejected', () => {
  const { data, scan } = run(8, { finished: '2026-11-27T06:14:03.645Z', quitReason: 'perf-duration-reached' });
  assert.equal(judgeSoak(data, scan).verdict, 'FAIL');
});

test('T1: child-process memory is accounted (childPeakMB from procs)', () => {
  const { data, scan } = run(8, { finished: '2026-11-28T14:14:03.645Z', quitReason: 'perf-duration-reached' });
  const v = judgeSoak(data, scan);
  assert.ok(v.childPeakMB >= 50, 'child memory summed');
});
