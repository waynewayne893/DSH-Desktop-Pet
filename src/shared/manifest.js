/**
 * Character manifest v1 validation — dsh-desktop-pet/character-manifest-v1.
 *
 * Defense posture (GOAL-01 M3 T4): a character pack is DATA ONLY — no code
 * execution capability. Validation rejects: absolute paths, path traversal
 * (`..`, backslashes, drive letters, leading `/`), non-image sprite targets,
 * malformed ids/versions, oversized frame tables, unknown top-level keys.
 *
 * Pure module — unit-tested with node --test.
 */

const ID_RE = /^[a-z0-9-]{2,32}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const KNOWN_TOP_KEYS = Object.freeze([
  '$schema', 'id', 'displayName', 'version', 'packFormat', 'atlas', 'states', 'window', 'interaction', 'requirements', 'assets_integrity', 'source',
  'character', // DUAL-PACK-HOTFIX T1: declared identity { id, label, formLabel, workForm? }
]);
const KNOWN_STATE_KEYS = Object.freeze([
  'fallback', 'idle', 'working', 'error', 'waiting', 'review', 'moving', 'movingLeft', 'waving', 'jumping', 'gaze',
]);
const MAX_FRAMES_PER_ROW = 64;
const MAX_ROWS = 64;
const IMAGE_EXT_RE = /\.(png|webp)$/i;

