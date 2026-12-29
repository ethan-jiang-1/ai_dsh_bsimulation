import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  activeLeadCaseDirOf,
  enterSession,
  isHostResetSession,
  isHostViewSession,
  isRunDir,
  markHostResetSession,
  markHostViewSession,
  resolveCaseEntryRun,
  resolveRunForSession,
  resolveSessionRun,
  resolveStartupWorkspace,
  sessionOwnerOf,
  type HostWorkspaceContext,
} from '../../../packages/bizsim-pack/src/host/workspace.ts'
import {
  registerCockpitRoutes,
  type CockpitRouteContext,
  type CockpitRouteRequest,
  type CockpitRouteResponse,
} from '../../../packages/bizsim-pack/src/cockpit/routes.ts'
import { freshRun, workspaceOf } from '../../helpers/run.ts'
import { readState, writeCurrent, writeStateAtomic } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { resolveTarget } from '../../../packages/bizsim-pack/src/lib/workspace.ts'
import { isRunDir as cockpitIsRunDir } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { tempDir } from '../../helpers/paths.ts'

function tmp() {
  return tempDir('bsim-hostws-')
}
function run(ws: string, name: string) {
  const dir = path.join(ws, 'runs', name)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'state.json'), '{"run_id":"x"}')
  fs.writeFileSync(path.join(dir, 'RUN_RECORD.md'), '# RUN_RECORD\n')
  return dir
}
const sessionOn = (cwd: string) => ({ header: { cwd } })

test('a run is a directory with state.json; resolution skips dot and underscore', () => {
  const ws = tmp()
  const a = run(ws, 'case-a')
  fs.mkdirSync(path.join(ws, 'runs', '.archive'), { recursive: true })
  fs.mkdirSync(path.join(ws, 'runs', '_staging', 'x'), { recursive: true })
  assert.equal(isRunDir(a), true)
  assert.equal(isRunDir(path.join(ws, 'runs', '.archive')), false)
  assert.equal(resolveRunForSession(sessionOn(ws), {}).run, a)
})

test('a legacy session whose cwd is the run is rejected with a migration message', () => {
  const ws = tmp()
  const a = run(ws, 'case-a')
  const resolved = resolveRunForSession(sessionOn(a), { workingDirectory: { get: () => a } })
  assert.match(resolved.error!, /legacy-cwd-is-run/)
  assert.equal(resolved.run, undefined)
})

test('a session on the workspace resolves the single run', () => {
  const ws = tmp()
  const a = run(ws, 'case-a')
  assert.equal(resolveRunForSession(sessionOn(ws), {}).run, a)
})

test('two runs without a binding is an error, never a guess', () => {
  const ws = tmp()
  run(ws, 'case-a')
  run(ws, 'case-b')
  const resolved = resolveRunForSession(sessionOn(ws), {})
  assert.match(resolved.error!, /multiple runs/)
  assert.equal(resolved.run, undefined)
})

test('an explicit binding wins and a missing binding directory is reported', () => {
  const ws = tmp()
  const a = run(ws, 'case-a')
  run(ws, 'case-b')
  assert.equal(resolveRunForSession(sessionOn(ws), { bound: a }).run, a)
  assert.match(resolveRunForSession(sessionOn(ws), { bound: path.join(ws, 'runs', 'gone') }).error!, /is gone/)
})

test('enterSession refuses a run owned by another session', async () => {
  const { enterSession } = await import('../../../packages/bizsim-pack/src/host/workspace.ts')
  const ws = tmp()
  const owned = run(ws, 'case-owned')
  fs.writeFileSync(path.join(owned, 'state.json'), JSON.stringify({ run_id: 'case-owned', session_id: 'session-owner-0001' }))
  const agent = { session: { header: { cwd: ws } } }
  const bound: string[] = []
  const ctx: HostWorkspaceContext = {
    get: (name: string) => (name === 'agents'
      ? { get: () => agent }
      : name === 'workingDirectory' ? { set: async (_agent: unknown, target: string) => { bound.push(target); return target } } : null),
  }
  const result = await enterSession(ctx, { sessionId: 'session-second-0002', run: owned })
  assert.match(result.error!, /already linked to session-owner-0001/)
  assert.deepEqual(bound, [], 'a refused bind must not change the working directory')
})

test('enterSession view mode points at a foreign-owned run without taking it', async () => {
  const { enterSession } = await import('../../../packages/bizsim-pack/src/host/workspace.ts')
  const ws = tmp()
  const owned = run(ws, 'case-owned')
  fs.writeFileSync(path.join(owned, 'state.json'), JSON.stringify({ run_id: 'case-owned', session_id: 'session-owner-0001' }))
  const agent = { session: { header: { cwd: ws } } }
  const bound: string[] = []
  const ctx: HostWorkspaceContext = {
    get: (name: string) => (name === 'agents'
      ? { get: () => agent }
      : name === 'workingDirectory' ? { set: async (_agent: unknown, target: string) => { bound.push(target); return target } } : null),
  }
  const result = await enterSession(ctx, { sessionId: 'session-second-0002', run: owned, mode: 'view' })
  assert.equal(result.run, owned)
  assert.deepEqual(bound, [owned], 'a view request still points at the run')
  assert.equal((JSON.parse(fs.readFileSync(path.join(owned, 'state.json'), 'utf8')) as { session_id?: string }).session_id, 'session-owner-0001')
})

