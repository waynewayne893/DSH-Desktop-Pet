import { loadConfig } from './config.js';
import { createStateStore, PROTOCOL_VERSION, STATES } from './state.js';
import { createLogger } from './logger.js';
import { failIf } from './errors.js';

const NAME = '@local/dsh-desktop-pet';
const VERSION = '0.1.0-alpha.1';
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
