import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { at, tempDir } from '../../helpers/paths.ts'
import {
  DEFAULT_BSIM_WORKSPACE_DIR,
  DEFAULT_BSIM_WORKSPACE_TITLE,
  bootstrapDefaultWorkspace,
  defaultBsimWorkspacePath,
  ensureDefaultBsimWorkspace,
  installDefaultWorkspaceBootstrap,
  resolveDefaultWorkspaceDirName,
  type HostDefaultWorkspaceContext,
} from '../../../packages/bizsim-pack/src/host/default-workspace.ts'
import {
  registerCockpitRoutes,
  type CockpitRouteContext,
  type CockpitRouteRequest,
  type CockpitRouteResponse,
  type RegisterCockpitRoutesOptions,
} from '../../../packages/bizsim-pack/src/cockpit/routes.ts'

interface MockWorkspaceEntity {
  id: string
  path: string
  title: string
  sessionIds: string[]
  setTitle?: (nextTitle: string) => Promise<void>
}

interface InitialWorkspaceEntry {
  id?: string
  path: string
  title?: string
  sessionIds?: string[]
}

interface MakeRegistryOptions {
  archivedSessionIds?: string[]
  withInitializeDefault?: boolean
  withSetTitle?: boolean
  setTitleError?: Error | null
}

interface MockRegistry {
  archivedSessionIds: string[]
  list: () => MockWorkspaceEntity[]
  resolveByPath: (target: string) => Promise<MockWorkspaceEntity | undefined>
  create: (target: string) => Promise<MockWorkspaceEntity>
  initializeDefault?: (resolveDirectory: () => Promise<string>) => Promise<MockWorkspaceEntity | undefined>
}

interface LogRecord {
  level: 'info' | 'warn'
  msg: string
}

interface MakeCtxOptions {
  registry?: unknown
  sessions?: unknown[]
  storedSessions?: unknown[]
  logs?: LogRecord[]
}

interface RouteResponseBody {
  workspaceId?: unknown
  title?: unknown
  created?: boolean
  path?: unknown
  error?: string
  code?: string
  defaultWorkspaceName?: string | null
  defaultWorkspaceError?: string
  source?: string | null
  exists?: boolean
  workspace?: string | null
}

function expectString(value: unknown): string {
  if (typeof value !== 'string') assert.fail(`expected string, got ${typeof value}`)
  return value
}

function makeRegistry(
  initial: InitialWorkspaceEntry[] = [],
  { archivedSessionIds = [], withInitializeDefault = true, withSetTitle = false, setTitleError = null }: MakeRegistryOptions = {},
) {
  const attachTitleSetter = (entity: MockWorkspaceEntity): MockWorkspaceEntity => {
    if (!withSetTitle) return entity
    entity.setTitle = async (nextTitle: string) => {
      if (setTitleError) throw setTitleError
      entity.title = nextTitle
    }
    return entity
  }
  const items: MockWorkspaceEntity[] = initial.map((entry, idx) => attachTitleSetter({
    id: entry.id ?? `ws-${idx + 1}`,
    path: fs.realpathSync(entry.path),
    title: entry.title ?? path.basename(entry.path),
    sessionIds: entry.sessionIds ?? [],
  }))
  let seq = items.length
  let defaultId: string | undefined
  const registry: MockRegistry = {
    archivedSessionIds,
    list: () => [...items],
    resolveByPath: async (target: string) => {
      const canonical = fs.existsSync(target) ? fs.realpathSync(target) : path.resolve(target)
      return items.find(item => item.path === canonical)
    },
    create: async (target: string) => {
      const canonical = fs.realpathSync(target)
      const found = items.find(item => item.path === canonical)
      if (found) return found
      seq += 1
      const created = attachTitleSetter({ id: `ws-${seq}`, path: canonical, title: path.basename(target), sessionIds: [] })
      items.unshift(created)
      return created
    },
  }
  if (withInitializeDefault) {
    registry.initializeDefault = async (resolveDirectory: () => Promise<string>) => {
      if (defaultId !== undefined) return items.find(item => item.id === defaultId)
      if (items.length > 0 || archivedSessionIds.length > 0) return undefined
      const dir = await resolveDirectory()
      fs.mkdirSync(dir, { recursive: true })
      const entity = await registry.create(dir)
      defaultId = entity.id
      return entity
    }
  }
  return { registry, items }
}

function makeCtx({ registry, sessions = [], storedSessions = [], logs = [] }: MakeCtxOptions = {}): HostDefaultWorkspaceContext {
  const services: Record<string, unknown> = {
    workspaceRegistry: registry,
    sessions: { list: () => sessions },
    sessionPersistence: { list: async () => storedSessions },
  }
  return {
    get: (name: string) => services[name],
    logger: {
      info: (msg: string) => logs.push({ level: 'info', msg }),
      warn: (msg: string) => logs.push({ level: 'warn', msg }),
    },
    inject: (deps: readonly string[], callback: (child: HostDefaultWorkspaceContext) => unknown) => {
      if (deps.every(dep => services[dep] !== undefined)) {
        return callback({
          get: (name: string) => services[name],
          logger: {
            info: (msg: string) => logs.push({ level: 'info', msg }),
            warn: (msg: string) => logs.push({ level: 'warn', msg }),
          },
        })
      }
      return undefined
    },
  }
}

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

