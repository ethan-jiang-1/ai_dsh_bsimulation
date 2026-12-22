import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { attachSession, canRelinkStaleOwner } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { installSessionLink, type HostSessionLinkContext } from '../../../packages/bizsim-pack/src/host/session-link.ts'
import { activeLeadCaseDirOf, enterSession, type HostWorkspaceContext } from '../../../packages/bizsim-pack/src/host/workspace.ts'
import { BP } from '../../helpers/paths.ts'

const EVENTS = [
  { type: 'session', id: 'session-link-0001', agentPreset: 'lead', cwd: null },
  { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: 'Lead.' }] } } },
  { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }] } } },
  { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] } } },
  { type: 'turn/end' },
]

function writeSessionLog(home: string, sessionId: string, workspace: string, run: string, eventType = 'working-directory/change') {
  const dir = path.join(home, 'sessions', '--group--', sessionId)
  fs.mkdirSync(dir, { recursive: true })
  const events: Array<Record<string, unknown>> = []
  for (const event of EVENTS) {
    if (event.type === 'session') {
      events.push({ ...event, cwd: workspace })
      events.push({ type: eventType, data: { cwd: run } })
    } else {
      events.push(event)
    }
  }
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
}

type SessionLinkHandler = (session: unknown, event?: unknown) => void

function harness() {
  const handlers = new Map<string, SessionLinkHandler>()
  const warnings: string[] = []
  const on: HostSessionLinkContext['on'] = (event: string, handler: SessionLinkHandler) => {
    handlers.set(event, handler)
  }
  const ctx: HostSessionLinkContext = {
    on,
    logger: { warn: (text: string) => warnings.push(text) },
  }
  return { ctx, handlers, warnings }
}

/** A harness whose effective working directory can change between events. */
function harnessWithRun(current: () => string) {
  const handlers = new Map<string, SessionLinkHandler>()
  const warnings: string[] = []
  const on: HostSessionLinkContext['on'] = (event: string, handler: SessionLinkHandler) => {
    handlers.set(event, handler)
  }
  const ctx: HostSessionLinkContext = {
    on,
    logger: { warn: (text: string) => warnings.push(text) },
    get: (name: string) => (name === 'workingDirectory' ? { get: () => current() } : undefined),
  }
  return { ctx, handlers, warnings }
}

/** A harness with a mutable working directory and live agent lookup for enterSession. */
function bindableHarness(
  session: { readonly header: { readonly id: string; readonly cwd: string; readonly agentPreset?: string } },
  initialDir: string | null = null,
) {
  const handlers = new Map<string, SessionLinkHandler>()
  const warnings: string[] = []
  let current: string | null = initialDir
  const agent = { session }
  const on: HostSessionLinkContext['on'] = (event: string, handler: SessionLinkHandler) => {
    handlers.set(event, handler)
  }
  const ctx: HostSessionLinkContext & HostWorkspaceContext = {
    on,
    logger: { warn: (text: string) => warnings.push(text) },
    get: (name: string) => {
      if (name === 'workingDirectory') {
        return {
          get: () => current,
          set: async (_agent: unknown, target: string) => {
            current = target
            return target
          },
        }
      }
      if (name === 'agents') return { get: (id: string) => (id === session.header.id ? agent : null) }
      return undefined
    },
  }
  return { ctx, handlers, warnings, agent, session, setCurrent: (dir: string | null) => { current = dir } }
}

function withHome<T>(home: string, fn: () => T): T {
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    return fn()
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
}

async function withHomeAsync<T>(home: string, fn: () => Promise<T>): Promise<T> {
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    return await fn()
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
}

function project() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-link-'))
  const workspace = path.join(root, 'project')
  const run = path.join(workspace, 'runs', 'case-lead')
  fs.mkdirSync(workspace, { recursive: true })
  initRun({ runDir: run, bpPath: BP, runType: 'decision_review', question: 'Q?' })
  return { root, workspace, run, home: path.join(root, 'home') }
}