test('enterSession view retires a prior blank viewer and leaves the owner session', async () => {
  const ws = tmp()
  const owned = run(ws, 'case-owned')
  const other = run(ws, 'case-other')
  fs.writeFileSync(path.join(owned, 'state.json'), JSON.stringify({ run_id: 'case-owned', session_id: 'session-owner-0001' }))
  fs.writeFileSync(path.join(other, 'state.json'), JSON.stringify({ run_id: 'case-other', session_id: 'session-other-owner-0007' }))
  const agent = { session: { header: { cwd: ws } } }
  const bound: string[] = []
  const archived: string[] = []
  const observations: Record<string, { header: { cwd: string }; events: Array<Record<string, unknown>> }> = {
    'session-owner-0001': { header: { cwd: ws }, events: [{ type: 'working-directory/change', data: { cwd: owned } }] },
    'session-stale-0002': { header: { cwd: ws }, events: [{ type: 'working-directory/change', data: { cwd: owned } }] },
    'session-history-0004': { header: { cwd: ws }, events: [{ type: 'turn/start' }, { type: 'working-directory/change', data: { cwd: owned } }] },
    'session-draft-0005': {
      header: { cwd: ws },
      events: [{ type: 'user/message', data: { source: { kind: 'user' } } }, { type: 'working-directory/change', data: { cwd: owned } }],
    },
    'session-other-0006': { header: { cwd: ws }, events: [{ type: 'working-directory/change', data: { cwd: other } }] },
    'session-other-owner-0007': { header: { cwd: ws }, events: [{ type: 'working-directory/change', data: { cwd: other } }] },
    'session-viewer-0003': { header: { cwd: ws }, events: [{ type: 'working-directory/change', data: { cwd: owned } }] },
  }
  const ctx: HostWorkspaceContext = {
    get: (name: string) => {
      if (name === 'agents') return { get: (id: string) => (id === 'session-viewer-0003' ? agent : undefined) }
      if (name === 'workingDirectory') return { set: async (_agent: unknown, target: string) => { bound.push(target); return target } }
      if (name === 'workspaceRegistry') {
        return {
          list: () => [{ path: ws, sessionIds: Object.keys(observations) }],
          archiveSession: async (id: string) => { archived.push(id) },
        }
      }
      if (name === 'sessionQuery') return { observeSession: async (id: string) => observations[id] }
      return null
    },
  }
  const result = await enterSession(ctx, {
    sessionId: 'session-viewer-0003',
    run: owned,
    mode: 'view',
    candidates: [
      'session-owner-0001',
      'session-stale-0002',
      'session-history-0004',
      'session-draft-0005',
      'session-other-0006',
      'session-other-owner-0007',
      'session-viewer-0003',
    ],
  })
  assert.equal(result.run, owned)
  assert.deepEqual(bound, [owned], 'a view request still points at the run')
  assert.deepEqual(
    archived,
    ['session-stale-0002', 'session-other-0006'],
    'a blank view binding to any run in the workspace is retired; the owner drafts are not',
  )
  assert.deepEqual(result.retired, ['session-stale-0002', 'session-other-0006'])
  assert.equal((JSON.parse(fs.readFileSync(path.join(owned, 'state.json'), 'utf8')) as { session_id?: string }).session_id, 'session-owner-0001')
})

test('enterSession view keeps reading when retirement fails or is unavailable', async () => {
  const ws = tmp()
  const owned = run(ws, 'case-owned')
  fs.writeFileSync(path.join(owned, 'state.json'), JSON.stringify({ run_id: 'case-owned', session_id: 'session-owner-0001' }))
  const agent = { session: { header: { cwd: ws } } }
  const bound: string[] = []
  const observe = async () => ({ header: { cwd: ws }, events: [{ type: 'working-directory/change', data: { cwd: owned } }] })
  const ctxWith = (registry: unknown): HostWorkspaceContext => ({
    get: (name: string) => {
      if (name === 'agents') return { get: () => agent }
      if (name === 'workingDirectory') return { set: async (_agent: unknown, target: string) => { bound.push(target); return target } }
      if (name === 'workspaceRegistry') return registry
      if (name === 'sessionQuery') return { observeSession: observe }
      return null
    },
  })
  const failing = await enterSession(ctxWith({
    list: () => [{ path: ws, sessionIds: ['session-stale-0002', 'session-viewer-0003'] }],
    archiveSession: async () => { throw new Error('archive refused') },
  }), { sessionId: 'session-viewer-0003', run: owned, mode: 'view', candidates: ['session-stale-0002'] })
  assert.equal(failing.run, owned)
  assert.deepEqual(failing.retired, [])
  const unavailable = await enterSession(ctxWith(null), {
    sessionId: 'session-viewer-0003', run: owned, mode: 'view', candidates: ['session-stale-0002'],
  })
  assert.equal(unavailable.run, owned)
  assert.deepEqual(unavailable.retired, [])
  assert.deepEqual(bound, [owned, owned], 'the case stays readable either way')
})

test('enterSession bind never retires candidates', async () => {
  const ws = tmp()
  const owned = run(ws, 'case-owned')
  const agent = { session: { header: { cwd: ws } } }
  const archived: string[] = []
  const ctx: HostWorkspaceContext = {
    get: (name: string) => {
      if (name === 'agents') return { get: () => agent }
      if (name === 'workingDirectory') return { set: async (_agent: unknown, target: string) => target }
      if (name === 'workspaceRegistry') return {
        list: () => [{ path: ws, sessionIds: ['session-stale-0002'] }],
        archiveSession: async (id: string) => { archived.push(id) },
      }
      if (name === 'sessionQuery') {
        return { observeSession: async () => ({ header: { cwd: ws }, events: [{ type: 'working-directory/change', data: { cwd: owned } }] }) }
      }
      return null
    },
  }
  const result = await enterSession(ctx, { sessionId: 'session-owner-0001', run: owned, candidates: ['session-stale-0002'] })
  assert.equal(result.run, owned)
  assert.deepEqual(archived, [], 'the bind path owns the run and must leave other sessions alone')
})

test('enterSession refuses an unreadable owner state before it changes the directory', async () => {
  const { enterSession } = await import('../../../packages/bizsim-pack/src/host/workspace.ts')
  const ws = tmp()
  const broken = run(ws, 'case-broken')
  fs.writeFileSync(path.join(broken, 'state.json'), '{not json')
  const agent = { session: { header: { cwd: ws } } }
  const bound: string[] = []
  const ctx: HostWorkspaceContext = {
    get: (name: string) => (name === 'agents'
      ? { get: () => agent }
      : name === 'workingDirectory' ? { set: async (_agent: unknown, target: string) => { bound.push(target); return target } } : null),
  }
  const result = await enterSession(ctx, { sessionId: 's1', run: broken })
  assert.match(result.error!, /cannot read .*state\.json/)
  assert.deepEqual(bound, [], 'an unreadable owner read fails closed')
  const invalidMode = await enterSession(ctx, { sessionId: 's1', run: broken, mode: 'steal' })
  assert.match(invalidMode.error!, /mode must be bind\|view/)
})

