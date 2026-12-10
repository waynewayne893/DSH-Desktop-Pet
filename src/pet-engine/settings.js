/**
 * Engine settings persistence — corrupted-file safe (GOAL-01 M2 T5).
 *
 * Rules: unknown keys dropped; wrong types replaced with defaults; JSON parse
 * failure / unreadable file -> full defaults (never crash, never persist the
 * corrupted content back). Position null = "let the OS place the window".
 *
 * I/O defaults to node:fs; tests inject readers/writers (pure module).
 */

import { readFileSync as fsReadFileSync, writeFileSync as fsWriteFileSync, mkdirSync as fsMkdirSync } from 'node:fs';

export const DEFAULT_SETTINGS = Object.freeze({
  position: { x: null, y: null },          // restored on start; clamped to a visible display
  scale: 1.0,                              // 0.5 .. 2.0
  opacity: 1.0,                            // 0.2 .. 1.0
  characterId: 'asuka',                    // active character (bundled released skins; placeholder stays as fallback)
  formId: 'asuka-school',                       // active form (costume) within the character
  clickThrough: false,                     // MUST remain toggleable from tray (GOAL red line)
  paused: false,
  gazeEnabled: true,
  stateSource: 'manual',                   // manual | dsh (M3)
  stateUrl: null,                          // F03: configurable state endpoint
  workFormPref: {},                        // DUAL-HOTFIX T1: characterId -> preferred work packId                          // F03: configurable state endpoint; null = default loopback URL
});

const SCALE_MIN = 0.5, SCALE_MAX = 2.0;
const OPACITY_MIN = 0.2, OPACITY_MAX = 1.0;

export function sanitizeSettings(input) {
  const out = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  const s = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const num = (v, min, max, fallback) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
  const intOr = (v, fallback) => (Number.isFinite(v) ? Math.floor(v) : fallback); // tolerate float coords

  if (s.position && typeof s.position === 'object') {
    out.position.x = intOr(s.position.x, null);
    out.position.y = intOr(s.position.y, null);
  }
  out.scale = num(s.scale, SCALE_MIN, SCALE_MAX, DEFAULT_SETTINGS.scale);
  out.opacity = num(s.opacity, OPACITY_MIN, OPACITY_MAX, DEFAULT_SETTINGS.opacity);
  if (typeof s.characterId === 'string' && /^[a-z0-9-]{2,32}$/.test(s.characterId)) out.characterId = s.characterId;
  if (typeof s.formId === 'string' && s.formId.length > 0 && s.formId.length <= 32) out.formId = s.formId;
  if (typeof s.clickThrough === 'boolean') out.clickThrough = s.clickThrough;
  if (typeof s.paused === 'boolean') out.paused = s.paused;
  if (typeof s.gazeEnabled === 'boolean') out.gazeEnabled = s.gazeEnabled;
  if (s.stateSource === 'manual' || s.stateSource === 'dsh') out.stateSource = s.stateSource;
  // DUAL-HOTFIX T1: work-form preference map (characterId -> packId, strings only)
  if (s.workFormPref && typeof s.workFormPref === 'object' && !Array.isArray(s.workFormPref)) {
    for (const [k, v] of Object.entries(s.workFormPref)) {
      if (/^[a-z0-9-]{2,32}$/.test(k) && typeof v === 'string' && /^[a-z0-9-]{2,32}$/.test(v)) out.workFormPref[k] = v;
    }
  }
  // F03: configurable state endpoint — loopback-only http(s) URL or null (default)
  if (typeof s.stateUrl === 'string' && s.stateUrl.length > 0 && s.stateUrl.length <= 512) {
    try {
      const u = new URL(s.stateUrl);
      const host = u.hostname.toLowerCase();
      const loopback = host === '127.0.0.1' || host === 'localhost' || host === '::1';
      if (loopback) out.stateUrl = s.stateUrl; // non-loopback values are dropped (security default)
    } catch { /* invalid URL dropped */ }
  }
  return out;
}

export function loadSettings(file, { readFileSync = fsReadFileSync } = {}) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return { settings: sanitizeSettings(null), recovered: false, reason: 'missing' }; // first run — defaults, not a corruption
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { settings: sanitizeSettings(null), recovered: true, reason: 'unparseable' };
  }
  return { settings: sanitizeSettings(parsed), recovered: false, reason: null };
}

export function saveSettings(file, settings, { writeFileSync = fsWriteFileSync, mkdirSync = fsMkdirSync } = {}) {
  const clean = sanitizeSettings(settings);
  mkdirSync(file.replace(/[/\\][^/\\]+$/, '') || '.', { recursive: true });
  writeFileSync(file, JSON.stringify(clean, null, 2) + '\n', 'utf8');
  return true;
}
