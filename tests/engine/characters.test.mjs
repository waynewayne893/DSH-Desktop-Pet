import { test } from 'node:test';
import assert from 'node:assert/strict';
import { probeImageSize, scanPackRoots } from '../../src/pet-engine/characters.js';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

// ---------- probeImageSize with REAL format headers ----------

function pngBuf(w, h) {
  const b = Buffer.alloc(24);
  b[0] = 0x89; b[1] = 0x50; b[2] = 0x4e; b[3] = 0x47;
  b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
  return b;
}
function riffHeader(chunk, payloadLen) {
  const head = Buffer.alloc(20);
  head.write('RIFF', 0, 'ascii');
  head.writeUInt32LE(12 + payloadLen, 4);
  head.write('WEBP', 8, 'ascii');
  head.write(chunk, 12, 'ascii');
  head.writeUInt32LE(payloadLen, 16);
  return head;
}
function vp8xBuf(w, h) {
  const b = Buffer.concat([riffHeader('VP8X', 10), Buffer.alloc(10)]);
  b[24] = (w - 1) & 0xff; b[25] = ((w - 1) >> 8) & 0xff; b[26] = ((w - 1) >> 16) & 0xff;
  b[27] = (h - 1) & 0xff; b[28] = ((h - 1) >> 8) & 0xff; b[29] = ((h - 1) >> 16) & 0xff;
  return b;
}
function vp8Buf(w, h) {
  const b = Buffer.concat([riffHeader('VP8 ', 10), Buffer.alloc(10)]);
  b.writeUInt16LE(w & 0x3fff, 26);
  b.writeUInt16LE(h & 0x3fff, 28);
  return b;
}
function vp8lBuf(w, h) {
  const b = Buffer.concat([riffHeader('VP8L', 12), Buffer.alloc(12)]);
  b[20] = 0x2f; // VP8L signature byte, dims start at byte 21 (real-file layout)
  const bits = ((w - 1) & 0x3fff) | (((h - 1) & 0x3fff) << 14);
  b.writeUInt32LE(bits, 21);
  return b;
}

test('T2: PNG header parsed (real IHDR layout)', () => {
  assert.deepEqual(probeImageSize(pngBuf(1536, 2288)), { format: 'png', width: 1536, height: 2288 });
});
test('T2: WebP VP8X header parsed (24-bit canvas size)', () => {
  assert.deepEqual(probeImageSize(vp8xBuf(1536, 2288)), { format: 'webp', width: 1536, height: 2288 });
});
test('T2: WebP VP8 header parsed (lossy frame dims)', () => {
  assert.deepEqual(probeImageSize(vp8Buf(192, 208)), { format: 'webp', width: 192, height: 208 });
});
test('T2: WebP VP8L header parsed correctly (14-bit LSB fields, was mis-decoded before closeout)', () => {
  // regression: old code read only 2 bytes with wrong shift -> 2288x2288 style corruption
  assert.deepEqual(probeImageSize(vp8lBuf(1536, 2288)), { format: 'webp', width: 1536, height: 2288 });
  assert.deepEqual(probeImageSize(vp8lBuf(100, 200)), { format: 'webp', width: 100, height: 200 });
});
test('T2: unknown format rejected', () => {
  assert.deepEqual(probeImageSize(Buffer.from('GIF89awhatever')), { format: 'unknown', width: null, height: null });
});

// ---------- scanPackRoots: cross-root duplicate IDs + trust policy ----------

function writePack(root, packId, { withIntegrity = true, spriteBytes = pngBuf(1536, 2288) } = {}) {
  const packRoot = join(root, packId);
  mkdirSync(join(packRoot, 'dsh'), { recursive: true });
  mkdirSync(join(packRoot, 'pack'), { recursive: true });
  writeFileSync(join(packRoot, 'pack', 'spritesheet.png'), spriteBytes);
  const manifest = {
    $schema: 'dsh-desktop-pet/character-manifest-v1',
    id: packId,
    displayName: packId,
    version: '1.0.0',
    packFormat: { spriteVersionNumber: 2, spritesheet: 'pack/spritesheet.png' },
    atlas: { cell: { width: 192, height: 208 }, framesPerRow: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2] },
    states: { fallback: { row: 0, loop: true }, idle: { row: 0, loop: true } },
    requirements: { minEngine: '0.1.0' },
  };
  if (withIntegrity) {
    manifest.assets_integrity = { 'pack/spritesheet.png': createHash('sha256').update(spriteBytes).digest('hex') };
  }
  writeFileSync(join(packRoot, 'dsh', 'character.manifest.json'), JSON.stringify(manifest), 'utf8');
  return packRoot;
}

test('T2: duplicate pack id across DIFFERENT roots is intercepted (first valid wins)', () => {
  const r1 = mkdtempSync(join(tmpdir(), 'dshpet-a-'));
  const r2 = mkdtempSync(join(tmpdir(), 'dshpet-b-'));
  try {
    writePack(r1, 'twin-pack', { withIntegrity: true });
    writePack(r2, 'twin-pack', { withIntegrity: true });
    const registry = scanPackRoots([
      { path: r1, trusted: true },
      { path: r2, trusted: true },
    ]);
    const twins = registry.filter((p) => p.packId === 'twin-pack');
    assert.equal(twins.length, 1, 'duplicate id across roots must load exactly once');
  } finally {
    rmSync(r1, { recursive: true, force: true });
    rmSync(r2, { recursive: true, force: true });
  }
});

test('T2: external (untrusted) pack without integrity hash is refused by default', () => {
  const r = mkdtempSync(join(tmpdir(), 'dshpet-ext-'));
  try {
    writePack(r, 'no-hash-pack', { withIntegrity: false });
    const registry = scanPackRoots([{ path: r, trusted: false }]);
    assert.equal(registry.length, 0, 'unverified external pack refused');
  } finally {
    rmSync(r, { recursive: true, force: true });
  }
});

test('T2: external pack WITH verified integrity hash loads', () => {
  const r = mkdtempSync(join(tmpdir(), 'dshpet-ext2-'));
  try {
    writePack(r, 'hashed-pack', { withIntegrity: true });
    const registry = scanPackRoots([{ path: r, trusted: false }]);
    assert.equal(registry.length, 1);
    assert.equal(registry[0].integrity, 'verified');
  } finally {
    rmSync(r, { recursive: true, force: true });
  }
});