test('enterSession binds a contained run and reports every refusal', async () => {
  const { enterSession } = await import('../../../packages/bizsim-pack/src/host/workspace.ts')
  const ws = tmp()
  const a = run(ws, 'case-a')
  const outside = tmp()
  const stranger = path.join(outside, 'runs', 'case-z')
  fs.mkdirSync(stranger, { recursive: true })
  fs.writeFileSync(path.join(stranger, 'state.json'), '{}')
  fs.writeFileSync(path.join(stranger, 'RUN_RECORD.md'), '# RUN_RECORD\n')
  const agent = { session: { header: { cwd: ws } } }
  const ctxWith = (set: (agentArg: unknown, target: string) => Promise<string>): HostWorkspaceContext => ({
    get: (name: string) => (name === 'agents' ? { get: () => agent } : name === 'workingDirectory' ? { set } : null),
  })
  const ok = await enterSession(ctxWith(async () => a), { sessionId: 's1', run: a })
  assert.equal(ok.run, a)
  const notRun = await enterSession(ctxWith(async () => a), { sessionId: 's1', run: path.join(ws, 'runs') })
  assert.match(notRun.error!, /not a run bundle/)
  const outsideErr = await enterSession(ctxWith(async () => a), { sessionId: 's1', run: stranger })
  assert.match(outsideErr.error!, /outside/)
  const noAgent = await enterSession({ get: () => ({ get: () => undefined }) }, { sessionId: 's2', run: a })
  assert.match(noAgent.error!, /no live agent/)
  const noService = await enterSession({ get: (n: string) => (n === 'agents' ? { get: () => agent } : null) }, { sessionId: 's1', run: a })
  assert.match(noService.error!, /unavailable/)
  const throws = await enterSession(ctxWith(async () => { throw new Error('boom') }), { sessionId: 's1', run: a })
  assert.match(throws.error!, /could not bind/)

  fs.writeFileSync(path.join(outside, 'state.json'), '{}')
  fs.writeFileSync(path.join(outside, 'RUN_RECORD.md'), '# RUN_RECORD\n')
  const escape = path.join(ws, 'runs', 'case-escape')
  fs.symlinkSync(outside, escape, 'dir')
  const escapeErr = await enterSession(ctxWith(async () => a), { sessionId: 's1', run: escape })
  assert.match(escapeErr.error!, /outside/, 'a symlinked run outside the workspace must be refused')

  const linkWorkspace = path.join(tmp(), 'project')
  fs.symlinkSync(ws, linkWorkspace, 'dir')
  const linkedAgent = { session: { header: { cwd: linkWorkspace } } }
  const linkedCtx: HostWorkspaceContext = {
    get: (name: string) => (name === 'agents' ? { get: () => linkedAgent } : name === 'workingDirectory' ? { set: async () => a } : null),
  }
  const linked = await enterSession(linkedCtx, { sessionId: 's2', run: a })
  assert.equal(linked.run, a, 'a workspace reached through a symlink must still contain its runs')
})

test('activeLeadCaseDirOf and resolveCaseEntryRun honor prototype-getter Session.id', () => {
  const ws = tmp()
  const caseDir = run(ws, 'case-proto')
  fs.writeFileSync(path.join(caseDir, 'state.json'), JSON.stringify({ run_id: 'case-proto', session_id: 's-proto' }))
  class ProtoSession {
    readonly header: { readonly cwd: string }
    constructor(cwd: string) { this.header = { cwd } }
    get id(): string { return 's-proto' }
  }
  const agent = { session: new ProtoSession(ws) }
  const ctx: HostWorkspaceContext = {
    get: (name: string) => (name === 'workingDirectory' ? { get: () => caseDir } : null),
  }
  assert.equal(activeLeadCaseDirOf(ctx, agent), caseDir)
  assert.deepEqual(resolveCaseEntryRun(ctx, agent, caseDir), { run: path.resolve(caseDir) })
})

test('an escaping state symlink is not read as the case owner', () => {
  const ws = tmp()
  const a = run(ws, 'case-a')
  const outside = path.join(ws, `outside-state-${process.pid}.json`)
  fs.writeFileSync(outside, JSON.stringify({ run_id: 'x', session_id: 'session-outside' }))
  fs.rmSync(path.join(a, 'state.json'))
  fs.symlinkSync(outside, path.join(a, 'state.json'))
  try {
    assert.throws(
      () => sessionOwnerOf(a),
      (error: unknown) => /G18|contain|symlink/i.test(error instanceof Error ? error.message : String(error)),
      'a state symlink outside the case must not become the owner',
    )
  } finally {
    fs.rmSync(outside, { force: true })
  }
})

test('the host and the cockpit agree on what a run bundle is', async () => {
  const ws = tmp()
  const complete = path.join(ws, 'runs', 'case-complete')
  fs.mkdirSync(complete, { recursive: true })
  fs.writeFileSync(path.join(complete, 'state.json'), '{"run_id":"x"}')
  fs.writeFileSync(path.join(complete, 'RUN_RECORD.md'), '# RUN_RECORD\n')
  const half = path.join(ws, 'runs', 'case-half')
  fs.mkdirSync(half, { recursive: true })
  fs.writeFileSync(path.join(half, 'state.json'), '{"run_id":"x"}')

  assert.equal(isRunDir(complete), true, 'a complete run is a run for the host')
  assert.equal(cockpitIsRunDir(complete), true, 'a complete run is a run for the cockpit')
  assert.equal(isRunDir(half), cockpitIsRunDir(half), 'the host and the cockpit give one answer')
  assert.equal(isRunDir(half), false, 'a state-only directory is not a renderable run bundle')

  const set: string[] = []
  const ctx: HostWorkspaceContext = {
    get: (name: string) => name === 'agents'
      ? { get: () => ({ session: { header: { cwd: ws } } }) }
      : name === 'workingDirectory' ? { set: (_agent: unknown, value: string) => set.push(value) } : null,
  }
  const refused = await enterSession(ctx, { sessionId: 's-half', run: half })
  assert.match(refused.error!, /not a run bundle/, 'the bind path refuses a state-only directory')
  assert.deepEqual(set, [], 'a state-only directory is never bound')
})

test('unbound fresh session in single-run workspace does not project unrelated single run', () => {
  const ws = tmp()
  const existing = run(ws, 'case-existing')
  fs.writeFileSync(path.join(existing, 'state.json'), JSON.stringify({ run_id: 'case-existing', session_id: 'session-old-0001' }))

  const fresh = { header: { id: 'session-fresh-0002', cwd: ws } }
  const resolvedForeign = resolveRunForSession(fresh, { allowSingle: false })
  assert.equal(resolvedForeign.run, undefined, 'foreign single run must not project onto fresh session')
  assert.match(resolvedForeign.error, /no run bound/)

  const unowned = tmp()
  run(unowned, 'case-unowned')
  const resolvedUnowned = resolveRunForSession({ header: { id: 'session-fresh-0002', cwd: unowned } }, { allowSingle: false })
  assert.equal(resolvedUnowned.run, undefined, 'unowned single run must not project onto unbound session')

  const owner = { header: { id: 'session-old-0001', cwd: ws } }
  const resolvedOwner = resolveRunForSession(owner, { allowSingle: false })
  assert.equal(resolvedOwner.run, existing, 'owning session still resolves its own run')
  assert.equal(resolvedOwner.source, 'owner')

  const boundOther = run(ws, 'case-second')
  const resolvedBound = resolveRunForSession(fresh, { workingDirectory: { get: () => boundOther }, allowSingle: false })
  assert.equal(resolvedBound.run, boundOther, 'explicit workingDirectory binding still resolves')
  assert.equal(resolvedBound.source, 'binding')
})

