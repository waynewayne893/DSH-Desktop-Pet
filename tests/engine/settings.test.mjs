import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeSettings, loadSettings, DEFAULT_SETTINGS } from '../../src/pet-engine/settings.js';

test('defaults are safe (no click-through, no paused, manual state)', () => {
  const s = sanitizeSettings(null);
  assert.deepEqual(s, DEFAULT_SETTINGS);
  assert.equal(s.clickThrough, false);
  assert.equal(s.paused, false);
  assert.equal(s.stateSource, 'manual');
});

test('unknown keys dropped; types coerced; ranges clamped', () => {
  const s = sanitizeSettings({
    evil: 'x', scale: 99, opacity: -3, position: { x: 10.5, y: 'bad' },
    characterId: 'asuka-school', clickThrough: 'yes', paused: true, stateSource: 'hacked',
  });
  assert.equal(s.evil, undefined);
  assert.equal(s.scale, 2.0);
  assert.equal(s.opacity, 0.2); // -3 clamps to OPACITY_MIN
  assert.equal(s.position.x, 10); // integers only
  assert.equal(s.position.y, null);
  assert.equal(s.characterId, 'asuka-school');
  assert.equal(s.clickThrough, false); // non-boolean rejected
  assert.equal(s.paused, true);
  assert.equal(s.stateSource, 'manual'); // invalid enum rejected
});

test('loadSettings: missing file -> defaults without corruption flag', () => {
  const r = loadSettings('/nope/settings.json', { readFileSync: () => { throw new Error('ENOENT'); } });
  assert.equal(r.recovered, false);
  assert.equal(r.reason, 'missing');
  assert.deepEqual(r.settings, DEFAULT_SETTINGS);
});

test('loadSettings: corrupted JSON -> defaults with recovery flag', () => {
  const r = loadSettings('f', { readFileSync: () => '{broken json!!!' });
  assert.equal(r.recovered, true);
  assert.equal(r.reason, 'unparseable');
  assert.deepEqual(r.settings, DEFAULT_SETTINGS);
});

test('loadSettings: valid file survives roundtrip semantics', () => {
  const stored = JSON.stringify({ scale: 1.5, position: { x: 100, y: 200 }, characterId: 'asuka-work' });
  const r = loadSettings('f', { readFileSync: () => stored });
  assert.equal(r.settings.scale, 1.5);
  assert.equal(r.settings.characterId, 'asuka-work');
  assert.equal(r.settings.position.x, 100);
  assert.equal(r.settings.clickThrough, false); // absent key -> default
});
