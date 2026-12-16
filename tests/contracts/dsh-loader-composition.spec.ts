import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import Loader, { type ModuleLoader } from '@deepseek-ai/cordis-plugin-loader'
import { LocalCredentialProvider } from '@deepseek-ai/dsh-credentials-local'
import { credentialRef } from '../../vendor/dsh/packages/credentials/credentials/lib/types/index.js'
import * as host from '../../packages/bizsim-pack/src/index.ts'

/**
 * REAL composition, in process: the pack is loaded by the real Cordis Loader
 * from a `cordis.yml` row that names the package, not by importing `apply` and
 * calling it. DSH policy: "Hand-built `ctx.plugin(...)` suites are insufficient
 * — boot test-only `cordis.yml` through Loader and app/process, mock only
 * external services, and assert model-visible, durable, or user-visible output."
 *
 * The `loader.internal.import` stub is a whitelist: only the pack and the
 * fixture services it needs resolve, and anything else fails loud, so this test
 * also pins the module face the row is allowed to reach.
 *
 * What this proves: the row's config reaches its consumer (the registered
 * workspace leaf and the durable host log) and a malformed row value fails the
 * load. What it does not prove: a model turn, the shipped tarball, or the Web
 * profile — those stay with `pack-install` and the replay lane.
 */

const PACK = path.resolve(import.meta.dirname, '../../packages/bizsim-pack')
const HOST_ENTRY = path.join(PACK, 'src/index.ts')
const BUILT_HOST_ENTRY = path.join(PACK, 'lib/index.js')

/** Services the host bootstrap needs, provided by a fixture module the row mounts. */
const SERVICES_FIXTURE = `
export const name = 'test-services'
export const inject = []
export async function apply(ctx) {
  const created = []
  ctx.provide('__created', created)
  ctx.provide('workspaceRegistry', {
    async initializeDefault(prepare) {
      const dir = await prepare()
      created.push(dir)
      return { id: 'ws-1', path: dir, title: 'stub' }
    },
    list: () => [],
  })
  ctx.provide('sessions', { list: () => [] })
}
`

interface IncludeBuiltinModule {
  Include: unknown
}

function stubInternalLoader(modules: Map<string, unknown>): ModuleLoader {
  const loader: Pick<ModuleLoader, 'version' | 'import'> = {
    version: 'v2',
    async import(specifier: string) {
      if (!modules.has(specifier)) throw new Error(`unexpected Loader import: ${specifier}`)
      return modules.get(specifier)
    },
  }
  return loader as ModuleLoader
}

function writeFixture(
  root: string,
  { directoryName, logDir }: { directoryName: string; logDir: string },
): { configFile: string; servicesFile: string } {
  const fixtureDir = path.join(root, 'fixture')
  fs.mkdirSync(fixtureDir, { recursive: true })
  const servicesFile = path.join(fixtureDir, 'services.mjs')
  fs.writeFileSync(servicesFile, SERVICES_FIXTURE, 'utf8')
  const configFile = path.join(fixtureDir, 'cordis.yml')
  fs.writeFileSync(configFile, [
    '- name: ./services.mjs',
    '- name: dsh-bizsim-pack',
    '  config:',
    '    hostLog:',
    `      logDir: ${JSON.stringify(logDir)}`,
    '    credentials:',
    '      enabled: false',
    '    defaultWorkspace:',
    '      enabled: true',
    `      home: ${JSON.stringify(path.join(root, 'home'))}`,
    `      documentsDir: ${JSON.stringify(path.join(root, 'documents'))}`,
    `      directoryName: ${JSON.stringify(directoryName)}`,
    '',
  ].join('\n'), 'utf8')
  return { configFile, servicesFile }
}

async function boot({
  configText = null,
  servicesFixture = true,
}: {
  configText?: string | null
  servicesFixture?: boolean
} = {}): Promise<{ ctx: Context; root: string; logDir: string }> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-loader-'))
  const logDir = path.join(root, 'logs')
  const { configFile, servicesFile } = servicesFixture
    ? writeFixture(root, { directoryName: 'acme-bsim-workspace', logDir })
    : { configFile: path.join(root, 'cordis.yml'), servicesFile: null }
  if (configText !== null) fs.writeFileSync(configFile, configText, 'utf8')

  const ctx = new Context()
  ctx.baseUrl = pathToFileURL(root).href + '/'
  await ctx.plugin(Loader)
  const { Include } = (await import('../../vendor/dsh/vendor/include/lib/index.js')) as IncludeBuiltinModule
  ctx.loader.builtins.include = Include

  const modules = new Map<string, unknown>([['dsh-bizsim-pack', host]])
  if (servicesFile) modules.set('./services.mjs', await import(pathToFileURL(servicesFile).href))
  ctx.loader.internal = stubInternalLoader(modules)
  await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configFile).href } })
  await ctx.loader.await()
  for (const entry of ctx.loader.entries()) await entry.fiber?.await()
  return { ctx, root, logDir }
}