test('single-run fallback refuses owned case for foreign session while keeping unowned fallback', () => {
  const ws = tmp()
  const owned = run(ws, 'case-owned')
  fs.writeFileSync(path.join(owned, 'state.json'), JSON.stringify({ run_id: 'case-owned', session_id: 'session-owner-1' }))

  const foreign = resolveRunForSession({ header: { id: 'session-foreign-2', cwd: ws } })
  assert.equal(foreign.run, undefined, 'single-run fallback must refuse case already owned by another session')
  assert.match(foreign.error ?? '', /bound to another session/)

  const owner = resolveRunForSession({ header: { id: 'session-owner-1', cwd: ws } })
  assert.equal(owner.run, owned, 'owning session still resolves its single case')
  assert.equal(owner.source, 'owner')

  const unownedWs = tmp()
  const unowned = run(unownedWs, 'case-unowned')
  const unownedResolved = resolveRunForSession({ header: { id: 'session-foreign-2', cwd: unownedWs } })
  assert.equal(unownedResolved.run, unowned, 'single-run fallback still resolves unowned case')
  assert.equal(unownedResolved.source, 'single')

  const corruptWs = tmp()
  const corrupt = run(corruptWs, 'case-corrupt')
  fs.writeFileSync(path.join(corrupt, 'state.json'), '{not-json')
  const corruptRes = resolveRunForSession({ header: { id: 'session-foreign-2', cwd: corruptWs } })
  assert.equal(corruptRes.run, undefined, 'corrupt single-run state must fail closed')
  assert.match(corruptRes.error ?? '', /unreadable|cannot read|bound/i)
})

test('resolveStartupWorkspace prefers env and returns null when unconfigured', () => {
  assert.deepEqual(resolveStartupWorkspace({ env: '/tmp/custom-ws' }), { workspace: path.resolve('/tmp/custom-ws'), source: 'env' })
  assert.deepEqual(resolveStartupWorkspace({}), { workspace: null, source: null })
})

test('workspace resolution degrades ELOOP cwd via canonicalOrNull and rethrows unexpected fs errors in runsIn', () => {
  const dir = tmp()
  const loopA = path.join(dir, 'loop-a')
  const loopB = path.join(dir, 'loop-b')
  fs.symlinkSync(loopB, loopA)
  fs.symlinkSync(loopA, loopB)
  const res = resolveRunForSession({ header: { cwd: loopA } }, {})
  assert.equal(res.run, undefined)

  const ws = tmp()
  const runsDir = path.join(ws, 'runs')
  fs.mkdirSync(runsDir, { recursive: true })
  const origReaddir = fs.readdirSync
  fs.readdirSync = ((
    target: fs.PathLike,
    options?: (fs.ObjectEncodingOptions & { withFileTypes?: false; recursive?: boolean }) | BufferEncoding | null,
  ) => {
    if (String(target) === runsDir) throw Object.assign(new Error('EIO'), { code: 'EIO' })
    return options === undefined ? origReaddir(target) : origReaddir(target, options)
  }) as typeof fs.readdirSync
  try {
    assert.throws(() => resolveRunForSession({ header: { cwd: ws } }, {}), /EIO/)
  } finally {
    fs.readdirSync = origReaddir
  }
})

// BUG-458 regression
test('persisted session without live agent resolves projection and bind after restart via sessionQuery', async () => {
  const owned = freshRun({ type: 'quick_review' })
  const ws = path.dirname(path.dirname(owned))
  const other = path.join(ws, 'runs', 'case-notready')
  fs.cpSync(owned, other, { recursive: true })
  const stateFile = path.join(owned, 'state.json')
  const ownedState = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as { session_id?: string }
  ownedState.session_id = 'session-p3a'
  fs.writeFileSync(stateFile, JSON.stringify(ownedState))

  let disposedCount = 0
  type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>
  const handlers = new Map<string, RouteHandler>()
  const ctx: CockpitRouteContext & HostWorkspaceContext = {
    webServer: { register: ({ path: routePath, handler }) => { handlers.set(routePath, handler); return () => {} } },
    get(name: string) {
      if (name === 'agents') return new Map() // empty after restart
      if (name === 'connection') return { caller: () => ({ role: 'local', id: 'u1' }) }
      if (name === 'sessionQuery') {
        return {
          async observeSession(id: string) {
            if (id === 'session-p3a') {
              return {
                header: { id, cwd: ws },
                events: [{ type: 'working-directory/change', data: { cwd: owned } }],
                [Symbol.dispose]() { disposedCount += 1 },
              }
            }
            if (id === 'session-blank') {
              return {
                header: { id, cwd: ws },
                events: [{ type: 'working-directory/change', data: { cwd: ws } }],
                [Symbol.dispose]() { disposedCount += 1 },
              }
            }
            return null
          },
        }
      }
      return null
    },
  }
  registerCockpitRoutes(ctx)

  interface RouteJsonBody {
    run?: { id?: string } | null
    code?: string
    currentRun?: string | null
  }
  const callJson = async (
    routePath: string,
    url: string,
    body: Record<string, unknown> | null = null,
  ): Promise<{ status: number; body: RouteJsonBody }> => {
    let status = 200
    let payload = ''
    const req: CockpitRouteRequest = {
      method: body ? 'POST' : 'GET',
      url,
      async *[Symbol.asyncIterator]() { if (body) yield Buffer.from(JSON.stringify(body), 'utf8') },
    }
    const res: CockpitRouteResponse = {
      writeHead(code: number) { status = code },
      end(chunk?: string) { payload = chunk ?? '' },
    }
    await handlers.get(routePath)!(req, res)
    return { status, body: JSON.parse(payload) as RouteJsonBody }
  }

  const proj = await callJson('/bizsim/projection', '/bizsim/projection?session=session-p3a')
  assert.equal(proj.status, 200)
  assert.equal(proj.body.run?.id, path.basename(owned), `expected case-run projection, got: ${JSON.stringify(proj.body)}`)

  const blankProj = await callJson('/bizsim/projection', '/bizsim/projection?session=session-blank')
  assert.equal(blankProj.status, 200)
  assert.equal(blankProj.body.code, 'no-run')

  const casesRes = await callJson('/bizsim/cases', '/bizsim/cases', { paths: [ws], session: 'session-p3a' })
  assert.equal(casesRes.status, 200)
  assert.equal(casesRes.body.currentRun, owned)

  const enterRes = await enterSession(ctx, { sessionId: 'session-p3a', run: owned, mode: 'bind' })
  assert.equal(enterRes.error, undefined)
  assert.equal(enterRes.run, owned)

  // A verifiable owner (its log exists in this home and works in the run) is not
  // stealable by a blank session.
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-host-ws-home-'))
  const logDir = path.join(home, 'sessions', '--group--', 'session-p3a')
  fs.mkdirSync(logDir, { recursive: true })
  fs.writeFileSync(path.join(logDir, 'session.v4.jsonl'), `${[
    JSON.stringify({ type: 'session', id: 'session-p3a', cwd: ws }),
    JSON.stringify({ type: 'working-directory/change', data: { cwd: owned } }),
    JSON.stringify({ type: 'turn/end' }),
  ].join('\n')}\n`, 'utf8')
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  let foreignEnter
  try {
    foreignEnter = await enterSession(ctx, { sessionId: 'session-blank', run: owned, mode: 'bind' })
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  }
  assert.match(foreignEnter.error!, /already linked/)
  assert.ok(disposedCount >= 3, 'observeSession handles must always be disposed')
})

