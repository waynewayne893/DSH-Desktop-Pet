/**
 * DSH linkage poller (GOAL-03 M1, G02-F01 + G02-F02).
 *
 * Fixes the GOAL-02 async races:
 *  - G02-F01: every in-flight request is bound to a generation. stop()/restart
 *    bumps the generation, so a late response can never write state, never
 *    reschedule, and never touch a client that has been replaced. There is at
 *    most one live polling chain; stop() also cancels the pending timer, and
 *    quit paths simply call stop() (no orphaned scheduling).
 *  - G02-F02: communication recovery is detected on ANY successful response —
 *    identical state no longer blocks the degraded-flag cleanup. Degradation
 *    keeps user intent untouched; after `safeStateAfterMs` in degradation the
 *    pet falls back to a safe independent animation (no stale WORKING forever);
 *    after `maxReconnectFailures` consecutive failed polls the linkage gives up
 *    (onGiveUp → engine switches to manual, user can re-enable). Malformed
 *    responses count as failures inside the client (F02), so they cannot extend
 *    a dead linkage indefinitely.
 *
 * Pure module: fetch/clock/schedule are injectable — race and reconnect
 * scenarios are unit-tested without real timers.
 */
import { createDshStateClient } from './stateclient.js';

export function createDshPoller({
  url,
  fetchFn,
  clock = () => Date.now(),
  intervalMs = 5000,
  reconnectMs = 30000,
  timeoutMs = 2000,
  maxReconnectFailures = 12,      // ~6 min at reconnectMs — then give up (F02)
  safeStateAfterMs = 300000,      // 5 min degraded -> safe independent animation
  applyState = () => {},          // (snapshot) -> engine applies to controller
  applySafeState = () => {},      // () -> engine reverts to a safe idle animation
  onDegrade = () => {},           // first transition into degradation
  onReconnect = () => {},         // first successful poll after degradation
  onGiveUp = () => {},            // consecutive-failure cap reached
  scheduleFn = (fn, ms) => setTimeout(fn, ms),
  cancelFn = (t) => clearTimeout(t),
  clientFactory = createDshStateClient,
  log = () => {},
} = {}) {
  let generation = 0;
  let stopped = true;
  let timer = null;
  let client = null;
  let degraded = false;
  let degradedSince = 0;
  let consecutiveFailures = 0;
  let lastPollAt = -Infinity;
  let safeStateApplied = false;

  function resetClient() {
    client = clientFactory({
      url,
      fetchFn,
      clock,
      intervalMs,
      timeoutMs,
    });
    lastPollAt = -Infinity;
  }

  function stopInternal(reason) {
    if (!stopped) generation += 1; // invalidate any in-flight request (F01)
    stopped = true;
    cancelFn(timer);
    timer = null;
    client = null;
    degraded = false;
    consecutiveFailures = 0;
    log.write?.('dsh-polling-off', { reason });
  }

  function pump(delay) {
    if (stopped) return;
    cancelFn(timer);
    timer = scheduleFn(() => { tick(); }, delay);
  }

  async function tick() {
    if (stopped || !client) return;
    const now = clock();
    if (now - lastPollAt < intervalMs) return; // rate limit (client tracks too)
    const gen = generation;              // F01: bind this request to the current chain
    const boundClient = client;          // F01: never touch a replaced client
    let result = null;
    try {
      lastPollAt = now;
      result = await boundClient.pollOnce();
    } catch {
      result = { ok: false };
    }
    if (stopped || gen !== generation || client !== boundClient) return; // stale — no write, no reschedule

    if (result.ok) {
      consecutiveFailures = 0;
      if (degraded) {
        degraded = false;
        safeStateApplied = false;
        log.write?.('dsh-reconnected', { url, changed: result.changed === true }); // F02: recovery ≠ state change
        // closeout T2: after recovery, re-sync the ACTUAL current state even if
        // unchanged — a safe-state fallback may have reverted the animation while
        // the host (still) reports WORKING.
        if (result.snapshot) applyState(result.snapshot);
        onReconnect(result);
      } else if (result.changed && result.snapshot) {
        applyState(result.snapshot);
      }
    } else {
      consecutiveFailures += 1;
      if (!degraded && boundClient.degraded) {
        degraded = true;
        degradedSince = clock();
        safeStateApplied = false;
        log.write?.('dsh-degraded', { failures: consecutiveFailures, mode: 'independent-keep-running' });
        onDegrade();
      }
      if (degraded && !safeStateApplied && safeStateAfterMs > 0 && clock() - degradedSince >= safeStateAfterMs) {
        safeStateApplied = true;
        applySafeState(); // F02: no stale WORKING forever — safe independent animation
        log.write?.('dsh-safe-state', { degradedForMs: clock() - degradedSince });
      }
      if (degraded && consecutiveFailures >= maxReconnectFailures) {
        log.write?.('dsh-give-up', { consecutiveFailures });
        onGiveUp();
        stopInternal('give-up');
        return; // no further scheduling (F02: no endless dead linkage)
      }
    }
    pump(degraded ? reconnectMs : intervalMs);
  }

  return {
    /** Start a fresh polling chain (new generation + new client). */
    start() {
      if (!stopped) return;
      stopped = false;
      generation += 1;
      degraded = false;
      consecutiveFailures = 0;
      safeStateApplied = false;
      resetClient();
      log.write?.('dsh-polling-on', { url, generation, intervalMs, reconnectMs });
      pump(intervalMs);
    },
    /** Stop the chain: pending timer cancelled; in-flight results discarded by generation. */
    stop(reason = 'user') {
      stopInternal(reason);
    },
    get running() { return !stopped; },
    get degraded() { return degraded; },
    get generation() { return generation; },
    /** Test/diagnostic entry: run exactly one poll attempt against the current chain. */
    tick,
  };
}