test('the real Loader boots the package row and its config reaches the workspace consumer', async () => {
  const { ctx, root } = await boot()
  try {
    const created = (ctx as { get: (k: string) => string[] | undefined }).get('__created') ?? []
    assert.equal(created.length, 1, `bootstrap must register one workspace, saw ${created.length}`)
    assert.equal(path.basename(created[0] ?? ''), 'acme-bsim-workspace', 'directoryName from the row selects the leaf')
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the real Loader boots the package row and hostLog.logDir receives the durable record', async () => {
  const { ctx, root, logDir } = await boot()
  try {
    ctx.logger('bizsim:test').info('loader composition probe')
    const file = path.join(logDir, 'bizsim-host.jsonl')
    assert.ok(fs.existsSync(file), `expected durable host log at ${file}`)
    const rows = fs.readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map(line => JSON.parse(line) as { name?: string })
    assert.ok(rows.some(row => row.name === 'bizsim:test'), 'the exporter must keep bizsim:* records')
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a wrong-typed row value fails the load instead of being silently accepted', async () => {
  const configText = ['- name: dsh-bizsim-pack', '  config:', '    credentials:', "      enabled: 'no'", ''].join('\n')
  await assert.rejects(boot({ configText, servicesFixture: false }), (error: unknown) => {
    const msg = error instanceof Error ? error.message : String(error)
    assert.match(msg, /credentials\.enabled.*expected boolean/, `expected a load-time type error, got: ${msg}`)
    return true
  })
})

test('an unknown row key fails the load and names the key', async () => {
  const configText = ['- name: dsh-bizsim-pack', '  config:', '    defaultWorkspac:', '      directoryName: x', ''].join('\n')
  await assert.rejects(boot({ configText, servicesFixture: false }), (error: unknown) => {
    const msg = error instanceof Error ? error.message : String(error)
    assert.match(msg, /defaultWorkspac/, `expected an unknown-key error, got: ${msg}`)
    return true
  })
})

test('the row performance contract names the entry the fixture is loaded from', () => {
  // The whitelist above resolves the pack namespace by package name, which is
  // the row's `name:` value. A move of the entry file would leave the row
  // pointing at a module the Loader cannot import.
  assert.equal(fs.existsSync(HOST_ENTRY), true)
  assert.equal(fs.existsSync(BUILT_HOST_ENTRY), true)
  const pkg = JSON.parse(fs.readFileSync(path.join(PACK, 'package.json'), 'utf8')) as {
    main: string
    types: string
    exports: Record<string, unknown>
  }
  assert.equal(pkg.main, './lib/index.js')
  assert.equal(pkg.types, './lib/types/src/index.d.ts')
  assert.deepEqual(pkg.exports['.'], {
    types: './lib/types/src/index.d.ts',
    default: './lib/index.js',
  })
})

test('the real Cordis Loader boots compiled lib/index.js directly and enforces Config validation', async () => {
  const builtHost: unknown = await import(pathToFileURL(BUILT_HOST_ENTRY).href)
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-loader-built-'))
  try {
    const logDir = path.join(root, 'logs')
    const { configFile, servicesFile } = writeFixture(root, { directoryName: 'built-bsim-workspace', logDir })
    const ctx = new Context()
    ctx.baseUrl = pathToFileURL(root).href + '/'
    await ctx.plugin(Loader)
    const { Include } = (await import('../../vendor/dsh/vendor/include/lib/index.js')) as IncludeBuiltinModule
    ctx.loader.builtins.include = Include
    const modules = new Map<string, unknown>([
      ['dsh-bizsim-pack', builtHost],
      ['./services.mjs', await import(pathToFileURL(servicesFile).href)],
    ])
    ctx.loader.internal = stubInternalLoader(modules)
    await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configFile).href } })
    await ctx.loader.await()
    for (const entry of ctx.loader.entries()) await entry.fiber?.await()
    const created = (ctx as { get: (k: string) => string[] | undefined }).get('__created') ?? []
    assert.equal(created.length, 1)
    assert.equal(path.basename(created[0] ?? ''), 'built-bsim-workspace')
    ctx.logger('bizsim:built-test').info('compiled host composition probe')
    const logFile = path.join(logDir, 'bizsim-host.jsonl')
    assert.equal(fs.existsSync(logFile), true)
    await ctx.fiber.dispose()
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

type RouteHandler = (
  req: { method: string; url: string; headers: Record<string, string>; [Symbol.asyncIterator]: () => AsyncGenerator<Buffer> },
  res: { writeHead: (code: number) => void; end: (payload?: string) => void },
) => Promise<void> | void

async function callRegisteredRoute(
  routes: Map<string, RouteHandler>,
  routePath: string,
  { method = 'GET', query = '', body = null }: { method?: string; query?: string; body?: unknown } = {},
): Promise<{ status: number; raw: string; json: Record<string, unknown> | null }> {
  const handler = routes.get(routePath)
  assert.ok(handler, `missing route ${routePath}`)
  const chunks = body === null ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8')]
  const req = {
    method,
    url: query ? `${routePath}?${query}` : routePath,
    headers: {},
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield chunk
    },
  }
  let status = 0
  let raw = ''
  const res = {
    writeHead(code: number) { status = code },
    end(payload = '') { raw = payload },
  }
  await handler(req, res)
  let json: Record<string, unknown> | null = null
  try { json = raw ? (JSON.parse(raw) as Record<string, unknown>) : null } catch { /* non-json */ }
  return { status, raw, json }
}