test('resolveSessionRun and retire tolerate live agents, missing candidates, failing observeSession, and throwing dispose', async () => {
  const ws = tmp()
  const caseA = run(ws, 'case-a')
  const services: Record<string, unknown> = {
    workingDirectory: { getSession: async () => null },
    agents: {
      get: (id: string) => (id === 'live-1' ? { session: { id: 'live-1', header: { cwd: ws } } } : null),
    },
    sessionQuery: {
      observeSession: async (id: string) => {
        if (id === 'throws') throw new Error('boom')
        return {
          header: { cwd: ws },
          events: [],
          [Symbol.dispose]() { throw new Error('already disposed') },
        }
      },
    },
  }
  const ctx: HostWorkspaceContext = {
    get: (name: string) => services[name] ?? null,
  }
  assert.equal((await resolveSessionRun(ctx, 'live-1', { allowSingle: true }))?.run, caseA)
  assert.equal(await resolveSessionRun(ctx, 'throws', { allowSingle: true }), null)
  assert.equal((await resolveSessionRun(ctx, 'dormant-dispose-throws', { allowSingle: true }))?.run, caseA)

  const retired = await enterSession(ctx, {
    sessionId: 'viewer-1',
    mode: 'retire',
    workspace: ws,
    candidates: [path.join(ws, 'missing-dir'), caseA],
  })
  assert.equal(retired.retired?.length ?? 0, 0)
})

test('dormant enterSession refuses mismatched persistedBound run instead of returning wrong case', async () => {
  const ws = tmp()
  const caseA = run(ws, 'case-a')
  fs.writeFileSync(path.join(caseA, 'state.json'), JSON.stringify({ run_id: 'case-a', session_id: 'session-dorm-1' }))
  const caseB = run(ws, 'case-b')
  const services: Record<string, unknown> = {
    agents: { get: () => null },
    sessionQuery: {
      observeSession: async () => ({
        header: { id: 'session-dorm-1', cwd: ws },
        events: [{ type: 'working-directory/change', data: { cwd: caseB } }],
        [Symbol.dispose]() {},
      }),
    },
  }
  const ctx: HostWorkspaceContext = {
    get: (name: string) => services[name] ?? null,
  }
  const mismatched = await enterSession(ctx, { sessionId: 'session-dorm-1', run: caseA, mode: 'bind' })
  assert.equal(typeof mismatched.error, 'string')
  assert.match(mismatched.error!, /no live agent|bound to/i)
  assert.equal(mismatched.run, undefined)

  const matched = await enterSession(ctx, { sessionId: 'session-dorm-1', run: caseB, mode: 'view' })
  assert.equal(matched.error, undefined)
  assert.equal(matched.run, caseB)

  const ownedNullWs = tmp()
  const ownedCase = run(ownedNullWs, 'case-owned')
  fs.writeFileSync(path.join(ownedCase, 'state.json'), JSON.stringify({ run_id: 'case-owned', session_id: 'session-dorm-null' }))
  const ownedServices: Record<string, unknown> = {
    agents: { get: () => null },
    sessionQuery: {
      observeSession: async () => ({
        header: { id: 'session-dorm-null', cwd: ownedNullWs },
        events: [],
        [Symbol.dispose]() {},
      }),
    },
  }
  const ownedCtx: HostWorkspaceContext = {
    get: (name: string) => ownedServices[name] ?? null,
  }
  const allowed = await enterSession(ownedCtx, { sessionId: 'session-dorm-null', run: ownedCase, mode: 'bind' })
  assert.equal(allowed.error, undefined)
  assert.equal(allowed.run, ownedCase)
})

test('BUG-563: retirePriorViewers skips activeSessions and running agents while still retiring idle orphans', async () => {
  const ws = tmp()
  const caseA = run(ws, 'case-a')
  const caseB = run(ws, 'case-b')
  const caseIdle = run(ws, 'case-idle')
  const archived: string[] = []
  const observations: Record<string, { header: { cwd: string }; events: Array<Record<string, unknown>> }> = {
    'viewer-tab-a': { header: { cwd: ws }, events: [{ type: 'working-directory/change', data: { cwd: caseA } }] },
    'viewer-running': { header: { cwd: ws }, events: [{ type: 'working-directory/change', data: { cwd: caseB } }] },
    'viewer-idle': { header: { cwd: ws }, events: [{ type: 'working-directory/change', data: { cwd: caseIdle } }] },
    'viewer-new': { header: { cwd: ws }, events: [] },
  }
  const ctx: HostWorkspaceContext = {
    get: (name: string) => {
      if (name === 'agents') {
        return {
          get: (id: string) => {
            if (id === 'viewer-new') return { session: { header: { cwd: ws } } }
            if (id === 'viewer-running') return { status: 'running', session: { header: { cwd: ws } } }
            return null
          },
        }
      }
      if (name === 'workingDirectory') return { set: async (_agent: unknown, target: string) => target }
      if (name === 'workspaceRegistry') {
        return {
          list: () => [{ path: ws, sessionIds: ['viewer-tab-a', 'viewer-running', 'viewer-idle', 'viewer-new'] }],
          archiveSession: async (id: string) => { archived.push(id) },
        }
      }
      if (name === 'sessionQuery') {
        return {
          observeSession: async (id: string) => ({ ...observations[id]!, [Symbol.dispose]() {} }),
        }
      }
      return null
    },
  }
  const result = await enterSession(ctx, {
    sessionId: 'viewer-new',
    run: caseB,
    mode: 'view',
    candidates: ['viewer-tab-a', 'viewer-running', 'viewer-idle'],
    activeSessions: ['viewer-tab-a'],
  })
  assert.equal(result.run, caseB)
  assert.deepEqual(result.retired, ['viewer-idle'])
  assert.deepEqual(archived, ['viewer-idle'], 'must protect activeSessions and running agents while still retiring idle orphans')
})

