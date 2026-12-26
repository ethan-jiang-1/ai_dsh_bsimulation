import { test } from 'vitest'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { removeSetup, writeSetup } from '../../../packages/bizsim-pack/scripts/bsim/env.ts'
import { uninstall } from '../../../packages/bizsim-pack/scripts/bsim/commands/uninstall.ts'
import { rerun } from '../../../packages/bizsim-pack/scripts/bsim/commands/rerun.ts'
import { readSetupRegistry, setupPath } from '../../../packages/bizsim-pack/src/lib/setup-record.ts'
import { assertContainedInbox, ingestToInbox } from '../../../packages/bizsim-pack/src/lib/ingest.ts'
import {
  isHostResetSession,
  isHostViewSession,
  markHostResetSession,
  markHostViewSession,
} from '../../../packages/bizsim-pack/src/host/workspace.ts'
import {
  appendAskReceipt,
  makeAskReceipt,
  readAskInvalidation,
  readAskReceipts,
} from '../../../packages/bizsim-pack/src/lib/ask-receipt.ts'
import {
  appendPresentReceipt,
  makePresentReceipt,
  presentEvidenceInvalidation,
  readPresentReceipts,
} from '../../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { readState, withLock, writeCurrent } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { installRetryCircuitBreaker } from '../../../packages/bizsim-pack/src/host/retry-breaker.ts'
import { BIZSIM_ERROR_CODES } from '../../../packages/bizsim-pack/src/shared/contracts.ts'
import { BP, ROOT, tempDir } from '../../helpers/paths.ts'
import {
  writeAssessment,
  writeBasis,
  writeFinal,
  writeFrame,
  writePanel,
  writePevLane,
  writeScenarios,
} from '../../helpers/run.ts'

const SETUP_HOLDER = path.join(ROOT, 'tests', 'fixtures', 'setup-lock-holder.ts')
const RERUN_HOLDER = path.join(ROOT, 'tests', 'fixtures', 'rerun-lock-holder.ts')
const CASE_HOLDER = path.join(ROOT, 'tests', 'fixtures', 'lock-holder.ts')

function errorCode(error: unknown): string | undefined {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined
}

function makeSetupRecord(home: string, profile: string) {
  return {
    home,
    profile,
    installSpec: 'file:/tmp/pack',
    port: 13132,
    pack: { name: 'dsh-bizsim-pack', version: '0.1.6', digest: 'b'.repeat(64) },
  }
}