async function callDefaultRoute(
  ctx: HostDefaultWorkspaceContext,
  method = 'POST',
  options?: RegisterCockpitRoutesOptions,
): Promise<{ status: number; body: RouteResponseBody }> {
  const routes = new Map<string, RouteHandler>()
  const routeCtx: CockpitRouteContext = {
    connection: { admit: () => ({ peer: {} }) },
    ...ctx,
    webServer: {
      register: (route) => {
        routes.set(route.path, route.handler)
        return () => {}
      },
    },
  }
  registerCockpitRoutes(routeCtx, options)
  const handler = routes.get('/bizsim/workspace/default')
  assert.ok(handler, '/bizsim/workspace/default route must be registered')
  const req: CockpitRouteRequest = { method, url: '/bizsim/workspace/default' }
  const out = { status: 0, body: '' }
  await handler(req, {
    writeHead: (status: number) => { out.status = status },
    end: (chunk?: string) => { out.body = chunk ?? '' },
  })
  return { status: out.status, body: JSON.parse(out.body || '{}') as RouteResponseBody }
}

async function callWorkspaceRoute(
  ctx: HostDefaultWorkspaceContext,
  options?: RegisterCockpitRoutesOptions,
): Promise<{ status: number; body: RouteResponseBody }> {
  const routes = new Map<string, RouteHandler>()
  const routeCtx: CockpitRouteContext = {
    connection: { admit: () => ({ peer: {} }) },
    ...ctx,
    webServer: {
      register: (route) => {
        routes.set(route.path, route.handler)
        return () => {}
      },
    },
  }
  registerCockpitRoutes(routeCtx, options)
  const handler = routes.get('/bizsim/workspace')
  assert.ok(handler, '/bizsim/workspace route must be registered')
  const req: CockpitRouteRequest = { method: 'GET', url: '/bizsim/workspace' }
  const out = { status: 0, body: '' }
  await handler(req, {
    writeHead: (status: number) => { out.status = status },
    end: (chunk?: string) => { out.body = chunk ?? '' },
  })
  return { status: out.status, body: JSON.parse(out.body || '{}') as RouteResponseBody }
}