test('enterSession mode=reset clears a blank viewer run binding back to its project workspace and refuses run directories', async () => {
  const ws = tmp()
  const caseRun = run(ws, 'case-reset')
  const setCalls: string[] = []
  const agent = { session: { header: { cwd: ws } } }
  const ctx: HostWorkspaceContext = {
    get: (name: string) => {
      if (name === 'agents') return { get: (id: string) => (id === 's-reset' ? agent : null) }
      if (name === 'workingDirectory') return { set: async (_a: unknown, target: string) => { setCalls.push(target); return target } }
      return null
    },
  }
  const ok = await enterSession(ctx, { sessionId: 's-reset', mode: 'reset', workspace: ws })
  assert.equal(ok.reset, canonicalOrResolved(ws))
  assert.deepEqual(setCalls, [canonicalOrResolved(ws)], 'workingDirectory resets back to the project workspace')

  const refused = await enterSession(ctx, { sessionId: 's-no-agent', mode: 'reset', workspace: caseRun })
  assert.match(refused.error!, /must not be a run directory/)
})

test('resolveSessionRun reads DSH 0.2.2 SessionObservation.projections.values.workingDirectory when events omit working-directory/change', async () => {
  const ws = tmp()
  const caseBound = run(ws, 'case-dormant-proj')
  const services: Record<string, unknown> = {
    agents: { get: () => null },
    sessionQuery: {
      observeSession: async () => ({
        source: 'prepared',
        header: { id: 'session-dormant-022', cwd: ws },
        events: [],
        projections: { values: { workingDirectory: caseBound } },
        [Symbol.dispose]() {},
      }),
    },
  }
  const ctx: HostWorkspaceContext = {
    get: (name: string) => services[name] ?? null,
  }
  const resolved = await resolveSessionRun(ctx, 'session-dormant-022', { allowSingle: false })
  assert.equal(resolved?.run, caseBound, 'resolveSessionRun must read DSH 0.2.2 projections.values.workingDirectory')
  assert.equal(resolved?.source, 'binding')

  // Boundary: when workingDirectory equals project workspace, returns null run.
  const wsOnlyServices: Record<string, unknown> = {
    agents: { get: () => null },
    sessionQuery: {
      observeSession: async () => ({
        source: 'prepared',
        header: { id: 'session-dormant-ws', cwd: ws },
        events: [],
        projections: { values: { workingDirectory: ws } },
        [Symbol.dispose]() {},
      }),
    },
  }
  const ctxWorkspaceOnly: HostWorkspaceContext = {
    get: (name: string) => wsOnlyServices[name] ?? null,
  }
  const unbound = await resolveSessionRun(ctxWorkspaceOnly, 'session-dormant-ws', { allowSingle: false })
  assert.equal(unbound?.run, undefined)
})

test('resolveSessionRun reads DSH 0.3.0 workspace-root/change events when no projection is present', async () => {
  const ws = tmp()
  const caseBound = run(ws, 'case-dormant-wsroot')
  const services: Record<string, unknown> = {
    agents: { get: () => null },
    sessionQuery: {
      observeSession: async () => ({
        source: 'prepared',
        header: { id: 'session-dormant-030', cwd: ws },
        events: [{ type: 'workspace-root/change', data: { cwd: caseBound } }],
        [Symbol.dispose]() {},
      }),
    },
  }
  const ctx: HostWorkspaceContext = { get: (name: string) => services[name] ?? null }
  const resolved = await resolveSessionRun(ctx, 'session-dormant-030', { allowSingle: false })
  assert.equal(resolved?.run, caseBound, 'resolveSessionRun must read workspace-root/change')
  assert.equal(resolved?.source, 'binding')
})

function canonicalOrResolved(p: string) {
  return fs.realpathSync(p)
}

// BUG-794 regression
test('a forked legacy case session is re-entered at its case directory or refuses to present a case', async () => {
  const { activeLeadCaseDirOf, rehydrateLegacySessionDirectory } = await import('../../../packages/bizsim-pack/src/host/workspace.ts')
  const ws = tmp()
  const caseDir = run(ws, 'case-legacy-794')
  const home = path.join(ws, 'home-legacy-794')
  const parentId = 'session-legacy-0794'
  const forkId = 'session-fork-0794'
  fs.writeFileSync(path.join(caseDir, 'state.json'), JSON.stringify({ run_id: 'case-legacy-794', session_id: parentId }))
  for (const [id, parentSession] of [[parentId, null], [forkId, parentId]] as const) {
    const dir = path.join(home, 'sessions', '--group--', id)
    fs.mkdirSync(dir, { recursive: true })
    const events = [
      { type: 'session', id, agentPreset: 'lead', cwd: ws, ...(parentSession ? { parentSession } : {}) },
      { type: 'working-directory/change', data: { cwd: caseDir } },
    ]
    fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
  }

  let effectiveDir = ws
  const setCalls: string[] = []
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const ctx: HostWorkspaceContext = {
      get: (name: string) => {
        if (name === 'workingDirectory') {
          return {
            get: () => effectiveDir,
            set: async (_target: unknown, dir: string) => {
              setCalls.push(dir)
              effectiveDir = dir
              return dir
            },
          }
        }
        return null
      },
    }
    const forkAgent = { session: { id: forkId, header: { id: forkId, agentPreset: 'lead', cwd: ws, parentSession: parentId } } }
    await rehydrateLegacySessionDirectory(ctx, forkAgent)
    assert.equal(effectiveDir, caseDir, 'forked legacy session with working-directory/change must rehydrate workingDirectory')
    assert.deepEqual(setCalls, [caseDir])
    // Still owned by parentId -> Lead typed-tools refuse to present until explicitly taken over.
    assert.equal(activeLeadCaseDirOf(ctx, forkAgent), null, 'foreign-owned forked legacy session refuses to present a case')

    // Original owner session ALSO rehydrates through installSessionLink's agent/created hook.
    const { installSessionLink } = await import('../../../packages/bizsim-pack/src/host/session-link.ts')
    effectiveDir = ws
    setCalls.length = 0
    const ownerAgent = { session: { id: parentId, header: { id: parentId, agentPreset: 'lead', cwd: ws } } }
    const handlers = new Map<string, (arg: unknown) => void>()
    const disposeLink = installSessionLink({
      get: ctx.get,
      on: (event: string, fn: (arg: unknown) => void) => {
        handlers.set(event, fn)
        return () => {}
      },
    } as never)
    handlers.get('agent/created')!({ agent: ownerAgent })
    await new Promise(resolve => setTimeout(resolve, 20))
    disposeLink()
    assert.equal(effectiveDir, caseDir)
    assert.equal(activeLeadCaseDirOf(ctx, ownerAgent), caseDir)
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
  }
})

