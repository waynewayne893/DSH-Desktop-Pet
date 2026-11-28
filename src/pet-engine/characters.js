/**
 * Character pack registry — scans pack roots, validates manifests (no code
 * execution: packs are data + images only), resolves spritesheet paths.
 * Broken packs are skipped with a log entry; the engine never crashes on them.
 *
 * Pack layout (P0-5A): <root>/<packId>/dsh/character.manifest.json
 *                       <root>/<packId>/pack/<spritesheet file>
 */
import { existsSync, readFileSync, readdirSync, statSync, lstatSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve, sep } from 'node:path';
import { validateManifest } from '../shared/manifest.js';
import { createAtlasLayout } from '../shared/atlas.js';

// F05 limits — a character pack is DATA ONLY and must never blow up the engine.
export const MAX_MANIFEST_BYTES = 256 * 1024;    // 256 KB manifest ceiling
export const MAX_SPRITE_BYTES = 64 * 1024 * 1024; // 64 MB spritesheet ceiling
export const MAX_ATLAS_PIXELS = 8192 * 8192;      // decoded pixel budget

/** F05: resolve a path and confirm it stays inside `root` (realpath boundary). */
function withinRoot(rootReal, target) {
  let real;
  try {
    real = realpathSync(target);
  } catch {
    return false;
  }
  const normRoot = rootReal.toLowerCase().endsWith(sep) ? rootReal : rootReal + sep;
  return real.toLowerCase().startsWith(normRoot.toLowerCase());
}

/** F05: reject symlinks / directory junctions anywhere along the pack path. */
function hasSymlinkAncestor(root, target) {
  let cur = resolve(target);
  const stop = resolve(root);
  while (cur.length > stop.length) {
    try {
      if (lstatSync(cur).isSymbolicLink()) return true;
    } catch {
      return true; // unreadable link segment — treat as unsafe
    }
    const parent = resolve(cur, '..');
    if (parent === cur) break;
    cur = parent;
  }
  return false;
}

