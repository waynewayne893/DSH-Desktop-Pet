import { failIf } from './errors.js';

/**
 * Runtime configuration schema for @local/dsh-desktop-pet.
 * Strict allowlist: unknown keys are rejected (defense against typo'd profile patches).
 *
 * Launch security (t42u / GOAL-03 D1 relaxed): launchPet / formId / characterId / scale
 * are allowed. enginePath / electronPath / extraArgs and similar MUST NOT appear —
 * the launcher resolves those from the bundled package only.
 */
const SCHEMA = {
  enabled: { type: 'boolean', default: true },
  routePrefix: { type: 'string', default: '/dsh-desktop-pet' },
  stateSource: { type: 'enum', enum: ['MOCK', 'REAL', 'UNAVAILABLE'], default: 'MOCK' },
  agentEvents: { type: 'boolean', default: true },
  probeEnabled: { type: 'boolean', default: false },
  launchPet: { type: 'boolean', default: true }, // t42u: auto-start bundled engine when plugin enabled
  formId: { type: 'string', optional: true }, // e.g. asuka-school
  characterId: { type: 'string', optional: true }, // e.g. asuka
  scale: { type: 'number', optional: true }, // 0.5 .. 2.0
  logDir: { type: 'string', optional: true },
  ownershipDir: { type: 'string', optional: true },
};

const PREFIX_RE = /^\/[a-z0-9][a-z0-9-]{1,63}$/;
const ID_RE = /^[a-z0-9-]{2,32}$/;
const FORBIDDEN = new Set([
  'enginePath', 'electronPath', 'executable', 'command', 'cmd', 'args', 'extraArgs', 'shell', 'cwd',
]);

export function loadConfig(raw) {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  for (const key of Object.keys(input)) {
    failIf(FORBIDDEN.has(key), 'INVALID_CONFIG', `config key "${key}" is forbidden (fixed-path launcher)`);
    failIf(!(key in SCHEMA), 'INVALID_CONFIG', `unknown config key: ${key}`);
  }
  const config = {};
  for (const [key, rule] of Object.entries(SCHEMA)) {
    const value = input[key] === undefined ? rule.default : input[key];
    if (value === undefined || value === null) continue;
    switch (rule.type) {
      case 'boolean':
        failIf(typeof value !== 'boolean', 'INVALID_CONFIG', `${key} must be a boolean`);
        break;
      case 'enum':
        failIf(!rule.enum.includes(value), 'INVALID_CONFIG', `${key} must be one of ${rule.enum.join('|')}`);
        break;
      case 'number':
        failIf(typeof value !== 'number' || !Number.isFinite(value), 'INVALID_CONFIG', `${key} must be a finite number`);
        if (key === 'scale') failIf(value < 0.5 || value > 2.0, 'INVALID_CONFIG', 'scale must be 0.5..2.0');
        break;
      case 'string':
        failIf(typeof value !== 'string', 'INVALID_CONFIG', `${key} must be a string`);
        if (key === 'routePrefix') {
          failIf(!PREFIX_RE.test(value), 'INVALID_CONFIG', 'routePrefix must match /^\\/[a-z0-9][a-z0-9-]{1,63}$/');
          failIf(value === '/health' || value === '/state' || value === '/version', 'INVALID_CONFIG', 'routePrefix must not shadow top-level host routes');
        }
        if ((key === 'formId' || key === 'characterId') && value.length > 0) {
          failIf(!ID_RE.test(value), 'INVALID_CONFIG', `${key} must match ${ID_RE}`);
        }
        break;
      default:
        break;
    }
    config[key] = value;
  }
  return config;
}