test('fresh home bootstraps default-bsim-workspace and POST /bizsim/workspace/default is idempotent', async () => {
  const root = tempDir('bsim-defws-')
  const home = path.join(root, 'home')
  const docs = path.join(root, 'Documents')
  fs.mkdirSync(home, { recursive: true })
  fs.mkdirSync(docs, { recursive: true })

  const expected = path.join(docs, 'deepseek-harness', DEFAULT_BSIM_WORKSPACE_DIR)
  assert.equal(defaultBsimWorkspacePath({ env: { BSIM_DOCUMENTS_DIR: docs } }), expected)

  const { registry, items } = makeRegistry()
  const ctx = makeCtx({ registry })
  const env = { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs }

  const booted = await bootstrapDefaultWorkspace(ctx, { env, home })
  assert.equal(booted.reason, 'bootstrapped')
  assert.ok(booted.workspace)
  assert.equal(booted.workspace.title, DEFAULT_BSIM_WORKSPACE_DIR)
  assert.equal(fs.realpathSync(expectString(booted.workspace.path)), fs.realpathSync(expected))
  assert.equal(items.length, 1)

  // Route is idempotent on already-registered default-bsim-workspace.
  const prevDocs = process.env.BSIM_DOCUMENTS_DIR
  const prevHome = process.env.DSH_HOME
  process.env.BSIM_DOCUMENTS_DIR = docs
  process.env.DSH_HOME = home
  try {
    const reuse = await callDefaultRoute(ctx, 'POST')
    assert.equal(reuse.status, 200)
    assert.equal(reuse.body.workspaceId, items[0]!.id)
    assert.equal(reuse.body.title, DEFAULT_BSIM_WORKSPACE_DIR)
    assert.equal(reuse.body.created, false)
    assert.equal(fs.realpathSync(expectString(reuse.body.path)), fs.realpathSync(expected))

    const methodErr = await callDefaultRoute(ctx, 'GET')
    assert.equal(methodErr.status, 405)

    const noReg = await callDefaultRoute(makeCtx({ registry: undefined }), 'POST')
    assert.equal(noReg.status, 503)
  } finally {
    if (prevDocs === undefined) delete process.env.BSIM_DOCUMENTS_DIR; else process.env.BSIM_DOCUMENTS_DIR = prevDocs
    if (prevHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = prevHome
  }
})

test('bootstrap skips non-empty homes, sessions, and BSIM_AUTO_DEFAULT_WORKSPACE=0', async () => {
  const root = tempDir('bsim-defws-skip-')
  const home = path.join(root, 'home')
  const docs = path.join(root, 'Documents')
  const existingWs = path.join(root, 'existing')
  fs.mkdirSync(home, { recursive: true })
  fs.mkdirSync(existingWs, { recursive: true })
  const env = { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs }

  // Opt-out via env kill-switch
  const off = makeRegistry()
  const rOff = await bootstrapDefaultWorkspace(makeCtx({ registry: off.registry }), {
    env: { ...env, BSIM_AUTO_DEFAULT_WORKSPACE: '0' },
    home,
  })
  assert.equal(rOff.reason, 'disabled')
  assert.equal(fs.existsSync(path.join(docs, 'deepseek-harness', DEFAULT_BSIM_WORKSPACE_DIR)), false)

  // Existing registered workspace
  const populated = makeRegistry([{ path: existingWs, title: 'default-workspace' }])
  const rPop = await bootstrapDefaultWorkspace(makeCtx({ registry: populated.registry }), { env, home })
  assert.equal(rPop.reason, 'not-empty')
  assert.equal(populated.items.length, 1)

  // Stored session history present
  const withStored = makeRegistry()
  const rStored = await bootstrapDefaultWorkspace(
    makeCtx({ registry: withStored.registry, storedSessions: [{ id: 'session-old' }] }),
    { env, home },
  )
  assert.equal(rStored.reason, 'not-empty')
  assert.equal(withStored.items.length, 0)
})

test('bootstrap registers an explicit BSIM_WORKSPACE on a populated home without re-defaulting', async () => {
  const root = tempDir('bsim-defws-register-')
  const home = path.join(root, 'home')
  const docs = path.join(root, 'Documents')
  const existingWs = path.join(root, 'existing-project')
  const launchWs = path.join(root, 'launch-project')
  fs.mkdirSync(existingWs, { recursive: true })
  fs.mkdirSync(launchWs, { recursive: true })

  const { registry, items } = makeRegistry([{ path: existingWs, title: 'existing-project' }])
  const before = items.length
  const result = await bootstrapDefaultWorkspace(makeCtx({ registry }), {
    env: { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs, BSIM_WORKSPACE: launchWs },
    home,
  })

  assert.equal(result.reason, 'registered')
  assert.equal(result.source, 'env')
  assert.ok(result.workspace)
  assert.equal(result.workspace.path, fs.realpathSync(launchWs))
  assert.equal(items.length, before + 1)
  // The user's own workspace and default stay intact; only the launch workspace is added.
  assert.equal(items.some(item => item.path === fs.realpathSync(existingWs)), true)
  assert.equal(fs.existsSync(path.join(docs, 'deepseek-harness', DEFAULT_BSIM_WORKSPACE_DIR)), false)

  // A second start on the same home must not duplicate the registration.
  const again = await bootstrapDefaultWorkspace(makeCtx({ registry }), {
    env: { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs, BSIM_WORKSPACE: launchWs },
    home,
  })
  assert.equal(again.reason, 'already-registered')
  assert.equal(items.length, before + 1)
})

test('bootstrap prefers valid BSIM_WORKSPACE and falls back to create without initializeDefault', async () => {
  const root = tempDir('bsim-defws-env-')
  const home = path.join(root, 'home')
  const docs = path.join(root, 'Documents')
  const explicitWs = path.join(root, 'my-project')
  fs.mkdirSync(home, { recursive: true })
  fs.mkdirSync(explicitWs, { recursive: true })

  const { registry, items } = makeRegistry([], { withInitializeDefault: false })
  const ctx = makeCtx({ registry })
  const result = await bootstrapDefaultWorkspace(ctx, {
    env: { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs, BSIM_WORKSPACE: explicitWs },
    home,
  })
  assert.equal(result.reason, 'bootstrapped')
  assert.equal(result.source, 'env')
  assert.ok(result.workspace)
  assert.equal(fs.realpathSync(expectString(result.workspace.path)), fs.realpathSync(explicitWs))
  assert.equal(items.length, 1)

  // Direct ensureDefaultBsimWorkspace still creates and registers default-bsim-workspace on demand.
  const ensured = await ensureDefaultBsimWorkspace(ctx, { env: { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs }, home })
  assert.equal(ensured.created, true)
  assert.equal(ensured.title, DEFAULT_BSIM_WORKSPACE_DIR)
  assert.equal(items.length, 2)

  // installDefaultWorkspaceBootstrap runs best-effort without throwing.
  const logs: LogRecord[] = []
  await installDefaultWorkspaceBootstrap(makeCtx({ registry: makeRegistry().registry, logs }), {
    env: { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs },
    home,
  })
  assert.equal(logs.filter(entry => entry.level === 'warn').length, 0)
})

test('bootstrap honors setup.json precedence, defers mkdir until initializeDefault admits, and refuses protected roots', async () => {
  const root = tempDir('bsim-defws-bounds-')
  const home = path.join(root, 'home')
  const docs = path.join(root, 'Documents')
  const setupWs = path.join(root, 'setup-project')
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true })
  fs.mkdirSync(setupWs, { recursive: true })
  fs.writeFileSync(path.join(home, 'bizsim', 'setup.json'), JSON.stringify({
    schema: 2,
    profiles: {
      bizsim: {
        home,
        profile: 'bizsim',
        installSpec: 'already-installed',
        port: 3132,
        workspace: { path: setupWs },
        pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest: 'a'.repeat(64) },
      },
    },
  }))

  // 1. setup.json workspace wins when BSIM_WORKSPACE is unset.
  const setupReg = makeRegistry()
  const fromSetup = await bootstrapDefaultWorkspace(makeCtx({ registry: setupReg.registry }), {
    env: { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs },
    home,
  })
  assert.equal(fromSetup.reason, 'bootstrapped')
  assert.equal(fromSetup.source, 'setup')
  assert.ok(fromSetup.workspace)
  assert.equal(fs.realpathSync(expectString(fromSetup.workspace.path)), fs.realpathSync(setupWs))
  assert.equal(fs.existsSync(path.join(docs, 'deepseek-harness', DEFAULT_BSIM_WORKSPACE_DIR)), false)

  // 2. When initializeDefault refuses (e.g., defaultWorkspaceId already consumed), mkdir never runs.
  const ineligibleDocs = path.join(root, 'IneligibleDocs')
  const ineligibleHome = path.join(root, 'ineligible-home')
  fs.mkdirSync(ineligibleHome, { recursive: true })
  const refusedReg = {
    archivedSessionIds: [],
    list: () => [],
    initializeDefault: async () => undefined,
  }
  const refused = await bootstrapDefaultWorkspace(makeCtx({ registry: refusedReg }), {
    env: { DSH_HOME: ineligibleHome, BSIM_DOCUMENTS_DIR: ineligibleDocs },
    home: ineligibleHome,
  })
  assert.equal(refused.reason, 'not-empty')
  assert.equal(fs.existsSync(path.join(ineligibleDocs, 'deepseek-harness', DEFAULT_BSIM_WORKSPACE_DIR)), false)

  // 3. Protected-root refusal: BSIM_DOCUMENTS_DIR inside DSH_HOME answers 400 and creates nothing.
  const prevDocs = process.env.BSIM_DOCUMENTS_DIR
  const prevHome = process.env.DSH_HOME
  const badDocs = path.join(ineligibleHome, 'inside-home-docs')
  process.env.BSIM_DOCUMENTS_DIR = badDocs
  process.env.DSH_HOME = ineligibleHome
  try {
    const res = await callDefaultRoute(makeCtx({ registry: makeRegistry().registry }), 'POST')
    assert.equal(res.status, 400)
    assert.match(res.body.error!, /inside the DSH home/)
    assert.equal(fs.existsSync(badDocs), false)
  } finally {
    if (prevDocs === undefined) delete process.env.BSIM_DOCUMENTS_DIR; else process.env.BSIM_DOCUMENTS_DIR = prevDocs
    if (prevHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = prevHome
  }
})