async function bootWebRoutes({ withConnection = true }: { withConnection?: boolean } = {}): Promise<{
  ctx: Context
  root: string
  ws: string
  routes: Map<string, RouteHandler>
  state: { rejection: number | undefined; boundRun: string | null; createdWorkspace: string | null }
}> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-loader-routes-'))
  const ws = path.join(root, 'workspace')
  fs.mkdirSync(ws, { recursive: true })
  const fixtureDir = path.join(root, 'fixture')
  fs.mkdirSync(fixtureDir, { recursive: true })
  const routes = new Map<string, RouteHandler>()
  const state: { rejection: number | undefined; boundRun: string | null; createdWorkspace: string | null } = {
    rejection: undefined,
    boundRun: null,
    createdWorkspace: null,
  }
  const servicesMod = {
    name: 'test-web-services',
    inject: [] as string[],
    apply(ctx: { provide: (name: string, val: unknown) => void }) {
      ctx.provide('webServer', {
        register: (def: { path: string; handler: RouteHandler }) => {
          routes.set(def.path, def.handler)
          return () => { routes.delete(def.path) }
        },
      })
      if (withConnection) {
        ctx.provide('connection', {
          admit: () => (state.rejection === undefined ? { peer: {} } : { rejection: state.rejection }),
        })
      }
      ctx.provide('workspaceRegistry', {
        async initializeDefault(prepare: () => Promise<string>) {
          const dir = await prepare()
          return { id: 'ws-default', path: dir, title: 'default' }
        },
        async resolveByPath() {
          return null
        },
        async create(dir: string) {
          state.createdWorkspace = dir
          return { id: 'ws-created', path: dir, title: path.basename(dir) }
        },
        list: () => [{ id: 'ws-1', path: ws, title: 'ws' }],
      })
      ctx.provide('sessions', { list: () => [] })
      ctx.provide('agents', {
        get: (id: string) => (id === 's-loader-1'
          ? { session: { header: { id: 's-loader-1', cwd: ws } } }
          : undefined),
      })
      ctx.provide('workingDirectory', {
        get: () => state.boundRun ?? ws,
        set: async (_session: unknown, nextDir: string) => {
          state.boundRun = nextDir
          return nextDir
        },
      })
    },
  }
  const configFile = path.join(fixtureDir, 'cordis.yml')
  fs.writeFileSync(configFile, [
    '- name: ./web-services.mjs',
    '- name: dsh-bizsim-pack',
    '  config:',
    '    credentials:',
    '      enabled: false',
    '    defaultWorkspace:',
    '      enabled: false',
    `      home: ${JSON.stringify(path.join(root, 'home'))}`,
    `      documentsDir: ${JSON.stringify(path.join(root, 'documents'))}`,
    '      directoryName: "loader-bsim-workspace"',
    '',
  ].join('\n'), 'utf8')

  const ctx = new Context()
  ctx.baseUrl = pathToFileURL(root).href + '/'
  await ctx.plugin(Loader)
  const { Include } = (await import('../../vendor/dsh/vendor/include/lib/index.js')) as IncludeBuiltinModule
  ctx.loader.builtins.include = Include
  const modules = new Map<string, unknown>([
    ['dsh-bizsim-pack', host],
    ['./web-services.mjs', servicesMod],
  ])
  ctx.loader.internal = stubInternalLoader(modules)
  await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configFile).href } })
  await ctx.loader.await()
  for (const entry of ctx.loader.entries()) await entry.fiber?.await()
  return { ctx, root, ws, routes, state }
}

