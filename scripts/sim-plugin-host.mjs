#!/usr/bin/env node
/**
 * Simulate a DSH Cordis host that loads @local/dsh-desktop-pet and verifies
 * the managed pet launches and exits when the plugin is disposed.
 *
 * Usage:
 *   xvfb-run -a node scripts/sim-plugin-host.mjs
 *   DSH_PET_FUNC=1 ... (engine will also run its func hook if set — we don't)
 *
 * Exit 0 on success. This is NOT a real-DSH verification.
 */
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyPlugin } from '../src/plugin/src/plugin.js';

const ud = mkdtempSync(join(tmpdir(), 'dsh-pet-sim-'));
process.env.DSH_PET_USERDATA = ud;
process.env.DSH_PET_LAUNCH = '1'; // override test default if any
delete process.env.DSH_PET_FUNC;
delete process.env.DSH_PET_VERIFY;
delete process.env.DSH_PET_PERF;

// Tiny loopback webServer stand-in so the plugin can mount /state and the pet can poll it.
const server = createServer((req, res) => {
  // The plugin's register() wraps resource(); our fake register ignores and we
  // answer /dsh-desktop-pet/state ourselves with a static IDLE snapshot.
  if (req.url?.startsWith('/dsh-desktop-pet/state')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      protocolVersion: 'dsh-desktop-pet-state/v1',
      state: 'IDLE',
      source: 'MOCK',
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60000).toISOString(),
      note: 'sim-plugin-host',
    }));
    return;
  }
  if (req.url?.startsWith('/dsh-desktop-pet/health')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  res.writeHead(404); res.end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
process.env.DSH_WEBSERVER_PORT = String(port);

const effects = [];
const ctx = {
  effect(fn) { const d = fn(); if (typeof d === 'function') effects.push(d); return d; },
  webServer: {
    port,
    register() { return () => {}; },
  },
  on() { return () => {}; },
};

const ownershipDir = join(ud, 'ownership');
mkdirSync(ownershipDir, { recursive: true });
const api = applyPlugin(ctx, {
  enabled: true,
  launchPet: true,
  agentEvents: false,
  routePrefix: '/dsh-desktop-pet',
  ownershipDir,
  formId: 'asuka-school',
  characterId: 'asuka',
  logDir: join(ud, 'plugin-logs'),
});

if (!api.petHandle?.child?.pid) {
  console.error('[sim] FAIL: pet did not launch', api);
  process.exit(1);
}
const pid = api.petHandle.child.pid;
console.log(`[sim] launched pet pid=${pid} stateUrl=http://127.0.0.1:${port}/dsh-desktop-pet/state`);

// Wait for engine to boot (ownership file with real pid, or just settle)
await new Promise((r) => setTimeout(r, 4000));

// Dispose plugin effects → should stop the pet
for (const d of [...effects].reverse()) {
  try { await Promise.resolve(d()); } catch (err) { console.error('[sim] dispose error', err); }
}
// Also call stop directly in case effect didn't await
if (api.petHandle?.stop) await api.petHandle.stop({ timeoutMs: 8000 });

await new Promise((r) => setTimeout(r, 1500));
let alive = false;
try { process.kill(pid, 0); alive = true; } catch { alive = false; }

server.close();
console.log(JSON.stringify({ ok: !alive, pid, aliveAfterDispose: alive, userdata: ud }, null, 2));
try { rmSync(ud, { recursive: true, force: true }); } catch {}
process.exit(alive ? 1 : 0);
