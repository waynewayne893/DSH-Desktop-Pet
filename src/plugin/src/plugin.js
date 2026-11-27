import { loadConfig } from './config.js';
import { createStateStore, PROTOCOL_VERSION, STATES } from './state.js';
import { createLogger } from './logger.js';
import { failIf } from './errors.js';

const NAME = '@local/dsh-desktop-pet';
const VERSION = '0.2.0-alpha.2';
const applied = new WeakSet(); // duplicate-application guard (per ctx)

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

  const config = loadConfig(rawConfig);
  if (!config.enabled) return { configured: false };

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
    ctx.effect(() =>
      ctx.webServer.register({
        kind: 'prefix',
        path: config.routePrefix,
        resource: (request) => {
          const { pathname } = new URL(request.url);
          const suffix = pathname.replace(/\/+$/, '').slice(config.routePrefix.length) || '/';
          if (suffix === '/health') return routes.health();
          if (suffix === '/version') return routes.version();
          if (suffix === '/state') return routes.state();
          if (suffix === '/probe') return routes.probe();
          if (suffix === '/' || suffix === '') {
            return json({ name: NAME, endpoints: ['/health', '/version', '/state', '/probe'] });
          }
          return json({ error: 'not found' }, 404);
        },
      }),
    );
    mounted = 1;
  } catch (error) {
    log.write('mount-failed', { path: config.routePrefix, error: String(error?.message ?? error) });
  }

  // ---------- M3 T2: real agent event adapter (D7 probe findings) ----------
  // Host events (STATIC evidence from the DSH app bundle's own API catalog):
  //   'agent/status'  payload {agent, status: 'idle'|'running'}  @mode emit
  //   'agent/error'   payload {agent, error}
  //   'agent/created' / 'agent/disposed'  payload {agent}
  //   'approval/request' — permission requests (WAITING_APPROVAL)
  // Scope-filtered dispatch: pass {global:true} to receive all agents.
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
        const listen = (event, map) => {
          disposers.push(onFn(event, (payload) => {
            try {
              map(payload);
            } catch (err) {
              log.write('agent-event-handler-error', { event, error: String(err?.message ?? err) });
            }
          }, { global: true }));
        };
        listen('agent/status', ({ status } = {}) => {
          if (status === 'running') stateStore.setState({ state: 'WORKING', source: 'REAL', ttlSec: 300, note: 'agent/status running' });
          else if (status === 'idle') stateStore.setState({ state: 'IDLE', source: 'REAL', note: 'agent/status idle' });
          else stateStore.setState({ state: 'UNAVAILABLE', source: 'REAL', note: `agent/status ${String(status)}` });
        });
        listen('agent/error', () => stateStore.setState({ state: 'ERROR', source: 'REAL', ttlSec: 120, note: 'agent/error' }));
        listen('approval/request', () => stateStore.setState({ state: 'WAITING_APPROVAL', source: 'REAL', ttlSec: 600, note: 'approval/request' }));
        listen('agent/created', () => stateStore.setState({ state: 'IDLE', source: 'REAL', note: 'agent/created' }));
        listen('agent/disposed', () => stateStore.setState({ state: 'IDLE', source: 'REAL', note: 'agent/disposed' }));
        ctx.effect(() => () => disposers.forEach((d) => { try { d(); } catch {} }));
        log.write('agent-listeners-registered', { via, events: ['agent/status', 'agent/error', 'approval/request', 'agent/created', 'agent/disposed'] });
      } catch (error) {
        log.write('agent-listener-register-failed', { error: String(error?.message ?? error) });
      }
    } else {
      log.write('agent-listener-unavailable', { note: 'no ctx.on/events.on reachable' });
    }
  }

  log.write('plugin-ready', { mounted, prefix: config.routePrefix });

  return {
    configured: true,
    mounted,
    endpoints: ['/health', '/version', '/state', '/probe'],
    stateStore,
    logger: log,
    /** test/ops hook: set state through the protocol entry (never exposed over HTTP write). */
    setState: (update) => stateStore.setState(update),
  };
}