test('a session created on the project workspace links through the bsim writer', () => {
  const { workspace, run, home } = project()
  writeSessionLog(home, 'session-link-0001', workspace, run)
  const { ctx, handlers } = harness()
  installSessionLink(ctx)

  assert.equal(typeof handlers.get('session/created'), 'function', 'the module registers one session/created handler')
  withHome(home, () => { handlers.get('session/created')!({ header: { id: 'session-link-0001', cwd: workspace } }) })
  assert.equal(readState(run).session_id, 'session-link-0001')
})

test('a 0.3.0 workspace-root/change event triggers the host link', () => {
  const { workspace, run, home } = project()
  writeSessionLog(home, 'session-link-0300', workspace, run, 'workspace-root/change')
  const { ctx, handlers } = harnessWithRun(() => run)
  installSessionLink(ctx)
  withHome(home, () => {
    handlers.get('session/event')?.(
      { header: { id: 'session-link-0300', cwd: workspace } },
      { type: 'workspace-root/change', data: { cwd: run } },
    )
  })
  assert.equal(readState(run).session_id, 'session-link-0300')
})

test('a wrong workspace or working directory stays unlinked with a warning and never throws', () => {
  const { workspace, run, home, root } = project()
  const elsewhere = path.join(root, 'elsewhere')
  fs.mkdirSync(elsewhere, { recursive: true })
  writeSessionLog(home, 'session-link-0002', elsewhere, path.join(elsewhere, 'runs', 'case-other'))

  const { ctx, handlers, warnings } = harness()
  installSessionLink(ctx)
  withHome(home, () => {
    handlers.get('session/created')!({ header: { id: 'session-link-0002', cwd: workspace } })
    handlers.get('session/created')!({ header: { id: 'session-link-0003', cwd: workspace } })
    handlers.get('session/created')!({ header: {} })
  })
  assert.equal(readState(run).session_id ?? null, null, 'no link without a provable workspace + run match')
  assert.ok(warnings.length >= 2, `expected recovery warnings, got ${JSON.stringify(warnings)}`)
})

test('repeated created events attach the same session idempotently', () => {
  const { workspace, run, home } = project()
  writeSessionLog(home, 'session-link-0004', workspace, run)
  const { ctx, handlers } = harness()
  installSessionLink(ctx)
  withHome(home, () => {
    handlers.get('session/created')!({ header: { id: 'session-link-0004', cwd: workspace } })
    const linked = readState(run)
    handlers.get('session/created')!({ header: { id: 'session-link-0004', cwd: workspace } })
    assert.equal(readState(run).revision, linked.revision, 'repeating the same id is a no-op')
  })
  assert.equal(readState(run).session_id, 'session-link-0004')
})

test('a different session cannot steal a run that already has an owner', () => {
  const { workspace, run, home } = project()
  mutateState(run, (state) => { state.session_id = 'session-owner-0001' })
  // The owner is verifiable (its log works in this run), so the guard must hold;
  // an unverifiable owner is the stale case the documented relink may replace.
  writeSessionLog(home, 'session-owner-0001', workspace, run)
  writeSessionLog(home, 'session-second-0002', workspace, run)
  const { ctx, handlers, warnings } = harness()
  installSessionLink(ctx)

  withHome(home, () => {
    handlers.get('session/event')!({ header: { id: 'session-second-0002', cwd: workspace } }, { type: 'turn/start' })
    assert.throws(
      () => attachSession(run, 'session-second-0002'),
      /already linked to session-owner-0001/,
    )
    const refused = warnings.length
    handlers.get('session/event')!({ header: { id: 'session-second-0002', cwd: workspace } }, { type: 'turn/end' })
    assert.equal(warnings.length, refused, 'a refused owner is settled, not retried on every event')
  })

  assert.equal(readState(run).session_id, 'session-owner-0001')
  assert.ok(warnings.some(text => /session link refused/.test(text)), 'the auto-link reports the refusal')
})