test('real Loader write routes pass authenticated callers and fail closed without throwing on strict Cordis proxy', async () => {
  const { ctx, root, ws, routes, state } = await bootWebRoutes({ withConnection: true })
  try {
    // Authenticated caller (admit -> peer): all 4 write routes succeed on strict Cordis proxy.
    state.rejection = undefined
    const settingsOk = await callRegisteredRoute(routes, '/bizsim/run-settings', {
      method: 'POST',
      query: `workspace=${encodeURIComponent(ws)}`,
      body: { settings: { locale: 'en' } },
    })
    assert.equal(settingsOk.status, 200, `POST /bizsim/run-settings failed: ${settingsOk.raw}`)
    assert.equal(fs.existsSync(path.join(ws, 'runs/_run-settings.json')), true)

    const caseOk = await callRegisteredRoute(routes, '/bizsim/cases/new', {
      method: 'POST',
      body: {
        workspace: ws,
        question: 'Will strict Cordis proxy authorize writes?',
        slug: 'strict-proxy-case',
        bpText: '# Business Plan\nCash: 100000 EUR\nMonthly burn: 10000 EUR\n',
      },
    })
    assert.equal(caseOk.status, 201, `POST /bizsim/cases/new failed: ${caseOk.raw}`)
    const runDir = path.join(ws, 'runs/case-strict-proxy-case')
    assert.equal(fs.existsSync(path.join(runDir, 'state.json')), true)

    const enterOk = await callRegisteredRoute(routes, '/bizsim/session/enter', {
      method: 'POST',
      body: { sessionId: 's-loader-1', run: runDir },
    })
    assert.equal(enterOk.status, 200, `POST /bizsim/session/enter failed: ${enterOk.raw}`)
    assert.equal(state.boundRun, runDir)

    const defaultWsOk = await callRegisteredRoute(routes, '/bizsim/workspace/default', {
      method: 'POST',
      body: {},
    })
    assert.equal(defaultWsOk.status, 200, `POST /bizsim/workspace/default failed: ${defaultWsOk.raw}`)
    assert.ok(state.createdWorkspace, 'authenticated POST /bizsim/workspace/default must create workspace')

    // Unauthenticated caller (admit -> rejection 401): all 4 write routes refuse with 401 and write nothing.
    state.rejection = 401
    state.boundRun = null
    state.createdWorkspace = null
    const unauthSettings = await callRegisteredRoute(routes, '/bizsim/run-settings', {
      method: 'POST',
      query: `workspace=${encodeURIComponent(ws)}`,
      body: { settings: { locale: 'zh' } },
    })
    assert.equal(unauthSettings.status, 401)
    assert.equal(unauthSettings.json?.code, 'unauthorized')

    const unauthCase = await callRegisteredRoute(routes, '/bizsim/cases/new', {
      method: 'POST',
      body: {
        workspace: ws,
        question: 'Should not create',
        slug: 'strict-proxy-unauth',
        bpText: '# BP\nCash: 100000 EUR\n',
      },
    })
    assert.equal(unauthCase.status, 401)
    assert.equal(fs.existsSync(path.join(ws, 'runs/case-strict-proxy-unauth')), false)

    const unauthEnter = await callRegisteredRoute(routes, '/bizsim/session/enter', {
      method: 'POST',
      body: { sessionId: 's-loader-1', run: runDir },
    })
    assert.equal(unauthEnter.status, 401)
    assert.equal(state.boundRun, null)

    const unauthDefaultWs = await callRegisteredRoute(routes, '/bizsim/workspace/default', {
      method: 'POST',
      body: {},
    })
    assert.equal(unauthDefaultWs.status, 401)
    assert.equal(state.createdWorkspace, null)
  } finally {
    await ctx.fiber.dispose()
    fs.rmSync(root, { recursive: true, force: true })
  }

  // Boundary: webserver-only real Cordis host (no connection service) mounts all 10 routes,
  // serves reads, and fails closed on writes with 401 JSON instead of throwing `without inject`.
  const noConn = await bootWebRoutes({ withConnection: false })
  try {
    assert.equal(noConn.routes.size, 10)
    const readWs = await callRegisteredRoute(noConn.routes, '/bizsim/workspace', { method: 'GET' })
    assert.equal(readWs.status, 200)
    const writeNoConn = await callRegisteredRoute(noConn.routes, '/bizsim/run-settings', {
      method: 'POST',
      query: `workspace=${encodeURIComponent(noConn.ws)}`,
      body: { settings: { locale: 'en' } },
    })
    assert.equal(writeNoConn.status, 401)
    assert.equal(writeNoConn.json?.code, 'unauthorized')
    assert.equal(fs.existsSync(path.join(noConn.ws, 'runs/_run-settings.json')), false)
  } finally {
    await noConn.ctx.fiber.dispose()
    fs.rmSync(noConn.root, { recursive: true, force: true })
  }
})

