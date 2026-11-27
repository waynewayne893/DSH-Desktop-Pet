import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../../src/plugin/src/config.js';

test('defaults are applied', () => {
  const c = loadConfig({});
  assert.equal(c.enabled, true);
  assert.equal(c.routePrefix, '/dsh-desktop-pet');
  assert.equal(c.stateSource, 'MOCK');
});

test('unknown keys are rejected', () => {
  assert.throws(() => loadConfig({ evil: 1 }), /unknown config key: evil/);
});

test('routePrefix validation', () => {
  assert.throws(() => loadConfig({ routePrefix: 'no-slash' }), /routePrefix/);
  assert.throws(() => loadConfig({ routePrefix: '/Bad_Upper' }), /routePrefix/);
  assert.throws(() => loadConfig({ routePrefix: '/health' }), /shadow top-level/);
  const ok = loadConfig({ routePrefix: '/my-pet-2' });
  assert.equal(ok.routePrefix, '/my-pet-2');
});

test('stateSource enum enforced', () => {
  assert.throws(() => loadConfig({ stateSource: 'SOMETHING' }), /stateSource/);
  assert.equal(loadConfig({ stateSource: 'REAL' }).stateSource, 'REAL');
});

test('enabled=false passes through', () => {
  assert.equal(loadConfig({ enabled: false }).enabled, false);
});
