import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { main as cliMain } from '../../../packages/bizsim-pack/scripts/bsim/cli-main.ts'
import { basisUnits, eligibleBasisForCalc } from '../../../packages/bizsim-pack/src/lib/calc.ts'
import { checkWhatIfScenario } from '../../../packages/bizsim-pack/src/lib/methods/what-if.ts'
import {
  lessOutputTargets,
  scanShellWriteTargets,
  shellStatements,
  shellTouchesPath,
  shellWriteTargets,
} from '../../../packages/bizsim-pack/src/lib/shell.ts'
import { parseDocument } from '../../../packages/bizsim-pack/src/lib/document.ts'
import {
  createRetryBreakerTracker,
  installRetryCircuitBreakerGuard,
  installRetryCircuitBreakerObserver,
  readGateStreakHint,
} from '../../../packages/bizsim-pack/src/host/retry-breaker.ts'
import type { HostToolEventsLike } from '../../../packages/bizsim-pack/src/host/typed-tools.ts'
import { checkTrace } from '../../../packages/bizsim-pack/src/lib/gates/trace.ts'
import { diagnoseRun, formatDiagnosisReport } from '../../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts'
import { extractValidAskAnswers, verifyHumanDecisionProof } from '../../../packages/bizsim-pack/src/lib/ask-receipt.ts'
import { answersWriteDecision } from '../../../packages/bizsim-pack/src/hitl/egress.ts'
import { renderCaseAnchor } from '../../../packages/bizsim-pack/src/host/case-anchor.ts'
import { appendContained, rotateRunIterationDirs, writeTransaction } from '../../../packages/bizsim-pack/src/lib/write.ts'
import { publishRun } from '../../../packages/bizsim-pack/src/lib/publish.ts'
import { appendDecision, archivedDecisionLines, decisionRows } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { registerCockpitRoutes } from '../../../packages/bizsim-pack/src/cockpit/routes.ts'
import { readSetup, writeSetupFileAtomic, withSetupLock } from '../../../packages/bizsim-pack/src/lib/setup-record.ts'
import { buildStudioDetail } from '../../../packages/bizsim-pack/src/cockpit/studio.ts'
import { ingestToInbox } from '../../../packages/bizsim-pack/src/lib/ingest.ts'
import { readOptionalJson, readKernelBytes, readKernelText } from '../../../packages/bizsim-pack/src/lib/case-ops.ts'
import { renderDecisionPack } from '../../../packages/bizsim-pack/src/lib/pack.ts'
import { Readable } from 'node:stream'
import zlib from 'node:zlib'
import { BP, tempDir } from '../../helpers/paths.ts'

