import { failIf } from './errors.js';

/**
 * Runtime configuration schema for @local/dsh-desktop-pet.
 * Strict allowlist: unknown keys are rejected (defense against typo'd profile patches).
 */
const SCHEMA = {
  enabled: { type: 'boolean', default: true },
  routePrefix: { type: 'string', default: '/dsh-desktop-pet' },
  stateSource: { type: 'enum', enum: ['MOCK', 'REAL', 'UNAVAILABLE'], default: 'MOCK' },
  agentEvents: { type: 'boolean', default: true },
  probeEnabled: { type: 'boolean', default: false }, // F05: diagnostics off in production
  logDir: { type: 'string', optional: true },
  ownershipDir: { type: 'string', optional: true },
};

const PREFIX_RE = /^\/[a-z0-9][a-z0-9-]{1,63}$/;

export function loadConfig(raw) {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  for (const key of Object.keys(input)) {
    failIf(!(key in SCHEMA), 'INVALID_CONFIG', `unknown config key: ${key}`);
  }
  const config = {};
  for (const [key, rule] of Object.entries(SCHEMA)) {
    const value = input[key] === undefined ? rule.default : input[key];
    if (value === undefined || value === null) continue; // optional field absent
    switch (rule.type) {
      case 'boolean':
        failIf(typeof value !== 'boolean', 'INVALID_CONFIG', `${key} must be a boolean`);
        break;
      case 'enum':
        failIf(!rule.enum.includes(value), 'INVALID_CONFIG', `${key} must be one of ${rule.enum.join('|')}`);
        break;
      case 'string':
        failIf(typeof value !== 'string', 'INVALID_CONFIG', `${key} must be a string`);
        if (key === 'routePrefix') {
          failIf(!PREFIX_RE.test(value), 'INVALID_CONFIG', 'routePrefix must match /^\\/[a-z0-9][a-z0-9-]{1,63}$/');
          failIf(value === '/health' || value === '/state' || value === '/version', 'INVALID_CONFIG', 'routePrefix must not shadow top-level host routes');
        }
        break;
      default:
        break;
    }
    config[key] = value;
  }
  return config;
}