test('profile Cordis config customizes default workspace leaf name across bootstrap, GET /bizsim/workspace, and POST /bizsim/workspace/default, and invalid names fail closed', async () => {
  // 1. Bundle cordis.patch.yml declares defaultWorkspace.directoryName: default-bsim-workspace
  const patchText = fs.readFileSync(at('packages/bizsim-pack/cordis.patch.yml'), 'utf8')
  assert.match(patchText, /defaultWorkspace:\s*\n\s+directoryName:\s*default-bsim-workspace/)

  // 2. Precedence: custom profile directoryName > BSIM_DEFAULT_WORKSPACE_DIR (overrides shipped default too) > default-bsim-workspace
  assert.equal(resolveDefaultWorkspaceDirName({ directoryName: 'acme-bsim-workspace', env: { BSIM_DEFAULT_WORKSPACE_DIR: 'env-ws' } }), 'acme-bsim-workspace')
  assert.equal(resolveDefaultWorkspaceDirName({ directoryName: DEFAULT_BSIM_WORKSPACE_DIR, env: { BSIM_DEFAULT_WORKSPACE_DIR: 'env-ws' } }), 'env-ws')
  assert.equal(resolveDefaultWorkspaceDirName({ directoryName: DEFAULT_BSIM_WORKSPACE_DIR, env: { BSIM_DEFAULT_WORKSPACE_DIR: '   ' } }), DEFAULT_BSIM_WORKSPACE_DIR)
  assert.equal(resolveDefaultWorkspaceDirName({ env: { BSIM_DEFAULT_WORKSPACE_DIR: 'env-ws' } }), 'env-ws')
  assert.equal(resolveDefaultWorkspaceDirName({ env: {} }), DEFAULT_BSIM_WORKSPACE_DIR)

  // 3. Invalid or reserved leaf names fail closed (both directoryName and BSIM_DEFAULT_WORKSPACE_DIR)
  const invalidNames: Array<string | number | Record<string, never>> = [
    '../escape', 'a/b', 'a\\b', 'a\0b', '.', '..', '', '   ', 'default-workspace', 123, {},
  ]
  for (const bad of invalidNames) {
    assert.throws(
      () => resolveDefaultWorkspaceDirName({ directoryName: bad as string }),
      (err: unknown) => typeof err === 'object' && err !== null && 'code' in err && err.code === 'invalid-default-workspace-name',
      `expected invalid-default-workspace-name for ${JSON.stringify(bad)}`,
    )
  }
  for (const badEnv of ['../escape', 'a/b', 'a\0b', 'default-workspace']) {
    assert.throws(
      () => resolveDefaultWorkspaceDirName({ directoryName: DEFAULT_BSIM_WORKSPACE_DIR, env: { BSIM_DEFAULT_WORKSPACE_DIR: badEnv } }),
      (err: unknown) => typeof err === 'object' && err !== null && 'code' in err && err.code === 'invalid-default-workspace-name',
      `expected invalid-default-workspace-name for BSIM_DEFAULT_WORKSPACE_DIR=${JSON.stringify(badEnv)}`,
    )
  }

  // 4. End-to-end bootstrap + GET /bizsim/workspace + POST /bizsim/workspace/default honor profile config
  const root = tempDir('bsim-profile-cfg-')
  const home = path.join(root, 'home')
  const docs = path.join(root, 'Documents')
  fs.mkdirSync(home, { recursive: true })
  fs.mkdirSync(docs, { recursive: true })
  const customCfg = { directoryName: 'acme-bsim-workspace', documentsDir: docs, home }

  const { registry } = makeRegistry()
  const ctx = makeCtx({ registry })
  const booted = await bootstrapDefaultWorkspace(ctx, { ...customCfg, env: { DSH_HOME: home } })
  assert.equal(booted.reason, 'bootstrapped')
  assert.ok(booted.workspace)
  assert.equal(booted.workspace.title, 'acme-bsim-workspace')
  assert.equal(fs.realpathSync(expectString(booted.workspace.path)), fs.realpathSync(path.join(docs, 'deepseek-harness', 'acme-bsim-workspace')))

  const wsRes = await callWorkspaceRoute(ctx, { defaultWorkspace: customCfg })
  assert.equal(wsRes.status, 200)
  assert.equal(wsRes.body.defaultWorkspaceName, 'acme-bsim-workspace')

  const envWsRes = await callWorkspaceRoute(ctx, {
    defaultWorkspace: { directoryName: DEFAULT_BSIM_WORKSPACE_DIR, env: { BSIM_DEFAULT_WORKSPACE_DIR: 'env-ws' } },
  })
  assert.equal(envWsRes.status, 200)
  assert.equal(envWsRes.body.defaultWorkspaceName, 'env-ws')

  const badWsRes = await callWorkspaceRoute(ctx, {
    defaultWorkspace: { directoryName: '../escape', documentsDir: docs, home },
  })
  assert.equal(badWsRes.status, 200)
  assert.equal(badWsRes.body.defaultWorkspaceName, null)
  assert.match(badWsRes.body.defaultWorkspaceError!, /invalid defaultWorkspace\.directoryName/)

  const postRes = await callDefaultRoute(ctx, 'POST', { defaultWorkspace: customCfg })
  assert.equal(postRes.status, 200)
  assert.equal(postRes.body.title, 'acme-bsim-workspace')
  assert.equal(postRes.body.created, false)

  const badPost = await callDefaultRoute(ctx, 'POST', { defaultWorkspace: { directoryName: 'default-workspace', documentsDir: docs, home } })
  assert.equal(badPost.status, 400)
  assert.equal(badPost.body.code, 'invalid-default-workspace-name')
})

