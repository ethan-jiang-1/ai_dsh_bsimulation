import { Readable } from 'node:stream';
import { registerCockpitRoutes } from '../../packages/bizsim-pack/src/cockpit/routes.mjs';

function normalizeHeaders(input) {
  const out = {};
  if (!input) return out;
  if (typeof input.forEach === 'function') {
    input.forEach((value, key) => { out[String(key).toLowerCase()] = String(value); });
    return out;
  }
  if (Array.isArray(input)) {
    for (const [key, value] of input) out[String(key).toLowerCase()] = String(value);
    return out;
  }
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) out[String(key).toLowerCase()] = String(value);
  }
  return out;
}

function makeResponseHeaders(raw) {
  const map = new Map();
  for (const [k, v] of Object.entries(raw ?? {})) {
    map.set(String(k).toLowerCase(), String(v));
  }
  return {
    get: (key) => map.get(String(key).toLowerCase()) ?? null,
    has: (key) => map.has(String(key).toLowerCase()),
    entries: () => map.entries(),
  };
}

/**
 * Mount real `registerCockpitRoutes` in memory and expose a standard `fetch(url, init)`
 * adapter backed by real `http.IncomingMessage` / `http.ServerResponse`-shaped streams.
 */
export function createInMemoryHostFetch(options = {}) {
  const routes = new Map();
  const hostCtx = {
    connection: {
      requestRejection: () => options.authReject ?? undefined,
    },
    webServer: {
      register(route) {
        routes.set(route.path, route.handler);
        return () => { routes.delete(route.path); };
      },
    },
    logger: options.logger ?? (() => ({ info() {}, warn() {}, error() {}, debug() {} })),
    get(serviceName) {
      if (serviceName === 'agents') return options.agents;
      if (serviceName === 'workingDirectory') return options.workingDirectory;
      if (serviceName === 'workspaceRegistry') return options.workspaceRegistry;
      if (serviceName === 'workspaceController') return options.workspaceController;
      return undefined;
    },
  };
  const dispose = registerCockpitRoutes(hostCtx, {
    ...(options.defaultWorkspace ? { defaultWorkspace: options.defaultWorkspace } : {}),
  });

  async function inMemoryFetch(input, init = {}) {
    const rawUrl = typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : String(input?.url ?? '/');
    const url = new URL(rawUrl, 'http://localhost');
    const handler = routes.get(url.pathname);
    if (!handler) {
      const body = JSON.stringify({ error: 'route not found', path: url.pathname });
      return {
        ok: false,
        status: 404,
        statusText: 'Not Found',
        headers: makeResponseHeaders({ 'content-type': 'application/json' }),
        async text() { return body; },
        async json() { return JSON.parse(body); },
      };
    }

    const req = new Readable({ read() {} });
    req.url = `${url.pathname}${url.search}`;
    req.method = String(init.method ?? (typeof input === 'object' && input !== null && 'method' in input ? input.method : undefined) ?? 'GET').toUpperCase();
    req.headers = normalizeHeaders(init.headers ?? (typeof input === 'object' && input !== null && 'headers' in input ? input.headers : undefined));
    req.socket = { remoteAddress: '127.0.0.1' };

    const bodyInit = init.body;
    if (bodyInit !== undefined && bodyInit !== null) {
      req.push(typeof bodyInit === 'string' || Buffer.isBuffer(bodyInit) ? bodyInit : Buffer.from(bodyInit));
    }
    req.push(null);

    let finished = false;
    let resolveDone;
    const donePromise = new Promise((resolve) => { resolveDone = resolve; });
    const chunks = [];
    const responseHeaders = {};

    const res = {
      statusCode: 200,
      headersSent: false,
      setHeader(name, value) {
        responseHeaders[String(name).toLowerCase()] = String(value);
      },
      getHeader(name) {
        return responseHeaders[String(name).toLowerCase()];
      },
      writeHead(code, hdrs) {
        res.statusCode = code;
        if (hdrs && typeof hdrs === 'object') {
          for (const [k, v] of Object.entries(hdrs)) {
            responseHeaders[String(k).toLowerCase()] = String(v);
          }
        }
        res.headersSent = true;
        return res;
      },
      write(chunk) {
        if (chunk !== undefined && chunk !== null) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        return true;
      },
      end(chunk, encoding, cb) {
        if (typeof chunk === 'function') {
          cb = chunk;
        } else if (chunk !== undefined && chunk !== null) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === 'string' ? encoding : 'utf8'));
        }
        res.headersSent = true;
        finished = true;
        if (typeof cb === 'function') cb();
        resolveDone();
        return res;
      },
    };

    const handlerResult = handler(req, res);
    await Promise.all([
      Promise.resolve(handlerResult),
      finished ? Promise.resolve() : donePromise,
    ]);

    const bodyText = Buffer.concat(chunks).toString('utf8');
    const status = Number(res.statusCode) || 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText: status === 200 ? 'OK' : String(status),
      headers: makeResponseHeaders(responseHeaders),
      async text() { return bodyText; },
      async json() { return JSON.parse(bodyText); },
    };
  }

  return {
    fetch: inMemoryFetch,
    routes,
    dispose,
  };
}
