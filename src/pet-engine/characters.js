/**
 * Character pack registry — scans pack roots, validates manifests (no code
 * execution: packs are data + images only), resolves spritesheet paths.
 * Broken packs are skipped with a log entry; the engine never crashes on them.
 *
 * Pack layout (P0-5A): <root>/<packId>/dsh/character.manifest.json
 *                       <root>/<packId>/pack/<spritesheet file>
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { validateManifest } from '../shared/manifest.js';
import { createAtlasLayout } from '../shared/atlas.js';

export function scanPackRoots(roots, log = { write() {} }) {
  const registry = [];
  for (const root of roots) {
    let entries = [];
    try {
      if (!existsSync(root)) continue;
      entries = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
    } catch (err) {
      log.write('pack-scan-failed', { root, error: String(err?.message ?? err) });
      continue;
    }
    for (const dir of entries) {
      const packRoot = join(root, dir);
      const manifestPath = join(packRoot, 'dsh', 'character.manifest.json');
      if (!existsSync(manifestPath)) continue;
      let manifest;
      try {
        manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      } catch (err) {
        log.write('pack-manifest-unreadable', { packRoot, error: String(err?.message ?? err) });
        continue;
      }
      const verdict = validateManifest(manifest);
      if (!verdict.ok) {
        log.write('pack-manifest-invalid', { packRoot, errors: verdict.errors });
        continue;
      }
      // manifest id must match its directory (prevents identity confusion on import)
      if (manifest.id !== dir) {
        log.write('pack-id-mismatch', { packRoot, manifestId: manifest.id });
        continue;
      }
      const spriteRel = manifest.packFormat.spritesheet; // validated relative, no traversal
      const spritePath = join(packRoot, spriteRel);
      if (!existsSync(spritePath)) {
        log.write('pack-sprite-missing', { packRoot, spriteRel });
        continue;
      }
      // optional integrity check (declared sha256 must match the file on disk)
      let integrity = 'unverified';
      if (manifest.assets_integrity && manifest.assets_integrity[spriteRel]) {
        try {
          const actual = createHash('sha256').update(readFileSync(spritePath)).digest('hex');
          integrity = actual === manifest.assets_integrity[spriteRel] ? 'verified' : 'mismatch';
          if (integrity === 'mismatch') {
            log.write('pack-sprite-hash-mismatch', { packRoot, spriteRel });
            continue; // refuse a corrupted/modified spritesheet
          }
        } catch (err) {
          log.write('pack-integrity-check-failed', { packRoot, error: String(err?.message ?? err) });
          continue;
        }
      }
      registry.push({
        packId: manifest.id,
        characterId: manifest.id.replace(/-(school|work|uniform|battle|default)$/,'') || manifest.id,
        formLabel: formLabelOf(manifest),
        manifest,
        manifestPath,
        spritePath,
        spriteUrl: spritePath.replace(/\\/g, '/'),
        layout: createAtlasLayout({
          cellWidth: manifest.atlas.cell.width,
          cellHeight: manifest.atlas.cell.height,
          framesPerRow: manifest.atlas.framesPerRow,
        }),
        integrity,
      });
    }
  }
  return registry;
}

function formLabelOf(manifest) {
  const n = manifest.displayName || manifest.id;
  if (/school|校服/.test(manifest.id + n)) return '校服';
  if (/work|战斗/.test(manifest.id + n)) return '战斗服';
  return '默认';
}

/** Group registry entries by logical character for the tray form-switch menu. */
export function groupByCharacter(registry) {
  const groups = new Map();
  for (const pack of registry) {
    if (!groups.has(pack.characterId)) groups.set(pack.characterId, []);
    groups.get(pack.characterId).push(pack);
  }
  return groups;
}
