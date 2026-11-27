/**
 * DSH state client (GOAL-01 M3 T3) — polls the plugin's local state endpoint.
 *
 * Requirements: bounded rate, timeout, same-state dedup, hysteresis (state must
 * be confirmed N consecutive polls before switching), stale-snapshot discard,
 * error degradation (after K consecutive failures the client degrades — the
 * engine falls back to manual mode; never crashes, never retries hot).
 *
 * Pure logic with injected fetch/clock — unit-tested with node --test.
 */

export function createDshStateClient({
  url,
  fetchFn,
  clock = () => Date.now(),
  intervalMs = 5000,      // poll rate ceiling (GOAL: 限频)
  timeoutMs = 2000,       // per-request timeout
  confirmations = 2,      // hysteresis: N identical polls confirm a switch
  maxFailures = 3,        // consecutive failures before degraded
} = {}) {
  let lastSnapshot = null;      // last CONFIRMED snapshot (dedup reference)
  let pending = null;           // { state, count } hysteresis buffer
  let failures = 0;
  let degraded = false;
  let lastPollAt = -Infinity; // first poll always allowed

  async function pollOnce() {
    const now = clock();
    if (now - lastPollAt < intervalMs) return { polled: false }; // rate limit
    lastPollAt = now;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let body;
    try {
      const res = await fetchFn(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      body = await res.json();
    } catch (err) {
      failures += 1;
      if (failures >= maxFailures) degraded = true;
      return { polled: true, ok: false, error: String(err?.message ?? err) };
    } finally {
      clearTimeout(timer);
    }
    failures = 0;
    degraded = false;

    // stale-snapshot discard: snapshot without parseable protocol fields is ignored
    if (!body || typeof body !== 'object' || typeof body.state !== 'string' || typeof body.updatedAt !== 'string') {
      return { polled: true, ok: false, error: 'malformed snapshot' };
    }

    // same-state dedup: identical confirmed state+note -> no switch
    if (lastSnapshot && body.state === lastSnapshot.state && body.note === lastSnapshot.note) {
      lastSnapshot = body;
      pending = null;
      return { polled: true, ok: true, changed: false, snapshot: body };
    }

    // hysteresis: confirm N consecutive polls of the same state before switching
    if (!pending || pending.state !== body.state) {
      pending = { state: body.state, count: 1, snapshot: body };
    } else {
      pending.count += 1;
      pending.snapshot = body;
    }
    if (pending.count >= confirmations) {
      const prev = lastSnapshot?.state ?? null;
      lastSnapshot = pending.snapshot;
      pending = null;
      return { polled: true, ok: true, changed: true, from: prev, snapshot: lastSnapshot };
    }
    return { polled: true, ok: true, changed: false, confirming: pending.count };
  }

  return {
    pollOnce,
    get degraded() { return degraded; },
    get confirmed() { return lastSnapshot; },
    get failures() { return failures; },
    reset() { lastSnapshot = null; pending = null; failures = 0; degraded = false; lastPollAt = 0; },
  };
}

/**
 * DSH protocol state -> engine animation/form decision (GOAL-01 M3 T1/T2).
 * Ten protocol states map onto atlas rows and (for multi-form characters)
 * a work-form lock. States with no real host signal keep MANUAL control
 * (P0/P-B evidence: host emits idle/running/error/approval only).
 */
export const DSH_STATE_MAP = Object.freeze({
  IDLE: { anim: 'idle', working: false },
  THINKING: { anim: 'working', working: true },     // no direct host event (PARTIAL)
  WORKING: { anim: 'working', working: true },
  TOOL_CALLING: { anim: 'working', working: true }, // no direct host event (PARTIAL)
  WAITING_APPROVAL: { anim: 'waiting', working: true },
  SUCCESS: { anim: 'review', working: false },      // no direct host event (PARTIAL)
  ERROR: { anim: 'error', working: false },
  SLEEPING: { anim: 'idle', working: false },
  USER_INTERACTION: { anim: 'idle', working: false }, // interaction handled as transient on engine side
  UNAVAILABLE: { anim: 'idle', working: false },
});

export function mapDshState(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return { anim: 'idle', working: false, known: false };
  const entry = DSH_STATE_MAP[snapshot.state];
  if (!entry) return { anim: 'idle', working: false, known: false }; // unknown -> safe fallback
  return { ...entry, known: true };
}
