import { describe, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { mutateState, readState, withLock } from '../../packages/bizsim-pack/src/lib/state.ts'
import { appendCheckLog, pendingBlockRequest } from '../../packages/bizsim-pack/src/lib/ledger.ts'
import { appendContained, writeAtomic } from '../../packages/bizsim-pack/src/lib/write.ts'
import { errorMessage } from '../../checks/gates/lib.ts'
import { CLI, ROOT, bsim, initViaCli } from '../helpers/run.ts'
import { readRunSettingsResult, writeRunSettings } from '../../packages/bizsim-pack/src/lib/run-settings.ts'

/** One `basis/sources.json` row the concurrency assertions read. */
interface SourceRow {
  source_id: string
  kind?: string
  readiness?: string
}

interface SourcesDoc {
  sources: SourceRow[]
}

interface ResultsDoc {
  results: { source_id: string }[]
}

const HOLDER = path.join(ROOT, 'tests/fixtures/lock-holder.ts')
const SETTINGS_HOLDER = path.join(ROOT, 'tests/fixtures/settings-lock-holder.ts')
const HOLD_MS = 3200

/** Start the holder and resolve once it actually owns the lock. */
function hold(runDir: string, holdMs = HOLD_MS) {
  const child = spawn(process.execPath, [HOLDER, runDir, String(holdMs)], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let out = ''
  const held = new Promise<void>((resolve, reject) => {
    child.stdout.on('data', (chunk: Buffer | string) => {
      out += String(chunk)
      if (out.includes('held')) resolve()
    })
    child.on('error', reject)
  })
  const exited = new Promise<void>((resolve, reject) => {
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`lock holder exited ${code}`))
    })
  })
  return { held, exited }
}

/** Start the holder in explicit manual-release mode: stays locked until `release()` is called. */
function holdManual(runDir: string) {
  const child = spawn(process.execPath, [HOLDER, runDir, '0', '--manual'], {
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  child.stdin.on('error', () => {})
  let out = ''
  const held = new Promise<void>((resolve, reject) => {
    child.stdout.on('data', (chunk: Buffer | string) => {
      out += String(chunk)
      if (out.includes('held')) resolve()
    })
    child.on('error', reject)
  })
  const exited = new Promise<void>((resolve, reject) => {
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`lock holder exited ${code}`))
    })
  })
  let released = false
  const release = () => {
    if (!released) {
      released = true
      try { child.stdin.end('release\n') } catch { /* already closed */ }
    }
    return exited
  }
  return { held, release, exited }
}