test('a refused run does not stop a session from linking its own later case', () => {
  const { workspace, run: owned, home } = project()
  mutateState(owned, (state) => { state.session_id = 'session-owner-0001' })
  // The owner is verifiable (its log works in this run), so the guard must hold;
  // an unverifiable owner is the stale case the documented relink may replace.
  writeSessionLog(home, 'session-owner-0001', workspace, owned)
  const ownRun = path.join(workspace, 'runs', 'case-second')
  let current = owned
  const { ctx, handlers, warnings } = harnessWithRun(() => current)
  installSessionLink(ctx)
  writeSessionLog(home, 'session-second-0002', workspace, owned)
  withHome(home, () => {
    handlers.get('session/event')!({ header: { id: 'session-second-0002', cwd: workspace } }, { type: 'turn/start' })
  })
  assert.equal(readState(owned).session_id, 'session-owner-0001')
  assert.ok(warnings.some(text => /session link refused/.test(text)), 'the foreign run is reported once')

  initRun({ runDir: ownRun, bpPath: BP, runType: 'quick_review', question: 'Q?' })
  writeSessionLog(home, 'session-second-0002', workspace, ownRun)
  current = ownRun
  withHome(home, () => {
    handlers.get('session/event')!({ header: { id: 'session-second-0002', cwd: workspace } }, { type: 'turn/start' })
  })
  assert.equal(readState(ownRun).session_id, 'session-second-0002', 'a refused run must not settle the session')
})

test('a session with no case at the first event links after the case is created', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-link-later-'))
  const workspace = path.join(root, 'project')
  const run = path.join(workspace, 'runs', 'case-later')
  const home = path.join(root, 'home')
  fs.mkdirSync(workspace, { recursive: true })
  writeSessionLog(home, 'session-later-0001', workspace, run)
  const { ctx, handlers } = harness()
  installSessionLink(ctx)

  withHome(home, () => {
    handlers.get('session/event')!({ header: { id: 'session-later-0001', cwd: workspace } }, { type: 'turn/start' })
    assert.equal(fs.existsSync(path.join(run, 'state.json')), false, 'no case yet: nothing to link')
    initRun({ runDir: run, bpPath: BP, runType: 'quick_review', question: 'Q?' })
    handlers.get('session/event')!({ header: { id: 'session-later-0001', cwd: workspace } }, { type: 'turn/start' })
  })

  assert.equal(readState(run).session_id, 'session-later-0001')
})

test('a session created before its log exists links on the first session event', () => {
  const { workspace, run, home } = project()
  const { ctx, handlers, warnings } = harness()
  installSessionLink(ctx)
  const session = { header: { id: 'session-order-0001', cwd: workspace } }

  // 1. session/created fires before the log is readable: stays unlinked, warns.
  withHome(home, () => { handlers.get('session/created')!(session) })
  assert.equal(readState(run).session_id ?? null, null)
  assert.ok(warnings.some(text => /session link pending/.test(text)), 'the pending state is reported, not swallowed')

  // 2. The log lands; the first session event retries and links.
  writeSessionLog(home, 'session-order-0001', workspace, run)
  withHome(home, () => { handlers.get('session/event')!(session, { type: 'turn/start' }) })
  assert.equal(readState(run).session_id, 'session-order-0001')

  // 3. Later events are no-ops (settled).
  withHome(home, () => { handlers.get('session/event')!(session, { type: 'turn/end' }) })
  assert.equal(readState(run).session_id, 'session-order-0001')
})

