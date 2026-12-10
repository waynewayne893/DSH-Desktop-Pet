import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPlugin } from '../../src/plugin/src/plugin.js';

/** Minimal mock Cordis ctx: captures ctx.on registrations, records effects. */
function mockCtx({ onThrows = false } = {}) {
  const listeners = new Map(); // event -> [handler]
  const effects = []; // disposers returned by effect callbacks (cordis runs them immediately)
  const routes = new Map();
  const ctx = {
    effect(fn) { const r = fn(); effects.push(r); return r; },
    webServer: {
      register(spec) {
        routes.set(spec.path, spec.resource);
        return () => routes.delete(spec.path);
      },
    },
    get on() {
      if (onThrows) throw new Error('proxy access-thrown');
      return (event, handler, opts) => {
        if (!listeners.has(event)) listeners.set(event, []);
        listeners.get(event).push(handler);
        return () => {
          const arr = listeners.get(event);
          const i = arr.indexOf(handler);
          if (i >= 0) arr.splice(i, 1);
        };
      };
    },
    __emit(event, payload) {
      for (const h of listeners.get(event) ?? []) h(payload);
    },
    __routes: routes,
    __effects: effects,
    __listeners: listeners,
  };
  return ctx;
}

test('agent/status running -> WORKING/REAL, idle -> IDLE/REAL', () => {
  const ctx = mockCtx();
  const api = applyPlugin(ctx, { logDir: undefined });
  assert.equal(api.configured, true);
  assert.ok(ctx.__listeners.get('agent/status'), 'listener registered');
  ctx.__emit('agent/status', { status: 'running' });
  let s = api.stateStore.snapshot();
  assert.equal(s.state, 'WORKING');
  assert.equal(s.source, 'REAL');
  ctx.__emit('agent/status', { status: 'idle' });
  s = api.stateStore.snapshot();
  assert.equal(s.state, 'IDLE');
  assert.equal(s.source, 'REAL');
});

test('agent/error -> ERROR/REAL; error outranks approval while active (F07 priority)', () => {
  const ctx = mockCtx();
  const api = applyPlugin(ctx, {});
  ctx.__emit('agent/error', { error: new Error('x') });
  assert.equal(api.stateStore.snapshot().state, 'ERROR');
  ctx.__emit('approval/request', {});
  assert.equal(api.stateStore.snapshot().state, 'ERROR'); // ERROR > WAITING_APPROVAL (same-tick)
  // TTL decay is covered with injected clocks in agents.test.mjs
});

test('unknown agent/status value degrades safely without throwing', () => {
  const ctx = mockCtx();
  const api = applyPlugin(ctx, {});
  ctx.__emit('agent/status', { status: 'warp-drive' });
  const s = api.stateStore.snapshot();
  // store invariant: UNAVAILABLE state always reports source UNAVAILABLE
  assert.equal(s.state, 'UNAVAILABLE');
  assert.equal(s.source, 'UNAVAILABLE');
});

test('malformed payloads never crash the host (handler isolation)', () => {
  const ctx = mockCtx();
  const api = applyPlugin(ctx, {});
  ctx.__emit('agent/status', undefined);
  ctx.__emit('agent/error', null);
  ctx.__emit('approval/request', 42);
  assert.ok(api.stateStore.snapshot().protocolVersion);
});

test('effect dispose removes all agent listeners (no residue)', () => {
  const ctx = mockCtx();
  const api = applyPlugin(ctx, {});
  assert.ok(ctx.__effects.length >= 2); // route mount disposer + agent listeners disposer
  // host teardown: run every registered disposer
  for (const d of ctx.__effects) { try { d(); } catch {} }
  const remainingHandlers = [...ctx.__listeners.values()].reduce((a, b) => a + b.length, 0);
  assert.equal(remainingHandlers, 0); // all handlers unsubscribed
  assert.equal(ctx.__routes.size, 0); // route mount also cleaned
});

test('agentEvents=false registers no listeners', () => {
  const ctx = mockCtx();
  applyPlugin(ctx, { agentEvents: false });
  assert.equal(ctx.__listeners.size, 0);
});

test('ctx.on access-throwing (fiber proxy) degrades without crash', () => {
  const ctx = mockCtx({ onThrows: true });
  const api = applyPlugin(ctx, {});
  assert.equal(api.configured, true); // still mounts routes
  assert.equal(ctx.__listeners.size, 0);
  assert.ok(ctx.__routes.size >= 1);
});
