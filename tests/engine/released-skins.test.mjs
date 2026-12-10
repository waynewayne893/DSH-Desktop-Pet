import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanPackRoots, groupByCharacter, probeImageSize } from '../../src/pet-engine/characters.js';
import { validateManifest } from '../../src/shared/manifest.js';
import { createAnimMachine } from '../../src/shared/anim.js';
import { DEFAULT_SETTINGS } from '../../src/pet-engine/settings.js';
import { buildManifest } from '../../scripts/vendor-released-skins.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHARS = join(ROOT, 'characters');
const REG = JSON.parse(readFileSync(join(CHARS, 'RELEASED_SKINS.json'), 'utf8'));
const IDS = ['asuka-school', 'asuka-work', 'asuka-summer', 'rei-school', 'rei-white', 'rei-black'];
const sha = (b) => createHash('sha256').update(b).digest('hex');

test('released-skins registry lists exactly the six released skins', () => {
  assert.deepEqual(REG.skins.map((s) => s.id).sort(), [...IDS].sort());
});

for (const id of IDS) {
  test(`${id}: vendored files are byte-identical to the released package (sha256)`, () => {
    const skin = REG.skins.find((s) => s.id === id);
    assert.equal(sha(readFileSync(join(CHARS, id, 'pack', 'spritesheet.webp'))), skin.spritesheetSha256);
    assert.equal(sha(readFileSync(join(CHARS, id, 'pack', 'pet.json'))), skin.petJsonSha256);
    const pet = JSON.parse(readFileSync(join(CHARS, id, 'pack', 'pet.json'), 'utf8'));
    assert.equal(pet.id, id);
    assert.equal(pet.spriteVersionNumber, 2);
  });

  test(`${id}: manifest is valid, generated from the registry, and maps every Codex row`, () => {
    const m = JSON.parse(readFileSync(join(CHARS, id, 'dsh', 'character.manifest.json'), 'utf8'));
    assert.deepEqual(validateManifest(m), { ok: true, errors: [] });
    const skin = REG.skins.find((s) => s.id === id);
    const pet = JSON.parse(readFileSync(join(CHARS, id, 'pack', 'pet.json'), 'utf8'));
    assert.deepEqual(m, JSON.parse(JSON.stringify(buildManifest(skin, pet))), 'manifest drifted from vendor script');
    const rows = { idle: 0, moving: 1, movingLeft: 2, waving: 3, jumping: 4, error: 5, waiting: 6, working: 7, review: 8 };
    for (const [k, r] of Object.entries(rows)) assert.equal(m.states[k].row, r, k);
    assert.equal(m.states.moving.flipForLeft, undefined, 'running-left must use real frames, never a mirror');
    assert.deepEqual(m.states.gaze.rows, [9, 10]);
    assert.equal(m.states.gaze.convention, 'compass-cw');
    assert.deepEqual(m.atlas.framesPerRow, [6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8]);
  });

  test(`${id}: spritesheet header is a 1536x2288 WebP (v2 atlas)`, () => {
    const dims = probeImageSize(readFileSync(join(CHARS, id, 'pack', 'spritesheet.webp')).subarray(0, 64));
    assert.deepEqual(dims, { format: 'webp', width: 1536, height: 2288 });
  });
}

test('bundled root registers placeholder + six released skins with verified integrity', () => {
  const events = [];
  const reg = scanPackRoots([{ path: CHARS, trusted: true }], { write: (e, d) => events.push([e, d]) });
  assert.deepEqual(events, [], `unexpected scan events: ${JSON.stringify(events)}`);
  assert.deepEqual(reg.map((p) => p.packId).sort(), [...IDS, 'placeholder'].sort());
  for (const p of reg.filter((x) => x.packId !== 'placeholder')) {
    assert.equal(p.integrity, 'verified', p.packId);
    assert.equal(p.atlasWidth, 1536);
    assert.equal(p.atlasHeight, 2288);
  }
  const groups = groupByCharacter(reg);
  assert.deepEqual(groups.get('asuka').map((p) => p.packId).sort(), ['asuka-school', 'asuka-summer', 'asuka-work']);
  assert.deepEqual(groups.get('rei').map((p) => p.packId).sort(), ['rei-black', 'rei-school', 'rei-white']);
  const work = reg.filter((p) => p.isWorkForm).map((p) => p.packId).sort();
  assert.deepEqual(work, ['asuka-work', 'rei-black', 'rei-white']);
});

test('released skins also load from an UNTRUSTED root (integrity hash declared)', () => {
  const reg = scanPackRoots([{ path: CHARS, trusted: false }]);
  assert.deepEqual(reg.map((p) => p.packId).sort(), [...IDS].sort(), 'placeholder has no hash; released skins must pass');
});

test('default settings start on the bundled Asuka school skin', () => {
  assert.equal(DEFAULT_SETTINGS.characterId, 'asuka');
  assert.equal(DEFAULT_SETTINGS.formId, 'asuka-school');
});

function gazeMachine(convention) {
  const m = JSON.parse(readFileSync(join(CHARS, 'rei-school', 'dsh', 'character.manifest.json'), 'utf8'));
  const states = { ...m.states, gaze: { ...m.states.gaze, convention } };
  const reg = scanPackRoots([{ path: CHARS, trusted: true }]);
  const layout = reg.find((p) => p.packId === 'rei-school').layout;
  const mach = createAnimMachine({ states, layout, clock: () => 0 });
  return mach;
}

test('compass-cw gaze: pointer up/right/down/left -> look 000/090/180/270 cells', () => {
  const m = gazeMachine('compass-cw');
  const cell = (deg) => { m.setGazeAngle(deg); const f = m.currentFrame(); return [f.row, f.col, f.state]; };
  assert.deepEqual(cell(90), [9, 0, 'gaze']);    // math 90 = pointer above  -> 000 up
  assert.deepEqual(cell(0), [9, 4, 'gaze']);     // pointer right            -> 090
  assert.deepEqual(cell(270), [10, 0, 'gaze']);  // pointer below            -> 180
  assert.deepEqual(cell(180), [10, 4, 'gaze']);  // pointer left             -> 270
  assert.deepEqual(cell(67.5), [9, 1, 'gaze']);  // up-right-ish             -> 022.5
  assert.deepEqual(cell(112.5), [10, 7, 'gaze']); // up-left-ish             -> 337.5
});

test('legacy math-ccw gaze ordering is unchanged when convention is omitted', () => {
  const m = gazeMachine(undefined);
  m.setGazeAngle(0);
  assert.deepEqual([m.currentFrame().row, m.currentFrame().col], [9, 0]);
  m.setGazeAngle(90);
  assert.deepEqual([m.currentFrame().row, m.currentFrame().col], [9, 4]);
});

test('manifest rejects unknown gaze conventions', () => {
  const m = JSON.parse(readFileSync(join(CHARS, 'asuka-summer', 'dsh', 'character.manifest.json'), 'utf8'));
  m.states.gaze.convention = 'sideways';
  const v = validateManifest(m);
  assert.equal(v.ok, false);
  assert.match(v.errors.join(' '), /convention/);
});