test('installSessionLink skips subagent UUIDs, deduplicates pending warnings, and attachSession reads head metadata first', () => {
  const { workspace, run, home } = project()
  const { ctx, handlers, warnings } = harness()
  installSessionLink(ctx)

  // 1. Bare-UUID subagent session firing 50 events must produce 0 warnings.
  const subagentSession = { header: { id: '66666666-1111-4111-8111-111111111111', cwd: workspace } }
  withHome(home, () => {
    for (let i = 0; i < 50; i += 1) {
      handlers.get('session/event')!(subagentSession, { type: 'turn/start' })
    }
  })
  assert.equal(warnings.length, 0, `bare-UUID subagent must not emit link warnings: ${JSON.stringify(warnings)}`)

  // 2. Corrupt Lead zstd log firing 50 events (deltas + turn/start) must warn once and not re-decompress unchanged file.
  const badLeadId = 'session-corrupt-hotpath-1'
  const badLogDir = path.join(home, 'sessions', '--group--', badLeadId)
  fs.mkdirSync(badLogDir, { recursive: true })
  const badLogFile = path.join(badLogDir, 'session.v4.jsonl.zstd')
  fs.writeFileSync(badLogFile, Buffer.from('corrupt zstd'))
  const badSession = { header: { id: badLeadId, cwd: workspace } }

  const origReadFileSync = fs.readFileSync
  const read = origReadFileSync as (
    target: fs.PathOrFileDescriptor,
    options?: BufferEncoding | (fs.ObjectEncodingOptions & { flag?: string }) | null,
  ) => string | Buffer
  let corruptReads = 0
  fs.readFileSync = ((
    target: fs.PathOrFileDescriptor,
    options?: BufferEncoding | (fs.ObjectEncodingOptions & { flag?: string }) | null,
  ) => {
    if (String(target) === badLogFile) corruptReads += 1
    return options === undefined ? read(target) : read(target, options)
  }) as typeof fs.readFileSync
  try {
    withHome(home, () => {
      for (let i = 0; i < 25; i += 1) {
        handlers.get('session/event')!(badSession, { type: 'assistant/delta' })
        handlers.get('session/event')!(badSession, { type: 'turn/start' })
      }
    })
    assert.equal(warnings.length, 1, `corrupt log must emit 1 deduplicated warning, got ${warnings.length}`)
    assert.ok(corruptReads <= 1, `unchanged corrupt log must not be re-read on every event (got ${corruptReads})`)
  } finally {
    fs.readFileSync = origReadFileSync
  }

  // Once the log file changes on disk (size/mtime changes to valid log), a later trigger event recovers and links.
  const validBadText = `${[
    { type: 'session', version: 4, id: badLeadId, cwd: workspace, agentPreset: 'lead' },
    { type: 'working-directory/change', data: { cwd: run } },
    { type: 'turn/end' },
  ].map(e => JSON.stringify(e)).join('\n')}\n`
  fs.writeFileSync(badLogFile, zlib.zstdCompressSync(Buffer.from(validBadText)))
  withHome(home, () => { handlers.get('session/event')!(badSession, { type: 'turn/start' }) })
  assert.equal(readState(run).session_id, badLeadId, 'session-link must recover and link once the log file changes')

  // 2b. Symlink-cycle (ELOOP) log must never crash the session/event listener,
  // and chmod 000 -> 644 (ctime change only) must recover on a fresh unlinked run.
  const { workspace: ws2, run: run2, home: home2 } = project()
  const { ctx: ctx2, handlers: handlers2 } = harness()
  installSessionLink(ctx2)
  const loopLeadId = 'session-eloop-hotpath-1'
  const loopDir = path.join(home2, 'sessions', '--group--', loopLeadId)
  fs.mkdirSync(loopDir, { recursive: true })
  fs.symlinkSync(path.join(loopDir, 'loop-b'), path.join(loopDir, 'session.v4.jsonl'))
  fs.symlinkSync(path.join(loopDir, 'session.v4.jsonl'), path.join(loopDir, 'loop-b'))
  const loopSession = { header: { id: loopLeadId, cwd: ws2 } }
  assert.doesNotThrow(() => {
    withHome(home2, () => {
      handlers2.get('session/event')!(loopSession, { type: 'turn/start' })
      handlers2.get('session/event')!(loopSession, { type: 'turn/start' })
    })
  }, 'ELOOP log must never throw out of installSessionLink')

  if (process.platform !== 'win32' && typeof process.getuid === 'function' && process.getuid() !== 0) {
    const permLeadId = 'session-chmod-hotpath-1'
    const permDir = path.join(home2, 'sessions', '--group--', permLeadId)
    fs.mkdirSync(permDir, { recursive: true })
    const permLog = path.join(permDir, 'session.v4.jsonl')
    fs.writeFileSync(permLog, `${[
      { type: 'session', version: 4, id: permLeadId, cwd: ws2, agentPreset: 'lead' },
      { type: 'working-directory/change', data: { cwd: run2 } },
      { type: 'turn/end' },
    ].map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
    const permSession = { header: { id: permLeadId, cwd: ws2 } }
    fs.chmodSync(permLog, 0o000)
    try {
      withHome(home2, () => { handlers2.get('session/event')!(permSession, { type: 'turn/start' }) })
      assert.equal(readState(run2).session_id ?? null, null)
      fs.chmodSync(permLog, 0o644)
      withHome(home2, () => { handlers2.get('session/event')!(permSession, { type: 'turn/start' }) })
      assert.equal(readState(run2).session_id, permLeadId, 'chmod 000 -> 644 must invalidate pending stat fingerprint via ctimeMs')
    } finally {
      fs.chmodSync(permLog, 0o644)
    }
  }

  // 3. Large Lead zstd log whose valid head frame already proves cwd + workingDirectory
  // followed by a 2 MiB corrupt/padded tail must attach via head metadata without full decompression.
  const { workspace: ws3, run: run3, home: home3 } = project()
  const giantLeadId = 'session-giant-head-1'
  const giantDir = path.join(home3, 'sessions', '--group--', giantLeadId)
  fs.mkdirSync(giantDir, { recursive: true })
  const giantHead = `${[
    { type: 'session', version: 4, id: giantLeadId, cwd: ws3, agentPreset: 'lead' },
    { type: 'working-directory/change', data: { cwd: run3 } },
  ].map(e => JSON.stringify(e)).join('\n')}\n`
  const giantLog = path.join(giantDir, 'session.v4.jsonl.zstd')
  fs.writeFileSync(giantLog, Buffer.concat([zlib.zstdCompressSync(Buffer.from(giantHead)), Buffer.alloc(2 * 1024 * 1024, 0x7f)]))

  withHome(home3, () => attachSession(run3, giantLeadId))
  assert.equal(readState(run3).session_id, giantLeadId, 'attachSession must link using bounded head metadata without full decompression')
})

test('installSessionLink tolerates failing workingDirectory/logger and detaches on dispose', () => {
  const { workspace, run, home } = project()
  writeSessionLog(home, 'session-link-fail-1', workspace, run)
  const { handlers } = harness()
  const badCtx = {
    logger: {
      warn: () => {
        throw new Error('logger broken')
      },
    },
    get: () => {
      throw new Error('wd broken')
    },
  }
  let disposed = 0
  const dispose = installSessionLink({
    ...badCtx,
    on: (event, handler) => {
      handlers.set(event, handler)
      return () => {
        disposed += 1
      }
    },
  })
  withHome(home, () => {
    assert.doesNotThrow(() => {
      handlers.get('session/event')!({ header: { id: 'session-link-missing', cwd: workspace } }, { type: 'turn/start' })
    })
    assert.doesNotThrow(() => { handlers.get('session/created')!({ header: { id: 'session-link-fail-1', cwd: '/wrong/workspace' } }) })
    mutateState(run, (draft) => {
      draft.session_id = 'session-other-owner'
    })
    assert.doesNotThrow(() => { handlers.get('session/created')!({ header: { id: 'session-link-refused-1', cwd: workspace } }) })
  })
  dispose()
  assert.equal(disposed, 3)
})

test('view-mode enterSession never links unlinked state.json or logs session.link.pending, and startup blank session/created skips spurious session.link.refused', async () => {
  // 1. Unlinked case opened in view mode: neither without log (pending) nor with log (hijack)
  // may write state.json or log session.link.* warnings.
  const { workspace, run, home } = project()
  assert.equal(readState(run).session_id ?? null, null)
  let effectiveDir = workspace
  const viewerId = 'session-view-only-1'
  const agent = { session: { id: viewerId, header: { id: viewerId, cwd: workspace } } }
  const handlers = new Map<string, SessionLinkHandler>()
  const warnings: string[] = []
  const on: HostSessionLinkContext['on'] = (event: string, handler: SessionLinkHandler) => {
    handlers.set(event, handler)
  }
  const ctx: HostSessionLinkContext & HostWorkspaceContext = {
    on,
    logger: { warn: (text: string) => warnings.push(text) },
    get: (name: string) => {
      if (name === 'agents') return { get: (id: string) => (id === viewerId ? agent : null) }
      if (name === 'workingDirectory') {
        return {
          get: () => effectiveDir,
          set: async (_agent: unknown, target: string) => {
            effectiveDir = target
            handlers.get('session/event')?.(agent.session, { type: 'working-directory/change', data: { cwd: target } })
            return target
          },
        }
      }
      return undefined
    },
  }
  installSessionLink(ctx)

  await withHomeAsync(home, async () => {
    const res = await enterSession(ctx, { sessionId: viewerId, run, mode: 'view' })
    assert.equal(res.error, undefined)
    assert.equal(res.run, run)
    assert.equal(readState(run).session_id ?? null, null, 'view-mode open without log must not link')
    assert.equal(warnings.length, 0, `view-mode open must not log session.link.pending: ${JSON.stringify(warnings)}`)

    // Flush valid viewer log + trigger a subsequent event: state.json must remain unlinked!
    writeSessionLog(home, viewerId, workspace, run)
    handlers.get('session/event')!(agent.session, { type: 'working-directory/change', data: { cwd: run } })
    assert.equal(readState(run).session_id ?? null, null, 'flushed viewer log + working-directory/change must not hijack unlinked case')
    assert.equal(warnings.length, 0, `view-mode session must never log session.link.*: ${JSON.stringify(warnings)}`)
  })

  // 2. Startup blank session/created in a workspace with 1 existing owned run must NOT log spurious session.link.refused.
  mutateState(run, (state) => { state.session_id = 'session-real-owner-1' })
  effectiveDir = workspace
  const blankStartupSession = { header: { id: 'session-blank-startup-1', cwd: workspace } }
  withHome(home, () => {
    handlers.get('session/created')!(blankStartupSession)
  })
  assert.equal(warnings.length, 0, `startup blank session/created must not log spurious session.link.refused: ${JSON.stringify(warnings)}`)
})

// BUG-773 regression (owner)
test('the host session link refuses a pack-mismatched case', async () => {
  // The CLI guard covered `bsim session` only; the host auto-link called
  // `attachSession` directly and still wrote state (reviewer4 finding 3).
  const { attachSession } = await import('../../../packages/bizsim-pack/src/lib/trace.ts')
  const { freshRun } = await import('../../helpers/run.ts')
  const runDir = freshRun({ type: 'decision_review' })
  const file = path.join(runDir, 'state.json')
  const doc = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  doc.agent_pack = { ...(doc.agent_pack as Record<string, unknown>), version: '0.0.1' }
  fs.writeFileSync(file, JSON.stringify(doc, null, 2))
  assert.throws(() => attachSession(runDir, 'session-x-0773'), /agent pack/i)
})

// BUG-788 regression
test('a session link whose journal append fails leaves no session_id', () => {
  // `attachSession` committed the state and then appended the journal row; the
  // retry early-returned on the same id, so the row could never be added (BUG-788).
  const { workspace, run, home } = project()
  writeSessionLog(home, 'session-link-0005', workspace, run)
  const journal = path.join(run, 'journal.md')
  const before = readState(run)
  fs.rmSync(journal, { force: true })
  fs.mkdirSync(journal)

  assert.throws(
    () => withHome(home, () => attachSession(run, 'session-link-0005')),
    /G20: cannot commit journal\.md: it is not a regular file/,
  )
  const after = readState(run)
  assert.equal(after.session_id ?? null, null, 'no session_id survives the failed journal write')
  assert.equal(after.revision, before.revision, 'state is untouched')
  assert.ok(fs.lstatSync(journal).isDirectory(), 'the refusal leaves the swapped entry alone')
})

// BUG-804 regression
test('a non-Lead named session cannot become a case owner through enter or the auto-link', async () => {
  const { workspace, run, home } = project()
  const analystId = 'session-analyst-0804'
  // Write a session log whose header declares agentPreset: 'analyst'.
  const dir = path.join(home, 'sessions', '--group--', analystId)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(
    path.join(dir, 'session.v4.jsonl'),
    `${[
      { type: 'session', id: analystId, agentPreset: 'analyst', cwd: workspace },
      { type: 'workspace-root/change', data: { cwd: run } },
    ].map(e => JSON.stringify(e)).join('\n')}\n`,
    'utf8',
  )

  const analystAgent = {
    session: { id: analystId, header: { id: analystId, agentPreset: 'analyst', cwd: workspace } },
  }
  const bound: string[] = []
  const enterCtx: HostWorkspaceContext = {
    get: (name: string) => {
      if (name === 'agents') return { get: (id: string) => (id === analystId ? analystAgent : null) }
      if (name === 'workingDirectory') return { get: () => run, set: async (_a: unknown, target: string) => { bound.push(target); return target } }
      return null
    },
  }

  const entered = await enterSession(enterCtx, { sessionId: analystId, run, mode: 'bind' })
  assert.match(entered.error ?? '', /lead|non-lead|preset|subagent/i, 'enterSession must reject non-Lead preset in bind mode')
  assert.deepEqual(bound, [])

  const { ctx, handlers } = harnessWithRun(() => run)
  installSessionLink(ctx)
  withHome(home, () => {
    handlers.get('session/event')!(analystAgent.session, { type: 'workspace-root/change', data: { cwd: run } })
  })
  assert.equal(readState(run).session_id ?? null, null, 'auto-link must never make a non-Lead session the case owner')
  withHome(home, () => {
    assert.throws(() => attachSession(run, analystId), /lead|non-lead|preset|subagent/i)
  })
})

// BUG-897 regression
test('a session auto-linked once relinks after a valid bind to another case', async () => {
  const { workspace, run: runA, home } = project()
  const runB = path.join(workspace, 'runs', 'case-relink')
  initRun({ runDir: runB, bpPath: BP, runType: 'quick_review', question: 'Q?' })
  const sessionId = 'session-relink-0001'
  writeSessionLog(home, sessionId, workspace, runA)
  const { ctx, handlers, session } = bindableHarness(
    { header: { id: sessionId, cwd: workspace, agentPreset: 'lead' } },
    runA,
  )
  installSessionLink(ctx)

  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    handlers.get('session/event')!(session, { type: 'turn/start' })
    assert.equal(readState(runA).session_id, sessionId, 'the first event auto-links the original case')
    const entered = await enterSession(ctx, { sessionId, run: runB, mode: 'bind' })
    assert.equal(entered.error, undefined)
    assert.equal(entered.run, runB)
    writeSessionLog(home, sessionId, workspace, runB)
    handlers.get('session/event')!(session, { type: 'working-directory/change', data: { cwd: runB } })
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
  assert.equal(readState(runB).session_id, sessionId, 'a valid bind to another case must relink the session')
})

// BUG-898 regression
test('a verified session relinks a stale owner through session/enter', async () => {
  const { workspace, run, home } = project()
  mutateState(run, (state) => { state.session_id = 'session-gone-0001' })
  const sessionId = 'session-live-0001'
  writeSessionLog(home, sessionId, workspace, run)
  const { ctx, handlers, agent, session } = bindableHarness({
    header: { id: sessionId, cwd: workspace, agentPreset: 'lead' },
  })
  installSessionLink(ctx)

  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const entered = await enterSession(ctx, { sessionId, run, mode: 'bind' })
    assert.equal(entered.error, undefined)
    assert.equal(entered.run, run)
    handlers.get('session/event')!(session, { type: 'working-directory/change', data: { cwd: run } })
    assert.equal(readState(run).session_id, sessionId, 'the stale owner must be replaced by the verified session')
    assert.equal(activeLeadCaseDirOf(ctx, agent), run)
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
})

test('canRelinkStaleOwner decides fresh, same, live foreign, stale, and unverified requester uniformly', () => {
  const { workspace, run, home } = project()
  writeSessionLog(home, 'session-live-owner', workspace, run)
  writeSessionLog(home, 'session-requester-ok', workspace, run)
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    assert.equal(canRelinkStaleOwner(null, 'session-requester-ok'), false)
    assert.equal(canRelinkStaleOwner('', 'session-requester-ok'), false)
    assert.equal(canRelinkStaleOwner('session-requester-ok', 'session-requester-ok'), false)
    assert.equal(canRelinkStaleOwner('session-live-owner', 'session-requester-ok'), false)
    assert.equal(canRelinkStaleOwner('session-gone-owner', 'session-unverified-req'), false)
    assert.equal(canRelinkStaleOwner('session-gone-owner', 'session-requester-ok'), true)
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
})