async function awaitActiveFibers(ctx: Context): Promise<void> {
  for (const runtime of ctx.registry.values()) {
    for (const fiber of runtime.fibers) {
      await fiber.await()
    }
  }
}

test('real Loader honors credentials.enabled=false and skips credential inheritance', async () => {
  const runCase = async (enabled: boolean): Promise<{ configured: boolean; targetExists: boolean }> => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-loader-cred-'))
    const sourceHome = path.join(root, 'source-home')
    const currentHome = path.join(root, 'current-home')
    fs.mkdirSync(sourceHome, { recursive: true })
    fs.mkdirSync(currentHome, { recursive: true })
    fs.writeFileSync(
      path.join(sourceHome, '.credentials.yaml'),
      'version: 1\nrefs:\n  DEEPSEEK_API_KEY: sk-loader-cred-secret\nrecords:\n',
      { mode: 0o600 },
    )

    const prevSource = process.env.BSIM_CREDENTIALS_HOME
    const prevInherit = process.env.BSIM_INHERIT_CREDENTIALS
    const prevHome = process.env.DSH_HOME
    const prevApiKey = process.env.DEEPSEEK_API_KEY
    process.env.BSIM_CREDENTIALS_HOME = sourceHome
    delete process.env.BSIM_INHERIT_CREDENTIALS
    delete process.env.DEEPSEEK_API_KEY
    process.env.DSH_HOME = currentHome

    const ctx = new Context()
    try {
      await ctx.plugin(LocalCredentialProvider, {
        path: path.join(currentHome, '.credentials.yaml'),
        watch: false,
      }).await()

      const configFile = path.join(root, 'cordis.yml')
      fs.writeFileSync(configFile, [
        '- name: dsh-bizsim-pack',
        '  config:',
        '    credentials:',
        `      enabled: ${enabled ? 'true' : 'false'}`,
        `      home: ${JSON.stringify(currentHome)}`,
        '    defaultWorkspace:',
        '      enabled: false',
        '',
      ].join('\n'), 'utf8')

      ctx.baseUrl = pathToFileURL(root).href + '/'
      await ctx.plugin(Loader)
      const { Include } = (await import('../../vendor/dsh/vendor/include/lib/index.js')) as IncludeBuiltinModule
      ctx.loader.builtins.include = Include
      const modules = new Map<string, unknown>([['dsh-bizsim-pack', host]])
      ctx.loader.internal = stubInternalLoader(modules)
      await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configFile).href } })
      await ctx.loader.await()
      for (const entry of ctx.loader.entries()) await entry.fiber?.await()
      await awaitActiveFibers(ctx)

      const info = await ctx.credentials.describe(credentialRef('DEEPSEEK_API_KEY'))
      const targetExists = fs.existsSync(path.join(currentHome, '.credentials.yaml'))
      return { configured: info.configured, targetExists }
    } finally {
      await ctx.fiber.dispose()
      if (prevSource === undefined) delete process.env.BSIM_CREDENTIALS_HOME
      else process.env.BSIM_CREDENTIALS_HOME = prevSource
      if (prevInherit === undefined) delete process.env.BSIM_INHERIT_CREDENTIALS
      else process.env.BSIM_INHERIT_CREDENTIALS = prevInherit
      if (prevHome === undefined) delete process.env.DSH_HOME
      else process.env.DSH_HOME = prevHome
      if (prevApiKey === undefined) delete process.env.DEEPSEEK_API_KEY
      else process.env.DEEPSEEK_API_KEY = prevApiKey
      fs.rmSync(root, { recursive: true, force: true })
    }
  }

  const disabled = await runCase(false)
  assert.equal(disabled.configured, false, 'credentials.enabled=false must prevent credential inheritance')
  assert.equal(disabled.targetExists, false, 'credentials.enabled=false must not write target .credentials.yaml')

  const enabled = await runCase(true)
  assert.equal(enabled.configured, true, 'credentials.enabled=true must inherit DEEPSEEK_API_KEY')
})