function buildStoredZip(entries: readonly { readonly name: string; readonly content: string }[]): Buffer {
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0
  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const dataBuf = Buffer.from(entry.content, 'utf8')
    const crc = zlib.crc32(dataBuf) >>> 0
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(dataBuf.length, 18)
    local.writeUInt32LE(dataBuf.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    localParts.push(local, nameBuf, dataBuf)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(dataBuf.length, 20)
    central.writeUInt32LE(dataBuf.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt32LE(offset, 42)
    centralParts.push(central, nameBuf)
    offset += local.length + nameBuf.length + dataBuf.length
  }
  const cdBuf = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(cdBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([...localParts, cdBuf, eocd])
}

function makeCase(name: string, runType: 'decision_review' | 'stress_test' | 'quick_review' = 'decision_review') {
  const root = tempDir(`bsim-drift-${name}-`)
  const runDir = path.join(root, 'runs', `case-${name}`)
  fs.mkdirSync(path.dirname(runDir), { recursive: true })
  initRun({ runDir, bpPath: BP, runType, question: 'Should we proceed?' })
  return { root, runDir }
}

function writeFile(runDir: string, rel: string, content: string): string {
  const target = path.join(runDir, rel)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, content, 'utf8')
  return target
}

test('calc basisUnits and eligibleBasisForCalc cover missing/non-array/duplicate/unknown statuses', () => {
  assert.equal(basisUnits(null).size, 0)
  const units = basisUnits([
    null,
    { basis_id: 'B-01', unit: ' USD ' },
    { basis_id: 'B-02', unit: '   ' },
  ])
  assert.equal(units.get('B-01'), 'USD')
  assert.equal(units.has('B-02'), false)

  const eligible = eligibleBasisForCalc([
    { basis_id: 'B-01', status: 'usable', value: 10, unit: 'USD' },
    { basis_id: 'B-01', status: 'usable', value: 20, unit: 'USD' },
    { basis_id: 'B-02', status: 'draft', value: 5 },
    { basis_id: 'B-03', status: 'usable', use_mode: 'blocked', value: 5 },
    { basis_id: 'B-04', status: 'conditional', value: 12, unit: 'pct' },
  ])
  assert.equal(eligible.rejected.get('B-01'), 'duplicate basis_id')
  assert.equal(eligible.rejected.get('B-02'), 'status=draft')
  assert.equal(eligible.rejected.get('B-03'), 'use_mode=blocked')
  assert.equal(eligible.conditionalIds.has('B-04'), true)
})

test('shell covers backtick quotes, cp --target-directory, curl --output=, find -delete, less -O, printf, sed --file=, and process substitution', () => {
  const base = tempDir('bsim-shell-cov-')
  assert.ok(shellStatements('echo "`echo hi`"').length >= 1)
  assert.ok(shellWriteTargets('cp --target-directory work a.txt', base).some(p => p.endsWith('work/a.txt')))
  assert.ok(shellWriteTargets('curl --output=work/out.json https://example.com', base).some(p => p.endsWith('work/out.json')))
  const findScan = scanShellWriteTargets('find work -delete', base)
  assert.ok(findScan.unresolved.includes('<find-delete>'))
  assert.deepEqual(lessOutputTargets(['-Owork/log.txt']), ['work/log.txt'])
  assert.deepEqual(shellWriteTargets('echo "${UNCLOSED', base), [])
  assert.ok(shellWriteTargets('f=$(printf "%s\\n" work/a.txt); echo hi > "$f"', base).some(p => p.endsWith('work/a.txt')))
  assert.ok(shellWriteTargets('f=$(printf "%d" 1); echo hi > "$f"', base).some(p => p.includes('$(printf')))
  assert.equal(shellTouchesPath('sed --file=work/s.sed input.txt', { cwd: base, matches: () => true }), true)
  assert.equal(shellTouchesPath('bash <(echo hi)', { cwd: base, matches: () => false }), true)
  assert.deepEqual(scanShellWriteTargets('sed --file=work/s.sed state.json', base), { targets: [], unresolved: [] })
  assert.deepEqual(scanShellWriteTargets('sed -fwork/s.sed state.json', base), { targets: [], unresolved: [] })
  assert.ok(scanShellWriteTargets('bash <(echo hi)', base).unresolved.includes('<process-substitution>'))
  assert.deepEqual(shellWriteTargets('echo "${a\\b', base), [])
  assert.deepEqual(scanShellWriteTargets('node -r work/preload.js -e "1"', base), { targets: [], unresolved: [] })
  assert.deepEqual(scanShellWriteTargets('node --require=work/preload.js -e "1"', base), { targets: [], unresolved: [] })
  assert.deepEqual(scanShellWriteTargets('node -rwork/preload.js -e "1"', base), { targets: [], unresolved: [] })
  const unreadableScript = path.join(base, 'work/unreadable.sh')
  fs.mkdirSync(path.dirname(unreadableScript), { recursive: true })
  fs.writeFileSync(unreadableScript, 'echo hi > state.json\n', 'utf8')
  fs.chmodSync(unreadableScript, 0o000)
  try {
    assert.ok(scanShellWriteTargets('bash work/unreadable.sh', base).unresolved.some(u => u.includes('unreadable.sh')))
  } finally {
    fs.chmodSync(unreadableScript, 0o600)
  }
  const { runDir: egressRun } = makeCase('egress')
  assert.ok(answersWriteDecision(egressRun, 'bash', { command: 'sort -ostate.json a.txt' }) !== null)
  assert.ok(answersWriteDecision(egressRun, 'bash', { command: 'tree -ostate.json' }) !== null)
  assert.ok(answersWriteDecision(egressRun, 'bash', { command: 'sed -fwork/s.sed state.json' }) !== null)
})

test('document inline fence tail and cli-main subcommand usage are covered', async () => {
  const doc = parseDocument('# Title\n\n<!-- open\nstill\n-->\n```ts\nconst x = 1\n```\n<!-- start\nmid\n--> ```js\nconst y = 2\n```\n')
  assert.equal(doc.title, 'Title')
  const chunks: string[] = []
  const origWrite = process.stdout.write.bind(process.stdout)
  process.stdout.write = (chunk: string | Uint8Array) => {
    chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'))
    return true
  }
  try {
    const code = await cliMain(['scaffold', '--help'])
    assert.equal(code, 0)
  } finally {
    process.stdout.write = origWrite
  }
  assert.match(chunks.join(''), /Usage:|scaffold/)
})

test('what-if checkWhatIfScenario covers non-array scenarios, v13 empty scenarios, and mismatched cells', () => {
  const { runDir } = makeCase('whatif')
  const state = readState(runDir)
  writeFile(runDir, 'basis/basis.json', JSON.stringify({
    items: [
      { basis_id: 'B-01', value: 10, unit: 'USD', status: 'usable', use_mode: 'direct' },
      { basis_id: 'B-02', value: 5, unit: 'count', status: 'usable', use_mode: 'direct' },
    ],
  }))
  writeFile(runDir, 'scenarios/SCENARIOS.md', [
    '# Scenarios',
    '',
    '## Derived Metrics',
    '| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |',
    '|---|---|---|---|---|---|---|',
    '| m_rev | customers * arpu | calc.revenue.v1 | B-01, B-02 | 50 | USD | monthly |',
    '',
    '## Scenario Matrix',
    '| scenario | outputs |',
    '|---|---|',
    '| base | m_rev=999 |',
    '| extra | m_rev=10 |',
    '',
  ].join('\n'))
  writeFile(runDir, 'scenarios/model.json', JSON.stringify({
    derived: [{ metric_id: 'm_rev', formula_ref: 'calc.revenue.v1', inputs: { customers: 'B-02', arpu: 'B-01' }, output: 50, unit: 'USD' }],
    scenarios: 'bad-not-array',
  }))
  assert.equal(checkWhatIfScenario(runDir, state).ok, false)

  writeFile(runDir, 'scenarios/model.json', JSON.stringify({
    derived: [{ metric_id: 'm_rev', formula_ref: 'calc.revenue.v1', inputs: { customers: 'B-02', arpu: 'B-01' }, output: 50, unit: 'USD' }],
    scenarios: [],
  }))
  assert.equal(checkWhatIfScenario(runDir, state).ok, false)

  writeFile(runDir, 'scenarios/model.json', JSON.stringify({
    derived: [{ metric_id: 'm_rev', formula_ref: 'calc.revenue.v1', inputs: { customers: 'B-02', arpu: 'B-01' }, output: 50, unit: 'USD' }],
    scenarios: [
      { id: 'base', outputs: { m_rev: 1 }, deltas: { m_rev: 9 }, conditional_refs: ['B-99'] },
      { id: 'up', overrides: { 'B-02': 6 }, outputs: { m_rev: 60 }, deltas: { m_rev: 10 } },
    ],
  }))
  const mismatch = checkWhatIfScenario(runDir, state)
  assert.equal(mismatch.ok, false)
  assert.ok(mismatch.errors.length >= 2)

  // Non-base delta mismatch & unrecoverable metric cells with valid EUR/customers units (340,347,350,434,443,444,466,474,475,485,486)
  writeFile(runDir, 'basis/basis.json', JSON.stringify({
    items: [
      { basis_id: 'B-01', value: 10, unit: 'EUR', status: 'usable', use_mode: 'direct' },
      { basis_id: 'B-02', value: 5, unit: 'customers', status: 'usable', use_mode: 'direct' },
      { basis_id: 'B-03', value: 1000, unit: 'CNY', status: 'usable', use_mode: 'direct' },
      { basis_id: 'B-04', value: 10, unit: 'units/day', status: 'usable', use_mode: 'direct' },
      { basis_id: 'B-05', value: 10, unit: 'CNY/unit', status: 'usable', use_mode: 'direct' },
      { basis_id: 'B-06', value: 30, unit: 'days', status: 'usable', use_mode: 'direct' },
      { basis_id: 'B-07', value: 0.5, unit: 'ratio', status: 'usable', use_mode: 'direct' },
      { basis_id: 'B-08', value: 100, unit: 'CNY/month', status: 'usable', use_mode: 'direct' },
    ],
  }))
  writeFile(runDir, 'scenarios/SCENARIOS.md', [
    '# Scenarios',
    '',
    '## Driver Tree',
    '| node | parent | formula | basis_refs |',
    '|---|---|---|---|',
    '| rev | root | customers * arpu | B-01, B-02 |',
    '',
    '## Derived Metrics',
    '| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |',
    '|---|---|---|---|---|---|---|',
    '| m_rev | customers * arpu | calc.revenue.v1 | B-01, B-02 | 50 | EUR | monthly |',
    '| m_pb | payback | calc.static_payback_months.v1 | B-03, B-04, B-05, B-06, B-07, B-08 | 25 | months | static |',
    '',
    '## Scenario Matrix',
    '| scenario | outputs | trigger | human_owner |',
    '|---|---|---|---|',
    '| base | m_rev=50; m_pb=0.71 | baseline | lead |',
    '| up | m_rev=60, delta: 999; m_pb=99 | upside | lead |',
    '| down |  | downside | lead |',
    '| unrec_bad | m_rev=50; m_pb=unrecoverable | stress | lead |',
    '| unrec_num | m_rev=50; m_pb=99 | stress2 | lead |',
    '| unrec_vague | m_rev=50; m_pb=pending | stress4 | lead |',
    '| missing_val | text without number | stress3 | lead |',
    '| no_row_extra | m_rev=50 | extra | lead |',
    '',
  ].join('\n'))
  writeFile(runDir, 'scenarios/model.json', JSON.stringify({
    derived: [
      { metric_id: 'm_rev', formula_ref: 'calc.revenue.v1', inputs: { customers: 'B-02', arpu: 'B-01' }, output: 50, unit: 'EUR' },
      { metric_id: 'm_pb', formula_ref: 'calc.static_payback_months.v1', inputs: { capex: 'B-03', daily_units: 'B-04', unit_price: 'B-05', operating_days: 'B-06', gross_margin: 'B-07', monthly_fixed_cost: 'B-08' }, output: 0.71, unit: 'months' },
    ],
    scenarios: [
      { id: 'base', outputs: { m_rev: 999, m_pb: 0.71 }, deltas: { m_rev: 999 } },
      { id: 'up', overrides: { 'B-02': 6, 'B-04': 0 }, outputs: { m_rev: 60, m_pb: null }, deltas: { m_rev: 10 } },
      { id: 'down', overrides: { 'B-02': 4 }, outputs: { m_rev: 40, m_pb: 0.71 }, deltas: { m_rev: -10 } },
      { id: 'unrec_bad', overrides: { 'B-04': 0 }, outputs: { m_rev: 50, m_pb: null }, deltas: { m_rev: 0 } },
      { id: 'unrec_num', overrides: { 'B-04': 0 }, outputs: { m_rev: 50, m_pb: null }, deltas: { m_rev: 0 } },
      { id: 'unrec_vague', overrides: { 'B-04': 0 }, outputs: { m_rev: 50, m_pb: null }, deltas: { m_rev: 0 } },
      { id: 'missing_val', overrides: { 'B-02': 5 }, outputs: { m_rev: 50, m_pb: 0.71 }, deltas: { m_rev: 0 } },
      { id: 'orphan', overrides: { 'B-02': 3 }, outputs: { m_rev: 30, m_pb: 0.71 }, deltas: { m_rev: -20 } },
    ],
  }))
  const deltaMismatch = checkWhatIfScenario(runDir, state)
  assert.equal(deltaMismatch.ok, false)
  assert.ok(deltaMismatch.errors.length >= 1, `unexpected errors: ${deltaMismatch.errors.join('; ')}`)
  // Scenario Matrix without outputs column (434)
  writeFile(runDir, 'scenarios/SCENARIOS.md', [
    '# Scenarios',
    '',
    '## Driver Tree',
    '| node | parent | formula | basis_refs |',
    '|---|---|---|---|',
    '| rev | root | customers * arpu | B-01, B-02 |',
    '',
    '## Derived Metrics',
    '| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |',
    '|---|---|---|---|---|---|---|',
    '| m_rev | customers * arpu | calc.revenue.v1 | B-01, B-02 | 50 | EUR | monthly |',
    '',
    '## Scenario Matrix',
    '| scenario | trigger | human_owner |',
    '|---|---|---|',
    '| base | baseline | lead |',
    '',
  ].join('\n'))
  assert.equal(checkWhatIfScenario(runDir, state).ok, false)
})

test('retry-breaker readGateStreakHint covers same-error trip and varying-error hint window', () => {
  const { runDir } = makeCase('breaker')
  const tracker = createRetryBreakerTracker()
  const resultListeners: Array<(exec: unknown, result: unknown) => void> = []
  function onEvent(event: 'agent/created', fn: (payload: { readonly agent?: unknown }) => void): () => void
  function onEvent(event: 'session/event', fn: (session: unknown, ev: unknown) => void): () => void
  function onEvent(event: 'session/disposed', fn: (session: unknown) => void): () => void
  function onEvent(event: 'tools/result', fn: (exec: unknown, result: unknown) => void): () => void
  function onEvent(
    event: 'agent/created' | 'session/event' | 'session/disposed' | 'tools/result',
    fn:
      | ((payload: { readonly agent?: unknown }) => void)
      | ((session: unknown, ev: unknown) => void)
      | ((session: unknown) => void)
      | ((exec: unknown, result: unknown) => void),
  ): () => void {
    if (event === 'tools/result') {
      resultListeners.push((exec, result) => {
        ;(fn as (execArg: unknown, resultArg: unknown) => void)(exec, result)
      })
    }
    return () => {}
  }
  const ctx = {
    get: (name: string) => (name === 'workingDirectory' ? { get: () => runDir } : undefined),
    on: onEvent satisfies HostToolEventsLike,
  }
  const dispose = installRetryCircuitBreakerObserver(ctx, tracker)
  const agent = { session: { header: { id: 'session-brk', cwd: runDir } } }
  const emitCheckFail = (errs: string[]) => {
    for (const fn of resultListeners) {
      fn({ name: 'bizsim_check', agent, arguments: { gate: 'basis' } }, { isError: false, content: [{ type: 'text', text: JSON.stringify({ ok: false, gate: 'basis', errors: errs }) }] })
    }
  }
  assert.equal(readGateStreakHint(tracker, 'session-brk', 'basis', ['e1']), null)
  emitCheckFail(['e1'])
  emitCheckFail(['e2'])
  const hint = readGateStreakHint(tracker, 'session-brk', 'basis', ['e3'])
  assert.match(hint ?? '', /3\/5|blind edits/)
  emitCheckFail(['e3'])
  emitCheckFail(['e4'])
  emitCheckFail(['e1'])
  emitCheckFail(['e1'])
  const sameHint = readGateStreakHint(tracker, 'session-brk', 'basis', ['e1'])
  assert.match(sameHint ?? '', /same errors/i)
  // Mutate state.json so activeTrippedGate clears stale streak, hit unreadable state.json, and hit MAX_TRACKED_SESSIONS eviction
  let guardFn: ((exec: unknown) => unknown) | null = null
  const guardCtx = {
    get: (name: string) => {
      if (name === 'workingDirectory') return { get: () => runDir }
      if (name === 'tools') return { guard: (fn: (exec: unknown) => unknown) => { guardFn = fn; return () => {} } }
      return undefined
    },
  }
  const disposeGuard = installRetryCircuitBreakerGuard(guardCtx, tracker)
  assert.ok(guardFn !== null, 'expected retry breaker guard to be registered')
  emitCheckFail(['e1'])
  emitCheckFail(['e1'])
  mutateState(runDir, (s) => { s.iteration = 2 })
  const guardAfterAdvance = (guardFn as (exec: unknown) => unknown)({ name: 'write', agent, arguments: { file_path: 'work/a.md', content: 'x' } })
  assert.equal(guardAfterAdvance, undefined)
  const statePath = path.join(runDir, 'state.json')
  fs.chmodSync(statePath, 0o000)
  try {
    emitCheckFail(['e-unreadable'])
    assert.equal(tracker.gateStreaks.get('session-brk')?.get('basis')?.totalCount, 1)
  } finally {
    fs.chmodSync(statePath, 0o600)
  }
  for (let i = 0; i < 515; i += 1) {
    const sess = `session-evict-${i}`
    const a = { session: { header: { id: sess, cwd: runDir } } }
    for (const fn of resultListeners) {
      fn({ name: 'bizsim_check', agent: a, arguments: { gate: 'basis' } }, { isError: false, content: [{ type: 'text', text: JSON.stringify({ ok: false, gate: 'basis', errors: ['err'] }) }] })
    }
  }
  assert.ok(tracker.gateStreaks.size <= 512, `expected bounded session map <= 512, got ${tracker.gateStreaks.size}`)
  disposeGuard()
  dispose()
})

test('gates/trace, publish, write, ledger, and case-anchor cover error paths', () => {
  const { runDir } = makeCase('misc', 'decision_review')
  writeFile(runDir, 'work/notes.md', '# Notes\n\n## Conclusion\nReal finding citing B-01.\n\n## Evidence\nNo basis ref here.\n')
  writeFile(runDir, 'work/missing-sec.md', '# Notes\nJust text citing B-01.\n')
  writeFile(runDir, 'work/empty.md', '   \n')
  writeFile(runDir, 'work/broken.md', '# Broken\n```unclosed\n')
  fs.mkdirSync(path.join(runDir, 'work/dir-artifact.md'), { recursive: true })
  const unreadableWork = writeFile(runDir, 'work/unreadable.md', '# Secret\n')
  mutateState(runDir, (s) => { s.session_id = 'session-missing-log' })
  fs.chmodSync(unreadableWork, 0o000)
  try {
    const trace = checkTrace(runDir)
    assert.equal(trace.ok, false)
  } finally {
    fs.chmodSync(unreadableWork, 0o600)
  }

  // decisionRows GrammarError fallback & malformed archived ledger + unreadable state.json
  const { runDir: badLed } = makeCase('badled')
  writeFile(badLed, 'decisions/DECISIONS.md', '# Decisions\n```unclosed\n')
  assert.throws(() => decisionRows(badLed), /never closed/)
  writeFile(badLed, 'history/iter-0/decisions/DECISIONS.md', '# Decisions\n```unclosed\nDEC-004\n')

  // publish receipt unreadable (EISDIR & EACCES)
  mutateState(runDir, (s) => { s.phase = 'closed'; s.status = 'closed_unpublished'; s.session_id = 'session-pub' })
  writeFile(runDir, 'deliverables/FINAL.md', '# Final\n')
  fs.mkdirSync(path.join(runDir, 'logs/present.jsonl'), { recursive: true })
  assert.throws(() => publishRun(runDir), /unreadable/)

  // publish unreadable invalidation marker, EACCES receipt, and receipt-only with unreadable session log
  const { root: pubRoot, runDir: invDir } = makeCase('pubinv')
  mutateState(invDir, (s) => { s.phase = 'closed'; s.status = 'closed_unpublished'; s.session_id = 'session-pub2' })
  writeFile(invDir, 'deliverables/FINAL.md', '# Final\n')
  writeFile(invDir, 'logs/present.invalidated.json', '{bad json')
  assert.throws(() => publishRun(invDir), /invalidation|unreadable/)
  fs.rmSync(path.join(invDir, 'logs/present.invalidated.json'), { force: true })
  const eaccesReceipt = writeFile(invDir, 'logs/present.jsonl', `${JSON.stringify({
    schema: 1,
    session_id: 'session-pub2',
    path: 'deliverables/FINAL.md',
    presented_at: new Date().toISOString(),
    seq: 1,
    call_id: null,
    turn: null,
    pack: null,
  })}\n`)
  fs.chmodSync(eaccesReceipt, 0o000)
  try {
    assert.throws(() => publishRun(invDir), /unreadable/)
  } finally {
    fs.chmodSync(eaccesReceipt, 0o600)
  }
  const pubHome = path.join(pubRoot, 'dsh-home')
  const pubSessDir = path.join(pubHome, 'sessions', 'b1', 'session-pub2')
  fs.mkdirSync(pubSessDir, { recursive: true })
  const { runDir: origDir } = makeCase('puborig')
  mutateState(origDir, (s) => { s.session_id = 'session-orig' })
  const pubLog = path.join(pubSessDir, 'session.v4.jsonl')
  fs.writeFileSync(pubLog, `${JSON.stringify({ type: 'session', id: 'session-pub2', formatVersion: 4, createdAt: Date.now(), cwd: path.dirname(path.dirname(invDir)), agentPreset: 'lead', origin: 'user', delegationDepth: 0 })}\n${JSON.stringify({ type: 'deliverables/presented', seq: 1, time: Date.now(), data: { path: path.join(origDir, 'deliverables/FINAL.md') } })}\n`, 'utf8')
  const prevPubHome = process.env.DSH_HOME
  process.env.DSH_HOME = pubHome
  const pubOrigDir = path.join(pubRoot, 'runs', 'case-puborig')
  fs.mkdirSync(path.dirname(pubOrigDir), { recursive: true })
  initRun({ runDir: pubOrigDir, bpPath: BP, runType: 'decision_review', question: 'orig?' })
  mutateState(pubOrigDir, (s) => { s.session_id = 'session-orig' })
  // Hit publish.ts:88 (migrationSource reading logs/migration.json + migrated_from.session_id) with no present.jsonl
  const savedReceipt = fs.readFileSync(eaccesReceipt, 'utf8')
  fs.rmSync(eaccesReceipt, { force: true })
  writeFile(invDir, 'logs/migration.json', `${JSON.stringify({ migrated_from: pubOrigDir })}\n`)
  const migStatePath = path.join(invDir, 'state.json')
  const migStateRaw = JSON.parse(fs.readFileSync(migStatePath, 'utf8')) as Record<string, unknown>
  migStateRaw.migrated_from = { run_id: 'case-puborig', session_id: 'session-orig', from_path: pubOrigDir }
  fs.writeFileSync(migStatePath, `${JSON.stringify(migStateRaw, null, 2)}\n`, 'utf8')
  try {
    assert.throws(() => publishRun(invDir))
  } finally {
    delete migStateRaw.migrated_from
    fs.rmSync(path.join(invDir, 'logs/migration.json'), { force: true })
    fs.writeFileSync(migStatePath, `${JSON.stringify(migStateRaw, null, 2)}\n`, 'utf8')
    fs.writeFileSync(eaccesReceipt, savedReceipt, 'utf8')
  }
  fs.chmodSync(pubLog, 0o000)
  try {
    const pubState = publishRun(invDir)
    assert.equal(pubState.status, 'accepted_working_view')
  } finally {
    fs.chmodSync(pubLog, 0o600)
    if (prevPubHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevPubHome
  }

  // writeTransaction rejects non-regular snapshot entry + appendContained without trailing newline
  const { runDir: wrDir } = makeCase('write')
  fs.mkdirSync(path.join(wrDir, 'work/dirfile'), { recursive: true })
  assert.throws(() => writeTransaction(wrDir, [{ file: 'work/dirfile', text: 'x' }]), /directory|regular|EISDIR/i)
  writeFile(wrDir, 'logs/append.log', 'first-line-no-nl')
  appendContained(wrDir, 'logs/append.log', 'second-line')
  assert.equal(fs.readFileSync(path.join(wrDir, 'logs/append.log'), 'utf8'), 'first-line-no-nl\nsecond-line')

  // rotateRunIterationDirs collision on existing history/iter-0/basis, snapshot file, and non-regular snapshot
  const tplRoot = tempDir('bsim-tpl-')
  writeFile(tplRoot, 'basis/placeholder.txt', 'tpl')
  writeFile(wrDir, 'basis/current.txt', 'cur')
  writeFile(wrDir, 'history/iter-0/basis/existing.txt', 'old')
  assert.throws(() => rotateRunIterationDirs(wrDir, 0, ['basis'], tplRoot), /collision/)
  fs.rmSync(path.join(wrDir, 'history/iter-0/basis'), { recursive: true, force: true })
  writeFile(wrDir, 'history/iter-0/notes/snap.txt', 'old-snap')
  writeFile(wrDir, 'notes/snap.txt', 'cur-snap')
  assert.throws(() => rotateRunIterationDirs(wrDir, 0, [], tplRoot, { snapshotFiles: ['notes/snap.txt'] }), /collision/)
  fs.mkdirSync(path.join(wrDir, 'notes/dirsnap'), { recursive: true })
  assert.throws(() => rotateRunIterationDirs(wrDir, 0, [], tplRoot, { snapshotFiles: ['notes/dirsnap'] }), /not a regular file/)

  // case-ops error branches on directories and unreadable JSON file
  const dirPath = path.join(wrDir, 'work/dirfile')
  assert.throws(() => readOptionalJson(dirPath, 'meta'), /not a regular file/)
  assert.throws(() => readKernelText(dirPath), /not a regular file|EISDIR/)
  assert.throws(() => readKernelBytes(dirPath), /not a regular file|EISDIR/)
  const unreadableJson = writeFile(wrDir, 'work/unreadable.json', '{}')
  fs.chmodSync(unreadableJson, 0o000)
  try {
    assert.throws(() => readOptionalJson(unreadableJson, 'meta'), /invalid meta/)
  } finally {
    fs.chmodSync(unreadableJson, 0o600)
  }

  // gates/trace with a non-panelist child session pointing at unreadable log
  const { root: trRoot, runDir: trRun } = makeCase('tr-child', 'decision_review')
  const trHome = path.join(trRoot, 'dsh-home')
  const trLeadDir = path.join(trHome, 'sessions', 'b1', 'session-tr-lead')
  fs.mkdirSync(trLeadDir, { recursive: true })
  const tNow = Date.now()
  fs.writeFileSync(path.join(trLeadDir, 'session.v4.jsonl'), [
    { type: 'session', id: 'session-tr-lead', formatVersion: 4, createdAt: tNow, cwd: path.dirname(path.dirname(trRun)), agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    { type: 'subagent/catalog', seq: 1, time: tNow + 10, data: { childId: 'session-tr-child-missing', mode: 'subagent', label: 'analyst' } },
  ].map(o => JSON.stringify(o)).join('\n') + '\n', 'utf8')
  const trChildDir = path.join(trHome, 'sessions', 'b1', 'session-tr-child-missing')
  fs.mkdirSync(trChildDir, { recursive: true })
  const trChildLog = path.join(trChildDir, 'session.v4.jsonl')
  fs.writeFileSync(trChildLog, JSON.stringify({ type: 'session', id: 'session-tr-child-missing', formatVersion: 4, createdAt: tNow, cwd: path.dirname(path.dirname(trRun)), agentPreset: 'analyst', origin: 'subagent', delegationDepth: 1 }) + '\n', 'utf8')
  mutateState(trRun, (s) => { s.session_id = 'session-tr-lead' })
  const prevTrHome = process.env.DSH_HOME
  const trLeadLog = path.join(trLeadDir, 'session.v4.jsonl')
  process.env.DSH_HOME = trHome
  fs.chmodSync(trChildLog, 0o000)
  try {
    assert.equal(checkTrace(trRun).ok, false)
    fs.chmodSync(trLeadLog, 0o000)
    assert.equal(checkTrace(trRun).ok, false)
  } finally {
    fs.chmodSync(trLeadLog, 0o600)
    fs.chmodSync(trChildLog, 0o600)
    if (prevTrHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevTrHome
  }

  // quick_review candidate_disposition naming a candidate throws
  const { runDir: ledDir } = makeCase('ledger', 'quick_review')
  assert.throws(() => appendDecision(ledDir, {
    type: 'candidate_disposition',
    option: 'A',
    owner: 'human',
    note: 'candidate=c1',
  }), /must not name a candidate|cannot|candidate/i)
  writeFile(ledDir, 'history/iter-0/decisions/DECISIONS.md', '# Decisions\n```unclosed\nDEC-004\n')
  assert.deepEqual(archivedDecisionLines(ledDir, 0, 'frame_run'), [])

  // renderCaseAnchor on unreadable dir returns empty string safely & non-what-if method with unreadable block file
  assert.equal(renderCaseAnchor(path.join(wrDir, 'missing-subdir')), '')
  const { runDir: anchorDir } = makeCase('anchor', 'decision_review')
  const anchorStatePath = path.join(anchorDir, 'state.json')
  const anchorState = JSON.parse(fs.readFileSync(anchorStatePath, 'utf8')) as Record<string, unknown>
  anchorState.simulation = { method: 'bogus', method_version: 1 }
  fs.writeFileSync(anchorStatePath, `${JSON.stringify(anchorState, null, 2)}\n`, 'utf8')
  const blockFile = writeFile(anchorDir, 'human/BLOCK.md', '# Block\n')
  fs.chmodSync(blockFile, 0o000)
  try {
    assert.match(renderCaseAnchor(anchorDir), /read CURRENT\.md/)
  } finally {
    fs.chmodSync(blockFile, 0o600)
  }
})

test('trajectory-diagnose covers find, grep -e/-f, redirects, and DSH_HOME attachments', () => {
  const { root, runDir } = makeCase('diag')
  const workspace = path.dirname(path.dirname(runDir))
  const dshHome = path.join(root, 'dsh-home')
  const sessDir = path.join(dshHome, 'sessions', 'bucket-1', 'session-diag')
  fs.mkdirSync(sessDir, { recursive: true })
  const t0 = Date.now() - 10_000
  const logLines = [
    { type: 'session', id: 'session-diag', formatVersion: 4, createdAt: t0, cwd: workspace, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    { type: 'working-directory/change', seq: 1, time: t0 + 100, data: { cwd: runDir } },
    { type: 'tool/call', seq: 2, time: t0 + 200, data: { callId: 'c1', name: 'bash', arguments: JSON.stringify({ command: 'find work -name "*.md"' }) } },
    { type: 'tool/call', seq: 3, time: t0 + 300, data: { callId: 'c2', name: 'bash', arguments: JSON.stringify({ command: 'grep -e foo -f work/pat.txt < work/in.txt > work/out.txt -- work/target.txt' }) } },
    { type: 'tool/call', seq: 4, time: t0 + 400, data: { callId: 'c3', name: 'bash', arguments: JSON.stringify({ command: 'cat ${DSH_HOME}/attachments/bp.pdf' }) } },
    { type: 'tool/call', seq: 5, time: t0 + 500, data: { callId: 'c4', name: 'bash', arguments: JSON.stringify({ command: 'cat runs/_run-settings.json' }) } },
    { type: 'tool/call', seq: 6, time: t0 + 600, data: { callId: 'c5', name: 'bash', arguments: JSON.stringify({ command: 'grep pat <work/in.txt' }) } },
    { type: 'tool/call', seq: 7, time: t0 + 620, data: { callId: 'c6', name: 'bash', arguments: JSON.stringify({ command: 'node --import x.mjs scripts/bsim/cli.mjs status' }) } },
    { type: 'tool/call', seq: 8, time: t0 + 630, data: { callId: 'c7', name: 'bash', arguments: JSON.stringify({ command: 'node -v' }) } },
    { type: 'tool/call', seq: 9, time: t0 + 640, data: { callId: 'c8', name: 'bash', arguments: JSON.stringify({ command: 'node work/script.js' }) } },
    { type: 'tool/call', seq: 10, time: t0 + 650, data: { callId: 'c9', name: 'bash', arguments: JSON.stringify({ command: 'grep plain_pattern work/file.txt' }) } },
    { type: 'tool/call', seq: 11, time: t0 + 660, data: { callId: 'c10', name: 'bash', arguments: JSON.stringify({ command: 'wc < work/in.txt' }) } },
    { type: 'tool/call', seq: 12, time: t0 + 670, data: { callId: 'c11', name: 'bash', arguments: JSON.stringify({ command: 'python3 <work/in.txt' }) } },
    { type: 'tool/call', seq: 13, time: t0 + 680, data: { callId: 'c12', name: 'bash', arguments: JSON.stringify({ CommandLine: 'cat work/in.txt' }) } },
    { type: 'tool/call', seq: 14, time: t0 + 685, data: { callId: 'c13', name: 'bash', arguments: '{invalid' } },
    { type: 'tool/call', seq: 15, time: t0 + 687, data: { callId: 'c14', name: 'bash', arguments: JSON.stringify({ command: 'echo hi < work/in.txt' }) } },
    { type: 'tool/result', seq: 16, time: t0 + 690, data: { callId: 'c12', content: { content: [{ text: 'ok' }] } } },
    { type: 'subagent/catalog', seq: 17, time: t0 + 695, data: { childId: 'session-diag-empty-child', mode: 'subagent', label: 'empty' } },
    { type: 'turn/end', seq: 18, time: t0 + 700, data: { turn: 1, reason: { kind: 'completed' } } },
  ].map(o => JSON.stringify(o)).join('\n')
  fs.writeFileSync(path.join(sessDir, 'session.v4.jsonl'), `${logLines}\n`, 'utf8')
  const emptyChildDir = path.join(dshHome, 'sessions', 'bucket-1', 'session-diag-empty-child')
  fs.mkdirSync(emptyChildDir, { recursive: true })
  writeFile(runDir, 'logs/checks.md', '# Checks\n```unclosed\n')
  mutateState(runDir, (s) => { s.session_id = 'session-diag' })
  const report = diagnoseRun(runDir, { home: dshHome })
  assert.ok(report)
  const md = formatDiagnosisReport({
    ...report,
    smells: Array.from({ length: 7 }, (_, i) => ({
      kind: 'repeat-error',
      sessionId: 'session-diag',
      role: 'lead',
      count: i + 1,
      detail: `err-${i}`,
    })),
  })
  assert.match(md, /\+2 more/)
  const reportNoHome = diagnoseRun(runDir, {})
  assert.ok(reportNoHome)
  // verifyHumanDecisionProof with per-iteration checkpoint, user-question-reply & seq/since_rerun invalidation
  assert.equal(extractValidAskAnswers('{bad', 'tool_result'), null)
  const askSess = path.join(dshHome, 'sessions', 'bucket-1', 'session-ask-proof')
  fs.mkdirSync(askSess, { recursive: true })
  const askLogFile = path.join(askSess, 'session.v4.jsonl')
  fs.writeFileSync(askLogFile, [
    { type: 'session', id: 'session-ask-proof', formatVersion: 4, createdAt: t0, cwd: workspace, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    { type: 'user/message', seq: 1, time: t0 + 100, data: { source: { kind: 'user-question-reply', outcome: 'answered', callId: 'q1' }, content: JSON.stringify({ answers: [{ selected: ['yes'] }] }) } },
    { type: 'user/message', seq: 2, time: t0 + 200, data: { content: 'follow up turn' } },
  ].map(o => JSON.stringify(o)).join('\n') + '\n', 'utf8')
  writeFile(runDir, 'logs/asks-invalidated.json', `${JSON.stringify({ invalidated_at: new Date(t0).toISOString(), session_id: 'session-ask-proof', max_seq: 5, iteration: 1, retired_call_ids: [] })}\n`)
  writeFile(runDir, 'logs/asks.jsonl', `${JSON.stringify({ schema: 1, session_id: 'session-ask-proof', call_id: 'q1', seq: null, answered_at: new Date(t0 + 500).toISOString(), answer_count: 1, question_count: 1 })}\n`)
  const prevAskHome = process.env.DSH_HOME
  process.env.DSH_HOME = dshHome
  try {
    const st = readState(runDir)
    const proofQ1 = verifyHumanDecisionProof(runDir, { ...st, session_id: 'session-ask-proof' }, { type: 'basis_authorize', callId: 'q1' })
    assert.equal(proofQ1.ok, true)
    fs.chmodSync(askLogFile, 0o000)
    const proofNull = verifyHumanDecisionProof(runDir, { ...st, session_id: 'session-ask-proof' }, { type: 'basis_authorize', callId: null })
    assert.equal(proofNull.ok, false)
  } finally {
    fs.chmodSync(askLogFile, 0o600)
    if (prevAskHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevAskHome
  }
})

test('setup-record, studio, ingest, and pack cover remaining validation and fallback branches', async () => {
  const { root, runDir } = makeCase('extra')
  const home = tempDir('bsim-setup-home-')
  fs.mkdirSync(home, { recursive: true })
  const bizsimDir = path.join(home, 'bizsim')
  fs.writeFileSync(bizsimDir, 'not-a-dir', 'utf8')
  assert.throws(() => withSetupLock(home, () => null), /not a directory/)
  fs.rmSync(bizsimDir, { force: true })
  fs.mkdirSync(bizsimDir, { recursive: true })
  const setupFile = path.join(bizsimDir, 'setup.json')
  fs.mkdirSync(setupFile, { recursive: true })
  assert.throws(() => { writeSetupFileAtomic(home, '{}') }, /not a regular file/)
  fs.rmSync(setupFile, { recursive: true, force: true })
  writeSetupFileAtomic(home, JSON.stringify({
    schema: 2,
    profiles: {
      bizsim: {
        home,
        profile: 'bizsim',
        installSpec: 'dsh-bizsim-pack',
        casesRoot: '',
        port: 3000,
        pack: { name: 'dsh-bizsim-pack', version: '1.0.0', digest: 'a'.repeat(64) },
      },
    },
  }))
  assert.throws(() => readSetup(home), /casesRoot/)

  // Unsupported format in ingestToInbox & assembled BP truncation (> 400_000 chars)
  const badExt = path.join(root, 'weird.xyz')
  fs.writeFileSync(badExt, 'hi', 'utf8')
  const project = path.dirname(path.dirname(runDir))
  assert.throws(() => ingestToInbox({ workspace: project, sourcePath: badExt, home }), /unsupported/)
  const bigDir = path.join(root, 'big-bp')
  fs.mkdirSync(bigDir, { recursive: true })
  const longName = `${'long-segment-'.repeat(18)}tail.md`
  const part1 = `# Part 1\n\n${'A'.repeat(398_550)}\n`
  fs.writeFileSync(path.join(bigDir, 'a-part1.md'), part1, 'utf8')
  fs.writeFileSync(path.join(bigDir, longName), `# Part 2\n\n${'B'.repeat(2_000)}\n`, 'utf8')
  const bigRes = ingestToInbox({ workspace: project, sourcePath: bigDir, home })
  assert.equal(bigRes.bpTruncated, true)

  // >600 empty directories hits ingest.ts:377 (maxEntriesVisited before 30 actionable files)
  const manyDir = path.join(root, 'many-files')
  fs.mkdirSync(manyDir, { recursive: true })
  for (let i = 0; i < 610; i += 1) {
    fs.mkdirSync(path.join(manyDir, `d-${i}`))
  }
  assert.throws(() => ingestToInbox({ workspace: project, sourcePath: manyDir, home }), /too many entries|limit/i)

  // Office notice warnings (pptx_embedded_images, pptx_hidden_slides, docx_embedded_images, xlsx_uncached_formulas)
  const noticesDir = path.join(root, 'office-notices')
  fs.mkdirSync(noticesDir, { recursive: true })
  fs.writeFileSync(path.join(noticesDir, 'slides.pptx'), buildStoredZip([
    { name: 'ppt/presentation.xml', content: '<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst></p:presentation>' },
    { name: 'ppt/_rels/presentation.xml.rels', content: '<Relationships><Relationship Id="rId1" Type="slide" Target="slides/slide1.xml"/><Relationship Id="rId2" Type="slide" Target="slides/slide2.xml"/></Relationships>' },
    { name: 'ppt/slides/slide1.xml', content: '<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Overview</a:t></a:r></a:p></p:txBody></p:sp><p:pic><p:blipFill><a:blip r:embed="rImg1"/></p:blipFill></p:pic></p:spTree></p:cSld></p:sld>' },
    { name: 'ppt/slides/slide2.xml', content: '<p:sld show="0"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Hidden</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>' },
  ]))
  fs.writeFileSync(path.join(noticesDir, 'doc.docx'), buildStoredZip([
    { name: 'word/document.xml', content: '<w:document><w:body><w:p><w:r><w:t>Unit Economics</w:t></w:r></w:p><w:p><w:drawing><a:blip r:embed="rImg1"/></w:drawing></w:p></w:body></w:document>' },
  ]))
  fs.writeFileSync(path.join(noticesDir, 'sheet.xlsx'), buildStoredZip([
    { name: 'xl/worksheets/sheet1.xml', content: '<worksheet><sheetData><row r="1"><c r="A1"><v>10</v></c><c r="B1"><f>A1+1</f></c></row></sheetData></worksheet>' },
  ]))
  // Broken-tree PDF with image-only page triggers pdf_image_pages (498) & pdf_page_order_approx (500)
  const pdfObjs = [
    { id: 1, body: '<< /Type /Page /Contents 3 0 R >>' },
    { id: 2, body: '<< /Type /Page /Resources << /XObject << /Im1 5 0 R >> >> /Contents 4 0 R >>' },
    { id: 3, body: '<< /Length 16 >>', stream: Buffer.from('BT (Alpha) Tj ET', 'latin1') },
    { id: 4, body: '<< /Length 12 >>', stream: Buffer.from('q /Im1 Do Q', 'latin1') },
    { id: 5, body: '<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /BitsPerComponent 8 /ColorSpace /DeviceGray /Length 1 >>', stream: Buffer.from([0]) },
  ]
  const pdfChunks: Buffer[] = [Buffer.from('%PDF-1.4\n', 'latin1')]
  for (const obj of pdfObjs) {
    if (obj.stream) {
      pdfChunks.push(Buffer.from(`${obj.id} 0 obj\n${obj.body.replace(/\/Length\s+\d+/, `/Length ${obj.stream.length}`)}\nstream\n`, 'latin1'))
      pdfChunks.push(obj.stream)
      pdfChunks.push(Buffer.from('\nendstream\nendobj\n', 'latin1'))
    } else {
      pdfChunks.push(Buffer.from(`${obj.id} 0 obj\n${obj.body}\nendobj\n`, 'latin1'))
    }
  }
  pdfChunks.push(Buffer.from('trailer\n<< /Size 6 >>\n%%EOF\n', 'latin1'))
  fs.writeFileSync(path.join(noticesDir, 'scan.pdf'), Buffer.concat(pdfChunks))
  const noticeRes = ingestToInbox({ workspace: project, sourcePath: noticesDir, home })
  assert.ok(noticeRes.warnings.length >= 3, `expected notice warnings, got: ${noticeRes.warnings.join(' | ')}`)

  // studio invalid manifest error callback (329) + unmatched source locator + subagent token match
  writeFile(runDir, 'input/materials/manifest.json', '{bad manifest')
  writeFile(runDir, 'basis/sources.json', JSON.stringify({
    sources: [{ source_id: 'S-01', locator: 'unmatched-doc.md' }],
  }))
  writeFile(runDir, 'panel/verdicts/fin.json', JSON.stringify({
    lens: 'finance',
    verdict: 'support',
    confidence: 4,
    top_strengths: ['s'],
    top_risks: ['r'],
    basis_refs: ['B-01'],
    must_answer: [],
    kill_criteria: [],
  }))
  const studio = buildStudioDetail(runDir, readState(runDir), {
    preloadedSubagents: [{ sessionId: 'session-fin', mode: 'one-shot', role: 'reviewer-finance-seat' }],
  })
  assert.ok(studio)
  assert.ok(studio.errors.length >= 1)
  // Valid manifest with unmatched source locator hits studio.ts:347
  writeFile(runDir, 'input/materials/manifest.json', JSON.stringify({
    schema: 1,
    files: [{ relPath: 'bp.pdf', status: 'ok', extractedRel: 'extracted/bp.md', notices: [] }],
  }))
  assert.ok(buildStudioDetail(runDir, readState(runDir)))

  writeFile(runDir, 'candidates/c1/pev/c/iter-1/VALIDATE.md', '# Validate\n```unclosed\n')
  writeFile(runDir, 'assessment/DECISION.json', JSON.stringify({
    schema: 1,
    question: 'q',
    options: [],
    recommendation: { option: 'A', rationale: 'r' },
    crux: [],
    gaps: [],
    against: { strongest: 's', dissent: [] },
    change: [],
    provenance: { source_iteration: 0, source_basis_digest: null },
  }))
  const pack = renderDecisionPack(runDir)
  assert.ok(pack)

  // routes: unreadable projection, specimen process/studio errors, symlink run, & final clean export fallback
  const badSpecimens = tempDir('bsim-bad-spec-')
  const badSpecDir = path.join(badSpecimens, 'bad-one')
  initRun({ runDir: badSpecDir, bpPath: BP, runType: 'decision_review', question: 'bad?' })
  writeFile(badSpecDir, 'basis/basis.json', '{bad json')
  writeFile(badSpecDir, 'panel/verdicts/bad.json', '{bad json')
  writeFile(badSpecDir, 'logs/checks.md', '# Checks\n```unclosed\n')
  const handlers = new Map<
    string,
    (req: unknown, res: { writeHead: (s: number) => void; end: (b?: string) => void }) => Promise<void> | void
  >()
  registerCockpitRoutes({
    get: (name: string) => (name === 'sessionQuery' ? { traceSession: async () => ({ descendants: [] }) } : undefined),
    webServer: {
      register: (def) => {
        const fn = def.handler as (req: unknown, res: { writeHead: (s: number) => void; end: (b?: string) => void }) => Promise<void> | void
        handlers.set(def.path, fn)
        return () => {}
      },
    },
  }, { specimensRoot: badSpecimens })
  const callRoute = async (routePath: string, url: string) => {
    const h = handlers.get(routePath)
    if (!h) return
    const out = { status: 0, body: '' }
    await h(Object.assign(Readable.from([]), {
      method: 'GET',
      url,
      headers: { host: '127.0.0.1:3000' },
      socket: { remoteAddress: '127.0.0.1' },
    }), {
      writeHead: (s) => { out.status = s },
      end: (b = '') => { out.body = b },
    })
    return out
  }
  const procOk = await callRoute('/bizsim/projection', `/bizsim/projection?run=${encodeURIComponent(runDir)}&detail=process`)
  assert.equal(procOk?.status, 200)
  const longPathRes = await callRoute('/bizsim/projection', `/bizsim/projection?run=${encodeURIComponent(path.join(root, 'a'.repeat(300), 'case-x'))}`)
  assert.equal(longPathRes?.status, 404)
  const eaccesParent = path.join(root, 'no-access-dir')
  const eaccesRun = path.join(eaccesParent, 'case-x')
  fs.mkdirSync(eaccesRun, { recursive: true })
  fs.chmodSync(eaccesParent, 0o000)
  try {
    const eaccesRes = await callRoute('/bizsim/projection', `/bizsim/projection?run=${encodeURIComponent(eaccesRun)}`)
    assert.equal(eaccesRes?.status, 404)
  } finally {
    fs.chmodSync(eaccesParent, 0o700)
  }
  const procSpec = await callRoute('/bizsim/projection', '/bizsim/projection?specimen=bad-one&detail=process')
  assert.equal(procSpec?.status, 400)
  assert.match(procSpec?.body ?? '', /validation|invalid-specimen/)
  const studioSpec = await callRoute('/bizsim/projection', '/bizsim/projection?specimen=bad-one&detail=studio')
  assert.equal(studioSpec?.status, 400)
  const nulRes = await callRoute('/bizsim/projection', '/bizsim/projection?run=bad%00run')
  assert.equal(nulRes?.status, 400)
  assert.match(nulRes?.body ?? '', /invalid-run/)
  writeFile(runDir, 'deliverables/FINAL.md', '# Final\n')
  const decForClean = path.join(runDir, 'assessment/DECISION.json')
  fs.chmodSync(decForClean, 0o000)
  try {
    const cleanRes = await callRoute('/bizsim/final', `/bizsim/final?run=${encodeURIComponent(runDir)}&format=clean`)
    assert.equal(cleanRes?.status, 200)
    assert.match(cleanRes?.body ?? '', /# Final/)
  } finally {
    fs.chmodSync(decForClean, 0o600)
  }
})