export function validateManifest(m) {
  const errors = [];
  const fail = (msg) => errors.push(msg);

  if (!m || typeof m !== 'object' || Array.isArray(m)) {
    return { ok: false, errors: ['manifest must be a JSON object'] };
  }
  for (const key of Object.keys(m)) {
    if (!KNOWN_TOP_KEYS.includes(key)) fail(`unknown top-level key: ${key}`);
  }
  if (typeof m.id !== 'string' || !ID_RE.test(m.id)) fail(`id must match ${ID_RE}`);
  if (typeof m.displayName !== 'string' || m.displayName.length === 0 || m.displayName.length > 64) fail('displayName must be 1..64 chars');
  if (typeof m.version !== 'string' || !SEMVER_RE.test(m.version)) fail('version must be semver (x.y.z[-pre])');

  // packFormat.spritesheet: relative, in-bounds image path (no traversal, no absolute)
  const sp = m.packFormat && typeof m.packFormat === 'object' ? m.packFormat.spritesheet : undefined;
  if (typeof sp !== 'string' || sp.length === 0) fail('packFormat.spritesheet required');
  else {
    if (!IMAGE_EXT_RE.test(sp)) fail(`spritesheet must be .png/.webp: ${sp}`);
    if (sp.includes('\\')) fail('spritesheet path must use forward slashes');
    if (sp.includes('..')) fail('spritesheet path must not contain ".."');
    if (sp.startsWith('/') || /^[a-zA-Z]:/.test(sp)) fail('spritesheet path must be relative');
    if (sp.split('/').includes('')) fail('spritesheet path must not contain empty segments');
  }
  const svn = m.packFormat && m.packFormat.spriteVersionNumber;
  if (svn !== 2) fail('packFormat.spriteVersionNumber must be 2 (v2 atlas protocol)');

  // atlas
  const atlas = m.atlas;
  if (!atlas || typeof atlas !== 'object') fail('atlas section required');
  else {
    const cw = atlas.cell && atlas.cell.width, ch = atlas.cell && atlas.cell.height;
    if (!Number.isInteger(cw) || cw < 8 || cw > 2048) fail('atlas.cell.width out of 8..2048');
    if (!Number.isInteger(ch) || ch < 8 || ch > 2048) fail('atlas.cell.height out of 8..2048');
    if (!Array.isArray(atlas.framesPerRow) || atlas.framesPerRow.length < 1 || atlas.framesPerRow.length > MAX_ROWS) {
      fail(`atlas.framesPerRow must be 1..${MAX_ROWS} rows`);
    } else if (atlas.framesPerRow.some((n) => !Number.isInteger(n) || n < 1 || n > MAX_FRAMES_PER_ROW)) {
      fail(`atlas.framesPerRow values must be 1..${MAX_FRAMES_PER_ROW}`);
    }
  }

  // states
  const st = m.states;
  if (!st || typeof st !== 'object') fail('states section required');
  else {
    for (const key of Object.keys(st)) {
      if (!KNOWN_STATE_KEYS.includes(key)) fail(`unknown states key: ${key}`);
    }
    const fb = st.fallback;
    const rows = Array.isArray(atlas?.framesPerRow) ? atlas.framesPerRow.length : null;
    if (!fb || typeof fb.row !== 'number') fail('states.fallback.row required');
    // closeout T3: state rows must reference EXISTING atlas rows (fallback included)
    if (rows !== null && fb && Number.isInteger(fb.row) && fb.row >= rows) fail(`states.fallback.row ${fb.row} outside atlas (${rows} rows)`);
    if (st.gaze && !(Array.isArray(st.gaze.rows) && st.gaze.rows.length === 2)) fail('states.gaze.rows must be [rowA,rowB]');
    if (st.gaze && Array.isArray(st.gaze.rows) && rows !== null && st.gaze.rows.some((r) => !Number.isInteger(r) || r < 0 || r >= rows)) {
      fail('states.gaze.rows must reference existing atlas rows');
    }
    // 16 directions need >= 8 valid frames on each gaze row
    if (st.gaze && Array.isArray(st.gaze.rows) && rows !== null && st.gaze.rows.some((r) => Number.isInteger(r) && atlas.framesPerRow[r] < 8)) {
      fail('states.gaze.rows need >=8 frames per row for 16 directions');
    }
    if (st.gaze && !(Number.isFinite(st.gaze.sectorDegrees) && st.gaze.sectorDegrees >= 1 && st.gaze.sectorDegrees <= 90)) {
      fail('states.gaze.sectorDegrees must be 1..90');
    }
    // released-skins adaptation: gaze frame ordering convention.
    // 'math-ccw' (legacy default): frame 0 = pointer to the east, counter-clockwise.
    // 'compass-cw' (Codex Pets v2 / rei v2 protocol): frame 0 = up (000°), clockwise, 090° = screen-right.
    if (st.gaze && st.gaze.convention !== undefined && !['math-ccw', 'compass-cw'].includes(st.gaze.convention)) {
      fail('states.gaze.convention must be "math-ccw" or "compass-cw"');
    }
    for (const key of KNOWN_STATE_KEYS) {
      const s = st[key];
      if (!s || key === 'gaze') continue;
      if (typeof s.row !== 'number' || !Number.isInteger(s.row) || s.row < 0) fail(`states.${key}.row must be a non-negative integer`);
      else if (rows !== null && s.row >= rows) fail(`states.${key}.row ${s.row} outside atlas (${rows} rows)`);
      if (s.repeat !== undefined && (!Number.isInteger(s.repeat) || s.repeat < 1 || s.repeat > 10)) fail(`states.${key}.repeat must be 1..10`);
    }
  }

  // assets_integrity: keys are relative filenames, values are 64-hex sha256
  const ai = m.assets_integrity;
  if (ai !== undefined) {
    if (!ai || typeof ai !== 'object' || Array.isArray(ai)) fail('assets_integrity must be an object');
    else {
      for (const [file, hash] of Object.entries(ai)) {
        if (typeof file !== 'string' || file.includes('..') || file.includes('\\') || /^[a-zA-Z]:/.test(file)) fail(`assets_integrity key looks unsafe: ${file}`);
        if (!/^[0-9a-f]{64}$/.test(hash)) fail(`assets_integrity[${file}] must be 64-hex sha256`);
      }
    }
  }

  // character identity (DUAL-PACK-HOTFIX T1): declared grouping beats filename regex.
  // { id: 'rei', label: '绫波丽', formLabel: '黑色战斗服', workForm?: true }
  const chr = m.character;
  if (chr !== undefined) {
    if (!chr || typeof chr !== 'object' || Array.isArray(chr)) fail('character must be an object');
    else {
      if (typeof chr.id !== 'string' || !ID_RE.test(chr.id)) fail('character.id must match ' + ID_RE);
      if (chr.label !== undefined && (typeof chr.label !== 'string' || chr.label.length === 0 || chr.label.length > 64)) fail('character.label must be 1..64 chars');
      if (chr.formLabel !== undefined && (typeof chr.formLabel !== 'string' || chr.formLabel.length > 32)) fail('character.formLabel must be a string <=32 chars');
      if (chr.workForm !== undefined && typeof chr.workForm !== 'boolean') fail('character.workForm must be boolean');
    }
  }

  // source (GOAL M3 T4): provenance + rights declaration — a string→string map
  const source = m.source;
  if (source !== undefined) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) fail('source must be an object of string fields');
    else {
      for (const [k, v] of Object.entries(source)) {
        if (typeof k !== 'string' || k.length === 0 || k.length > 64) fail(`source key out of 1..64 chars: ${k}`);
        if (typeof v !== 'string' || v.length > 512) fail(`source[${k}] must be a string ≤512 chars`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