/** F03: decode-free image dimension probe — PNG IHDR / WebP VP8X-VP8-VP8L headers. */
export function probeImageSize(buf) {
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { format: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X') {
      const w = 1 + ((buf[24] | (buf[25] << 8) | (buf[26] << 16)) >>> 0);
      const h = 1 + ((buf[27] | (buf[28] << 8) | (buf[29] << 16)) >>> 0);
      return { format: 'webp', width: w, height: h };
    }
    if (chunk === 'VP8 ') {
      return { format: 'webp', width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === 'VP8L') {
      // VP8L payload: byte 20 is the 0x2F signature, dims start at byte 21 —
      // 14-bit width-1, 14-bit height-1 (LSB first). Reading from byte 20 would
      // fold the signature into the width (real-file regression found in M5).
      const bits = buf.readUInt32LE(21);
      return { format: 'webp', width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
  }
  return { format: 'unknown', width: null, height: null };
}

export function scanPackRoots(roots, log = { write() {} }) {
  const registry = [];
  const seenPackIds = new Set(); // F04 closeout: duplicate IDs across ALL roots (first wins)
  for (const rootEntry of roots) {
    const root = typeof rootEntry === 'string' ? rootEntry : rootEntry.path;
    const trusted = typeof rootEntry === 'object' && rootEntry.trusted === true; // bundled repo packs may omit integrity
    for (const dir of []) { /* placeholder to keep shape */ }
    let entries = [];
    let rootReal = null;
    try {
      if (!existsSync(root)) continue;
      rootReal = realpathSync(root);
      entries = readdirSync(root, { withFileTypes: true })
        .filter((e) => e.isDirectory() && !e.isSymbolicLink()) // F05: no symlinked pack dirs
        .map((e) => e.name);
    } catch (err) {
      log.write('pack-scan-failed', { root, error: String(err?.message ?? err) });
      continue;
    }
    for (const dir of entries) {
      const packRoot = join(root, dir);
      const manifestPath = join(packRoot, 'dsh', 'character.manifest.json');
      if (!existsSync(manifestPath)) continue;
      // F05/F04: realpath containment for the whole pack tree (public root AND pack root)
      if (!withinRoot(rootReal, packRoot) || hasSymlinkAncestor(rootReal, packRoot)) {
        log.write('pack-path-unsafe', { packRoot });
        continue;
      }
      let packRootReal;
      try {
        packRootReal = realpathSync(packRoot);
      } catch {
        log.write('pack-path-unsafe', { packRoot, reason: 'realpath-failed' });
        continue;
      }
      // F04: the manifest FILE itself — must be a regular, non-linked file inside its pack
      if (!withinRoot(packRootReal, manifestPath) || hasSymlinkAncestor(packRootReal, manifestPath)) {
        log.write('pack-manifest-path-unsafe', { packRoot });
        continue;
      }
      try {
        const mStat = lstatSync(manifestPath);
        if (mStat.isSymbolicLink()) {
          log.write('pack-manifest-path-unsafe', { packRoot, reason: 'symlink' });
          continue;
        }
      } catch {
        continue;
      }
      let manifest;
      try {
        const stat = statSync(manifestPath);
        if (!stat.isFile() || stat.size > MAX_MANIFEST_BYTES) {
          log.write('pack-manifest-oversize', { packRoot, size: stat.size, limit: MAX_MANIFEST_BYTES });
          continue;
        }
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
      // F04 closeout: duplicate pack ids across ALL roots — first valid wins; later copies isolated
      if (seenPackIds.has(manifest.id)) {
        log.write('pack-id-duplicate', { packRoot, packId: manifest.id });
        continue;
      }
      seenPackIds.add(manifest.id);
      const spriteRel = manifest.packFormat.spritesheet; // validated relative, no traversal
      const spritePath = join(packRoot, spriteRel);
      if (!existsSync(spritePath)) {
        log.write('pack-sprite-missing', { packRoot, spriteRel });
        continue;
      }
      // F04: sprite containment is enforced against the PACK root (not just the public root)
      if (!withinRoot(packRootReal, spritePath) || hasSymlinkAncestor(packRootReal, spritePath)) {
        log.write('pack-sprite-path-unsafe', { packRoot, spriteRel });
        continue;
      }
      try {
        if (lstatSync(spritePath).isSymbolicLink()) {
          log.write('pack-sprite-path-unsafe', { packRoot, spriteRel, reason: 'symlink' });
          continue;
        }
      } catch {
        continue;
      }
      try {
        const sStat = statSync(spritePath);
        if (!sStat.isFile() || sStat.size > MAX_SPRITE_BYTES) {
          log.write('pack-sprite-oversize', { packRoot, size: sStat.size, limit: MAX_SPRITE_BYTES });
          continue;
        }
        // F04 closeout: decode-free header dimension check (never trust the extension)
        const head = readFileSync(spritePath).subarray(0, 64);
        const dims = probeImageSize(head.length < sStat.size ? head : readFileSync(spritePath));
        if (dims.format === 'unknown') {
          log.write('pack-sprite-format-unknown', { packRoot, spriteRel });
          continue;
        }
        if (dims.width > 8192 || dims.height > 8192) {
          log.write('pack-sprite-dimensions-oversize', { packRoot, width: dims.width, height: dims.height });
          continue;
        }
      } catch (err) {
        log.write('pack-sprite-stat-failed', { packRoot, error: String(err?.message ?? err) });
        continue;
      }
      // atlas dimension budget from manifest (decoded-size check happens at load)
      const atlasPixels = manifest.atlas.cell.width * manifest.atlas.cell.height *
        manifest.atlas.framesPerRow.length * Math.max(...manifest.atlas.framesPerRow);
      const atlasCols = Math.max(...manifest.atlas.framesPerRow);
      const atlasW = atlasCols * manifest.atlas.cell.width;
      const atlasH = manifest.atlas.framesPerRow.length * manifest.atlas.cell.height;
      if (atlasW * atlasH > MAX_ATLAS_PIXELS) {
        log.write('pack-atlas-oversize', { packRoot, atlasW, atlasH });
        continue;
      }
      // optional integrity check (declared sha256 must match the file on disk)
      // closeout T3: EXTERNAL packs (non-bundled roots) MUST declare a verified
      // integrity hash — unverified external packs are refused by default.
      let integrity = 'unverified';
      if (!trusted && !(manifest.assets_integrity && manifest.assets_integrity[spriteRel])) {
        log.write('pack-unverified-external', { packRoot, policy: 'external packs require assets_integrity' });
        continue;
      }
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
        // DUAL-PACK-HOTFIX T1: declared identity wins; legacy filename-regex kept
        // for backward compatibility with packs that predate the character section.
        characterId: (manifest.character && manifest.character.id) || manifest.id.replace(/-(school|work|uniform|battle|default)$/, '') || manifest.id,
        characterLabel: (manifest.character && manifest.character.label) || null,
        formLabel: (manifest.character && manifest.character.formLabel) || formLabelOf(manifest),
        isWorkForm: manifest.character ? manifest.character.workForm === true : /work|战斗/.test(manifest.id + (manifest.displayName || '')),
        manifest,
        manifestPath,
        spritePath,
        spriteUrl: spritePath.replace(/\\/g, '/'),
        atlasWidth: atlasW,
        atlasHeight: atlasH,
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
