import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateManifest } from '../../src/shared/manifest.js';

const VALID = {
  $schema: 'dsh-desktop-pet/character-manifest-v1',
  id: 'asuka-school',
  displayName: '明日香·校服',
  version: '1.0.0',
  packFormat: { spriteVersionNumber: 2, spritesheet: 'pack/spritesheet.webp' },
  atlas: { cell: { width: 192, height: 208 }, framesPerRow: [6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8], neutralCell: [0, 6] },
  states: { fallback: { row: 0, loop: true }, idle: { row: 0, loop: true }, waving: { row: 3, loop: false, repeat: 3 } },
  assets_integrity: { 'pack/spritesheet.webp': 'a'.repeat(64) },
};

test('valid manifest passes', () => {
  const r = validateManifest(VALID);
  assert.equal(r.ok, true, r.errors?.join('; '));
});

test('path traversal rejected', () => {
  for (const bad of ['../../etc/passwd.png', 'pack\\x.webp', '/abs/path.webp', 'C:\\evil.webp', 'pack/../evil.webp', 'pack//x.webp']) {
    const r = validateManifest({ ...VALID, packFormat: { spriteVersionNumber: 2, spritesheet: bad } });
    assert.equal(r.ok, false, `accepted ${bad}`);
  }
});

test('non-image spritesheet rejected (no code execution via pack)', () => {
  for (const bad of ['pack/spritesheet.js', 'pack/run.exe', 'pack/x.bat', 'pack/x.html', 'pack/x', 'pack/x.png.exe']) {
    const r = validateManifest({ ...VALID, packFormat: { spriteVersionNumber: 2, spritesheet: bad } });
    assert.equal(r.ok, false, `accepted ${bad}`);
  }
});

test('bad id / version / spriteVersionNumber rejected', () => {
  assert.equal(validateManifest({ ...VALID, id: 'UPPER' }).ok, false);
  assert.equal(validateManifest({ ...VALID, id: 'a' }).ok, false);
  assert.equal(validateManifest({ ...VALID, id: 'ok-id-42' }).ok, true);
  assert.equal(validateManifest({ ...VALID, version: '1.0' }).ok, false);
  assert.equal(validateManifest({ ...VALID, packFormat: { spriteVersionNumber: 1, spritesheet: 'pack/x.webp' } }).ok, false);
});

test('unknown top-level and states keys rejected (strict schema)', () => {
  assert.equal(validateManifest({ ...VALID, evil: { exec: true } }).ok, false);
  const badStates = { ...VALID, states: { ...VALID.states, secretHook: { row: 1 } } };
  assert.equal(validateManifest(badStates).ok, false);
});

test('atlas bounds enforced', () => {
  const tooWide = JSON.parse(JSON.stringify(VALID)); tooWide.atlas.cell.width = 4096;
  assert.equal(validateManifest(tooWide).ok, false);
  const badRow = JSON.parse(JSON.stringify(VALID)); badRow.atlas.framesPerRow[0] = 0;
  assert.equal(validateManifest(badRow).ok, false);
});

test('assets_integrity hash format enforced', () => {
  const bad = JSON.parse(JSON.stringify(VALID));
  bad.assets_integrity['pack/spritesheet.webp'] = 'deadbeef';
  assert.equal(validateManifest(bad).ok, false);
  const traverse = JSON.parse(JSON.stringify(VALID));
  traverse.assets_integrity['../evil.png'] = 'a'.repeat(64);
  assert.equal(validateManifest(traverse).ok, false);
});

test('states.gaze rows must be a pair; repeat bounded 1..10', () => {
  const badGaze = JSON.parse(JSON.stringify(VALID));
  badGaze.states.gaze = { rows: [9], driver: 'pointer' };
  assert.equal(validateManifest(badGaze).ok, false);
  const badRepeat = JSON.parse(JSON.stringify(VALID));
  badRepeat.states.waving.repeat = 99;
  assert.equal(validateManifest(badRepeat).ok, false);
});

test('source provenance map accepted (GOAL M3 T4); non-string values rejected', () => {
  const withSource = { ...VALID, source: { origin: 'local accepted assets', license: 'private local use only' } };
  assert.equal(validateManifest(withSource).ok, true, validateManifest(withSource).errors?.join('; '));
  const bad = { ...VALID, source: { origin: 42 } };
  assert.equal(validateManifest(bad).ok, false);
});
