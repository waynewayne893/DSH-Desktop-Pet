/**
 * Agent state store — dsh-desktop-pet state protocol v1.
 *
 * States (GOAL-01 M3 T1): IDLE THINKING WORKING TOOL_CALLING WAITING_APPROVAL
 * SUCCESS ERROR SLEEPING USER_INTERACTION UNAVAILABLE.
 *
 * Every snapshot carries: state, source (MOCK|REAL|UNAVAILABLE), updatedAt,
 * expiresAt, protocolVersion. Unknown states degrade to IDLE/UNAVAILABLE — never crash.
 * Snapshots never contain session text, user input, or file contents (by construction:
 * the only payload fields are enumerated below).
 */

export const STATES = Object.freeze([
  'IDLE',
  'THINKING',
  'WORKING',
  'TOOL_CALLING',
  'WAITING_APPROVAL',
  'SUCCESS',
  'ERROR',
  'SLEEPING',
  'USER_INTERACTION',
  'UNAVAILABLE',
]);

export const SOURCES = Object.freeze(['MOCK', 'REAL', 'UNAVAILABLE']);

export const PROTOCOL_VERSION = 'dsh-desktop-pet-state/v1';

export function createStateStore({ clock = () => Date.now() } = {}) {
  let current = null; // internal record; _expiresAtMs kept as epoch millis

  function snapshot() {
    if (!current) {
      return base('UNAVAILABLE', 'UNAVAILABLE', 'no state observed yet');
    }
    if (current._expiresAtMs !== null && clock() > current._expiresAtMs) {
      return base('UNAVAILABLE', 'UNAVAILABLE', `state expired at ${current._expiresAtMs}`);
    }
    const out = { ...current };
    delete out._expiresAtMs;
    return out;
  }

  function base(state, source, note) {
    return {
      protocolVersion: PROTOCOL_VERSION,
      state,
      source,
      updatedAt: new Date(clock()).toISOString(),
      expiresAt: null,
      note: note ?? null,
      _expiresAtMs: null,
    };
  }

  return {
    /**
     * @param {{state:string, source?:string, ttlSec?:number|null, note?:string|null}} update
     * Unknown state -> degrade to IDLE with source UNAVAILABLE (never throws).
     * F02: a same-state update carrying a TTL REFRESHES the expiry (updatedAt
     * stays stable for downstream hysteresis) — a long-lived WORKING task must
     * not silently fall back to UNAVAILABLE just because its first TTL elapsed.
     */
    setState(update) {
      const input = update && typeof update === 'object' ? update : {};
      let state = typeof input.state === 'string' ? input.state.toUpperCase() : 'UNAVAILABLE';
      if (!STATES.includes(state)) state = 'IDLE';
      let source = typeof input.source === 'string' ? input.source.toUpperCase() : 'UNAVAILABLE';
      if (!SOURCES.includes(source)) source = 'UNAVAILABLE';
      if (state === 'UNAVAILABLE') source = 'UNAVAILABLE';
      const ttlSec = Number.isFinite(input.ttlSec) && input.ttlSec > 0 ? input.ttlSec : null;
      const expiresAtMs = ttlSec === null ? null : clock() + ttlSec * 1000;

      // Same-state dedup: keep original updatedAt; refresh TTL when re-asserted.
      if (
        current &&
        current.state === state &&
        current.source === source &&
        current.note === (input.note ?? null)
      ) {
        if (current._expiresAtMs !== expiresAtMs) {
          current._expiresAtMs = expiresAtMs;
          current.expiresAt = expiresAtMs === null ? null : new Date(expiresAtMs).toISOString();
        }
        return snapshot();
      }
      current = {
        ...base(state, source, input.note ?? null),
        expiresAt: expiresAtMs === null ? null : new Date(expiresAtMs).toISOString(),
        _expiresAtMs: expiresAtMs,
      };
      return snapshot();
    },

    snapshot,

    reset() {
      current = null;
    },
  };
}