test('multi-profile host reads its own profileContext setup workspace without cross-reading bizsim', async () => {
  const root = tempDir('bsim-multiprofile-')
  const home = path.join(root, 'home')
  const docs = path.join(root, 'Documents')
  const wsBizsim = path.join(root, 'ws-bizsim')
  const wsCustom = path.join(root, 'ws-custom')
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true })
  fs.mkdirSync(docs, { recursive: true })
  fs.mkdirSync(wsBizsim, { recursive: true })
  fs.mkdirSync(wsCustom, { recursive: true })
  fs.writeFileSync(path.join(home, 'bizsim', 'setup.json'), JSON.stringify({
    schema: 2,
    profiles: {
      bizsim: {
        home, profile: 'bizsim', installSpec: 'already-installed', port: 3132,
        workspace: { path: wsBizsim },
        pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest: 'a'.repeat(64) },
      },
      'custom-bizsim': {
        home, profile: 'custom-bizsim', installSpec: 'already-installed', port: 3199,
        workspace: { path: wsCustom },
        pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest: 'a'.repeat(64) },
      },
    },
  }))

  const makeProfileCtx = (name: string, registry: MockRegistry): HostDefaultWorkspaceContext => {
    const base = makeCtx({ registry })
    return {
      ...base,
      get: (svc: string) => (svc === 'profileContext' ? { name, home } : base.get?.(svc)),
    }
  }

  const prevWs = process.env.BSIM_WORKSPACE
  const prevDsh = process.env.DSH_HOME
  const prevBsim = process.env.BSIM_HOME
  delete process.env.BSIM_WORKSPACE
  process.env.DSH_HOME = home
  delete process.env.BSIM_HOME
  try {
    // 1. custom-bizsim profile reads wsCustom in both bootstrapDefaultWorkspace and GET /bizsim/workspace
    const regCustom = makeRegistry()
    const ctxCustom = makeProfileCtx('custom-bizsim', regCustom.registry)
    const booted = await bootstrapDefaultWorkspace(ctxCustom, { env: { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs } })
    assert.equal(booted.reason, 'bootstrapped')
    assert.equal(booted.source, 'setup')
    assert.ok(booted.workspace)
    assert.equal(fs.realpathSync(expectString(booted.workspace.path)), fs.realpathSync(wsCustom))

    const routeRes = await callWorkspaceRoute(ctxCustom)
    assert.equal(routeRes.status, 200)
    assert.equal(routeRes.body.source, 'setup')
    assert.equal(routeRes.body.exists, true)
    assert.equal(fs.realpathSync(expectString(routeRes.body.workspace)), fs.realpathSync(wsCustom))

    // 2. An unrecorded profile must NOT cross-read bizsim's workspace
    const regUnrec = makeRegistry()
    const ctxUnrec = makeProfileCtx('other-profile', regUnrec.registry)
    const routeUnrec = await callWorkspaceRoute(ctxUnrec)
    assert.equal(routeUnrec.status, 200)
    assert.equal(routeUnrec.body.workspace, null)
    assert.equal(routeUnrec.body.exists, false)
  } finally {
    if (prevWs === undefined) delete process.env.BSIM_WORKSPACE; else process.env.BSIM_WORKSPACE = prevWs
    if (prevDsh === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = prevDsh
    if (prevBsim === undefined) delete process.env.BSIM_HOME; else process.env.BSIM_HOME = prevBsim
  }
})