describe.concurrent('bsim concurrency', () => {
  test('a held lock fails a second writer closed, then the writer proceeds', async () => {
    const runDir = initViaCli()
    const before = readState(runDir)
    const holder = holdManual(runDir)
    await holder.held
    try {
    // `session` mutates state without evaluating gates, so the lock is the only
    // thing that can stop it.
      const link = ['session', runDir, '--id', 'session-lock-0001']
      const blocked = bsim(link, { DSH_HOME: '' })
      assert.notEqual(blocked.status, 0, 'a held lock must fail the writer')
      assert.match(blocked.stderr, /locked by another bsim process/)
      const during = readState(runDir)
      assert.equal(during.revision, before.revision, 'a failed writer must not bump the revision')
      assert.equal(during.session_id, null)
    } finally {
      await holder.release()
    }
    const passed = bsim(['session', runDir, '--id', 'session-lock-0001'], { DSH_HOME: '' })
    assert.equal(passed.status, 0, passed.stderr)
    const after = readState(runDir)
    assert.equal(after.session_id, 'session-lock-0001')
    assert.equal(after.revision, before.revision + 1, 'exactly one accepted write')
  })

  test('two concurrent _run-settings writers keep both updates under the workspace lock', async () => {
    const runDir = initViaCli()
    const workspace = path.dirname(path.dirname(runDir))
    writeRunSettings(workspace, { pace: 'auto' })
    const goFile = path.join(path.dirname(workspace), 'settings-lock-go')
    const child = spawn(process.execPath, [SETTINGS_HOLDER, workspace, 'evidence', 'bp_only', '600', goFile], {
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let out = ''
    const held = new Promise<void>((resolve, reject) => {
      child.stdout.on('data', (chunk: Buffer | string) => {
        out += String(chunk)
        if (out.includes('held')) resolve()
      })
      child.on('error', reject)
    })
    const exited = new Promise<number>((resolve) => { child.on('close', (code) => { resolve(code ?? 1) }) })
    const previousWait = process.env.BSIM_LOCK_WAIT_MS
    process.env.BSIM_LOCK_WAIT_MS = '5000'
    try {
      await held
      // The child holds the workspace-level lock until we signal and it sleeps;
      // our write must wait for it and then merge on top of its field.
      fs.writeFileSync(goFile, 'go\n')
      const merged = writeRunSettings(workspace, { pace: 'fast' })
      assert.equal(merged.pace, 'fast')
      assert.equal(merged.evidence, 'bp_only', 'the concurrent writer\'s field must survive')
    } finally {
      if (previousWait === undefined) delete process.env.BSIM_LOCK_WAIT_MS
      else process.env.BSIM_LOCK_WAIT_MS = previousWait
    }
    assert.equal(await exited, 0)
    const final = readRunSettingsResult(workspace)
    assert.equal(final.ok, true)
    if (final.ok) {
      assert.equal(final.settings.pace, 'fast')
      assert.equal(final.settings.evidence, 'bp_only')
    }
  }, 20_000)

  test('the workspace settings lock is independent of a held run lock', async () => {
    const runDir = initViaCli()
    const workspace = path.dirname(path.dirname(runDir))
    const holder = holdManual(runDir)
    await holder.held
    try {
      const saved = writeRunSettings(workspace, { pace: 'fast' })
      assert.equal(saved.pace, 'fast', 'a held run lock must not block the workspace settings lock')
    } finally {
      await holder.release()
    }
    const final = readRunSettingsResult(workspace)
    assert.equal(final.ok, true)
    if (final.ok) assert.equal(final.settings.pace, 'fast')
  })

  test('concurrent bind writers leave exactly one owner', async () => {
    const runDir = initViaCli()
    // Both writers read the unbound state while the lock is held; the second
    // must then refuse from inside the locked mutation, not from the fast check.
    const holder = hold(runDir, 600)
    await holder.held
    const writer = (id: string) => {
      const child = spawn(process.execPath, [CLI, 'session', runDir, '--id', id], {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, DSH_HOME: '' },
      })
      let stderr = ''
      child.stderr.on('data', (chunk: Buffer | string) => { stderr += String(chunk) })
      const done = new Promise<{ status: number | null; stderr: string }>(resolve => child.on('close', (status) =>{  resolve({ status, stderr }) }))
      return done
    }
    const results = await Promise.all([writer('session-race-a'), writer('session-race-b')])
    await holder.exited
    const won = results.filter(result => result.status === 0)
    const lost = results.filter(result => result.status !== 0)
    assert.equal(won.length, 1, JSON.stringify(results))
    assert.equal(lost.length, 1, JSON.stringify(results))
    const lostFirst = lost[0]
    assert.ok(lostFirst, 'a losing writer must exist')
    assert.match(lostFirst.stderr, /already linked to session-race-/)
    assert.match(readState(runDir).session_id ?? '', /^session-race-[ab]$/)
  })

  /**
 * The lock's wait budget must be deployable, because a healthy peer can hold the
 * lock longer than any fixed default. Before this existed the budget was the
 * constant 2000ms, so a 2500ms hold made BOTH writers fail — zero owners where
 * the contract requires exactly one. BUG-322.
 */
  test('a lock-wait budget wider than the hold still yields exactly one owner', async () => {
    const runDir = initViaCli()
    const holder = hold(runDir, 2500)
    await holder.held
    const writer = (id: string) => new Promise<{ status: number | null; stderr: string }>((resolve) => {
      const child = spawn(process.execPath, [CLI, 'session', runDir, '--id', id], {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, DSH_HOME: '', BSIM_LOCK_WAIT_MS: '8000' },
      })
      let stderr = ''
      child.stderr.on('data', (chunk: Buffer | string) => { stderr += String(chunk) })
      child.on('close', (status) =>{  resolve({ status, stderr }) })
    })
    const results = await Promise.all([writer('session-race-a'), writer('session-race-b')])
    await holder.exited
    const won = results.filter(result => result.status === 0)
    assert.equal(won.length, 1, `exactly one writer must own the run: ${JSON.stringify(results)}`)
    assert.match(readState(runDir).session_id ?? '', /^session-race-[ab]$/)
  })

  test('an invalid lock-wait budget fails closed instead of waiting forever', () => {
    const runDir = initViaCli()
    const result = bsim(['session', runDir, '--id', 'session-budget-01'], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: 'soon' })
    assert.notEqual(result.status, 0, 'a non-numeric budget must be refused')
    assert.match(result.stderr, /BSIM_LOCK_WAIT_MS/)
  })

  test('archive waits for a live writer lock and never moves a bundle under it', async () => {
    const runDir = initViaCli()
    const holder = hold(runDir)
    await holder.held

    // The archive must join the writer's lock, not sample it and move on: moving
    // the bundle inside a writer's commit splits one state transition in half.
    const archived = await spawnBsim(['archive', runDir, '--yes'], { BSIM_LOCK_WAIT_MS: '8000' })
    await holder.exited

    assert.equal(archived.status, 0, archived.stderr)
    assert.equal(fs.existsSync(runDir), false, 'the case must move only after the writer released')
    const archiveRoot = path.join(path.dirname(runDir), '.archive')
    const moved = fs.readdirSync(archiveRoot)
      .filter(name => name.startsWith(path.basename(runDir)) && !name.endsWith('.json'))
    assert.equal(moved.length, 1, `expected one archived bundle, got ${JSON.stringify(moved)}`)
    assert.equal(
      fs.existsSync(path.join(archiveRoot, String(moved[0]), '.bsim.lock')),
      false,
      'the lock travelled with the bundle and would lock the archived case forever',
    )
  })

  test('restore and purge wait for a live writer lock', async () => {
    const runDir = initViaCli()
    const runId = readState(runDir).run_id
    const archived = bsim(['archive', runDir, '--yes'], { DSH_HOME: '' })
    assert.equal(archived.status, 0, archived.stderr)
    const archiveRoot = path.join(path.dirname(runDir), '.archive')
    const archivedName = fs.readdirSync(archiveRoot)
      .find(name => name.startsWith(path.basename(runDir)) && !name.endsWith('.json'))
    assert.ok(archivedName, 'archived bundle must exist')
    const archivedDir = path.join(archiveRoot, archivedName)

    // Restore must wait for a live writer lock on the archived bundle (fail closed when wait budget expires).
    const holder1 = holdManual(archivedDir)
    await holder1.held
    try {
      const blockedRestore = bsim(['restore', archivedDir], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' })
      assert.notEqual(blockedRestore.status, 0, 'restore must refuse while another process holds the lock')
      assert.match(blockedRestore.stderr, /locked by another bsim process/)
      assert.equal(fs.existsSync(archivedDir), true, 'archived bundle must stay untouched while locked')
    } finally {
      await holder1.release()
    }

    const okRestore = bsim(['restore', archivedDir], { DSH_HOME: '' })
    assert.equal(okRestore.status, 0, okRestore.stderr)
    assert.equal(fs.existsSync(path.join(runDir, '.bsim.lock')), false, 'restored bundle must carry no lock')

    // Boundary: restore/purge on an active (non-archived) run must reject immediately
    // without acquiring or waiting on `.bsim.lock`.
    const activeHolder = holdManual(runDir)
    await activeHolder.held
    try {
      const nonArchivedRestore = bsim(['restore', runDir], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' })
      assert.notEqual(nonArchivedRestore.status, 0)
      assert.match(nonArchivedRestore.stderr, /not an archived case/)
      const nonArchivedPurge = bsim(['purge', runDir, '--id', runId, '--yes'], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' })
      assert.notEqual(nonArchivedPurge.status, 0)
      assert.match(nonArchivedPurge.stderr, /refusing to purge a non-archived case/)
    } finally {
      await activeHolder.release()
    }

    // Re-archive and verify purge also waits for a live writer lock.
    const archived2 = bsim(['archive', runDir, '--yes'], { DSH_HOME: '' })
    assert.equal(archived2.status, 0, archived2.stderr)
    const archivedName2 = fs.readdirSync(archiveRoot)
      .find(name => name.startsWith(path.basename(runDir)) && !name.endsWith('.json'))
    assert.ok(archivedName2, 'archived bundle must exist')
    const archivedDir2 = path.join(archiveRoot, archivedName2)

    const holder2 = holdManual(archivedDir2)
    await holder2.held
    try {
      const blockedPurge = bsim(['purge', archivedDir2, '--id', runId, '--yes'], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' })
      assert.notEqual(blockedPurge.status, 0, 'purge must refuse while another process holds the lock')
      assert.match(blockedPurge.stderr, /locked by another bsim process/)
      assert.equal(fs.existsSync(archivedDir2), true, 'archived bundle must not be deleted while locked')
    } finally {
      await holder2.release()
    }

    const okPurge = bsim(['purge', archivedDir2, '--id', runId, '--yes'], { DSH_HOME: '' })
    assert.equal(okPurge.status, 0, okPurge.stderr)
    assert.equal(fs.existsSync(archivedDir2), false)
  })

  test('a writer whose bundle was archived gets a readable refusal, not ENOENT', () => {
    const runDir = initViaCli()
    const archived = bsim(['archive', runDir, '--yes'], { DSH_HOME: '' })
    assert.equal(archived.status, 0, archived.stderr)

    const lateDecide = bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator'], { DSH_HOME: '' })
    assert.notEqual(lateDecide.status, 0)
    assert.match(lateDecide.stderr, /archived.*\.archive/i, `expected readable archive refusal, got: ${lateDecide.stderr}`)
    assert.doesNotMatch(lateDecide.stderr, /ENOENT/)

    const secondArchive = bsim(['archive', runDir, '--yes'], { DSH_HOME: '' })
    assert.notEqual(secondArchive.status, 0)
    assert.match(secondArchive.stderr, /archived.*\.archive/i, `expected readable archive refusal on second archive, got: ${secondArchive.stderr}`)

    assert.throws(
      () =>{  withLock(runDir, () => {}) },
      (err: unknown) => /archived.*\.archive/i.test(errorMessage(err)) && !/ENOENT/.test(errorMessage(err)),
      'withLock on an archived path must report archived/.archive, not raw ENOENT',
    )

    // Boundary: a case that never existed still reports a normal missing error (not archived).
    const never = path.join(path.dirname(runDir), 'case-never-existed')
    const missingDecide = bsim(['decide', never, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator'], { DSH_HOME: '' })
    assert.notEqual(missingDecide.status, 0)
    assert.doesNotMatch(missingDecide.stderr, /archived/i)

    // Boundary: an existing directory missing state.json must report state.json missing,
    // not falsely claim it was archived just because a prior archive shares its basename.
    fs.mkdirSync(runDir, { recursive: true })
    try {
      assert.throws(() => readState(runDir), /state\.json (?:is )?missing/)
    } finally {
      fs.rmSync(runDir, { recursive: true, force: true })
    }
  })

  test('unlocked and post-lock writers never recreate a ghost directory after archive', async () => {
    const runDir = initViaCli()

    // Prove writeTrace itself joins the writer lock on a live run.
    const traceHolder = holdManual(runDir)
    await traceHolder.held
    try {
      const blockedTrace = bsim(['trace', runDir, '--write'], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' })
      assert.notEqual(blockedTrace.status, 0, 'bsim trace --write must fail closed while locked')
      assert.match(blockedTrace.stderr, /locked by another bsim process/)
      assert.equal(fs.existsSync(path.join(runDir, 'TRACE.md')), false, 'blocked trace --write must not write TRACE.md')
    } finally {
      await traceHolder.release()
    }
    const okTrace = bsim(['trace', runDir, '--write'], { DSH_HOME: '' })
    assert.equal(okTrace.status, 0, okTrace.stderr)
    assert.equal(fs.existsSync(path.join(runDir, 'TRACE.md')), true)

    const archived = bsim(['archive', runDir, '--yes'], { DSH_HOME: '' })
    assert.equal(archived.status, 0, archived.stderr)
    const archiveRoot = path.join(path.dirname(runDir), '.archive')
    const archivedName = fs.readdirSync(archiveRoot)
      .find(name => name.startsWith(path.basename(runDir)) && !name.endsWith('.json'))
    assert.ok(archivedName, 'archived bundle must exist')
    const archivedDir = path.join(archiveRoot, archivedName)

    assert.throws(() =>{  appendCheckLog(runDir, 'advance:framed', false, 'late') }, /archived|does not exist/i)
    assert.equal(fs.existsSync(runDir), false, 'appendCheckLog must not recreate archived runDir')

    assert.throws(() => writeAtomic(runDir, 'TRACE.md', 'late\n'), /archived|does not exist/i)
    assert.equal(fs.existsSync(runDir), false, 'writeAtomic must not recreate archived runDir')

    assert.throws(() => appendContained(runDir, 'journal.md', 'late\n'), /archived|does not exist/i)
    assert.equal(fs.existsSync(runDir), false, 'appendContained must not recreate archived runDir')

    const lateTrace = bsim(['trace', runDir, '--write'], { DSH_HOME: '' })
    assert.notEqual(lateTrace.status, 0)
    assert.equal(fs.existsSync(runDir), false, 'bsim trace --write must not recreate archived runDir')

    const restored = bsim(['restore', archivedDir], { DSH_HOME: '' })
    assert.equal(restored.status, 0, `restore after late writers failed: ${restored.stderr}`)
    assert.equal(fs.existsSync(path.join(runDir, 'state.json')), true)
  })

  function spawnBsim(args: string[], extraEnv: NodeJS.ProcessEnv = {}): Promise<{ status: number | null; stdout: string; stderr: string }> {
    const child = spawn(process.execPath, [CLI, ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, DSH_HOME: '', ...extraEnv },
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer | string) => { stdout += String(chunk) })
    child.stderr.on('data', (chunk: Buffer | string) => { stderr += String(chunk) })
    return new Promise<{ status: number | null; stdout: string; stderr: string }>(resolve => child.on('close', (status) =>{  resolve({ status, stdout, stderr }) }))
  }

  test('concurrent research approve, record, and accept serialize under withLock without duplicate IDs or desync', async () => {
    const runDir = initViaCli('quick_review', { seed: true })
    const goalPath = path.join(runDir, 'frame/GOAL.md')
    fs.writeFileSync(goalPath, fs.readFileSync(goalPath, 'utf8').replace('| evidence | bp_only |', '| evidence | public_research |'), 'utf8')
    const urls = [1, 2, 3, 4].map(i => `https://example.com/evidence-${i}`)
    const planFile = path.join(path.dirname(runDir), `plan-${process.pid}.json`)
    fs.writeFileSync(planFile, JSON.stringify({
      schema: 1,
      plan_id: 'RP-001',
      status: 'draft',
      gap_basis_refs: ['B-1'],
      purpose: 'Verify market benchmarks',
      urls: urls.map(url => ({ url, purpose: 'market evidence' })),
      limits: { max_urls: 4 },
      output_handling: 'record into basis/sources.json as reference_only',
    }, null, 2))

    // research plan must respect an active writer lock.
    const planHolder = holdManual(runDir)
    await planHolder.held
    try {
      const blockedPlan = bsim(['research', 'plan', runDir, '--file', planFile], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' })
      assert.notEqual(blockedPlan.status, 0, 'research plan must fail closed while locked')
      assert.match(blockedPlan.stderr, /locked by another bsim process/)
    } finally {
      await planHolder.release()
    }

    const okPlan = bsim(['research', 'plan', runDir, '--file', planFile], { DSH_HOME: '' })
    assert.equal(okPlan.status, 0, okPlan.stderr)

    // Concurrent research approve: exactly 1 succeeds and DECISIONS.md records 1 row.
    const approveHolder = hold(runDir, 350)
    await approveHolder.held
    const approveResults = await Promise.all(
      [0, 1, 2, 3].map(() => spawnBsim(['research', 'approve', runDir, '--plan', 'RP-001', '--owner', 'operator'], { BSIM_LOCK_WAIT_MS: '5000' })),
    )
    await approveHolder.exited
    assert.equal(approveResults.filter(r => r.status === 0).length, 1, JSON.stringify(approveResults))
    const decisions = fs.readFileSync(path.join(runDir, 'decisions', 'DECISIONS.md'), 'utf8')
    const approveRows = decisions.split('\n').filter(line => line.includes('research_approve'))
    assert.equal(approveRows.length, 1, `expected 1 research_approve row, got ${approveRows.length}`)

    // Concurrent research record: 4 distinct URLs yield 4 unique SRC IDs synced across sources.json, results.json, and BASIS.md.
    const recordHolder = hold(runDir, 350)
    await recordHolder.held
    const recordResults = await Promise.all(urls.map((url, idx) => spawnBsim([
      'research', 'record', runDir,
      '--url', url,
      '--sha256', String(idx + 1).repeat(64),
      '--retrieved-at', '2026-12-03T00:00:00Z',
      '--license', 'public',
      '--freshness', '2026-Q4',
      '--quality', 'primary',
    ], { BSIM_LOCK_WAIT_MS: '5000' })))
    await recordHolder.exited
    assert.equal(recordResults.filter(r => r.status === 0).length, 4, JSON.stringify(recordResults))

    const sourcesJson = JSON.parse(fs.readFileSync(path.join(runDir, 'basis', 'sources.json'), 'utf8')) as SourcesDoc
    const urlSources = sourcesJson.sources.filter(s => s.kind === 'url')
    const sourceIds = urlSources.map(s => s.source_id)
    assert.equal(urlSources.length, 4, `expected 4 url sources, got ${urlSources.length}`)
    assert.equal(new Set(sourceIds).size, 4, `duplicate SRC IDs: ${JSON.stringify(sourceIds)}`)
    const resultsJson = JSON.parse(fs.readFileSync(path.join(runDir, 'research', 'results.json'), 'utf8')) as ResultsDoc
    assert.equal(new Set(resultsJson.results.map(r => r.source_id)).size, 4)
    const basisBeforeAccept = fs.readFileSync(path.join(runDir, 'basis', 'BASIS.md'), 'utf8')
    for (const s of urlSources) {
      assert.ok(basisBeforeAccept.includes(s.source_id), `BASIS.md missing ${s.source_id}`)
    }

    // Concurrent research accept at phase=reviewed: all 4 sources become evidence_ready in both sources.json and BASIS.md.
    mutateState(runDir, (draft) => { draft.phase = 'reviewed' })
    const acceptHolder = hold(runDir, 350)
    await acceptHolder.held
    const acceptResults = await Promise.all(sourceIds.map(id => spawnBsim([
      'research', 'accept', runDir, '--source', id, '--reviewer', 'DEC-001',
    ], { BSIM_LOCK_WAIT_MS: '5000' })))
    await acceptHolder.exited
    assert.equal(acceptResults.filter(r => r.status === 0).length, 4, JSON.stringify(acceptResults))
    const afterSources = JSON.parse(fs.readFileSync(path.join(runDir, 'basis', 'sources.json'), 'utf8')) as SourcesDoc
    const basisAfter = fs.readFileSync(path.join(runDir, 'basis', 'BASIS.md'), 'utf8')
    for (const id of sourceIds) {
      const row = afterSources.sources.find(s => s.source_id === id)
      assert.equal(row?.readiness, 'evidence_ready', `sources.json ${id} not evidence_ready`)
      const basisLine = basisAfter.split('\n').find(line => line.includes(`| ${id} |`))
      assert.ok(basisLine && basisLine.includes('evidence_ready'), `BASIS.md desynced for ${id}: ${basisLine}`)
    }
  })

  test('advance never overwrites CURRENT.md with a stale unlocked snapshot during concurrent decide', async () => {
    const runDir = initViaCli()
    const confirm = bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator'], { DSH_HOME: '' })
    assert.equal(confirm.status, 0, confirm.stderr)

    // Part 1: advance must not overwrite CURRENT.md while another process holds .bsim.lock.
    const currentFile = path.join(runDir, 'CURRENT.md')
    const sentinel = `${fs.readFileSync(currentFile, 'utf8')}\n<!-- held-by-lock-owner -->\n`
    const holder = holdManual(runDir)
    await holder.held
    try {
      fs.writeFileSync(currentFile, sentinel, 'utf8')
      const blockedAdvance = bsim(['advance', runDir, '--to', 'framed'], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' })
      assert.notEqual(blockedAdvance.status, 0, 'advance must fail closed while locked')
      assert.match(blockedAdvance.stderr, /locked by another bsim process/)
      assert.ok(
        fs.readFileSync(currentFile, 'utf8').includes('<!-- held-by-lock-owner -->'),
        'advance overwrote CURRENT.md outside the writer lock',
      )
    } finally {
      await holder.release()
    }

    // Part 2: concurrent advance + block_disposition block never leaves CURRENT.md stale against state.json.
    const stateModule = path.join(ROOT, 'packages/bizsim-pack/src/lib/state.ts')
    const ledgerModule = path.join(ROOT, 'packages/bizsim-pack/src/lib/ledger.ts')
    const blockerScript = path.join(path.dirname(runDir), `blocker-${process.pid}.mjs`)
    fs.writeFileSync(blockerScript, `import { withLock } from ${JSON.stringify(stateModule)};\n`
    + `import { appendDecision } from ${JSON.stringify(ledgerModule)};\n`
    + `withLock(${JSON.stringify(runDir)}, () => {\n`
    + '  process.stdout.write(\'held\\n\');\n'
    + '  const end = Date.now() + 350; while (Date.now() < end) {}\n'
    + `  appendDecision(${JSON.stringify(runDir)}, { type: 'block_disposition', option: 'block', owner: 'operator', note: 'halt' });\n`
    + '});\n', 'utf8')
    const blocker = spawn(process.execPath, [blockerScript], { stdio: ['ignore', 'pipe', 'pipe'] })
    const blockerHeld = new Promise<void>((resolve) => {
      let out = ''
      blocker.stdout.on('data', (chunk: Buffer | string) => { out += String(chunk); if (out.includes('held')) resolve() })
    })
    const blockerExit = new Promise<void>((resolve, reject) => {
      blocker.on('close', (c) => {
        if (c === 0) resolve()
        else reject(new Error(`blocker exit ${c}`))
      })
    })
    await blockerHeld
    const advResult = await spawnBsim(['advance', runDir, '--to', 'framed'], { BSIM_LOCK_WAIT_MS: '5000' })
    await blockerExit
    assert.notEqual(advResult.status, 0, 'advance must fail when run became blocked')
    assert.equal(readState(runDir).status, 'blocked')
    assert.match(fs.readFileSync(currentFile, 'utf8'), /- status: blocked/, 'CURRENT.md must match winning blocked state')
    const structCheck = bsim(['check', runDir, '--gate', 'structure'], { DSH_HOME: '' })
    assert.equal(structCheck.status, 0, `structure gate failed after concurrent advance+block: ${structCheck.stdout}\n${structCheck.stderr}`)
  })

  test('concurrent accept-pack commits exactly once and rejects duplicates', async () => {
    const runDir = initViaCli()
    mutateState(runDir, (draft) => {
      const pack = draft.agent_pack ?? { name: 'pack', version: '0.0.0' }
      draft.agent_pack = { name: pack.name, version: pack.version, digest: '0'.repeat(64), behaviorDigest: '0'.repeat(64) }
      draft.pack_accept = null
    })
    const beforeRev = readState(runDir).revision

    const holder = hold(runDir, 400)
    await holder.held
    const results = await Promise.all(
      [0, 1, 2, 3].map(() => spawnBsim(['accept-pack', runDir], { BSIM_LOCK_WAIT_MS: '5000' })),
    )
    await holder.exited

    const won = results.filter(r => r.status === 0)
    const lost = results.filter(r => r.status !== 0)
    assert.equal(won.length, 1, `expected exactly 1 accept-pack commit, got: ${JSON.stringify(results)}`)
    assert.equal(lost.length, 3)
    for (const r of lost) assert.match(r.stderr, /already accepted/)
    assert.equal(readState(runDir).revision, beforeRev + 1, 'revision must increment exactly once')
    const checksLog = fs.readFileSync(path.join(runDir, 'logs', 'checks.md'), 'utf8')
    const acceptRows = checksLog.split('\n').filter(line => line.includes('| accept-pack |'))
    assert.equal(acceptRows.length, 1, `expected 1 accept-pack log row, got ${acceptRows.length}`)
  })

  test('concurrent block and block_disposition never leave a dangling BLOCK REQUEST on a blocked run', async () => {
    const runDir = initViaCli()
    const stateModule = path.join(ROOT, 'packages/bizsim-pack/src/lib/state.ts')
    const ledgerModule = path.join(ROOT, 'packages/bizsim-pack/src/lib/ledger.ts')
    const blockerScript = path.join(path.dirname(runDir), `block-race-${process.pid}.mjs`)
    fs.writeFileSync(blockerScript, `import { withLock } from ${JSON.stringify(stateModule)};\n`
    + `import { appendDecision } from ${JSON.stringify(ledgerModule)};\n`
    + `withLock(${JSON.stringify(runDir)}, () => {\n`
    + '  process.stdout.write(\'held\\n\');\n'
    + '  const end = Date.now() + 350; while (Date.now() < end) {}\n'
    + `  appendDecision(${JSON.stringify(runDir)}, { type: 'block_disposition', option: 'block', owner: 'operator', note: 'stop' });\n`
    + '});\n', 'utf8')

    const blocker = spawn(process.execPath, [blockerScript], { stdio: ['ignore', 'pipe', 'pipe'] })
    const blockerHeld = new Promise<void>((resolve) => {
      let out = ''
      blocker.stdout.on('data', (chunk: Buffer | string) => { out += String(chunk); if (out.includes('held')) resolve() })
    })
    const blockerExit = new Promise<void>((resolve, reject) => {
      blocker.on('close', (c) => {
        if (c === 0) resolve()
        else reject(new Error(`blocker exit ${c}`))
      })
    })
    await blockerHeld

    const blockRes = await spawnBsim(['block', runDir, '--reason', 'late-block-request'], { BSIM_LOCK_WAIT_MS: '5000' })
    await blockerExit

    assert.notEqual(blockRes.status, 0, 'block must reject once concurrent block_disposition committed blocked')
    assert.match(blockRes.stderr, /already blocked/)
    assert.equal(readState(runDir).status, 'blocked')
    assert.equal(pendingBlockRequest(runDir), null, 'blocked run must not carry a dangling BLOCK REQUEST')
  })

  test('failing bsim check acquires writer lock for logs/checks.md while passing check stays lock-free', async () => {
    const runDir = initViaCli()
    const checksFile = path.join(runDir, 'logs', 'checks.md')
    const beforeChecks = fs.readFileSync(checksFile, 'utf8')

    const holder = hold(runDir, 4500)
    await holder.held

    // Passing check stays lock-free and writes nothing.
    const passRes = bsim(['check', runDir, '--gate', 'structure'], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' })
    assert.equal(passRes.status, 0, passRes.stderr)
    assert.equal(fs.readFileSync(checksFile, 'utf8'), beforeChecks)

    // Failing check whose lock wait expires refuses the unlocked append cleanly and reports lock owner.
    const timedOut = bsim(['check', runDir, '--gate', 'basis'], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' })
    assert.equal(timedOut.status, 1)
    assert.match(timedOut.stderr, /locked by another bsim process/)
    assert.equal(fs.readFileSync(checksFile, 'utf8'), beforeChecks, 'failing check must not append to logs/checks.md while lock is held past wait budget')

    // With sufficient budget, failing check waits for release, acquires the lock, and appends one complete row.
    const waited = await spawnBsim(['check', runDir, '--gate', 'basis'], { BSIM_LOCK_WAIT_MS: '10000' })
    await holder.exited
    assert.equal(waited.status, 1)
    const afterChecks = fs.readFileSync(checksFile, 'utf8')
    const basisRows = afterChecks.split('\n').filter(line => line.includes('| check:basis | FAIL |'))
    assert.equal(basisRows.length, 1, `expected 1 serialized check:basis row, got ${basisRows.length}`)
  })

  test('adopt --move waits for or refuses a live writer lock', async () => {
    const runDir = initViaCli()
    const workspace = path.join(path.dirname(path.dirname(runDir)), 'adopt-target')
    fs.mkdirSync(workspace, { recursive: true })
    const holder = holdManual(runDir)
    await holder.held
    try {
      const blocked = bsim(['adopt', runDir, '--workspace', workspace, '--move'], { DSH_HOME: '', BSIM_LOCK_WAIT_MS: '60' })
      assert.notEqual(blocked.status, 0, 'adopt --move must refuse while another process holds the lock')
      assert.match(blocked.stderr, /locked by another bsim process/)
      assert.equal(fs.existsSync(runDir), true, 'the locked source must stay in place')
      assert.equal(
        fs.existsSync(path.join(workspace, 'runs', 'case-run')),
        false,
        'no copy may appear while the source is locked',
      )
    } finally {
      await holder.release()
    }
    const moved = bsim(['adopt', runDir, '--workspace', workspace, '--move'], { DSH_HOME: '' })
    assert.equal(moved.status, 0, moved.stderr)
    assert.equal(fs.existsSync(runDir), false, 'the unlocked source is removed after the copy')
    assert.equal(fs.existsSync(path.join(workspace, 'runs', 'case-run', 'state.json')), true)
  })
})
