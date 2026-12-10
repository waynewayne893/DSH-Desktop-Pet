import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAtlasLayout, ASUKA_V2_LAYOUT, validateFramesPerRow } from '../../src/shared/atlas.js';

test('asuka v2 protocol constants (1536×2288, 8×11, 192×208, 73 valid frames)', () => {
  const l = createAtlasLayout();
  assert.equal(l.cols * l.cellWidth, 1536);
  assert.equal(l.rows * l.cellHeight, 2288);
  assert.equal(l.validFrameCount, 73);
  assert.deepEqual([...l.framesPerRow], [6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8]);
});

test('frameRect math is row-major cell addressing', () => {
  const l = createAtlasLayout();
  assert.deepEqual(l.frameRect(0, 0), { x: 0, y: 0, width: 192, height: 208 });
  assert.deepEqual(l.frameRect(2, 7), { x: 1344, y: 416, width: 192, height: 208 });
  assert.deepEqual(l.frameRect(10, 7), { x: 1344, y: 2080, width: 192, height: 208 });
});

test('transparent padding cells are invalid frames (never drawable)', () => {
  const l = createAtlasLayout();
  // row 0 has 6 valid frames: cols 6,7 are padding
  assert.equal(l.isValidFrame(0, 5), true);
  assert.equal(l.isValidFrame(0, 6), false);
  assert.equal(l.isValidFrame(0, 7), false);
  // row 3 has 4: cols 4..7 padding
  assert.equal(l.isValidFrame(3, 3), true);
  assert.equal(l.isValidFrame(3, 4), false);
  // beyond atlas
  assert.equal(l.isValidFrame(11, 0), false);
  assert.equal(l.isValidFrame(-1, 0), false);
});

test('rowFrameCount returns 0 for out-of-range rows', () => {
  const l = createAtlasLayout();
  assert.equal(l.rowFrameCount(9), 8);
  assert.equal(l.rowFrameCount(99), 0);
  assert.equal(l.rowFrameCount(-1), 0);
});

test('invalid framesPerRow specs throw', () => {
  assert.throws(() => createAtlasLayout({ framesPerRow: [6, 8, 99, 4] }));
  assert.throws(() => createAtlasLayout({ framesPerRow: [0] }));
  assert.throws(() => createAtlasLayout({ framesPerRow: 'nope' }));
  assert.deepEqual(validateFramesPerRow([6, 8], 8, 11).length, 1); // length mismatch
});
