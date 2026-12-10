#!/usr/bin/env node
/**
 * Import the locally accepted Asuka dual-form assets into assets/characters/
 * (gitignored — EVA derivative material stays local-only, GOAL §6).
 *
 * Steps per form (asuka-school, asuka-work):
 *   1. copy pet.json + spritesheet.webp from the delivery dir,
 *   2. verify SHA-256 against the delivery's SHA256SUMS.txt (abort on mismatch),
 *   3. emit dsh/character.manifest.json (protocol states + assets_integrity).
 *
 * Usage: node scripts/import-asuka-local.mjs "<delivery-dir>"
 */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DELIVERY = process.argv[2];
if (!DELIVERY || !existsSync(DELIVERY)) {
  console.error('[import-asuka] usage: node scripts/import-asuka-local.mjs "<delivery-dir>"');
  process.exit(2);
}
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'characters');
const FORMS = [
  { dir: 'asuka-school', id: 'asuka-school', displayName: '明日香·校服' },
  { dir: 'asuka-work', id: 'asuka-work', displayName: '明日香·战斗服' },
];
const FRAMES_PER_ROW = [6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8];

// parse SHA256SUMS.txt (sha256 <space>* path)
function loadSums(file) {
  const map = new Map();
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([0-9a-f]{64})\s+\*?(.+)$/i);
    if (m) map.set(m[2].trim().replace(/\\/g, '/'), m[1].toLowerCase());
  }
  return map;
}
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

const sums = loadSums(join(DELIVERY, 'SHA256SUMS.txt'));
let failures = 0;

for (const form of FORMS) {
  const src = join(DELIVERY, form.dir);
  const dest = join(OUT, form.dir);
  const rel = `${form.dir}/spritesheet.webp`;
  const expected = sums.get(rel);
  if (!expected) {
    console.error(`[import-asuka] FAIL: ${rel} not in SHA256SUMS.txt`);
    failures++;
    continue;
  }
  const spriteBuf = readFileSync(join(src, 'spritesheet.webp'));
  const actual = sha256(spriteBuf);
  if (actual !== expected) {
    console.error(`[import-asuka] FAIL: ${rel} hash mismatch\n  expected ${expected}\n  actual   ${actual}`);
    failures++;
    continue;
  }
  const petJson = JSON.parse(readFileSync(join(src, 'pet.json'), 'utf8'));
  if (petJson.spriteVersionNumber !== 2 || petJson.spritesheetPath !== 'spritesheet.webp') {
    console.error(`[import-asuka] FAIL: ${form.dir}/pet.json unexpected protocol fields`);
    failures++;
    continue;
  }
  mkdirSync(join(dest, 'pack'), { recursive: true });
  mkdirSync(join(dest, 'dsh'), { recursive: true });
  copyFileSync(join(src, 'spritesheet.webp'), join(dest, 'pack', 'spritesheet.webp'));

  const manifest = {
    $schema: 'dsh-desktop-pet/character-manifest-v1',
    id: form.id,
    displayName: form.displayName,
    version: '1.0.0',
    packFormat: { spriteVersionNumber: 2, spritesheet: 'pack/spritesheet.webp' },
    atlas: {
      cell: { width: 192, height: 208 },
      framesPerRow: FRAMES_PER_ROW,
      neutralCell: [0, 6],
    },
    states: {
      fallback: { row: 0, loop: true },
      idle: { row: 0, loop: true },
      moving: { row: 1, loop: true, flipForLeft: true },
      waving: { row: 3, loop: false, repeat: 3 },
      jumping: { row: 4, loop: false, repeat: 3 },
      error: { row: 5, loop: false, repeat: 3 },
      waiting: { row: 6, loop: true },
      working: { row: 7, loop: true },
      review: { row: 8, loop: false, repeat: 3 },
      gaze: { rows: [9, 10], driver: 'pointer', sectorDegrees: 22.5 },
    },
    window: { scale: 1.0, anchor: 'bottom-center', opacity: 1.0 },
    interaction: { drag: true, click: { state: 'waving' }, doubleClick: { state: 'jumping' }, idleTimeoutSeconds: 90 },
    requirements: { minEngine: '0.1.0' },
    assets_integrity: { 'pack/spritesheet.webp': expected },
    source: { origin: 'Codex_Asuka delivery asuka-v2_20261026 (local accepted assets)', license: 'private local use only — not redistributable' },
  };
  writeFileSync(join(dest, 'dsh', 'character.manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`[import-asuka] OK: ${form.id} (sha256 verified: ${expected.slice(0, 12)}…)`);
}

if (failures > 0) {
  console.error(`[import-asuka] ${failures} failure(s) — assets NOT fully imported`);
  process.exit(1);
}
console.log('[import-asuka] done: dual-form Asuka imported into assets/characters/ (local only)');
