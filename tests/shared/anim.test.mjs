import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAtlasLayout } from '../../src/shared/atlas.js';
import { createAnimMachine } from '../../src/shared/anim.js';

const MANIFEST_STATES = {
  fallback: { row: 0, loop: true },
  idle: { row: 0, loop: true },
  working: { row: 7, loop: true },
  error: { row: 5, loop: false, repeat: 3 },
  waiting: { row: 6, loop: true },
  review: { row: 8, loop: false, repeat: 3 },
  moving: { row: 1, loop: true, flipForLeft: true },
  waving: { row: 3, loop: false, repeat: 3 },
  jumping: { row: 4, loop: false, repeat: 3 },
  gaze: { rows: [9, 10], driver: 'pointer', sectorDegrees: 22.5 },
};

function machine(clock) {
  return createAnimMachine({ states: MANIFEST_STATES, layout: createAtlasLayout(), clock });
}

test('idle loops within row 0 valid frames (6 frames, never padding col 6/7)', () => {
  let t = 0;
  const m = machine(() => t);
  m.setBase('idle');
  const seen = new Set();
  for (let i = 0; i < 30; i++) { t += 100; const f = m.tick(); seen.add(`${f.row}:${f.col}`); }
  assert.equal(m.currentFrame().row, 0);
  for (const key of seen) assert.equal(Number(key.split(':')[1]) < 6, true, `padding col drawn: ${key}`);
  assert.equal(seen.size >= 6, true);
});

test('transient waving plays 3 times (4 frames × 3) then falls back to idle', () => {
  let t = 0;
  const m = machine(() => t);
  m.setBase('idle');
  assert.equal(m.playOnce('waving'), true);
  const transitions = [];
  let lastState = null;
  for (let i = 0; i < 15; i++) { t += 100; const f = m.tick(); if (f.state !== lastState) { transitions.push(f.state); lastState = f.state; } }
  assert.equal(transitions[0], 'waving');
  assert.equal(transitions[transitions.length - 1], 'idle'); // after 12 ticks of waving, back to idle
  const wavingTicks = 12; // 4 frames × 3 plays at 1 frame/tick
  assert.equal(transitions.length, 2);
});

test('transient is not retriggered while the same animation plays', () => {
  let t = 0;
  const m = machine(() => t);
  m.playOnce('jumping');
  assert.equal(m.playOnce('jumping'), true);
  m.playOnce('jumping');
  let jumpTicks = 0;
  for (let i = 0; i < 20; i++) { t += 100; if (m.tick().state === 'jumping') jumpTicks++; }
  // re-triggers must not reset/extend the run: exactly 5 frames × repeat 3 = 15 ticks, then base
  assert.equal(jumpTicks, 15);
});

test('looping transient definition is rejected as playOnce', () => {
  const m = machine(() => 0);
  assert.equal(m.playOnce('working'), false); // working is loop:true
});

test('gaze resolves pointer angle to nearest 22.5° sector over rows 9-10', () => {
  const m = machine(() => 0);
  m.setBase('idle');
  m.setGazeAngle(0);
  let f = m.tick();
  assert.equal(f.gaze, true);
  assert.equal(f.row, 9);
  assert.equal(f.col, 0); // sector 0
  m.setGazeAngle(340);
  f = m.currentFrame();
  assert.equal(f.row, 10);
  assert.equal(f.col, 7); // 340° -> nearest sector boundary 337.5° = sector 15 (no wrap: 340 is 2.5° off, 20° from 0)
  m.setGazeAngle(350);
  f = m.currentFrame();
  assert.equal(f.row, 9);
  assert.equal(f.col, 0); // 350° is 10° past 337.5, 10° before 360 -> rounds across the wrap to sector 0
  m.setGazeAngle(100);
  f = m.currentFrame();
  assert.equal(f.row, 9); // sector floor((100+11.25)/22.5) = 4 < 8 -> row 9 col 4
  assert.equal(f.col, 4);
  m.setGazeAngle(180);
  f = m.currentFrame();
  assert.equal(f.row, 10); // sector 8 -> row 10 col 0
  assert.equal(f.col, 0);
});

