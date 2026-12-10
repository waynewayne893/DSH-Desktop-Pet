import { loadConfig } from './config.js';
import { createStateStore, PROTOCOL_VERSION, STATES } from './state.js';
import { createAgentAggregator } from './agents.js';
import { createLogger } from './logger.js';
import { failIf } from './errors.js';
import { launchPetEngine } from './launcher.js';

const NAME = '@local/dsh-desktop-pet';
const VERSION = '0.2.0-rc.4';
const applied = new WeakSet(); // duplicate-application guard (per ctx; cleared on dispose — F05 reload)

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export function applyPlugin(ctx, rawConfig) {
  failIf(!ctx || typeof ctx !== 'object', 'HOST_UNAVAILABLE', 'a Cordis context is required');
  failIf(typeof ctx.effect !== 'function', 'EFFECT_UNAVAILABLE', 'ctx.effect is required');
  failIf(!ctx.webServer || typeof ctx.webServer.register !== 'function', 'WEBSERVER_UNAVAILABLE', 'the webServer service is required');
  failIf(applied.has(ctx), 'ALREADY_APPLIED', 'this plugin is already applied to the current context');
  applied.add(ctx);

  let config;
  try {
    config = loadConfig(rawConfig);
  } catch (err) {
    applied.delete(ctx); // G02-F05: a failed init must not poison the reload guard
    throw err;
  }
  if (!config.enabled) {
    applied.delete(ctx); // disabled apply is not an application — keep the context reloadable
    return { configured: false };
  }

  const log = createLogger({ dir: config.logDir, name: 'plugin' });
  const stateStore = createStateStore();
  const startedAt = Date.now();

  // F04 probe record: enumerate ctx service keys (names only — never values).
  const ctxServices = Object.keys(ctx).filter((k) => typeof k === 'string');
  // Probe A/B (GOAL-01 M1): read-only typeof checks for candidate host services.
  // Accessing unknown Cordis ctx keys can throw — each check is isolated.
  const CANDIDATE_SERVICES = [
    'electron', 'desktopHost', 'windowManager', 'window', 'windows',
    'events', 'eventBus', 'bus', 'sessions', 'session', 'tasks', 'taskEvents',
    'conversation', 'tools', 'logger', 'webServer', 'effect',
  ];
  const serviceProbe = {};
  for (const key of CANDIDATE_SERVICES) {
    try {
      serviceProbe[key] = typeof ctx[key];
    } catch {
      serviceProbe[key] = 'access-thrown';
    }
  }
  // Probe B detail: surface names of the observed `events` service (names only).
  let eventsIntrospection = null;
  try {
    if (ctx.events && typeof ctx.events === 'object') {
      const own = Object.keys(ctx.events);
      const proto = Object.getOwnPropertyNames(Object.getPrototypeOf(ctx.events) ?? {});
      eventsIntrospection = { ownKeys: own, protoMembers: proto.slice(0, 60) };
    }
  } catch (error) {
    eventsIntrospection = { error: String(error?.message ?? error) };
  }
  log.write('service-probe', { serviceProbe, ctxServices, eventsIntrospection });

  stateStore.setState({ state: 'UNAVAILABLE', source: 'UNAVAILABLE', note: 'plugin started; no agent signal yet' });

  const routes = {
    health: () => json({
      ok: true,
      name: NAME,
      version: VERSION,
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      pid: process.pid,
      stateSource: config.stateSource,
    }),
    version: () => json({
      name: NAME,
      version: VERSION,
      protocol: PROTOCOL_VERSION,
      states: STATES,
      ctxServices,
    }),
    state: () => json(stateStore.snapshot()),
    probe: () => json({
      name: NAME,
      note: 'read-only typeof probe of candidate host services; values are type names only',
      ctxOwnKeys: ctxServices,
      serviceProbe,
      eventsIntrospection,
    }),
  };

  let mounted = 0;
  try {
    // Single prefix mount with internal dispatch — mirrors the dsh-eva-skins
    // working pattern (kind:"prefix" + resource(request) -> Response). The
    // earlier 3x kind:"exact" two-segment routes never resolved on the host
    // (PROJ-RT finding, M1 cycle 1).
    // F05: GET-only (405 otherwise); /probe requires config.probeEnabled
    // (diagnostics default OFF in production — service/type enumeration is not
    // needed at runtime).
    ctx.effect(() => {
      const unregister = ctx.webServer.register({
        kind: 'prefix',
        path: config.routePrefix,
        resource: (request) => {
          if (request && typeof request.method === 'string' && request.method !== 'GET' && request.method !== 'HEAD') {
            return json({ error: 'method not allowed' }, 405);
          }
          const { pathname } = new URL(request.url);
          const suffix = pathname.replace(/\/+$/, '').slice(config.routePrefix.length) || '/';
          if (suffix === '/health') return routes.health();
          if (suffix === '/version') return routes.version();
          if (suffix === '/state') return routes.state();
          if (suffix === '/probe') {
            if (!config.probeEnabled) return json({ error: 'probe disabled (set config.probeEnabled=true for diagnostics)' }, 404);
            return routes.probe();
          }
          if (suffix === '/' || suffix === '') {
            return json({
              name: NAME,
              endpoints: config.probeEnabled ? ['/health', '/version', '/state', '/probe'] : ['/health', '/version', '/state'],
            });
          }
          return json({ error: 'not found' }, 404);
        },
      });
      // F05: dispose also clears the duplicate-application guard so the host can
      // reload/re-enable the plugin on the same context without a false ALREADY_APPLIED.
      return () => {
        try { unregister?.(); } catch {}
        applied.delete(ctx);
      };
    });
    mounted = 1;
  } catch (error) {
    log.write('mount-failed', { path: config.routePrefix, error: String(error?.message ?? error) });
  }

  // ---------- M3 T2 + GOAL-02 F07: real agent event adapter ----------
  // Host events (STATIC evidence from the DSH app bundle's own API catalog):
  //   'agent/status'  payload {agent, status: 'idle'|'running'}  @mode emit
  //   'agent/error'   payload {agent, error}
  //   'agent/created' / 'agent/disposed'  payload {agent}
  //   'approval/request' — permission requests (global timed overlay)
  // Scope-filtered dispatch: pass {global:true} to receive all agents.
  // Per-agent aggregation (F07): identity = payload.agent.id (host convention);
  // events without an id fold into 'unidentified' — never fabricated.
  // Payloads carry agent metadata only — never session text or user content.
  if (config.agentEvents) {
    let onFn = null;
    let via = null;
    try {
      if (typeof ctx.on === 'function') { onFn = ctx.on.bind(ctx); via = 'ctx.on'; }
      else if (ctx.events && typeof ctx.events.on === 'function') { onFn = ctx.events.on.bind(ctx.events); via = 'ctx.events.on'; }
    } catch (error) {
      log.write('agent-listener-access-failed', { error: String(error?.message ?? error) });
    }
    if (onFn) {
      try {
        const disposers = [];
        const aggregator = createAgentAggregator();
        const publish = () => {
          const agg = aggregator.aggregate();
          // REAL source only — the adapter is the sole REAL producer (F02).
          stateStore.setState({
            state: agg.state,
            source: 'REAL',
            ttlSec: agg.state === 'WORKING' ? 600 : 300,
            note: agg.note,
          });
        };
        let listen = null;
        try {
          listen = (event, map) => {
            disposers.push(onFn(event, (payload) => {
              try {
                map(payload);
                publish();
              } catch (err) {
                log.write('agent-event-handler-error', { event, error: String(err?.message ?? err) });
              }
            }, { global: true }));
          };
          listen('agent/status', (payload) => aggregator.onAgentStatus(payload));
          listen('agent/error', () => aggregator.onAgentError());
          listen('approval/request', () => aggregator.onApprovalRequest());
          listen('agent/created', (payload) => aggregator.onAgentCreated(payload));
          listen('agent/disposed', (payload) => aggregator.onAgentDisposed(payload));
        } catch (err) {
          // G02-F05: a mid-registration failure must not leak earlier listeners
          disposers.forEach((d) => { try { d(); } catch {} });
          throw err;
        }
        // F02 heartbeat: re-assert the aggregate so a long-lived WORKING task's
        // TTL is refreshed instead of silently decaying to UNAVAILABLE.
        const HEARTBEAT_MS = 30000;
        const heartbeat = setInterval(publish, HEARTBEAT_MS);
        if (typeof heartbeat.unref === 'function') heartbeat.unref();
        disposers.push(() => clearInterval(heartbeat));
        ctx.effect(() => () => disposers.forEach((d) => { try { d(); } catch {} }));
        log.write('agent-listeners-registered', { via, events: ['agent/status', 'agent/error', 'approval/request', 'agent/created', 'agent/disposed'], heartbeatMs: HEARTBEAT_MS });
      } catch (error) {
        log.write('agent-listener-register-failed', { error: String(error?.message ?? error) });
      }
    } else {
      log.write('agent-listener-unavailable', { note: 'no ctx.on/events.on reachable' });
    }
  }

  // ---------- Managed pet launch (t42u; fixed-path only) ----------
  let petHandle = null;
  if (config.launchPet !== false && process.env.DSH_PET_LAUNCH !== '0') {
    try {
      petHandle = launchPetEngine({ ctx, config, log, ownerId: `dsh-desktop-pet-${process.pid}` });
      ctx.effect(() => () => {
        // Dispose: close stdin so the engine self-exits; never kill-by-name.
        try { petHandle?.stop?.({ timeoutMs: 5000 }); } catch (err) {
          log.write('pet-stop-error', { error: String(err?.message ?? err) });
        }
        petHandle = null;
      });
    } catch (err) {
      log.write('pet-launch-failed', { error: String(err?.message ?? err) });
      // Plugin stays up even if the pet fails to start — state API still useful.
    }
  } else {
    log.write('pet-launch-skipped', { reason: 'launchPet=false' });
  }

  log.write('plugin-ready', { mounted, prefix: config.routePrefix, launchPet: config.launchPet !== false, petPid: petHandle?.child?.pid ?? null });

  return {
    configured: true,
    mounted,
    endpoints: ['/health', '/version', '/state', '/probe'],
    stateStore,
    logger: log,
    petHandle,
    /** test/ops hook: set state through the protocol entry (never exposed over HTTP write). */
    setState: (update) => stateStore.setState(update),
  };
}