test('GET /bizsim/workspace refuses protected BSIM_WORKSPACE and matches bootstrapDefaultWorkspace', async () => {
  const root = tempDir('bsim-protected-ws-route-')
  const home = path.join(root, 'home')
  const docs = path.join(root, 'Documents')
  const wsValid = path.join(root, 'ws-setup-valid')
  const wsInsideHome = path.join(home, 'inside-home-ws')
  const runSet = path.join(wsValid, 'runs')
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true })
  fs.mkdirSync(docs, { recursive: true })
  fs.mkdirSync(runSet, { recursive: true })
  fs.writeFileSync(path.join(runSet, '.bizsim.json'), '{}')
  fs.mkdirSync(wsInsideHome, { recursive: true })
  fs.writeFileSync(path.join(home, 'bizsim', 'setup.json'), JSON.stringify({
    schema: 2,
    profiles: {
      bizsim: {
        home, profile: 'bizsim', installSpec: 'already-installed', port: 3132,
        workspace: { path: wsValid },
        pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest: 'a'.repeat(64) },
      },
    },
  }))

  const prevWs = process.env.BSIM_WORKSPACE
  const prevDsh = process.env.DSH_HOME
  const prevBsim = process.env.BSIM_HOME
  process.env.DSH_HOME = home
  delete process.env.BSIM_HOME
  try {
    for (const refusedCandidate of [wsInsideHome, runSet]) {
      process.env.BSIM_WORKSPACE = refusedCandidate
      const reg = makeRegistry()
      const ctx = makeCtx({ registry: reg.registry })
      const booted = await bootstrapDefaultWorkspace(
        ctx,
        { env: { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs, BSIM_WORKSPACE: refusedCandidate }, home },
      )
      const route = await callWorkspaceRoute(ctx)
      assert.equal(booted.source, 'setup')
      assert.ok(booted.workspace)
      assert.equal(fs.realpathSync(expectString(booted.workspace.path)), fs.realpathSync(wsValid))
      assert.equal(route.status, 200)
      assert.equal(route.body.source, 'setup', `GET /bizsim/workspace must skip refused candidate ${refusedCandidate} and fall back to setup`)
      assert.equal(route.body.exists, true)
      assert.equal(fs.realpathSync(expectString(route.body.workspace)), fs.realpathSync(wsValid))
    }

    // Without setup.json, a protected BSIM_WORKSPACE (existing or missing inside home) must NOT be advertised
    fs.rmSync(path.join(home, 'bizsim', 'setup.json'))
    for (const protectedTarget of [wsInsideHome, path.join(home, 'nonexistent-inside-home')]) {
      process.env.BSIM_WORKSPACE = protectedTarget
      const routeNoSetup = await callWorkspaceRoute(makeCtx({ registry: makeRegistry().registry }))
      assert.equal(routeNoSetup.status, 200)
      assert.equal(routeNoSetup.body.workspace, null, `must not advertise protected path ${protectedTarget}`)
      assert.equal(routeNoSetup.body.exists, false)
    }

    // Outside missing path still reports exists=false so client can prompt user to re-select
    const outsideMissing = path.join(root, 'missing-outside-project')
    process.env.BSIM_WORKSPACE = outsideMissing
    const routeMissing = await callWorkspaceRoute(makeCtx({ registry: makeRegistry().registry }))
    assert.equal(routeMissing.status, 200)
    assert.equal(routeMissing.body.workspace, outsideMissing)
    assert.equal(routeMissing.body.source, 'env')
    assert.equal(routeMissing.body.exists, false)

    // Split-brain DSH_HOME=home + BSIM_HOME=otherHome: POST /bizsim/cases/new still refuses workspace inside DSH_HOME
    const otherHome = path.join(root, 'other-bsim-home')
    fs.mkdirSync(otherHome, { recursive: true })
    process.env.DSH_HOME = home
    process.env.BSIM_HOME = otherHome
    const routes = new Map<string, RouteHandler>()
    registerCockpitRoutes({
      connection: { admit: () => ({ peer: {} }) },
      get: (n: string) => (n === 'profileContext' ? { name: 'bizsim', home } : undefined),
      webServer: { register: (r) => { routes.set(r.path, r.handler); return () => {} } },
    })
    const newCaseReq: CockpitRouteRequest = {
      method: 'POST',
      url: '/bizsim/cases/new',
      async *[Symbol.asyncIterator]() {
        yield Buffer.from(JSON.stringify({ question: 'test?', slug: 'split', bpText: '# BP\nhello', workspace: wsInsideHome }))
      },
    }
    const out = { status: 0, body: '' }
    await routes.get('/bizsim/cases/new')!(newCaseReq, {
      writeHead: (s: number) => { out.status = s },
      end: (chunk?: string) => { out.body = chunk ?? '' },
    })
    assert.equal(out.status, 400, 'POST /bizsim/cases/new must refuse DSH_HOME child even when BSIM_HOME points elsewhere')
    assert.match(out.body, /inside the DSH home/i)
  } finally {
    if (prevWs === undefined) delete process.env.BSIM_WORKSPACE; else process.env.BSIM_WORKSPACE = prevWs
    if (prevDsh === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = prevDsh
    if (prevBsim === undefined) delete process.env.BSIM_HOME; else process.env.BSIM_HOME = prevBsim
  }
})

