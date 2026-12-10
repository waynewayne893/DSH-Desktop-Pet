#!/usr/bin/env node
/**
 * Vendor the RELEASED Codex Pets v2 skins into characters/<id>/ (bundled, trusted root).
 *
 * Source of truth: characters/RELEASED_SKINS.json (URL + SHA-256 per file).
 * Files are copied BYTE-IDENTICAL (no redraw, no re-encode, no resize): the v2 atlas
 * (1536x2288, 8x11 cells of 192x208) is already the engine's native format.
 *
 *   node scripts/vendor-released-skins.mjs            # download from Release/raw URLs, verify, write
 *   node scripts/vendor-released-skins.mjs --offline  # only re-verify vendored files + regenerate manifests
 *   node scripts/vendor-released-skins.mjs --from <dir>  # use local copies named <id>-spritesheet.webp / <id>-pet.json
 *
 * Exit code 1 on any hash mismatch (nothing is written for that skin).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHAR_DIR = join(ROOT, 'characters');
const REG = JSON.parse(readFileSync(join(CHAR_DIR, 'RELEASED_SKINS.json'), 'utf8'));
const offline = process.argv.includes('--offline');
const fromIdx = process.argv.indexOf('--from');
const FROM = fromIdx >= 0 ? process.argv[fromIdx + 1] : null;
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const FRAMES_PER_ROW = [6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8];

export function buildManifest(skin, petJson) {
  return {
    $schema: 'dsh-desktop-pet/character-manifest-v1',
    id: skin.id,
    displayName: petJson.displayName,
    version: '1.0.0',
    packFormat: { spriteVersionNumber: 2, spritesheet: 'pack/spritesheet.webp' },
    atlas: { cell: { width: 192, height: 208 }, framesPerRow: FRAMES_PER_ROW, neutralCell: [0, 6] },
    states: {
      fallback: { row: 0, loop: true },
      idle: { row: 0, loop: true },                         // Codex: idle
      moving: { row: 1, loop: true },                       // Codex: running-right
      movingLeft: { row: 2, loop: true },                   // Codex: running-left (real frames, never mirrored)
      waving: { row: 3, loop: false, repeat: 3 },           // Codex: waving
      jumping: { row: 4, loop: false, repeat: 3 },          // Codex: jumping
      error: { row: 5, loop: false, repeat: 3 },            // Codex: failed
      waiting: { row: 6, loop: true },                      // Codex: waiting
      working: { row: 7, loop: true },                      // Codex: running (working/thinking pose)
      review: { row: 8, loop: false, repeat: 3 },           // Codex: review
      gaze: { rows: [9, 10], driver: 'pointer', sectorDegrees: 22.5, convention: 'compass-cw' }, // Codex: look, 000 up clockwise
    },
    window: { scale: 1.0, anchor: 'bottom-center', opacity: 1.0 },
    interaction: { drag: true, click: { state: 'waving' }, doubleClick: { state: 'jumping' }, idleTimeoutSeconds: 90 },
    requirements: { minEngine: '0.2.0' },
    character: skin.character,
    assets_integrity: { 'pack/spritesheet.webp': skin.spritesheetSha256 },
    source: {
      origin: `${skin.sourceRepo} ${skin.sourceRef}`,
      spritesheetUrl: skin.spritesheetUrl,
      status: skin.status,
      license: 'Unofficial fan work; rights unverified; redistribution decided by the repo owner (2026-12-10). Takedown on request - see ASSET_RIGHTS.md',
    },
  };
}

async function fetchBuf(url) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  let failures = 0;
  for (const skin of REG.skins) {
    const packDir = join(CHAR_DIR, skin.id, 'pack');
    let sprite, pet;
    try {
      if (offline) {
        sprite = readFileSync(join(packDir, 'spritesheet.webp'));
        pet = readFileSync(join(packDir, 'pet.json'));
      } else if (FROM) {
        sprite = readFileSync(join(FROM, `${skin.id}-spritesheet.webp`));
        pet = readFileSync(join(FROM, `${skin.id}-pet.json`));
      } else {
        sprite = await fetchBuf(skin.spritesheetUrl);
        pet = await fetchBuf(skin.petJsonUrl);
      }
    } catch (err) {
      console.error(`[vendor-skins] FAIL ${skin.id}: ${err.message}`);
      failures++;
      continue;
    }
    const s1 = sha256(sprite), s2 = sha256(pet);
    if (s1 !== skin.spritesheetSha256 || s2 !== skin.petJsonSha256) {
      console.error(`[vendor-skins] FAIL ${skin.id}: sha256 mismatch (spritesheet ${s1}, pet.json ${s2})`);
      failures++;
      continue;
    }
    const petJson = JSON.parse(pet.toString('utf8'));
    if (petJson.id !== skin.id || petJson.spriteVersionNumber !== 2 || petJson.spritesheetPath !== 'spritesheet.webp') {
      console.error(`[vendor-skins] FAIL ${skin.id}: unexpected pet.json fields`);
      failures++;
      continue;
    }
    mkdirSync(packDir, { recursive: true });
    mkdirSync(join(CHAR_DIR, skin.id, 'dsh'), { recursive: true });
    if (!offline) {
      writeFileSync(join(packDir, 'spritesheet.webp'), sprite);
      writeFileSync(join(packDir, 'pet.json'), pet);
    }
    writeFileSync(join(CHAR_DIR, skin.id, 'dsh', 'character.manifest.json'), JSON.stringify(buildManifest(skin, petJson), null, 2) + '\n', 'utf8');
    console.log(`[vendor-skins] OK ${skin.id} (spritesheet ${s1.slice(0, 12)}…, pet.json ${s2.slice(0, 12)}…)`);
  }
  if (failures) {
    console.error(`[vendor-skins] ${failures} failure(s)`);
    process.exit(1);
  }
  console.log(`[vendor-skins] done: ${REG.skins.length} released skins verified`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
