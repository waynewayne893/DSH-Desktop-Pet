/**
 * Animation state machine — dsh-desktop-pet character pack protocol.
 *
 * Semantics (P0-verified Asuka v2 protocol + manifest v1 states mapping):
 * - Base state: a looping row (idle/working/waiting/moving...). Unknown state -> fallback.
 * - Transient once-animations (waving/jumping/error/review): play framesPerRow[row]
 *   × repeat times, then fall back to the base state. "Play 3 times then idle".
 * - Gaze: rows [9,10] × 8 cols = 16 directions @ 22.5°/sector. Pointer angle picks
 *   the nearest sector. Exact visual direction ordering is calibrated at GUI
 *   acceptance (UNVERIFIED until then) and configurable via manifest.
 * - Priority: transient > gaze(idle base only) > base loop. Pause freezes frame.
 *
 * Pure module — no Electron dependencies; unit-tested with node --test.
 */

const KNOWN_STATE_KEYS = Object.freeze([
  'fallback', 'idle', 'working', 'error', 'waiting', 'review', 'moving', 'movingLeft', 'waving', 'jumping', 'gaze',
]);

export const TRANSIENT_STATES = Object.freeze(['waving', 'jumping', 'error', 'review']);

export function createAnimMachine({ states, layout, clock = () => Date.now() } = {}) {
  if (!states || typeof states !== 'object') throw new Error('states mapping required');
  if (!layout || typeof layout.isValidFrame !== 'function') throw new Error('atlas layout required');

  // Normalize per-state definitions (frames come from layout.framesPerRow, never past them).
  const defs = {};
  for (const key of Object.keys(states)) {
    if (!KNOWN_STATE_KEYS.includes(key)) continue; // unknown manifest keys ignored (forward compat)
    const s = states[key];
    if (key === 'gaze') {
      defs.gaze = {
        rows: Array.isArray(s.rows) && s.rows.length === 2 ? s.rows : [9, 10],
        driver: s.driver === 'pointer' ? 'pointer' : null,
        sectorDegrees: Number.isFinite(s.sectorDegrees) && s.sectorDegrees > 0 ? s.sectorDegrees : 22.5,
        convention: s.convention === 'compass-cw' ? 'compass-cw' : 'math-ccw',
      };
      continue;
    }
    if (typeof s.row !== 'number' || !Number.isInteger(s.row) || s.row < 0) continue;
    const rowFrames = layout.rowFrameCount(s.row);
    if (rowFrames === 0) continue; // row outside atlas -> def unusable, fallback catches it
    defs[key] = {
      row: s.row,
      frames: rowFrames,
      loop: s.loop !== false,
      repeat: !s.loop && Number.isInteger(s.repeat) && s.repeat > 0 ? s.repeat : 1,
      flipForLeft: s.flipForLeft === true,
    };
  }
  if (!defs.fallback) throw new Error('states.fallback (row mapping) is required');

  let baseState = Object.keys(defs).includes('idle') ? 'idle' : 'fallback';
  let transient = null; // {key, frame, playCount, totalPlays}
  let baseFrame = 0;
  let gazeAngle = null; // degrees, 0 = right? Convention: 0°=east, CCW positive (math) — GUI calibrated
  let paused = false;
  let moveDirection = null; // FINAL-HOTFIX T2: explicit input 'left'|'right'|null (no auto-walk)
  let lastTick = clock();

  function advance(dtMs) {
    const fps = 10; // protocol default; manifest may add per-state fps later (forward compat)
    const framesToAdvance = Math.floor((dtMs / 1000) * fps);
    return framesToAdvance;
  }

  function defFor(name) {
    return defs[name] ?? defs.fallback;
  }

  return {
    get states() { return { ...defs }; },
    get currentBase() { return baseState; },
    get isTransient() { return transient !== null; },
    get paused() { return paused; },

    setBase(name) {
      if (typeof name !== 'string') return;
      const next = defs[name] && !TRANSIENT_STATES.includes(name) ? name : null;
      // unknown / transient names -> keep current (defensive; fallback applied at render)
      if (next) {
        if (next !== baseState) { baseState = next; baseFrame = 0; }
      }
    },

    /** Trigger a transient once-animation; ignored while the same/another is playing (no queue). */
    playOnce(name) {
      const d = defs[name];
      if (!d || d.loop) return false; // only non-loop states are transient-triggerable
      if (transient && transient.key === name) return true;
      transient = { key: name, frame: 0, playCount: 1, totalPlays: d.repeat };
      return true;
    },

    /** Pointer angle in degrees (any range; normalized internally). null disables gaze. */
    setGazeAngle(deg) {
      gazeAngle = typeof deg === 'number' && Number.isFinite(deg) ? deg : null;
    },

    setPaused(p) {
      if (typeof p !== 'boolean') return;
      if (p === paused) return;
      paused = p;
      if (!p) lastTick = clock(); // resume from fresh clock; no frame burst
    },

    /** FINAL-HOTFIX T2: explicit movement direction input ('left'|'right'|null).
     *  Minimal generic interface — the engine has NO auto-walk; callers (drag,
     *  future input sources) set this explicitly. null clears to the plain row. */
    setMoveDirection(dir) {
      if (dir !== 'left' && dir !== 'right' && dir !== null) return;
      moveDirection = dir;
    },
    get moveDirection() { return moveDirection; },

    /** Advance and return the frame to draw: {row, col, flip, state, gaze, rect}
     *  Draw-then-advance: the frame computed from the current position is returned;
     *  the clock/position advance afterwards for the next tick. Guarantees frame 0 is
     *  drawn and the first frame of each repeat-play is not skipped.
     *  F03: rect is computed from the SAME frame snapshot the caller receives —
     *  frame index and drawn pixel region can never desynchronize. */
    tick() {
      const now = clock();
      const dt = Math.max(0, now - lastTick);
      lastTick = now;
      const out = this.currentFrame();
      out.rect = this.rectFor(out); // attached in BOTH paths — paused frames draw too
      if (paused) {
        return out;
      }

      if (transient) {
        const d = defs[transient.key];
        transient.frame += Math.max(1, advance(dt));
        while (transient.frame >= d.frames) {
          transient.frame -= d.frames;
          transient.playCount += 1;
        }
        if (transient.playCount > transient.totalPlays) transient = null; // done -> base from next tick
      } else {
        baseFrame += Math.max(1, advance(dt));
        const d = defFor(baseState);
        if (d.loop) baseFrame = baseFrame % d.frames;
        else baseFrame = Math.min(baseFrame, d.frames - 1); // non-loop base parks on last frame
      }
      return out;
    },

    /** Pixel rect for a frame object produced by currentFrame()/tick() — the
     *  guarded counterpart of frameRect (transparent padding never drawable). */
    rectFor(frame) {
      if (frame && layout.isValidFrame(frame.row, frame.col)) {
        return layout.frameRect(frame.row, frame.col);
      }
      const fb = defFor('fallback');
      return layout.frameRect(fb.row, 0);
    },

    currentFrame() {
      const out = { row: 0, col: 0, flip: false, state: baseState, gaze: false };
      if (transient) {
        const d = defs[transient.key];
        out.row = d.row;
        out.col = Math.min(transient.frame, d.frames - 1);
        out.state = transient.key;
        return out;
      }
      // gaze applies only when idle base and a pointer angle is set
      if (gazeAngle !== null && baseState === 'idle' && defs.gaze && defs.gaze.driver === 'pointer') {
        const g = defs.gaze;
        // gazeAngle is math convention (0° = east, CCW). Codex Pets v2 atlases order
        // their 16 look frames compass-style (0° = up, clockwise): convert first.
        const a = g.convention === 'compass-cw' ? 90 - gazeAngle : gazeAngle;
        const sector = Math.abs(Math.floor((((a % 360) + 360) % 360 + g.sectorDegrees / 2) / g.sectorDegrees)) % 16;
        out.row = g.rows[Math.floor(sector / 8)] ?? g.rows[0];
        out.col = sector % 8;
        out.gaze = true;
        out.state = 'gaze';
        return out;
      }
      const d = defFor(baseState);
      // FINAL-HOTFIX T2: moving direction is an explicit input (setMoveDirection),
      // never inferred. 'left' uses a real movingLeft row when the pack provides
      // one, else mirrors the right-walk row (Asuka compat); 'right'/null uses the
      // moving row unmirrored. Default null -> right (no unconditional left play).
      if (baseState === 'moving' && moveDirection === 'left' && defs.movingLeft) {
        const ml = defs.movingLeft;
        out.row = ml.row;
        out.col = Math.min(baseFrame, ml.frames - 1);
        out.flip = false;
        return out;
      }
      if (baseState === 'moving' && moveDirection === 'left' && d.flipForLeft) {
        out.flip = true;
      }
      out.row = d.row;
      out.col = Math.min(baseFrame, d.frames - 1);
      return out;
    },

    /** Absolute rect for the current frame in spritesheet pixels. */
    currentRect() {
      const f = this.currentFrame();
      if (!layout.isValidFrame(f.row, f.col)) {
        // defensive: never draw a transparent padding cell — fall to fallback row/col 0
        const fb = defFor('fallback');
        return { ...layout.frameRect(fb.row, 0), ...f, row: fb.row, col: 0 };
      }
      return { ...layout.frameRect(f.row, f.col), ...f };
    },
  };
}
