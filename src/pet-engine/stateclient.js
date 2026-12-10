/**
 * DSH state client (GOAL-01 M3 T3 + GOAL-02 F02/F03).
 *
 * F02 hardening:
 *  - full snapshot validation (protocolVersion / state / source / updatedAt / expiresAt);
 *  - expired, malformed, incompatible-version snapshots are DISCARDED;
 *  - malformed responses count toward the consecutive-failure counter (degrade);
 *  - same-state dedup no longer blocks TTL refresh (same state+note with a newer
 *    expiry updates the local view without emitting a switch);
 *  - MOCK never masquerades as REAL (source validated against the enum; the
 *    adapter is the only REAL producer, see plugin agent-events).
 *
 * Pure logic with injected fetch/clock — unit-tested with node --test.
 */

export const PROTOCOL_VERSION = 'dsh-desktop-pet-state/v1';
export const PROTOCOL_STATES = Object.freeze([
  'IDLE', 'THINKING', 'WORKING', 'TOOL_CALLING', 'WAITING_APPROVAL',
  'SUCCESS', 'ERROR', 'SLEEPING', 'USER_INTERACTION', 'UNAVAILABLE',
]);
export const PROTOCOL_SOURCES = Object.freeze(['MOCK', 'REAL', 'UNAVAILABLE']);

/** @returns {{ok:true, snapshot}|{ok:false, reason}} */
export function validateSnapshot(body, now = Date.now()) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, reason: 'not-an-object' };
  if (body.protocolVersion !== PROTOCOL_VERSION) return { ok: false, reason: 'protocol-version' };
  if (typeof body.state !== 'string' || !PROTOCOL_STATES.includes(body.state)) return { ok: false, reason: 'state-enum' };
  if (typeof body.source !== 'string' || !PROTOCOL_SOURCES.includes(body.source)) return { ok: false, reason: 'source-enum' };
  if (body.state === 'UNAVAILABLE' && body.source !== 'UNAVAILABLE') return { ok: false, reason: 'unavailable-source-mismatch' };
  if (typeof body.updatedAt !== 'string' || Number.isNaN(Date.parse(body.updatedAt))) return { ok: false, reason: 'updated-at' };
  if (body.expiresAt !== undefined && body.expiresAt !== null) {
    if (typeof body.expiresAt !== 'string' || Number.isNaN(Date.parse(body.expiresAt))) return { ok: false, reason: 'expires-at' };
    if (Date.parse(body.expiresAt) <= now) return { ok: false, reason: 'expired' };
  }
  if (body.note !== undefined && body.note !== null && typeof body.note !== 'string') return { ok: false, reason: 'note-type' };
  return { ok: true, snapshot: body };
}

export function createDshStateClient({
  url,
  fetchFn,
  clock = () => Date.now(),
  intervalMs = 5000,      // poll rate ceiling (GOAL: 限频)
  timeoutMs = 2000,       // per-request timeout
  confirmations = 2,      // hysteresis: N identical polls confirm a switch
  maxFailures = 3,        // consecutive failures (incl. malformed) before degraded
} = {}) {
  let lastSnapshot = null;      // last CONFIRMED snapshot (dedup reference)
  let pending = null;           // { state, count } hysteresis buffer
  let failures = 0;
  let degraded = false;
  let lastPollAt = -Infinity;   // first poll always allowed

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

    // F02: validation failure == communication failure for degrade purposes
    const verdict = validateSnapshot(body, clock());
    if (!verdict.ok) {
      failures += 1;
      if (failures >= maxFailures) degraded = true;
      return { polled: true, ok: false, error: `invalid-snapshot:${verdict.reason}` };
    }
    const snap = verdict.snapshot;
    failures = 0;
    degraded = false;

    // Same-state dedup — but TTL refresh must still land (F02): identical
    // state+note with a newer expiresAt updates the local view without a switch.
    if (
      lastSnapshot &&
      snap.state === lastSnapshot.state &&
      snap.note === lastSnapshot.note &&
      snap.expiresAt === lastSnapshot.expiresAt
    ) {
      lastSnapshot = snap;
      pending = null;
      return { polled: true, ok: true, changed: false, snapshot: snap };
    }
    if (
      lastSnapshot &&
      snap.state === lastSnapshot.state &&
      snap.note === lastSnapshot.note &&
      snap.expiresAt !== lastSnapshot.expiresAt
    ) {
      lastSnapshot = snap;
      pending = null;
      return { polled: true, ok: true, changed: false, ttlRefreshed: true, snapshot: snap };
    }

    // hysteresis: confirm N consecutive polls of the same state before switching
    if (!pending || pending.state !== snap.state) {
      pending = { state: snap.state, count: 1, snapshot: snap };
    } else {
      pending.count += 1;
      pending.snapshot = snap;
    }
    if (pending.count >= confirmations) {
      const prev = lastSnapshot?.state ?? null;
      lastSnapshot = pending.snapshot;
      pending = null;
      return { polled: true, ok: true, changed: true, from: prev, snapshot: lastSnapshot };
    }
    return { polled: true, ok: true, changed: false, confirming: pending.count, snapshot: pending.snapshot };
  }

  return {
    pollOnce,
    get degraded() { return degraded; },
    get confirmed() { return lastSnapshot; },
    get failures() { return failures; },
    reset() { lastSnapshot = null; pending = null; failures = 0; degraded = false; lastPollAt = -Infinity; },
  };
}

/**
 * DSH protocol state -> engine animation/form decision (GOAL-01 M3 T1/T2).
 * NOTE: GOAL-02 F01 supersedes the anim side with petcontroller.DSH_TRANSITIONS;
 * this map stays for the plugin-side contract tests and stateclient consumers.
 */
export const DSH_STATE_MAP = Object.freeze({
  IDLE: { anim: 'idle', working: false },
  THINKING: { anim: 'working', working: true },
  WORKING: { anim: 'working', working: true },
  TOOL_CALLING: { anim: 'working', working: true },
  WAITING_APPROVAL: { anim: 'waiting', working: true },
  SUCCESS: { anim: 'review', working: false },
  ERROR: { anim: 'error', working: false },
  SLEEPING: { anim: 'idle', working: false },
  USER_INTERACTION: { anim: 'idle', working: false },
  UNAVAILABLE: { anim: 'idle', working: false },
});

export function mapDshState(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return { anim: 'idle', working: false, known: false };
  const entry = DSH_STATE_MAP[snapshot.state];
  if (!entry) return { anim: 'idle', working: false, known: false };
  return { ...entry, known: true };
}