test('default workspace receives title BizSim with duplicate-title guard, custom-leaf preservation, and warn fallback', async () => {
  assert.equal(DEFAULT_BSIM_WORKSPACE_TITLE, 'BizSim')

  // 1. Bootstrap default workspace sets UI title to BizSim while keeping disk leaf default-bsim-workspace
  const root = tempDir('bsim-title-')
  const home = path.join(root, 'home')
  const docs = path.join(root, 'Documents')
  fs.mkdirSync(home, { recursive: true })
  fs.mkdirSync(docs, { recursive: true })

  const reg1 = makeRegistry([], { withSetTitle: true })
  const ctx1 = makeCtx({ registry: reg1.registry })
  const booted = await bootstrapDefaultWorkspace(ctx1, { env: { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs }, home })
  assert.equal(booted.reason, 'bootstrapped')
  assert.ok(booted.workspace)
  assert.equal(booted.workspace.title, 'BizSim')
  assert.equal(path.basename(expectString(booted.workspace.path)), DEFAULT_BSIM_WORKSPACE_DIR)

  // Re-ensuring an already-titled or raw-leaf default workspace keeps title BizSim
  reg1.items[0]!.title = DEFAULT_BSIM_WORKSPACE_DIR
  const ensuredExisting = await ensureDefaultBsimWorkspace(ctx1, { env: { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs }, home })
  assert.equal(ensuredExisting.title, 'BizSim')
  assert.equal(ensuredExisting.created, false)

  // 2. Duplicate-title guard: if another registered workspace already has title 'BizSim', skip setTitle
  const otherDir = path.join(root, 'existing-bizsim')
  fs.mkdirSync(otherDir, { recursive: true })
  const reg2 = makeRegistry([{ id: 'ws-other', path: otherDir, title: 'BizSim' }], { withSetTitle: true })
  const ctx2 = makeCtx({ registry: reg2.registry })
  const ensuredDup = await ensureDefaultBsimWorkspace(ctx2, { env: { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs }, home })
  assert.equal(ensuredDup.title, DEFAULT_BSIM_WORKSPACE_DIR)

  // 3. Explicit custom directoryName override preserves custom name instead of forcing 'BizSim'
  const reg3 = makeRegistry([], { withSetTitle: true })
  const ctx3 = makeCtx({ registry: reg3.registry })
  const ensuredCustom = await ensureDefaultBsimWorkspace(ctx3, {
    directoryName: 'acme-bsim-workspace',
    documentsDir: docs,
    home,
  })
  assert.equal(ensuredCustom.title, 'acme-bsim-workspace')

  // 4. Fault injection: failing entity.setTitle logs warning without failing ensure
  const logs: LogRecord[] = []
  const reg4 = makeRegistry([], { withSetTitle: true, setTitleError: new Error('disk busy') })
  const ctx4 = makeCtx({ registry: reg4.registry, logs })
  const ensuredFault = await ensureDefaultBsimWorkspace(ctx4, { env: { DSH_HOME: home, BSIM_DOCUMENTS_DIR: docs }, home })
  assert.equal(ensuredFault.title, DEFAULT_BSIM_WORKSPACE_DIR)
  assert.ok(logs.some(entry => entry.level === 'warn' && /setTitle|BizSim/i.test(entry.msg)), 'expected warning log on setTitle failure')
})

