import { Readable } from 'node:stream'
import { formatScalar } from '../../checks/gates/lib.ts'
import { registerCockpitRoutes, type CockpitRouteContext, type CockpitRouteRequest, type CockpitRouteResponse } from '../../packages/bizsim-pack/src/cockpit/routes.ts'

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

/** The host services a cockpit route observes, as the suites configure them. */
export interface InMemoryHostOptions {
  authReject?: ((req: CockpitRouteRequest) => unknown) | undefined
  logger?: unknown
  agents?: unknown
  workingDirectory?: unknown
  workspaceRegistry?: unknown
  workspaceController?: unknown
  defaultWorkspace?: { directoryName?: string | null; documentsDir?: string | null; home?: string } | undefined
}

/** The `fetch`-shaped adapter the suites call. */
export interface InMemoryFetch {
  (input: string | URL | Request, init?: RequestInit & { body?: unknown }): Promise<{
    ok: boolean
    status: number
    statusText: string
    headers: ReturnType<typeof makeResponseHeaders>
    text: () => Promise<string>
    json: () => Promise<Record<string, unknown>>
  }>
}

function normalizeHeaders(input: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (!input) return out
  if (typeof input === 'object' && input !== null && 'forEach' in input && typeof input.forEach === 'function') {
    (input as { forEach: (cb: (value: unknown, key: string) => void) => void }).forEach((value: unknown, key: string) => {
      out[key.toLowerCase()] = formatScalar(value)
    })
    return out
  }
  if (Array.isArray(input)) {
    for (const [key, value] of input as Array<[string, unknown]>) out[key.toLowerCase()] = formatScalar(value)
    return out
  }
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (value !== undefined) out[key.toLowerCase()] = formatScalar(value)
  }
  return out
}
/**
 * A standard `Headers`-shaped view over the response headers a route wrote.
 */
interface ResponseHeaders {
  get(key: string): string | null
  has(key: string): boolean
  entries(): IterableIterator<[string, string]>
}

function makeResponseHeaders(raw?: unknown): ResponseHeaders {
  const map = new Map<string, string>()
  for (const [k, v] of Object.entries((raw ?? {}) as Record<string, unknown>)) {
    map.set(k.toLowerCase(), formatScalar(v))
  }
  return {
    get: (key: string) => map.get(key.toLowerCase()) ?? null,
    has: (key: string) => map.has(key.toLowerCase()),
    entries: () => map.entries(),
  }
}

/**
 * Mount real `registerCockpitRoutes` in memory and expose a standard `fetch(url, init)`
 * adapter backed by real `http.IncomingMessage` / `http.ServerResponse`-shaped streams.
 */