// BUG-799 regression
test('an archived owner session can be superseded by an explicit takeover while a live owner still refuses a second bind', async () => {
  const caseDir = freshRun({ type: 'quick_review' })
  const ws = path.dirname(path.dirname(caseDir))
  const oldOwner = 'session-old-0799'
  const liveOwner = 'session-live-0799'
  const callerId = 'session-new-0799'
  const statePath = path.join(caseDir, 'state.json')
  const stateJson = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Record<string, unknown>
  stateJson.session_id = oldOwner
  fs.writeFileSync(statePath, `${JSON.stringify(stateJson, null, 2)}\n`)
  const agent = { session: { id: callerId, header: { id: callerId, agentPreset: 'lead', cwd: ws } } }
  const setCalls: string[] = []
  const archivedOwnerAgent: Record<string, unknown> = { status: 'idle', session: { id: oldOwner, header: { id: oldOwner, cwd: ws } } }
  let activeOwner: Record<string, unknown> | null = archivedOwnerAgent
  const archivedIds = new Set<string>([oldOwner])
  const ctx: HostWorkspaceContext = {
    get: (name: string) => {
      if (name === 'agents') {
        return {
          get: (id: string) => {
            if (id === callerId) return agent
            if (id === oldOwner) return activeOwner
            if (id === liveOwner) return activeOwner
            return null
          },
        }
      }
      if (name === 'workspaceRegistry') {
        return {
          archivedSessionIds: archivedIds,
          list: () => [{ path: ws, sessionIds: [oldOwner, liveOwner, callerId] }],
        }
      }
      if (name === 'workingDirectory') {
        return { set: async (_a: unknown, dir: string) => { setCalls.push(dir); return dir } }
      }
      return null
    },
  }

  // Without explicit takeover, foreign owner is still refused.
  const withoutFlag = await enterSession(ctx, { sessionId: callerId, run: caseDir, mode: 'bind' })
  assert.match(withoutFlag.error ?? '', /already linked/)

  // Explicit takeover against archived owner succeeds even if still idle in agents, releasing owner before binding.
  const tookOver = await enterSession(ctx, { sessionId: callerId, run: caseDir, mode: 'bind', takeover: true })
  assert.equal(tookOver.error, undefined)
  assert.equal(tookOver.run, caseDir)
  assert.deepEqual(setCalls, [caseDir])
  assert.equal(sessionOwnerOf(caseDir), null, 'takeover releases dead prior owner before new session links')

  // If the current owner is live (running agent), explicit takeover must still refuse.
  fs.writeFileSync(path.join(caseDir, 'state.json'), JSON.stringify({ run_id: 'case-takeover-799', session_id: liveOwner }))
  activeOwner = { status: 'running', session: { id: liveOwner, header: { id: liveOwner, cwd: ws } } }
  const liveBlocked = await enterSession(ctx, { sessionId: callerId, run: caseDir, mode: 'bind', takeover: true })
  assert.match(liveBlocked.error ?? '', /already linked|live|active/i)
})

// BUG-803 regression
test('after reset the active Lead case is null even when the run still records this session as its owner', async () => {
  const { activeLeadCaseDirOf } = await import('../../../packages/bizsim-pack/src/host/workspace.ts')
  const ws = tmp()
  const caseDir = run(ws, 'case-reset-803')
  const sid = 'session-reset-0803'
  fs.writeFileSync(path.join(caseDir, 'state.json'), JSON.stringify({ run_id: 'case-reset-803', session_id: sid }))
  let currentDir = caseDir
  const agent = { session: { id: sid, header: { id: sid, agentPreset: 'lead', cwd: ws } } }
  const ctx: HostWorkspaceContext = {
    get: (name: string) => {
      if (name === 'agents') return { get: (id: string) => (id === sid ? agent : null) }
      if (name === 'workingDirectory') {
        return {
          get: () => currentDir,
          set: async (_a: unknown, dir: string) => { currentDir = dir; return dir },
        }
      }
      return null
    },
  }
  assert.equal(activeLeadCaseDirOf(ctx, agent), caseDir)
  const reset = await enterSession(ctx, { sessionId: sid, mode: 'reset' })
  assert.equal(reset.error, undefined)
  assert.equal(currentDir, fs.realpathSync(ws))
  assert.equal(activeLeadCaseDirOf(ctx, agent), null, 'after reset activeLeadCaseDirOf must return null despite owner fallback')
  assert.equal(resolveRunForSession(agent.session, { ctx, workingDirectory: { get: () => currentDir } }).run, undefined, 'reset clears resolveRunForSession affinity')
})

test('enterSession restores reset mark when workingDirectory.set throws', async () => {
  const ws = tmp()
  const home = path.join(ws, '.home')
  const caseDir = run(ws, 'case-demo')
  fs.mkdirSync(home, { recursive: true })
  const sid = 'session-reset-fail-1'
  fs.writeFileSync(path.join(caseDir, 'state.json'), JSON.stringify({ run_id: 'case-demo', session_id: sid, phase: 'intake', revision: 1 }))
  const agent = { session: { id: sid, header: { id: sid, cwd: ws, agentPreset: 'lead' } } }
  const ctx: HostWorkspaceContext = {
    get(name: string) {
      if (name === 'profileContext') return { home }
      if (name === 'agents') return { get: (id: string) => (id === sid ? agent : null) }
      if (name === 'workingDirectory') {
        return {
          get: () => ws,
          set: async () => { throw new Error('disk full') },
        }
      }
      return null
    },
  }
  markHostResetSession(ctx, sid)
  assert.equal(isHostResetSession(ctx, sid), true)
  const res = await enterSession(ctx, { sessionId: sid, run: caseDir, mode: 'bind' })
  assert.match(res.error ?? '', /disk full/)
  assert.equal(isHostResetSession(ctx, sid), true, 'failed bind must preserve reset mark')
})