function waitForHeld(script: string, args: readonly string[]) {
  const child = spawn(process.execPath, [script, ...args], {
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  child.stdin.on('error', () => {})
  let out = ''
  let err = ''
  child.stderr.on('data', (chunk: Buffer | string) => { err += String(chunk) })
  const held = new Promise<void>((resolve, reject) => {
    child.stdout.on('data', (chunk: Buffer | string) => {
      out += String(chunk)
      if (out.includes('held')) resolve()
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (!out.includes('held')) reject(new Error(`holder exited ${code} before held: ${err}`))
    })
  })
  const exited = new Promise<number>((resolve) => {
    child.on('close', (code) => { resolve(code ?? 1) })
  })
  const release = async (): Promise<void> => {
    try { child.stdin.write('\n') } catch { /* already closed */ }
    await exited
  }
  return { held, exited, release }
}

function withLockWaitMs<T>(value: string | undefined, fn: () => T): T {
  const prev = process.env.BSIM_LOCK_WAIT_MS
  if (value === undefined) delete process.env.BSIM_LOCK_WAIT_MS
  else process.env.BSIM_LOCK_WAIT_MS = value
  try {
    return fn()
  } finally {
    if (prev === undefined) delete process.env.BSIM_LOCK_WAIT_MS
    else process.env.BSIM_LOCK_WAIT_MS = prev
  }
}

function seedReviewedCase(runDir: string, sessionId = 'session-race-0001'): void {
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Should we launch?' })
  writeFrame(runDir)
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  const stateFile = path.join(runDir, 'state.json')
  const base = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  fs.writeFileSync(stateFile, `${JSON.stringify({ ...base, phase: 'basis', status: 'draft_by_agent', basis_digest: digest }, null, 2)}\n`)
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  const after = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  fs.writeFileSync(stateFile, `${JSON.stringify({
    ...after,
    phase: 'reviewed',
    status: 'human_review_needed',
    basis_digest: digest,
    session_id: sessionId,
  }, null, 2)}\n`)
  writeFinal(runDir)
  writeCurrent(runDir)
}

test('writeSetup serializes concurrent cross-process writers under the setup lock without losing profiles', async () => {
  const home = tempDir('bsim-setup-race-')
  const goFile = path.join(home, 'go')
  const holder = waitForHeld(SETUP_HOLDER, [home, 'alpha', '450', goFile])
  await holder.held
  fs.writeFileSync(goFile, 'go\n')
  const prev = process.env.BSIM_LOCK_WAIT_MS
  process.env.BSIM_LOCK_WAIT_MS = '5000'
  try {
    writeSetup(home, makeSetupRecord(home, 'beta'))
  } finally {
    if (prev === undefined) delete process.env.BSIM_LOCK_WAIT_MS
    else process.env.BSIM_LOCK_WAIT_MS = prev
  }
  assert.equal(await holder.exited, 0)
  const registry = readSetupRegistry(home)
  assert.ok(registry?.schema === 2)
  assert.deepEqual(Object.keys(registry.profiles).sort(), ['alpha', 'beta'])
  const leftoverTmps = fs.readdirSync(path.dirname(setupPath(home))).filter(name => name.endsWith('.tmp'))
  assert.deepEqual(leftoverTmps, [])
}, 20_000)

test('writeSetup leaves prior setup.json intact and cleans temp files when atomic rename fails', () => {
  const home = tempDir('bsim-setup-atomic-')
  writeSetup(home, makeSetupRecord(home, 'alpha'))
  const file = setupPath(home)
  const before = fs.readFileSync(file, 'utf8')
  const originalRename = fs.renameSync
  Reflect.set(fs, 'renameSync', (oldPath: fs.PathLike, newPath: fs.PathLike) => {
    if (String(newPath) === file) throw Object.assign(new Error('EIO rename'), { code: 'EIO' })
    originalRename(oldPath, newPath)
  })
  try {
    assert.throws(() => writeSetup(home, makeSetupRecord(home, 'beta')), /EIO/)
  } finally {
    Reflect.set(fs, 'renameSync', originalRename)
  }
  assert.equal(fs.readFileSync(file, 'utf8'), before)
  assert.deepEqual(fs.readdirSync(path.dirname(file)).filter(name => name.endsWith('.tmp')), [])
})

test('assertContainedInbox rejects malformed manifest shapes via validateIngestManifestShape', () => {
  const ws = tempDir('bsim-inbox-shape-')
  const runsDir = path.join(ws, 'runs')
  const makeInbox = (name: string, manifest: Record<string, unknown>): string => {
    const dir = path.join(runsDir, name)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'BP.md'), '# Valid BP\n')
    fs.writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest)}\n`)
    return dir
  }

  const valid = makeInbox('_inbox-valid-shape', {
    schema: 1,
    files: [{ relPath: 'plan.md', status: 'converted', notices: [] }],
  })
  assert.equal(assertContainedInbox(ws, valid), fs.realpathSync(valid))

  const badCases: readonly [string, Record<string, unknown>][] = [
    ['_inbox-files-str', { schema: 1, files: 'not-an-array' }],
    ['_inbox-relpath-empty', { schema: 1, files: [{ relPath: '   ' }] }],
    ['_inbox-bad-signals', { schema: 1, files: [{ relPath: 'a.pdf', signals: { imageOnlyPages: ['bad'] } }] }],
    ['_inbox-bad-truncated', { schema: 1, bpTruncated: 'yes' }],
    ['_inbox-bad-omitted', { schema: 1, omittedFromBp: [42] }],
  ]
  for (const [name, manifest] of badCases) {
    const dir = makeInbox(name, manifest)
    assert.throws(
      () => assertContainedInbox(ws, dir),
      err => errorCode(err) === 'invalid_inbox',
      `expected malformed manifest ${name} to fail with invalid_inbox`,
    )
  }
})

test('ingestToInbox commits atomically via rename and leaves zero inbox or temp residue on fault', () => {
  const root = tempDir('bsim-ingest-atomic-')
  const ws = path.join(root, 'ws')
  const src = path.join(root, 'plan.md')
  fs.mkdirSync(ws, { recursive: true })
  fs.writeFileSync(src, '# Launch Plan\n\nRevenue target is 10M.\n')

  const renamedTargets: string[] = []
  const originalRename = fs.renameSync
  Reflect.set(fs, 'renameSync', (oldPath: fs.PathLike, newPath: fs.PathLike) => {
    renamedTargets.push(String(newPath))
    originalRename(oldPath, newPath)
  })
  let res
  try {
    res = ingestToInbox({ workspace: ws, sourcePath: src })
  } finally {
    Reflect.set(fs, 'renameSync', originalRename)
  }
  assert.ok(renamedTargets.some(target => target.endsWith(`${path.sep}manifest.json`)), 'manifest.json must be written atomically via rename')
  assert.ok(renamedTargets.some(target => target.endsWith(`${path.sep}BP.md`)), 'BP.md must be written atomically via rename')
  assert.ok(renamedTargets.some(target => path.basename(target) === res.inboxId), 'inbox directory must be renamed into place atomically')

  const cleanWs = path.join(root, 'ws-fault')
  fs.mkdirSync(cleanWs, { recursive: true })
  Reflect.set(fs, 'renameSync', (oldPath: fs.PathLike, newPath: fs.PathLike) => {
    if (path.basename(String(newPath)) === 'BP.md') {
      throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' })
    }
    originalRename(oldPath, newPath)
  })
  try {
    assert.throws(() => ingestToInbox({ workspace: cleanWs, sourcePath: src }), /ENOSPC/)
  } finally {
    Reflect.set(fs, 'renameSync', originalRename)
  }
  assert.equal(fs.existsSync(path.join(cleanWs, 'runs')), false, 'fault on fresh workspace must leave no runs/ residue')

  for (const [label, matchTarget, code] of [
    ['manifest', (target: string) => path.basename(target) === 'manifest.json', 'ENOSPC'],
    ['inboxDir', (target: string) => /^_inbox-[A-Za-z0-9-]+$/.test(path.basename(target)), 'EIO'],
  ] as const) {
    const faultWs = path.join(root, `ws-fault-${label}`)
    fs.mkdirSync(faultWs, { recursive: true })
    Reflect.set(fs, 'renameSync', (oldPath: fs.PathLike, newPath: fs.PathLike) => {
      if (matchTarget(String(newPath))) {
        throw Object.assign(new Error(code), { code })
      }
      originalRename(oldPath, newPath)
    })
    try {
      assert.throws(() => ingestToInbox({ workspace: faultWs, sourcePath: src }), new RegExp(code))
    } finally {
      Reflect.set(fs, 'renameSync', originalRename)
    }
    assert.equal(fs.existsSync(path.join(faultWs, 'runs')), false, `${label} fault on fresh workspace must leave no runs/ or .gitignore residue`)
  }
})

test('uninstall rollback preserves concurrent profiles and skips rewrite when setup record was absent', () => {
  const home = tempDir('bsim-uninstall-rollback-')
  const profileDir = path.join(home, 'profiles', 'alpha')
  fs.mkdirSync(profileDir, { recursive: true })
  const patchFile = path.join(profileDir, 'cordis.patch.yml')
  const legacyBlock = [
    '- id: locale',
    "  name: '@deepseek-ai/dsh-client-locale'",
    '  config:',
    '    preference: zh',
    '',
  ].join('\n')
  fs.writeFileSync(patchFile, legacyBlock)

  writeSetup(home, makeSetupRecord(home, 'alpha'))
  writeSetup(home, makeSetupRecord(home, 'beta'))
  const originalRename = fs.renameSync
  Reflect.set(fs, 'renameSync', (oldPath: fs.PathLike, newPath: fs.PathLike) => {
    if (String(newPath) === patchFile) {
      // Simulate a concurrent profile write landing before patch commit fails.
      Reflect.set(fs, 'renameSync', originalRename)
      writeSetup(home, makeSetupRecord(home, 'gamma'))
      throw Object.assign(new Error('EIO patch'), { code: 'EIO' })
    }
    originalRename(oldPath, newPath)
  })
  try {
    assert.throws(
      () => uninstall.run({
        positional: ['uninstall'],
        flags: { home, profile: 'alpha', 'legacy-rows': true, json: true },
      }),
      /EIO patch/,
    )
  } finally {
    Reflect.set(fs, 'renameSync', originalRename)
  }
  const afterRollback = readSetupRegistry(home)
  assert.ok(afterRollback?.schema === 2)
  assert.deepEqual(Object.keys(afterRollback.profiles).sort(), ['alpha', 'beta', 'gamma'])

  // When the requested profile is absent, rollback must not touch or rewrite setup.json.
  const absentHome = tempDir('bsim-uninstall-absent-')
  const absentProfileDir = path.join(absentHome, 'profiles', 'missing')
  fs.mkdirSync(absentProfileDir, { recursive: true })
  const absentPatch = path.join(absentProfileDir, 'cordis.patch.yml')
  fs.writeFileSync(absentPatch, legacyBlock)
  writeSetup(absentHome, makeSetupRecord(absentHome, 'beta'))
  const absentFile = setupPath(absentHome)
  const absentBefore = fs.readFileSync(absentFile, 'utf8')
  const setupRenames: string[] = []
  Reflect.set(fs, 'renameSync', (oldPath: fs.PathLike, newPath: fs.PathLike) => {
    const target = String(newPath)
    if (target === absentFile) setupRenames.push(target)
    if (target === absentPatch) throw Object.assign(new Error('EIO absent patch'), { code: 'EIO' })
    originalRename(oldPath, newPath)
  })
  try {
    assert.throws(
      () => uninstall.run({
        positional: ['uninstall'],
        flags: { home: absentHome, profile: 'missing', 'legacy-rows': true, json: true },
      }),
      /EIO absent patch/,
    )
  } finally {
    Reflect.set(fs, 'renameSync', originalRename)
  }
  assert.deepEqual(setupRenames, [], 'rollback must not rewrite setup.json when setupRecord was absent')
  assert.equal(fs.readFileSync(absentFile, 'utf8'), absentBefore)
})

test('removeSetup fails closed on a read-only 0500 bizsim directory without changing its mode', (ctx) => {
  if (process.platform === 'win32' || process.getuid?.() === 0) {
    return ctx.skip('requires non-root POSIX permissions')
  }
  const home = tempDir('bsim-setup-ro-')
  writeSetup(home, makeSetupRecord(home, 'alpha'))
  const dir = path.dirname(setupPath(home))
  fs.chmodSync(dir, 0o500)
  try {
    assert.throws(() => removeSetup(home, 'alpha'), /permission denied|EACCES|cannot lock/i)
    assert.equal(fs.statSync(dir).mode & 0o777, 0o500, 'withSetupLock must never chmod an existing bizsim directory')
  } finally {
    fs.chmodSync(dir, 0o700)
  }
  const reg = readSetupRegistry(home)
  assert.ok(reg?.schema === 2 && Object.hasOwn(reg.profiles, 'alpha'))
})

test('view-sessions and reset-sessions mark writes are atomic and preserve prior mark files on failure', () => {
  const home = tempDir('bsim-marks-atomic-')
  const ctx = { get: (name: string) => (name === 'profileContext' ? { home } : null) }
  const viewFile = path.join(home, 'logs', 'view-sessions', 's-atomic-view.json')
  const resetFile = path.join(home, 'logs', 'reset-sessions', 's-atomic-reset.json')

  markHostViewSession(ctx, 's-atomic-view')
  markHostResetSession(ctx, 's-atomic-reset')
  const priorView = fs.readFileSync(viewFile, 'utf8')
  const priorReset = fs.readFileSync(resetFile, 'utf8')

  const seenRenames: string[] = []
  const originalRename = fs.renameSync
  Reflect.set(fs, 'renameSync', (oldPath: fs.PathLike, newPath: fs.PathLike) => {
    const target = String(newPath)
    seenRenames.push(target)
    if (target === viewFile || target === resetFile) {
      throw Object.assign(new Error('EIO mark rename'), { code: 'EIO' })
    }
    originalRename(oldPath, newPath)
  })
  try {
    assert.doesNotThrow(() => { markHostViewSession(ctx, 's-atomic-view') })
    assert.doesNotThrow(() => { markHostResetSession(ctx, 's-atomic-reset') })
  } finally {
    Reflect.set(fs, 'renameSync', originalRename)
  }
  assert.ok(seenRenames.includes(viewFile), 'view-sessions mark must commit via renameSync')
  assert.ok(seenRenames.includes(resetFile), 'reset-sessions mark must commit via renameSync')
  assert.equal(fs.readFileSync(viewFile, 'utf8'), priorView)
  assert.equal(fs.readFileSync(resetFile, 'utf8'), priorReset)
  assert.deepEqual(fs.readdirSync(path.dirname(viewFile)).filter(name => name.endsWith('.tmp')), [])
  assert.deepEqual(fs.readdirSync(path.dirname(resetFile)).filter(name => name.endsWith('.tmp')), [])
  assert.equal(isHostViewSession(ctx, 's-atomic-view'), true)
  assert.equal(isHostResetSession(ctx, 's-atomic-reset'), true)
})

test('present and ask receipt appends serialize under the case lock against concurrent rerun invalidation', async () => {
  const root = tempDir('bsim-receipt-race-')
  const runDir = path.join(root, 'ws', 'runs', 'case-race')
  const sid = 'session-race-0001'
  seedReviewedCase(runDir, sid)
  appendPresentReceipt(runDir, makePresentReceipt({
    sessionId: sid,
    seq: 3,
    caseDir: runDir,
    file: path.join(runDir, 'deliverables/FINAL.md'),
  }))
  appendAskReceipt(runDir, makeAskReceipt({
    sessionId: sid,
    callId: 'call-pre-rerun',
    source: 'tools_result',
    answerCount: 1,
    seq: 4,
  }))

  // 1. While another process holds `.bsim.lock`, receipt appends MUST fail closed inside BSIM_LOCK_WAIT_MS.
  const manual = waitForHeld(CASE_HOLDER, [runDir, '0', '--manual'])
  await manual.held
  try {
    withLockWaitMs('150', () => {
      assert.throws(
        () => appendPresentReceipt(runDir, makePresentReceipt({
          sessionId: sid,
          seq: 5,
          caseDir: runDir,
          file: path.join(runDir, 'deliverables/FINAL.md'),
        })),
        /locked by another bsim process/,
      )
      assert.throws(
        () => appendAskReceipt(runDir, makeAskReceipt({
          sessionId: sid,
          callId: 'call-blocked',
          source: 'tools_result',
          answerCount: 1,
          seq: 6,
        })),
        /locked by another bsim process/,
      )
    })
  } finally {
    await manual.release()
  }

  // 2. Serialize behind an in-flight rerun invalidation window: the post-rerun receipt waits, then survives cleanly.
  const goFile = path.join(root, 'go-rerun')
  const rerunHolder = waitForHeld(RERUN_HOLDER, [runDir, '400', goFile])
  await rerunHolder.held
  fs.writeFileSync(goFile, 'go\n')
  const prevWait = process.env.BSIM_LOCK_WAIT_MS
  process.env.BSIM_LOCK_WAIT_MS = '5000'
  try {
    appendAskReceipt(runDir, makeAskReceipt({
      sessionId: sid,
      callId: 'call-post-rerun',
      source: 'tools_result',
      answerCount: 1,
      seq: 9,
    }))
    appendPresentReceipt(runDir, makePresentReceipt({
      sessionId: sid,
      seq: 10,
      caseDir: runDir,
      file: path.join(runDir, 'deliverables/FINAL.md'),
    }))
  } finally {
    if (prevWait === undefined) delete process.env.BSIM_LOCK_WAIT_MS
    else process.env.BSIM_LOCK_WAIT_MS = prevWait
  }
  assert.equal(await rerunHolder.exited, 0)
  const askInv = readAskInvalidation(runDir)
  assert.ok(askInv?.kind === 'at')
  assert.deepEqual(askInv.retiredCallIds, ['call-pre-rerun'])
  assert.equal(readAskReceipts(runDir).some(row => row.call_id === 'call-post-rerun'), true)
  assert.ok(presentEvidenceInvalidation(runDir)?.kind === 'at')
  assert.equal(readPresentReceipts(runDir).some(row => row.seq === 10), true)

  // 3. Same-process re-entrancy: receipt append + rerun inside withLock(runDir) must not deadlock.
  seedReviewedCase(path.join(root, 'ws', 'runs', 'case-reentrant'), sid)
  const reentrantDir = path.join(root, 'ws', 'runs', 'case-reentrant')
  withLock(reentrantDir, () => {
    appendPresentReceipt(reentrantDir, makePresentReceipt({
      sessionId: sid,
      seq: 1,
      caseDir: reentrantDir,
      file: path.join(reentrantDir, 'deliverables/FINAL.md'),
    }))
    appendAskReceipt(reentrantDir, makeAskReceipt({
      sessionId: sid,
      callId: 'call-reentrant',
      source: 'tools_result',
      answerCount: 1,
      seq: 2,
    }))
    assert.equal(rerun.run({ positional: ['rerun', reentrantDir], flags: { reason: 'reentrant check' } }), 0)
  })
  assert.equal(readState(reentrantDir).iteration, 1)
  assert.equal(readPresentReceipts(reentrantDir).length, 0)
  const reInv = readAskInvalidation(reentrantDir)
  assert.ok(reInv?.kind === 'at' && reInv.retiredCallIds.includes('call-reentrant'))
}, 20_000)

test('retry-breaker fingerprints state.json by content hash rather than mtimeMs', () => {
  const root = tempDir('bsim-rb-fp-')
  const ws = path.join(root, 'ws')
  const runDir = path.join(ws, 'runs', 'case-fp')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Launch?' })
  const statePath = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Record<string, unknown>
  const fixedDate = new Date('2026-06-01T00:00:00.000Z')
  fs.writeFileSync(statePath, `${JSON.stringify({ ...state, active_decision: 'DEC-100' }, null, 2)}\n`)
  fs.utimesSync(statePath, fixedDate, fixedDate)

  type GuardExec = { readonly name: string; readonly agent?: unknown; readonly arguments?: unknown }
  const listeners = new Map<string, (a: unknown, b?: unknown) => void>()
  let guardFn: ((exec: GuardExec) => { readonly info?: { readonly code?: string } } | undefined) | null = null
  const dispose = installRetryCircuitBreaker({
    on: (event: string, fn: (a: unknown, b?: unknown) => void) => {
      listeners.set(event, fn)
      return () => { listeners.delete(event) }
    },
    tools: {
      register: () => () => {},
      guard: (fn: (exec: GuardExec) => { readonly info?: { readonly code?: string } } | undefined) => {
        guardFn = fn
        return () => {}
      },
    },
    get: (name: string) => (name === 'workingDirectory' ? { get: () => runDir } : null),
  } as never)

  try {
    const agent = { session: { header: { id: 'session-fp-0001', cwd: ws } } }
    const trip = () => {
      for (let i = 0; i < 3; i += 1) {
        listeners.get('tools/result')!({ name: 'web_fetch', agent, arguments: { url: 'https://x.test' } }, {
          isError: true,
          error: { message: 'denied', info: { code: 'BIZSIM_WEB_SENSITIVE_SOURCE' } },
        })
      }
    }
    const probe = () => guardFn!({ name: 'write', agent, arguments: { file_path: 'work/a.md' } })

    trip()
    assert.equal(probe()?.info?.code, BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER)

    // Bumping mtimeMs without changing content MUST NOT falsely reset the tripped breaker.
    const later = new Date('2026-06-01T00:05:00.000Z')
    fs.utimesSync(statePath, later, later)
    assert.equal(probe()?.info?.code, BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER, 'mtimeMs-only touch must not reset breaker')

    // Changing content with identical byte length AND identical mtimeMs MUST reset the breaker.
    const updated = `${JSON.stringify({ ...state, active_decision: 'DEC-200' }, null, 2)}\n`
    assert.equal(Buffer.byteLength(updated, 'utf8'), fs.statSync(statePath).size)
    fs.writeFileSync(statePath, updated)
    fs.utimesSync(statePath, later, later)
    assert.equal(probe(), undefined, 'content change with identical mtimeMs and size must reset breaker')
  } finally {
    dispose()
  }
})