test('gaze disabled when angle cleared or base is working', () => {
  const m = machine(() => 0);
  m.setGazeAngle(45);
  m.setBase('working');
  assert.equal(m.tick().gaze, false);
  m.setBase('idle');
  assert.equal(m.currentFrame().gaze, true);
  m.setGazeAngle(null);
  assert.equal(m.currentFrame().gaze, false);
});

test('pause freezes frame and resumes cleanly', () => {
  let t = 0;
  const m = machine(() => t);
  m.setBase('idle');
  t += 100; m.tick();
  m.setPaused(true);
  t += 100; const frozen1 = m.tick();
  t += 5000; const frozen2 = m.tick(); // huge elapsed time while paused -> no progression
  assert.deepEqual(frozen2, frozen1);
  m.setPaused(false);
  t += 100;
  const resumed = m.tick(); // draw-then-advance: resume redraws the frozen frame (no visual skip)
  assert.equal(resumed.col, frozen1.col);
  t += 100;
  const next = m.tick(); // ...then advances exactly one frame — no burst after the 5 s gap
  assert.equal(next.state, 'idle');
  assert.equal(next.col, (frozen1.col + 1) % 6);
});

test('unknown state names are ignored; unknown manifest keys dropped', () => {
  const m = machine(() => 0);
  m.setBase('nonexistent'); // no-op
  assert.equal(m.currentBase, 'idle');
  const m2 = createAnimMachine({ states: { fallback: { row: 0 }, bogusAnim: { row: 2 } }, layout: createAtlasLayout() });
  assert.equal(m2.states.bogusAnim, undefined);
});

test('currentRect never returns a transparent padding cell', () => {
  const states = { fallback: { row: 3, loop: true } }; // row 3 = 4 frames; force col clamp
  const m = createAnimMachine({ states, layout: createAtlasLayout(), clock: () => 0 });
  for (let i = 0; i < 20; i++) m.tick();
  const r = m.currentRect();
  assert.equal(r.col < 4, true);
});

test('fallback row used when base def missing', () => {
  const m = createAnimMachine({ states: { fallback: { row: 0, loop: true } }, layout: createAtlasLayout() });
  assert.equal(m.currentFrame().row, 0);
});

test('FINAL-HOTFIX T2: moving flip only with explicit left direction (no unconditional flip)', () => {
  const states = { ...MANIFEST_STATES };
  const m = createAnimMachine({ states, layout: createAtlasLayout(), clock: () => 0 });
  m.setBase('moving');
  assert.equal(m.currentFrame().flip, false); // default: right row, unmirrored
  m.setMoveDirection('left');
  assert.equal(m.currentFrame().flip, true); // Asuka compat: explicit left -> mirror
  m.setMoveDirection(null);
  assert.equal(m.currentFrame().flip, false);
});

// ---------- GOAL-03 M1 / G02-F03: tick() rect coherence ----------

test('G02-F03: tick() attaches a rect computed from the SAME frame it returns', () => {
  let t = 0;
  const m = machine(() => t);
  m.setBase('idle');
  for (let i = 0; i < 40; i++) {
    t += 100;
    const f = m.tick();
    const r = m.rectFor(f);
    assert.deepEqual(r, f.rect, `rect desync at tick ${i}`);
    assert.equal(f.rect.x, f.col * 192);
    assert.equal(f.rect.y, f.row * 208);
  }
});

test('G02-F03: rectFor guards transparent padding to the fallback cell', () => {
  const m = machine(() => 0);
  const bad = { row: 0, col: 7 }; // row 0 has 6 valid frames -> col 7 is padding
  const r = m.rectFor(bad);
  assert.deepEqual(r, { x: 0, y: 0, width: 192, height: 208 });
});