test('view and reset fallback marks stay isolated across distinct DSH_HOME contexts', () => {
  const homeA = path.join(os.tmpdir(), 'bsim-home-iso-a')
  const homeB = path.join(os.tmpdir(), 'bsim-home-iso-b')
  const ctxA = { get: (name: string) => (name === 'profileContext' ? { home: homeA } : null) }
  const ctxB = { get: (name: string) => (name === 'profileContext' ? { home: homeB } : null) }
  markHostViewSession(ctxA, 'session-shared-iso')
  markHostResetSession(ctxA, 'session-shared-iso')
  assert.equal(isHostViewSession(ctxA, 'session-shared-iso'), true)
  assert.equal(isHostResetSession(ctxA, 'session-shared-iso'), true)
  assert.equal(isHostViewSession(ctxB, 'session-shared-iso'), false)
  assert.equal(isHostResetSession(ctxB, 'session-shared-iso'), false)
})

// BUG-1008 regression
test('ancestor workspace lookup skips unrelated ancestors with a non-directory or symlink runs', () => {
  const outer = tmp()
  fs.mkdirSync(path.join(outer, 'runs'), { recursive: true })
  fs.writeFileSync(path.join(outer, 'runs', '.bizsim.json'), '{"schema":1}\n')

  const fileAncestor = path.join(outer, 'bad-file')
  const nestedFile = path.join(fileAncestor, 'sub', 'deep')
  fs.mkdirSync(nestedFile, { recursive: true })
  fs.writeFileSync(path.join(fileAncestor, 'runs'), 'not a dir\n')
  const resFile = resolveTarget({ cwd: nestedFile, env: null, record: null, explicit: null })
  assert.equal(resFile.kind, 'workspace')
  assert.equal(resFile.workspace, fs.realpathSync.native(outer))

  const otherWs = tmp()
  fs.mkdirSync(path.join(otherWs, 'runs'), { recursive: true })
  fs.writeFileSync(path.join(otherWs, 'runs', '.bizsim.json'), '{"schema":1}\n')
  const symAncestor = path.join(outer, 'bad-sym')
  const nestedSym = path.join(symAncestor, 'sub')
  fs.mkdirSync(nestedSym, { recursive: true })
  fs.symlinkSync(path.join(otherWs, 'runs'), path.join(symAncestor, 'runs'), 'dir')
  const resSym = resolveTarget({ cwd: nestedSym, env: null, record: null, explicit: null })
  assert.equal(resSym.kind, 'workspace')
  assert.equal(resSym.workspace, fs.realpathSync.native(outer))

  assert.throws(
    () => resolveTarget({ explicit: fileAncestor, env: null, record: null, cwd: nestedFile }),
    /not a run set directory|runs-not-directory/i,
  )
})

test('resolveRunForSession rejects a persisted bound run outside the session workspace', async () => {
  const runA = freshRun({ type: 'quick_review' })
  const wsA = workspaceOf(runA)
  const runB = freshRun({ type: 'quick_review' })
  const link = path.join(wsA, 'link-to-b')
  fs.symlinkSync(runB, link, 'dir')
  try {
    assert.equal(resolveRunForSession({ header: { cwd: wsA } }, { bound: runB, allowSingle: false }).run, undefined)
    assert.equal(resolveRunForSession({ header: { cwd: wsA } }, { bound: link, allowSingle: false }).run, undefined)
    assert.equal(resolveRunForSession({ header: { cwd: wsA } }, { bound: runA }).run, runA)
    const ctx = {
      get: (name: string) => {
        if (name === 'agents') return { get: () => null }
        if (name === 'sessionQuery') {
          return {
            observeSession: async () => ({
              header: { id: 'session-dormant-r8', cwd: wsA },
              events: [{ type: 'workspace-root/change', data: { cwd: runB } }],
              [Symbol.dispose]() {},
            }),
          }
        }
        return null
      },
    }
    assert.equal((await resolveSessionRun(ctx, 'session-dormant-r8', { allowSingle: false }))?.run, undefined)
  } finally {
    fs.rmSync(link, { force: true })
  }
})

test('a failed takeover leaves journal.md unchanged', async () => {
  const runDir = freshRun({ type: 'quick_review' })
  const ws = workspaceOf(runDir)
  const owned = readState(runDir)
  owned.session_id = 'session-old'
  writeStateAtomic(runDir, owned)
  writeCurrent(runDir, owned)
  const stateFile = path.join(runDir, 'state.json')
  const currentFile = path.join(runDir, 'CURRENT.md')
  const journalFile = path.join(runDir, 'journal.md')
  const before = { state: fs.readFileSync(stateFile, 'utf8'), current: fs.readFileSync(currentFile, 'utf8'), journal: fs.readFileSync(journalFile, 'utf8') }
  const agent = { session: { id: 'session-new', header: { id: 'session-new', cwd: ws, agentPreset: 'lead' } } }
  const ctxWith = (set: (a: unknown, target: string) => Promise<unknown>): HostWorkspaceContext => ({
    get: (name: string) => (name === 'agents' ? { get: (id: string) => (id === 'session-new' ? agent : null) } : name === 'workingDirectory' ? { set } : null),
  })
  const failed = await enterSession(ctxWith(async () => { throw new Error('boom') }), { sessionId: 'session-new', run: runDir, mode: 'bind', takeover: true })
  assert.match(failed.error ?? '', /could not bind/)
  assert.equal(fs.readFileSync(stateFile, 'utf8'), before.state)
  assert.equal(fs.readFileSync(currentFile, 'utf8'), before.current)
  assert.equal(fs.readFileSync(journalFile, 'utf8'), before.journal)
  const ok = await enterSession(ctxWith(async () => runDir), { sessionId: 'session-new', run: runDir, mode: 'bind', takeover: true })
  assert.equal(ok.error, undefined)
  assert.match(fs.readFileSync(journalFile, 'utf8'), /session released for takeover: session-old -> session-new/)
  assert.equal(readState(runDir).session_id, null)
})