test('BSIM_WORKSPACE targeting default-bsim-workspace receives title BizSim on fresh and existing homes while custom leaf stays untouched', async () => {
  const root = tempDir('bsim-env-title-')
  const home = path.join(root, 'home')
  const envDefaultWs = path.join(root, DEFAULT_BSIM_WORKSPACE_DIR)
  const envCustomWs = path.join(root, 'my-custom-project')
  const unrelatedWs = path.join(root, 'other-ws')
  fs.mkdirSync(home, { recursive: true })
  fs.mkdirSync(envDefaultWs, { recursive: true })
  fs.mkdirSync(envCustomWs, { recursive: true })
  fs.mkdirSync(unrelatedWs, { recursive: true })

  // 1. Fresh home + BSIM_WORKSPACE ending in default-bsim-workspace -> setTitle('BizSim')
  const regFresh = makeRegistry([], { withSetTitle: true })
  const ctxFresh = makeCtx({ registry: regFresh.registry })
  const resFresh = await bootstrapDefaultWorkspace(ctxFresh, {
    env: { DSH_HOME: home, BSIM_WORKSPACE: envDefaultWs },
    home,
  })
  assert.equal(resFresh.source, 'env')
  assert.equal(resFresh.workspace?.title, DEFAULT_BSIM_WORKSPACE_TITLE)

  // 2. Existing home + BSIM_WORKSPACE ending in default-bsim-workspace (both newly registered and already-registered raw leaf)
  const regExisting = makeRegistry([{ id: 'ws-other', path: unrelatedWs, title: 'other-ws' }], { withSetTitle: true })
  const ctxExisting = makeCtx({ registry: regExisting.registry })
  const resExistingNew = await bootstrapDefaultWorkspace(ctxExisting, {
    env: { DSH_HOME: home, BSIM_WORKSPACE: envDefaultWs },
    home,
  })
  assert.equal(resExistingNew.reason, 'registered')
  assert.equal(resExistingNew.workspace?.title, DEFAULT_BSIM_WORKSPACE_TITLE)

  // Re-running when already registered with raw leaf title reconciles to BizSim
  const canonicalEnvDefaultWs = fs.realpathSync(envDefaultWs)
  const existingItem = regExisting.items.find(i => i.path === canonicalEnvDefaultWs)
  assert.ok(existingItem)
  existingItem.title = DEFAULT_BSIM_WORKSPACE_DIR
  const resExistingAlready = await bootstrapDefaultWorkspace(ctxExisting, {
    env: { DSH_HOME: home, BSIM_WORKSPACE: envDefaultWs },
    home,
  })
  assert.equal(resExistingAlready.reason, 'already-registered')
  assert.equal(resExistingAlready.workspace?.title, DEFAULT_BSIM_WORKSPACE_TITLE)

  // Re-running when user renamed the workspace title in DSH preserves the custom UI title
  existingItem.title = 'My Strategy Desk'
  const resExistingCustomTitle = await bootstrapDefaultWorkspace(ctxExisting, {
    env: { DSH_HOME: home, BSIM_WORKSPACE: envDefaultWs },
    home,
  })
  assert.equal(resExistingCustomTitle.reason, 'already-registered')
  assert.equal(resExistingCustomTitle.workspace?.title, 'My Strategy Desk')

  // 3. Explicit custom BSIM_WORKSPACE leaf preserves custom directory name
  const regCustom = makeRegistry([{ id: 'ws-other', path: unrelatedWs, title: 'other-ws' }], { withSetTitle: true })
  const ctxCustom = makeCtx({ registry: regCustom.registry })
  const resCustom = await bootstrapDefaultWorkspace(ctxCustom, {
    env: { DSH_HOME: home, BSIM_WORKSPACE: envCustomWs },
    home,
  })
  assert.equal(resCustom.workspace?.title, 'my-custom-project')
})