export function createInMemoryHostFetch(options: InMemoryHostOptions = {}): {
  fetch: InMemoryFetch
  routes: Map<string, RouteHandler>
  dispose: () => void
} {
  const routes = new Map<string, RouteHandler>()
  const hostCtx: CockpitRouteContext = {
    connection: {
      admit: () => (options.authReject ? { rejection: 401 } : { peer: {} }),
    },
    webServer: {
      register(route) {
        routes.set(route.path, route.handler)
        return () => { routes.delete(route.path) }
      },
    },
    logger: options.logger ?? (() => ({ info() {}, warn() {}, error() {}, debug() {} })),
    get(serviceName: string) {
      if (serviceName === 'agents') return options.agents
      if (serviceName === 'workingDirectory') return options.workingDirectory
      if (serviceName === 'workspaceRegistry') return options.workspaceRegistry
      if (serviceName === 'workspaceController') return options.workspaceController
      return undefined
    },
  }
  const dispose = registerCockpitRoutes(hostCtx, {
    ...(options.defaultWorkspace ? { defaultWorkspace: options.defaultWorkspace } : {}),
  })

  const inMemoryFetch: InMemoryFetch = async (input, init = {}) => {
    const rawUrl = typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : formatScalar((input as { url?: unknown }).url ?? '/')
    const url = new URL(rawUrl, 'http://localhost')
    const handler = routes.get(url.pathname)
    if (!handler) {
      const body = JSON.stringify({ error: 'route not found', path: url.pathname })
      return {
        ok: false,
        status: 404,
        statusText: 'Not Found',
        headers: makeResponseHeaders({ 'content-type': 'application/json' }),
        async text() { return body },
        async json() { return JSON.parse(body) as Record<string, unknown> },
      }
    }

    interface MutableRequest extends Readable {
      url: string
      method: string
      headers: Record<string, string>
      socket: { remoteAddress: string }
    }
    const req = new Readable({ read() {} }) as MutableRequest
    req.url = `${url.pathname}${url.search}`
    req.method = formatScalar(init.method ?? (typeof input === 'object' && input !== null && 'method' in input ? input.method : undefined) ?? 'GET').toUpperCase()
    req.headers = normalizeHeaders(init.headers ?? (typeof input === 'object' && input !== null && 'headers' in input ? input.headers : undefined))
    req.socket = { remoteAddress: '127.0.0.1' }

    const bodyInit = init.body
    if (bodyInit !== undefined && bodyInit !== null) {
      const chunk: string | Buffer = typeof bodyInit === 'string'
        ? bodyInit
        : Buffer.isBuffer(bodyInit)
          ? bodyInit
          : Buffer.from(bodyInit instanceof ArrayBuffer ? new Uint8Array(bodyInit) : bodyInit as Uint8Array)
      req.push(chunk)
    }
    req.push(null)

    let finished = false
    let resolveDone: (value?: unknown) => void = () => {}
    const donePromise = new Promise((resolve) => { resolveDone = resolve })
    const chunks: Buffer[] = []
    const responseHeaders: Record<string, string> = {}

    const res: {
      statusCode: number
      headersSent: boolean
      setHeader(name: string, value: unknown): void
      getHeader(name: string): string | undefined
      writeHead(statusCode: number, headers?: Readonly<Record<string, string>>): unknown
      write(chunk?: unknown): boolean
      end(chunk?: unknown, encoding?: unknown, cb?: unknown): unknown
    } = {
      statusCode: 200,
      headersSent: false,
      setHeader(name, value) {
        responseHeaders[name.toLowerCase()] = formatScalar(value)
      },
      getHeader(name) {
        return responseHeaders[name.toLowerCase()]
      },
      writeHead(code, hdrs) {
        res.statusCode = code
        if (hdrs && typeof hdrs === 'object') {
          for (const [k, v] of Object.entries(hdrs)) {
            responseHeaders[k.toLowerCase()] = v
          }
        }
        res.headersSent = true
        return res
      },
      write(chunk) {
        if (chunk !== undefined && chunk !== null) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(formatScalar(chunk)))
        }
        return true
      },
      end(chunk, encoding, cb) {
        if (typeof chunk === 'function') {
          cb = chunk
        } else if (chunk !== undefined && chunk !== null) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(formatScalar(chunk), typeof encoding === 'string' ? encoding as BufferEncoding : 'utf8'))
        }
        res.headersSent = true
        finished = true
        if (typeof cb === 'function') (cb as () => void)()
        resolveDone()
        return res
      },
    }

    const handlerResult = handler(req, res)
    await Promise.all([
      Promise.resolve(handlerResult),
      finished ? Promise.resolve() : donePromise,
    ])

    const bodyText = Buffer.concat(chunks).toString('utf8')
    const status = res.statusCode || 200
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText: status === 200 ? 'OK' : String(status),
      headers: makeResponseHeaders(responseHeaders),
      async text() { return bodyText },
      async json() { return JSON.parse(bodyText) as Record<string, unknown> },
    }
  }

  return {
    fetch: inMemoryFetch,
    routes,
    dispose,
  }
}
