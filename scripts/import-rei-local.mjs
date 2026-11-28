#!/usr/bin/env node
/**
 * Import the locally available Rei assets into assets/characters/
 * (gitignored - Rei candidate material stays local-only, GOAL-REI-01 §3).
 *
 * Source layout (Rei Desktop Pet rei-review-center-v1.0, read-only original):
 *   media/frames/<form>/<action>/NN.png   57 action frames per form (192x208 RGBA)
 *   media/directions/<form>/ANG.png       16 gaze frames, filename = angle in degrees
 *   forms: rei-school / rei-white / rei-black
 *
 * Frame matrix VERIFIED in GOAL-REI-01 M1 (independent re-derivation, not copied
 * from Asuka): idle 6 / running-right 8 / running-left 8 / waving 4 / jumping 5 /
 * failed 8 / waiting 6 / running 6 / review 6 / gaze 16 = 73 frames -> v2 extended
 * protocol layout. Atlas composition delegated to scripts/compose-rei-atlas.py
 * (Pillow, reliable pixel work).
 *
 * Usage: node scripts/import-rei-local.mjs "<review-center-dir>" [--out <dir>]
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const REVIEW = process.argv[2];
if (!REVIEW || !existsSync(REVIEW)) {
  console.error('[import-rei] usage: node scripts/import-rei-local.mjs "<review-center-dir>" [--out <dir>]');
  process.exit(2);
}
const outIdx = process.argv.indexOf('--out');
const OUTDIR = outIdx >= 0 ? process.argv[outIdx + 1] : join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'characters');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MEDIA = join(REVIEW, 'media');
const FORMS = [
  { dir: 'rei-school', id: 'rei-school', displayName: '绫波丽·校服', character: { id: 'rei', label: '绫波丽', formLabel: '校服' } },
  { dir: 'rei-white', id: 'rei-white', displayName: '绫波丽·白色战斗服', character: { id: 'rei', label: '绫波丽', formLabel: '白色战斗服', workForm: true } },
  { dir: 'rei-black', id: 'rei-black', displayName: '绫波丽·黑色战斗服', character: { id: 'rei', label: '绫波丽', formLabel: '黑色战斗服', workForm: true } },
];

const FRAMES_PER_ROW = [6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8]; // v2 extended, re-derived in M1
const CELL = { w: 192, h: 208 };
let failures = 0;

for (const form of FORMS) {
  const framesDir = join(MEDIA, 'frames', form.dir);
  const dirsDir = join(MEDIA, 'directions', form.dir);
  if (!existsSync(framesDir) || !existsSync(dirsDir)) {
    console.error(`[import-rei] FAIL: missing frames/directions for ${form.dir} under ${MEDIA}`);
    failures++;
    continue;
  }
  const destPack = join(OUTDIR, form.dir, 'pack');
  mkdirSync(destPack, { recursive: true });
  mkdirSync(join(OUTDIR, form.dir, 'dsh'), { recursive: true });

  const atlasPath = join(destPack, 'spritesheet.png');
  try {
    execFileSync('python', ['-I', join(ROOT, 'scripts', 'compose-rei-atlas.py'), REVIEW, form.dir, atlasPath], { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    console.error(`[import-rei] FAIL: atlas composition failed for ${form.dir}: ${String(err.stderr ?? err.message).slice(0, 300)}`);
    failures++;
    continue;
  }

  const spriteBuf = readFileSync(atlasPath);
  const sha = createHash('sha256').update(spriteBuf).digest('hex');

  const manifest = {
    $schema: 'dsh-desktop-pet/character-manifest-v1',
    id: form.id,
    displayName: form.displayName,
    version: '0.1.0-candidate.1',
    packFormat: { spriteVersionNumber: 2, spritesheet: 'pack/spritesheet.png' },
    atlas: { cell: { width: CELL.w, height: CELL.h }, framesPerRow: FRAMES_PER_ROW, neutralCell: [0, 6] },
    states: {
      fallback: { row: 0, loop: true },
      idle: { row: 0, loop: true },
      moving: { row: 1, loop: true },
      movingLeft: { row: 2, loop: true }, // real left-walk frames (no mirror flip needed)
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
    character: form.character, // DUAL-HOTFIX T1: declared identity (grouping/work-form)
    assets_integrity: { 'pack/spritesheet.png': sha },
    source: {
      origin: 'Rei Desktop Pet project rei-review-center-v1.0 (local read-only import)',
      reviewStatus: 'CANDIDATE - 8/171 frames human-accepted, 163 pending final art review (source PROJECT_STATUS.md 2026-11-27)',
      license: 'private local use only - not redistributable',
      protocolNote: 'v2 extended 73-frame layout INDEPENDENTLY RE-DERIVED from the Rei frame tree (GOAL-REI-01 M1); not copied from Asuka. running-left has real frames (row 2) - engine movingLeft state, no mirror flip.',
    },
  };
  writeFileSync(join(OUTDIR, form.dir, 'dsh', 'character.manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`[import-rei] OK: ${form.id} atlas composed (sha256=${sha.slice(0, 12)}…)`);
}

if (failures > 0) {
  console.error(`[import-rei] ${failures} failure(s) - assets NOT fully imported`);
  process.exit(1);
}
console.log('[import-rei] done: 3 Rei forms imported (local only, CANDIDATE status marked in manifests)');
