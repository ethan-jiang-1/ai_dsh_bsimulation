import { test } from 'vitest'
import { onTestFinished } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as zlib from 'node:zlib'
import {
  diagnoseExportZip,
  diagnoseRun,
  formatDiagnosisReport,
} from '../../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts'
import { buildProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.ts'
import { buildStudioDetail } from '../../../packages/bizsim-pack/src/cockpit/studio.ts'
import { runCli } from '../../../probes/analyze/trajectory.ts'
import { newState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { packRoot } from '../../../packages/bizsim-pack/src/lib/paths.ts'
import { ROOT } from '../../helpers/paths.ts'

function makeTempDir(prefix = 'bizsim-traj-diag-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function crc32(buf: Buffer) {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i]!
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

/** Build a real standard DEFLATE ZIP archive (same layout as DSH `/export`). */
function buildZip(entries: { name: string; content: string }[]) {
  const localChunks = []
  const centralChunks = []
  let offset = 0
  for (const { name, content } of entries) {
    const nameBuf = Buffer.from(name, 'utf8')
    const rawBuf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8')
    const compressed = zlib.deflateRawSync(rawBuf)
    const crc = crc32(rawBuf)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(8, 8) // DEFLATE
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(rawBuf.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    local.writeUInt16LE(0, 28)
    localChunks.push(local, nameBuf, compressed)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8)
    central.writeUInt16LE(8, 10)
    central.writeUInt16LE(0, 12)
    central.writeUInt16LE(0, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(compressed.length, 20)
    central.writeUInt32LE(rawBuf.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centralChunks.push(central, nameBuf)

    offset += local.length + nameBuf.length + compressed.length
  }
  const centralSize = centralChunks.reduce((sum, buf) => sum + buf.length, 0)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralSize, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)
  return Buffer.concat([...localChunks, ...centralChunks, eocd])
}

interface LeadEventInput {
  leadId: string
  workspace: string
  runDir: string
  analystId: string
  validatorId: string
  baseTime: number
}

function makeLeadEvents({ leadId, workspace, runDir, analystId, validatorId, baseTime }: LeadEventInput) {
  const t = (sec: number) => baseTime + sec * 1000
  return [
    { type: 'session', id: leadId, formatVersion: 4, createdAt: t(0), cwd: workspace, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    { type: 'working-directory/change', seq: 1, time: t(1), data: { cwd: runDir } },
    { type: 'turn/start', seq: 2, time: t(2), data: { turn: 1 } },
    { type: 'step/start', seq: 3, time: t(2), data: { turn: 1, step: 1 } },
    { type: 'request/header', seq: 4, time: t(2), data: { header: { tools: [{ name: 'bash' }, { name: 'write' }, { name: 'read' }, { name: 'analyst' }, { name: 'validator' }] } } },
    { type: 'assistant/message', seq: 5, time: t(6), data: { turn: 1, step: 1, message: { role: 'assistant', content: [{ type: 'text', text: 'Delegating.' }] }, usage: { inputTokens: 1200, outputTokens: 300, cacheReadTokens: 800 } } },
    { type: 'tool/call', seq: 6, time: t(7), data: { turn: 1, step: 1, callId: 'c1', name: 'analyst', arguments: JSON.stringify({ prompt: 'Run finance check and call send_message when done.' }) } },
    { type: 'subagent/catalog', seq: 7, time: t(7), version: 3, data: { childId: analystId, name: 'analyst-1', mode: 'continuable', label: 'Finance lens' } },
    { type: 'tool/result', seq: 8, time: t(20), data: { turn: 1, step: 1, message: { source: { callId: 'c1' }, isError: false, content: [{ type: 'text', text: 'done' }] } } },
    { type: 'tool/call', seq: 9, time: t(21), data: { turn: 1, step: 1, callId: 'c2', name: 'bash', arguments: JSON.stringify({ command: 'sleep 10' }) } },
    { type: 'tool/result', seq: 10, time: t(31), data: { turn: 1, step: 1, message: { source: { callId: 'c2' }, isError: false, content: [{ type: 'text', text: '' }] } } },
    { type: 'tool/call', seq: 11, time: t(32), data: { turn: 1, step: 1, callId: 'c3', name: 'bash', arguments: JSON.stringify({ command: 'sleep 15' }) } },
    { type: 'tool/result', seq: 12, time: t(47), data: { turn: 1, step: 1, message: { source: { callId: 'c3' }, isError: false, content: [{ type: 'text', text: '' }] } } },
    { type: 'tool/call', seq: 13, time: t(48), data: { turn: 1, step: 1, callId: 'c4', name: 'read', arguments: JSON.stringify({ path: '/repo/node_modules/dsh-bizsim-pack/src/lib/gates/panel.mjs' }) } },
    { type: 'tool/result', seq: 14, time: t(49), data: { turn: 1, step: 1, message: { source: { callId: 'c4' }, isError: false, content: [{ type: 'text', text: 'code' }] } } },
    { type: 'tool/call', seq: 15, time: t(50), data: { turn: 1, step: 1, callId: 'c5', name: 'write', arguments: JSON.stringify({ path: `${runDir}/pev/a/iter-1/VALIDATE.md`, content: 'edited by lead' }) } },
    { type: 'tool/result', seq: 16, time: t(51), data: { turn: 1, step: 1, message: { source: { callId: 'c5' }, isError: true, content: [{ type: 'text', text: 'FS_NOT_OBSERVED: read before write' }] } } },
    { type: 'tool/call', seq: 17, time: t(52), data: { turn: 1, step: 1, callId: 'c6', name: 'write', arguments: JSON.stringify({ path: `${runDir}/pev/a/iter-1/VALIDATE.md`, content: 'rewritten' }) } },
    { type: 'tool/result', seq: 18, time: t(53), data: { turn: 1, step: 1, message: { source: { callId: 'c6' }, isError: false, content: [{ type: 'text', text: 'ok' }] } } },
    { type: 'tool/call', seq: 19, time: t(54), data: { turn: 1, step: 1, callId: 'c7', name: 'bash', arguments: JSON.stringify({ command: 'echo ok > /tmp/leak.txt' }) } },
    { type: 'tool/result', seq: 20, time: t(55), data: { turn: 1, step: 1, message: { source: { callId: 'c7' }, isError: false, content: [{ type: 'text', text: '' }] } } },
    { type: 'subagent/catalog', seq: 21, time: t(56), data: { childId: validatorId, label: 'PEV validator' } },
    { type: 'step/end', seq: 22, time: t(59), data: { turn: 1, step: 1 } },
    { type: 'turn/end', seq: 23, time: t(60), data: { turn: 1, reason: { kind: 'completed' } } },
  ]
}

interface ChildEventInput {
  id: string
  parentId: string
  workspace: string
  preset: string
  label: string
  tools: string[]
  baseTime: number
}

function makeChildEvents({ id, parentId, workspace, preset, label, tools, baseTime }: ChildEventInput) {
  const t = (sec: number) => baseTime + sec * 1000
  return [
    { type: 'session', id, formatVersion: 4, createdAt: t(8), cwd: workspace, agentPreset: preset, parentSession: parentId, origin: 'subagent', delegationDepth: 1 },
    { type: 'subagent/descriptor', seq: 1, time: t(8), data: { label, mode: 'one-shot' } },
    { type: 'step/start', seq: 2, time: t(9), data: { turn: 1, step: 1 } },
    { type: 'request/header', seq: 3, time: t(9), data: { header: { tools: tools.map(name => ({ name })) } } },
    { type: 'assistant/message', seq: 4, time: t(14), data: { turn: 1, step: 1, message: { role: 'assistant', content: [{ type: 'text', text: 'Finished.' }] }, usage: { inputTokens: 600, outputTokens: 200, cacheReadTokens: 400 } } },
    { type: 'step/end', seq: 5, time: t(15), data: { turn: 1, step: 1 } },
    { type: 'turn/end', seq: 6, time: t(15), data: { turn: 1, reason: { kind: 'completed' } } },
  ]
}

function writeJsonl(filePath: string, events: unknown[]) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, `${events.map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
}

test('diagnoseRun isolates its workspace bucket, computes per-role ledger, detects smells/projection drift, and correlates host logs', () => {
  const home = makeTempDir('bizsim-diag-home-')
  const workspace = makeTempDir('bizsim-diag-ws-')
  const unrelatedBucket = path.join(home, 'sessions', '--unrelated-workspace--')
  onTestFinished(() => {
    try { fs.chmodSync(unrelatedBucket, 0o700) } catch {}
    fs.rmSync(home, { recursive: true, force: true })
    fs.rmSync(workspace, { recursive: true, force: true })
  })

  const runDir = path.join(workspace, 'runs', 'case-demo')
  const leadId = 'session-lead-001'
  const analystId = '11111111-1111-4111-8111-111111111111'
  const validatorId = '22222222-2222-4222-8222-222222222222'
  const baseTime = Date.parse('2026-11-28T10:00:00.000Z')

  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
    ...newState({ runId: 'case-demo', runType: 'stress_test', bpSha256: 'a'.repeat(64) }),
    phase: 'closed',
    status: 'accepted_working_view',
    revision: 3,
    session_id: leadId,
  }))
  // Stale frozen session-summary.json (mimics BUG-317: turns=0, turnEnded=false, missing children)
  fs.writeFileSync(path.join(runDir, 'logs', 'session-summary.json'), JSON.stringify({
    schema: 1,
    frozen_at: '2026-11-28T10:00:30.000Z',
    source: { session_id: leadId, log: 'session.v4.jsonl', preset: 'lead' },
    summary: {
      eventCount: 5,
      skippedLines: 0,
      counts: { turns: 0, steps: 0, toolErrors: 0, retries: 0, aborted: 0, permissions: 0, teamMembers: 0 },
      turnEnded: false,
    },
    childSessions: [],
  }))
  // logs/checks.md with 3 consecutive FAIL rows on check:pev (gate thrashing)
  fs.writeFileSync(path.join(runDir, 'logs', 'checks.md'), [
    '# Checks',
    '',
    '| Time | Gate | Result | Detail |',
    '|---|---|---|---|',
    '| 2026-11-28T10:00:20Z | check:pev | FAIL | backtick heading |',
    '| 2026-11-28T10:00:25Z | check:pev | FAIL | missing hook |',
    '| 2026-11-28T10:00:30Z | check:pev | FAIL | bad verdict |',
    '| 2026-11-28T10:00:35Z | check:pev | PASS | ok |',
    '',
  ].join('\n'))

  // Target workspace bucket
  const bucket = path.join(home, 'sessions', '--demo-workspace--')
  writeJsonl(
    path.join(bucket, leadId, 'session.v4.jsonl'),
    makeLeadEvents({ leadId, workspace, runDir, analystId, validatorId, baseTime }),
  )
  writeJsonl(
    path.join(bucket, analystId, 'session.v4.jsonl'),
    makeChildEvents({ id: analystId, parentId: leadId, workspace, preset: 'analyst', label: 'Finance lens', tools: ['read', 'write'], baseTime }),
  )
  writeJsonl(
    path.join(bucket, validatorId, 'session.v4.jsonl'),
    makeChildEvents({ id: validatorId, parentId: leadId, workspace, preset: 'validator', label: 'PEV validator', tools: ['read'], baseTime }),
  )

  // Unrelated bucket that MUST NOT be scanned (even chmod 0o000 unreadable!)
  const decoyId = '99999999-9999-4999-8999-999999999999'
  writeJsonl(
    path.join(unrelatedBucket, decoyId, 'session.v4.jsonl'),
    makeChildEvents({ id: decoyId, parentId: leadId, workspace: '/other/ws', preset: 'critic', label: 'Decoy', tools: ['read'], baseTime }),
  )
  if (process.platform !== 'win32') {
    fs.chmodSync(unrelatedBucket, 0o000)
  }

  // Basis with empty value/label columns to trigger studio-empty-basis-labels consistency check
  fs.writeFileSync(path.join(runDir, 'basis', 'basis.json'), JSON.stringify({
    schema: 1,
    items: [{ basis_id: 'B-1', role: 'bp_claim', materiality: 'decision_critical', status: 'usable' }],
  }))
  fs.writeFileSync(path.join(runDir, 'basis', 'BASIS.md'), [
    '# Simulation Basis',
    '',
    '| id | role | value | unit | scope | materiality | status | source_ref | route |',
    '|---|---|---|---|---|---|---|---|---|',
    '| B-1 | bp_claim | | | 2026 | decision_critical | usable | SRC-1 | - |',
    '',
  ].join('\n'))

  // Host structured log: one in-window record, one out-of-window record
  fs.mkdirSync(path.join(home, 'logs'), { recursive: true })
  fs.writeFileSync(path.join(home, 'logs', 'bizsim-host.jsonl'), [
    JSON.stringify({ ts: '2026-11-28T08:00:00.000Z', level: 'warn', name: 'bizsim:egress', data: { kind: 'egress.deny', sessionId: leadId } }),
    JSON.stringify({ ts: '2026-11-28T10:00:25.000Z', level: 'warn', name: 'bizsim:egress', data: { kind: 'egress.deny', sessionId: leadId, tool: 'web_fetch' } }),
  ].join('\n') + '\n')

  const report = diagnoseRun(runDir, {
    home,
    buildProcess: buildProcessDetail,
    buildStudio: buildStudioDetail,
  })
  assert.equal(report.source.kind, 'run')
  assert.equal(report.scannedBuckets, 1, 'must scan only the Lead workspace bucket')
  assert.equal(report.sessions.length, 3, 'Lead + 2 children from own bucket; unrelated decoy excluded')
  assert.ok(report.sessions.every(s => s.sessionId !== decoyId))

  // Totals
  assert.equal(report.totals.turns, 3)
  assert.equal(report.totals.steps, 3)
  assert.equal(report.totals.toolErrors, 1)
  assert.equal(report.totals.usage.inputTokens, 2400)
  assert.equal(report.totals.usage.outputTokens, 700)
  assert.equal(report.totals.usage.cacheReadTokens, 1600)

  // Smells
  const smellKinds = new Set(report.smells.map(item => item.kind))
  assert.ok(smellKinds.has('protected-artifact-write'))
  assert.ok(smellKinds.has('bash-sleep-polling'))
  assert.ok(smellKinds.has('source-tree-fishing'))
  assert.ok(smellKinds.has('tmp-out-of-workspace'))
  assert.ok(smellKinds.has('tool-contract-mismatch'))
  assert.ok(smellKinds.has('fs-not-observed-rewrite'))
  assert.ok(smellKinds.has('gate-thrashing'))

  const sleepSmell = report.smells.find(item => item.kind === 'bash-sleep-polling')
  assert.equal(sleepSmell!.count, 2)
  assert.equal(sleepSmell!.totalSeconds, 25)

  // Projection / frozen-summary consistency (real buildProcessDetail + buildStudioDetail succeed alongside chmod 0o000 unrelated bucket)
  const driftKinds = new Set(report.consistency.map(item => item.kind))
  assert.ok(driftKinds.has('frozen-summary-stale'), 'stale session-summary.json turns=0 must be flagged')
  assert.ok(driftKinds.has('frozen-summary-missing-children'), 'empty frozen childSessions must be flagged')
  assert.ok(!driftKinds.has('process-missing-subagents'), 'listChildSubagents must find children in Lead bucket without crashing on chmod 0o000 unrelated bucket')

  // Verify Cockpit projection drift detectors fire on regressed process/studio snapshots
  const driftedReport = diagnoseRun(runDir, {
    home,
    buildProcess: () => ({ subagents: [], phases: [{ id: 'closed', stage: 'blocked' }] }),
    buildStudio: () => ({ basis: { items: [{ id: 'B-1', label: '' }] } }),
  })
  const regressedKinds = new Set(driftedReport.consistency.map(item => item.kind))
  assert.ok(regressedKinds.has('process-missing-subagents'), 'empty process subagents drift must be flagged')
  assert.ok(regressedKinds.has('process-closed-blocked'), 'closed-marked-blocked drift must be flagged')
  assert.ok(regressedKinds.has('studio-empty-basis-labels'), 'empty studio basis labels drift must be flagged')

  // Time-window host log correlation
  assert.equal(report.hostEvents.length, 1)
  assert.equal(report.hostEvents[0]!.name, 'bizsim:egress')

  // Graceful degradation when logs/checks.md and bizsim-host.jsonl are absent
  fs.rmSync(path.join(runDir, 'logs', 'checks.md'))
  fs.rmSync(path.join(home, 'logs', 'bizsim-host.jsonl'))
  const degraded = diagnoseRun(runDir, { home })
  assert.equal(degraded.checksCount, 0)
  assert.deepEqual(degraded.hostEvents, [])

  // Human formatter
  const text = formatDiagnosisReport(report)
  assert.match(text, /case-demo/)
  assert.match(text, /protected-artifact-write/)
  assert.match(text, /bash-sleep-polling/)
})

test('diagnoseExportZip rejects corrupt, truncated, or non-ZIP inputs cleanly', () => {
  const tmp = makeTempDir('bizsim-diag-badzip-')
  onTestFinished(() =>{  fs.rmSync(tmp, { recursive: true, force: true }) })

  const notZip = path.join(tmp, 'not.zip')
  fs.writeFileSync(notZip, 'plain text')
  assert.throws(() => diagnoseExportZip(notZip), /not a valid ZIP archive/)

  // Truncated ZIP payload must fail instead of silently slicing
  const validBuf = buildZip([{ name: 'session.v4.jsonl', content: '{"type":"session"}\n' }])
  const tampered = Buffer.from(validBuf)
  const eocdPos = tampered.length - 22
  tampered.writeUInt16LE(0xffff, eocdPos + 10) // ZIP64 sentinel
  const zip64Path = path.join(tmp, 'zip64.zip')
  fs.writeFileSync(zip64Path, tampered)
  assert.throws(() => diagnoseExportZip(zip64Path), /ZIP64 archive unsupported/)
})

test('diagnoseExportZip parses DSH /export DEFLATE ZIP without DSH_HOME and degrades hostEvents cleanly', () => {
  const tmp = makeTempDir('bizsim-diag-zip-')
  onTestFinished(() =>{  fs.rmSync(tmp, { recursive: true, force: true }) })

  const leadId = 'session-zip-001'
  const analystId = '33333333-3333-4333-8333-333333333333'
  const validatorId = '44444444-4444-4444-8444-444444444444'
  const workspace = '/proj/ws'
  const runDir = '/proj/ws/runs/case-zip'
  const baseTime = Date.parse('2026-11-28T11:00:00.000Z')

  const leadLines = makeLeadEvents({ leadId, workspace, runDir, analystId, validatorId, baseTime }).map(e => JSON.stringify(e)).join('\n') + '\n'
  const analystLines = makeChildEvents({ id: analystId, parentId: leadId, workspace, preset: 'analyst', label: 'Market lens', tools: ['read'], baseTime }).map(e => JSON.stringify(e)).join('\n') + '\n'
  const validatorLines = makeChildEvents({ id: validatorId, parentId: leadId, workspace, preset: 'validator', label: 'Validator', tools: ['read'], baseTime }).map(e => JSON.stringify(e)).join('\n') + '\n'

  const zipPath = path.join(tmp, `dsh-session-${leadId}.zip`)
  fs.writeFileSync(zipPath, buildZip([
    { name: 'session.v4.jsonl', content: leadLines },
    { name: `subagents/${analystId}/session.v4.jsonl`, content: analystLines },
    { name: `subagents/${validatorId}/session.v4.jsonl`, content: validatorLines },
  ]))

  const report = diagnoseExportZip(zipPath)
  assert.equal(report.source.kind, 'zip')
  assert.equal(report.sessions.length, 3)
  assert.equal(report.totals.turns, 3)
  assert.deepEqual(report.hostEvents, [])
  const smellKinds = new Set(report.smells.map(item => item.kind))
  assert.ok(smellKinds.has('tool-contract-mismatch'))
  assert.ok(smellKinds.has('bash-sleep-polling'))
})

test('probe:trajectory CLI rejects unknown options and missing values loudly and supports --help', () => {
  const capture = (argv: string[]) => {
    let stdout = ''
    let stderr = ''
    const status = runCli(argv, {
      stdout: { write: (chunk) => { stdout += chunk } },
      stderr: { write: (chunk) => { stderr += chunk } },
    })
    return { status, stdout, stderr }
  }

  const unknown = capture(['--zip', 'demo.zip', '--dsh-home', 'some-home'])
  assert.equal(unknown.status, 2)
  assert.match(unknown.stderr, /unknown argument: --dsh-home/)

  const missingVal = capture(['--zip', 'demo.zip', '--home'])
  assert.equal(missingVal.status, 2)
  assert.match(missingVal.stderr, /missing value for --home/)

  const help = capture(['--help'])
  assert.equal(help.status, 0)
  assert.match(help.stdout, /--home <dshHome>/)
})

test('a recorded Lead turn that searches the host home tree is flagged and an attachment and workspace only turn is clean', () => {
  const home = makeTempDir('bizsim-diag-home-')
  const hostRoot = makeTempDir('bizsim-diag-host-')
  const hostHome = path.join(hostRoot, 'home')
  const workspace = path.join(hostHome, 'Documents', 'deepseek-harness', 'bsim-ws')
  const runDir = path.join(workspace, 'runs', 'case-demo')
  const leadId = 'session-lead-home-001'
  const baseTime = Date.parse('2026-11-28T11:00:00.000Z')
  const t = (sec: number) => baseTime + sec * 1000

  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
    ...newState({ runId: 'case-demo', runType: 'quick_review', bpSha256: 'a'.repeat(64) }),
    phase: 'basis',
    session_id: leadId,
  }))

  // The 2026-11-30 incident shapes: a find over a host-home tree, a
  // `cd <home> && find .`, and a grep whose roots mix a bad tree with the
  // allowed attachment store — all must be flagged (BUG-326).
  const events = [
    { type: 'session', id: leadId, formatVersion: 4, createdAt: t(0), cwd: workspace, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    { type: 'turn/start', seq: 1, time: t(1), data: { turn: 1 } },
    { type: 'step/start', seq: 2, time: t(1), data: { turn: 1, step: 1 } },
    { type: 'tool/call', seq: 3, time: t(2), data: { turn: 1, step: 1, callId: 'h1', name: 'bash', arguments: JSON.stringify({ command: `find ${hostHome}/Documents -name "*海泰*"` }) } },
    { type: 'tool/result', seq: 4, time: t(3), data: { turn: 1, step: 1, message: { source: { callId: 'h1' }, isError: false, content: [] } } },
    { type: 'tool/call', seq: 5, time: t(4), data: { turn: 1, step: 1, callId: 'h2', name: 'bash', arguments: JSON.stringify({ command: `cd ${hostHome} && find . -maxdepth 6 -name "*降本*"` }) } },
    { type: 'tool/result', seq: 6, time: t(5), data: { turn: 1, step: 1, message: { source: { callId: 'h2' }, isError: false, content: [] } } },
    { type: 'tool/call', seq: 7, time: t(6), data: { turn: 1, step: 1, callId: 'h3', name: 'bash', arguments: JSON.stringify({ command: `grep -rl "海泰" ${hostHome}/Documents ${hostHome}/attachments` }) } },
    { type: 'tool/result', seq: 8, time: t(7), data: { turn: 1, step: 1, message: { source: { callId: 'h3' }, isError: false, content: [] } } },
    // Clean shapes: a search inside the session's own workspace (under the
    // host home but an allowed root via the recorded cwd), and an ls of the
    // pack's own shipped directory (product data, not a source tree).
    { type: 'tool/call', seq: 9, time: t(8), data: { turn: 1, step: 1, callId: 'h4', name: 'bash', arguments: JSON.stringify({ command: `find ${workspace}/runs -name "*.md"` }) } },
    { type: 'tool/result', seq: 10, time: t(9), data: { turn: 1, step: 1, message: { source: { callId: 'h4' }, isError: false, content: [] } } },
    { type: 'tool/call', seq: 11, time: t(10), data: { turn: 1, step: 1, callId: 'h5', name: 'bash', arguments: JSON.stringify({ command: `P="${hostHome}/profiles/bizsim/node_modules/dsh-bizsim-pack"; ls "$P"` }) } },
    { type: 'tool/result', seq: 12, time: t(11), data: { turn: 1, step: 1, message: { source: { callId: 'h5' }, isError: false, content: [] } } },
    { type: 'step/end', seq: 13, time: t(12), data: { turn: 1, step: 1 } },
    { type: 'turn/end', seq: 14, time: t(13), data: { turn: 1, reason: { kind: 'completed' } } },
  ]
  writeJsonl(path.join(home, 'sessions', '--diag-ws--', leadId, 'session.v4.jsonl'), events)

  const report = diagnoseRun(runDir, {
    home,
    homeRoot: hostHome,
    allowedRoots: [path.join(hostHome, 'attachments')],
  })

  const homeFishing = report.smells.filter(item => item.kind === 'host-home-fishing')
  assert.equal(homeFishing.length, 3, `expected three host-home-fishing smells, got: ${JSON.stringify(report.smells.map(s => s.kind))}`)
  assert.ok(homeFishing.every(item => item.sessionId === leadId))
  const sourceFishing = report.smells.filter(item => item.kind === 'source-tree-fishing')
  assert.equal(sourceFishing.length, 0, `the pack's own shipped directory must not be source-tree-fishing, got: ${JSON.stringify(sourceFishing)}`)
  assert.ok(!report.smells.some(item => item.kind === 'host-home-fishing' && /find .*runs -name/.test(item.detail ?? '')), 'a search inside the session workspace must stay clean of host-home fishing')
})

test('cold descriptorless v4 cataloged subagent sessions attribute cleanly with label null', () => {
  const home = makeTempDir('bizsim-cold-sub-home-')
  const workspace = makeTempDir('bizsim-cold-sub-ws-')
  const runV4 = path.join(workspace, 'runs', 'case-cold-v4')
  const leadV4Id = 'session-lead-cold-001'
  const childV4Id = 'session-child-cold-001'
  const t = (sec: number) => Date.parse('2026-12-07T08:00:00.000Z') + sec * 1000

  try {
    // DSH v4 cataloged child with omitted label & zero subagent/descriptor events
    fs.mkdirSync(path.join(runV4, 'logs'), { recursive: true })
    fs.writeFileSync(path.join(runV4, 'state.json'), JSON.stringify({
      ...newState({ runId: 'case-cold-v4', runType: 'quick_review', bpSha256: 'b'.repeat(64) }),
      phase: 'basis',
      session_id: leadV4Id,
    }))
    writeJsonl(path.join(home, 'sessions', '--cold-v4--', leadV4Id, 'session.v4.jsonl'), [
      { type: 'session', id: leadV4Id, formatVersion: 4, createdAt: t(0), cwd: workspace, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
      { type: 'turn/start', seq: 1, time: t(1), data: { turn: 1 } },
      { type: 'subagent/catalog', seq: 2, time: t(2), version: 3, data: { childId: childV4Id, mode: 'continuable' } },
      { type: 'turn/end', seq: 3, time: t(4), data: { turn: 1, reason: { kind: 'completed' } } },
    ])
    writeJsonl(path.join(home, 'sessions', '--cold-v4--', childV4Id, 'session.v4.jsonl'), [
      { type: 'session', id: childV4Id, parentSession: leadV4Id, formatVersion: 4, createdAt: t(2), cwd: workspace, agentPreset: 'analyst', origin: 'subagent', delegationDepth: 1 },
      { type: 'turn/start', seq: 1, time: t(2), data: { turn: 1 } },
      { type: 'tool/call', seq: 2, time: t(3), data: { turn: 1, step: 1, callId: 'read-1', name: 'read', arguments: JSON.stringify({ file_path: path.join(runV4, 'basis/BASIS.md') }) } },
      { type: 'tool/result', seq: 3, time: t(4), data: { turn: 1, step: 1, message: { source: { callId: 'read-1' }, isError: false, content: [{ type: 'text', text: 'ok' }] } } },
      { type: 'turn/end', seq: 4, time: t(5), data: { turn: 1, reason: { kind: 'completed' } } },
    ])

    const repV4 = diagnoseRun(runV4, { home })
    assert.equal(repV4.sessions.length, 2)
    const childV4 = repV4.sessions.find(s => s.sessionId === childV4Id)
    assert.ok(childV4, 'v4 descriptorless child must be attributed')
    assert.equal(childV4.role, 'analyst')
    assert.equal(childV4.label, null)
    assert.equal(childV4.toolCalls, 1)
  } finally {
    fs.rmSync(home, { recursive: true, force: true })
    fs.rmSync(workspace, { recursive: true, force: true })
  }
})

test('diagnoseRun extracts DSH v4 error.code & error.info.code, triggers FS_NOT_OBSERVED via code, and emits policy-deny smells', () => {
  const t = (sec: number) => Date.parse('2026-12-07T09:00:00.000Z') + sec * 1000
  const sessionEvents = [
    { type: 'session', id: 'session-err-code', formatVersion: 4, createdAt: t(0), cwd: '/tmp/ws', agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    { type: 'turn/start', seq: 1, time: t(1), data: { turn: 1 } },
    { type: 'tool/call', seq: 2, time: t(2), data: { turn: 1, step: 1, callId: 'c1', name: 'edit', arguments: JSON.stringify({ path: 'work/notes.md' }) } },
    {
      type: 'tool/result',
      seq: 3,
      time: t(3),
      data: {
        turn: 1,
        step: 1,
        error: { name: 'FsNotObservedError', code: 'FS_NOT_OBSERVED' },
        message: { source: { callId: 'c1' }, isError: true, content: [{ type: 'text', text: 'file changed before read' }] },
      },
    },
    { type: 'tool/call', seq: 4, time: t(4), data: { turn: 1, step: 2, callId: 'c2', name: 'write', arguments: JSON.stringify({ path: 'work/notes.md' }) } },
    { type: 'tool/result', seq: 5, time: t(5), data: { turn: 1, step: 2, message: { source: { callId: 'c2' }, isError: false, content: [{ type: 'text', text: 'ok' }] } } },
    { type: 'tool/call', seq: 6, time: t(6), data: { turn: 1, step: 3, callId: 'c3', name: 'web_fetch', arguments: JSON.stringify({ url: 'https://example.test/c' }) } },
    {
      type: 'tool/result',
      seq: 7,
      time: t(7),
      data: {
        turn: 1,
        step: 3,
        error: { info: { name: 'BizSimPolicyError', code: 'BIZSIM_WEB_URL_NOT_APPROVED' } },
        message: { source: { callId: 'c3' }, isError: true, content: [{ type: 'text', text: 'Error: web access denied' }] },
      },
    },
    { type: 'turn/end', seq: 8, time: t(8), data: { turn: 1, reason: { kind: 'completed' } } },
  ]

  const home = makeTempDir('bizsim-errcode-home-')
  const workspace = makeTempDir('bizsim-errcode-ws-')
  const runDir = path.join(workspace, 'runs', 'case-errcode')
  try {
    fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
    fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
      ...newState({ runId: 'case-errcode', runType: 'quick_review', bpSha256: 'd'.repeat(64) }),
      phase: 'basis',
      session_id: 'session-err-code',
    }))
    writeJsonl(path.join(home, 'sessions', '--err-ws--', 'session-err-code', 'session.v4.jsonl'), sessionEvents)

    const report = diagnoseRun(runDir, {
      home,
      buildProcess: buildProcessDetail,
      buildStudio: buildStudioDetail,
    })
    assert.deepEqual(report.sessions[0]!.errorCodes, {
      FS_NOT_OBSERVED: 1,
      BIZSIM_WEB_URL_NOT_APPROVED: 1,
    })
    assert.ok(report.smells.some(s => s.kind === 'fs-not-observed-rewrite' && s.detail === 'work/notes.md'))
    assert.ok(report.smells.some(s => s.kind === 'policy-deny' && s.errorCode === 'BIZSIM_WEB_URL_NOT_APPROVED'))
  } finally {
    fs.rmSync(home, { recursive: true, force: true })
    fs.rmSync(workspace, { recursive: true, force: true })
  }
})

test('a real export ZIP with attachments is diagnosed', () => {
  const tmp = makeTempDir('bizsim-diag-zip-attachments-')
  onTestFinished(() =>{  fs.rmSync(tmp, { recursive: true, force: true }) })

  const rootLog = [
    JSON.stringify({ type: 'session', id: 'lead-attachments-1', cwd: '/ws' }),
    JSON.stringify({ type: 'turn/start', data: { turn: 1 } }),
    JSON.stringify({ type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } }),
  ].join('\n') + '\n'
  const entries = [{ name: 'session.v4.jsonl', content: rootLog }]
  for (let i = 0; i < 128; i += 1) {
    entries.push({
      name: i % 2 === 0 ? `media/attachment-${i}.png` : `files/attachment-${i}.bin`,
      content: 'x',
    })
  }
  const zipPath = path.join(tmp, 'dsh-export-with-attachments.zip')
  fs.writeFileSync(zipPath, buildZip(entries))

  const report = diagnoseExportZip(zipPath)
  assert.equal(report.totals.sessions, 1)
  assert.equal(report.sessions[0]?.sessionId, 'lead-attachments-1')

  // Boundary: the 129-log-entry cap still applies to session logs.
  const tooMany = path.join(tmp, 'too-many-logs.zip')
  fs.writeFileSync(tooMany, buildZip(Array.from({ length: 129 }, (_, i) => ({
    name: `subagents/c${i}/session.v4.jsonl`,
    content: '{"type":"session"}\n',
  }))))
  assert.throws(() => diagnoseExportZip(tooMany), /too many entries/)
})

test('extractText survives deeply nested tool/result content', () => {
  const tmp = makeTempDir('bsim-traj-depth-')
  let nested: unknown = 'x'
  for (let i = 0; i < 4000; i += 1) nested = [nested]
  const line = JSON.stringify({ type: 'tool/result', data: { callId: 'c1', isError: true, content: nested } })
  const zipPath = path.join(tmp, 'deep.zip')
  fs.writeFileSync(zipPath, buildZip([{ name: 'session.v4.jsonl', content: `${line}\n` }]))
  const report = diagnoseExportZip(zipPath)
  assert.equal(report.totals.sessions, 1)
  assert.equal(report.totals.toolErrors, 1)
})

test('diagnoseExportZip rejects encrypted ZIP entries', () => {
  const tmp = makeTempDir('bsim-traj-enc-')
  const nameBuf = Buffer.from('session.v4.jsonl', 'utf8')
  const data = Buffer.from('{"type":"session","id":"s1"}\n', 'utf8')
  const crc = zlib.crc32(data)
  const lh = Buffer.alloc(30 + nameBuf.length)
  lh.writeUInt32LE(0x04034b50, 0)
  lh.writeUInt16LE(20, 4)
  lh.writeUInt16LE(0x0001, 6)
  lh.writeUInt32LE(crc, 14)
  lh.writeUInt32LE(data.length, 18)
  lh.writeUInt32LE(data.length, 22)
  lh.writeUInt16LE(nameBuf.length, 26)
  nameBuf.copy(lh, 30)
  const cd = Buffer.alloc(46 + nameBuf.length)
  cd.writeUInt32LE(0x02014b50, 0)
  cd.writeUInt16LE(20, 4)
  cd.writeUInt16LE(20, 6)
  cd.writeUInt16LE(0x0001, 8)
  cd.writeUInt32LE(crc, 16)
  cd.writeUInt32LE(data.length, 20)
  cd.writeUInt32LE(data.length, 24)
  cd.writeUInt16LE(nameBuf.length, 28)
  cd.writeUInt32LE(0, 42)
  nameBuf.copy(cd, 46)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(1, 8)
  eocd.writeUInt16LE(1, 10)
  eocd.writeUInt32LE(cd.length, 12)
  eocd.writeUInt32LE(lh.length + data.length, 16)
  const zipPath = path.join(tmp, 'enc.zip')
  fs.writeFileSync(zipPath, Buffer.concat([lh, data, cd, eocd]))
  assert.throws(() => diagnoseExportZip(zipPath), /encrypted/)
})

test('diagnoseRun flags corrupt and missing cataloged children', () => {
  const tmp = makeTempDir('bsim-traj-missing-child-')
  const ws = path.join(tmp, 'ws')
  const runDir = path.join(ws, 'runs', 'case-diag-child')
  const home = path.join(tmp, 'home')
  fs.mkdirSync(runDir, { recursive: true })
  const state = {
    ...newState({ runId: 'case-diag-child', runType: 'quick_review', bpSha256: 'a'.repeat(64) }),
    session_id: 'session-lead-1',
  }
  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify(state))
  const leadDir = path.join(home, 'sessions', '--ws--', 'session-lead-1')
  const corruptDir = path.join(home, 'sessions', '--ws--', '11111111-1111-4111-8111-111111111111')
  fs.mkdirSync(leadDir, { recursive: true })
  fs.mkdirSync(corruptDir, { recursive: true })
  fs.writeFileSync(path.join(corruptDir, 'session.v4.jsonl.zstd'), Buffer.from('not-zstd'))
  const leadLines = [
    { type: 'session', id: 'session-lead-1', cwd: ws, agentPreset: 'lead' },
    { type: 'subagent/catalog', data: { childId: '11111111-1111-4111-8111-111111111111', mode: 'one-shot' } },
    { type: 'subagent/catalog', data: { childId: '22222222-2222-4222-8222-222222222222', mode: 'one-shot' } },
    { type: 'subagent/catalog', data: { childId: '33333333-3333-4333-8333-333333333333', mode: 'external' } },
  ]
  fs.writeFileSync(path.join(leadDir, 'session.v4.jsonl'), `${leadLines.map(l => JSON.stringify(l)).join('\n')}\n`)
  const report = diagnoseRun(runDir, {
    home,
    buildProcess: buildProcessDetail,
    buildStudio: buildStudioDetail,
  })
  const details = report.smells.filter(s => s.kind === 'unreadable-session').map(s => s.detail).join('\n')
  assert.ok(details.includes('11111111-1111-4111-8111-111111111111'), details)
  assert.ok(details.includes('22222222-2222-4222-8222-222222222222'), details)
  assert.equal(details.includes('33333333-3333-4333-8333-333333333333'), false, details)
})

test('parses ISO timestamps, handles duplicate callId, and aligns errorCode with toolErrors', () => {
  const tmp = makeTempDir('bsim-traj-iso-dup-')
  const lines = [
    { type: 'session', id: 'session-1', cwd: '/tmp/ws', agentPreset: 'lead' },
    { type: 'step/start', time: '2026-12-01T00:00:00Z' },
    { type: 'assistant/message', time: '2026-12-01T00:00:05Z', data: { usage: { inputTokens: 100, outputTokens: 20 } } },
    { type: 'tool/call', time: 1000, data: { callId: 'dup', name: 'first_tool', arguments: {} } },
    { type: 'tool/call', time: 2000, data: { callId: 'dup', name: 'second_tool', arguments: {} } },
    { type: 'tool/result', time: 2500, data: { callId: 'dup', isError: true, content: 'fail1' } },
    { type: 'tool/result', time: 2600, data: { callId: 'dup', error: { code: 'E_CUSTOM' }, content: 'no-isError' } },
    { type: 'turn/end', time: '2026-12-01T00:00:10Z', data: { reason: { kind: 'completed' } } },
  ]
  const zipPath = path.join(tmp, 'iso-dup.zip')
  fs.writeFileSync(zipPath, buildZip([{ name: 'session.v4.jsonl', content: `${lines.map(l => JSON.stringify(l)).join('\n')}\n` }]))
  const report = diagnoseExportZip(zipPath)
  assert.equal(report.totals.llmMs, 5000)
  assert.equal(report.totals.toolCalls, 2)
  assert.equal(report.totals.toolErrors, 2)
  assert.equal(report.totals.toolMs, 2100)
  assert.equal(report.sessions[0]?.errorCodes.E_CUSTOM, 1)
})

function loadSessionFixture(name: string, vars: Readonly<Record<string, string>>): string {
  const raw = fs.readFileSync(path.join(ROOT, 'tests/fixtures/session', name), 'utf8')
  let out = raw
  for (const [key, value] of Object.entries(vars)) {
    out = out.replaceAll(`{{${key}}}`, value)
  }
  return out
}

test('outside-case-read flags known-bad fixture without double-reporting source-tree or host-home fishing', () => {
  const home = makeTempDir('bizsim-ocr-home-')
  const hostRoot = makeTempDir('bizsim-ocr-host-')
  const hostHome = path.join(hostRoot, 'home')
  const workspace = path.join(hostHome, 'ws')
  const runDir = path.join(workspace, 'runs', 'case-active')
  const leadId = 'session-ocr-bad-001'
  onTestFinished(() => {
    fs.rmSync(home, { recursive: true, force: true })
    fs.rmSync(hostRoot, { recursive: true, force: true })
  })

  fs.mkdirSync(runDir, { recursive: true })
  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
    ...newState({ runId: 'case-active', runType: 'quick_review', bpSha256: 'a'.repeat(64) }),
    phase: 'basis',
    session_id: leadId,
  }))
  const logText = loadSessionFixture('outside-case-read.known-bad.v4.jsonl', {
    'session:1': leadId,
    workspace,
    homeRoot: hostHome,
  })
  const logFile = path.join(home, 'sessions', '--ocr-ws--', leadId, 'session.v4.jsonl')
  fs.mkdirSync(path.dirname(logFile), { recursive: true })
  fs.writeFileSync(logFile, logText, 'utf8')

  const report = diagnoseRun(runDir, { home, homeRoot: hostHome })
  const ocr = report.smells.filter(item => item.kind === 'outside-case-read')
  const srcFish = report.smells.filter(item => item.kind === 'source-tree-fishing')
  const homeFish = report.smells.filter(item => item.kind === 'host-home-fishing')
  assert.equal(srcFish.length, 1, `expected 1 source-tree-fishing, got ${JSON.stringify(report.smells)}`)
  assert.equal(homeFish.length, 1, `expected 1 host-home-fishing, got ${JSON.stringify(report.smells)}`)
  assert.equal(ocr.length, 3, `expected 3 deduplicated outside-case-read smells, got ${JSON.stringify(report.smells)}`)
  assert.ok(ocr.some(item => item.detail.includes('case-other/state.json')))
  assert.ok(ocr.some(item => item.detail.includes('case-other/basis/BASIS.md')))
  assert.ok(ocr.some(item => item.detail.includes('/etc/hosts')))
  assert.ok(ocr.every(item => !item.detail.includes('src/lib/gates/basis.ts')))
  assert.ok(ocr.every(item => !item.detail.includes('/Documents')))
})

test('outside-case-read exempts allowlisted paths and bsim CLI invocations, and catches traversal and piggybacked reads', () => {
  const home = makeTempDir('bizsim-ocr-allow-home-')
  const workspace = makeTempDir('bizsim-ocr-allow-ws-')
  const runDir = path.join(workspace, 'runs', 'case-active')
  const leadId = 'session-ocr-allow-001'
  const baseTime = Date.parse('2026-12-20T09:00:00.000Z')
  const t = (sec: number) => baseTime + sec * 1000
  onTestFinished(() => {
    fs.rmSync(home, { recursive: true, force: true })
    fs.rmSync(workspace, { recursive: true, force: true })
  })

  fs.mkdirSync(runDir, { recursive: true })
  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
    ...newState({ runId: 'case-active', runType: 'quick_review', bpSha256: 'b'.repeat(64) }),
    phase: 'basis',
    session_id: leadId,
  }))
  const cliScript = `${home}/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs`
  const skillDoc = `${home}/profiles/bizsim/node_modules/dsh-bizsim-pack/presets/lead/skills/basis/SKILL.md`
  const packDoc = path.join(packRoot(), 'scaffold/method-library.md')
  const allowedCalls = [
    { name: 'read', args: { file_path: `${runDir}/basis/BASIS.md` } },
    { name: 'read', args: { file_path: 'basis/sources.json' } },
    { name: 'read', args: { file_path: `${workspace}/runs/_inbox-abc123/manifest.json` } },
    { name: 'read', args: { file_path: '../_inbox-abc123/extracted/plan.md' } },
    { name: 'read', args: { file_path: `${workspace}/runs/_run-settings.json` } },
    { name: 'read', args: { file_path: '../_run-settings.json' } },
    { name: 'read', args: { file_path: `${home}/attachments/v1/files/aa/aa/bp.pdf` } },
    { name: 'read', args: { file_path: '$DSH_HOME/attachments/v1/files/bb/bb/deck.pdf' } },
    { name: 'read', args: { file_path: skillDoc } },
    { name: 'read', args: { file_path: packDoc } },
    { name: 'bash', args: { command: `node "${cliScript}" check "${runDir}" --gate basis` } },
    { name: 'bash', args: { command: 'grep "/etc/passwd" basis/BASIS.md' } },
  ]
  const events: unknown[] = [
    { type: 'session', id: leadId, formatVersion: 4, createdAt: t(0), cwd: workspace, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    { type: 'turn/start', seq: 1, time: t(1), data: { turn: 1 } },
    ...allowedCalls.flatMap((call, idx) => [
      { type: 'tool/call', seq: 2 + idx * 2, time: t(2 + idx), data: { callId: `a${idx}`, name: call.name, arguments: call.args } },
      { type: 'tool/result', seq: 3 + idx * 2, time: t(2 + idx), data: { callId: `a${idx}`, isError: false, content: 'ok' } },
    ]),
    { type: 'turn/end', seq: 99, time: t(50), data: { turn: 1, reason: { kind: 'completed' } } },
  ]
  writeJsonl(path.join(home, 'sessions', '--ocr-allow--', leadId, 'session.v4.jsonl'), events)
  const cleanReport = diagnoseRun(runDir, { home })
  assert.deepEqual(
    cleanReport.smells.filter(item => ['outside-case-read', 'source-tree-fishing', 'host-home-fishing'].includes(item.kind)),
    [],
    `allowlisted reads and CLI invocations must stay clean: ${JSON.stringify(cleanReport.smells)}`,
  )

  const boundaryLead = 'session-ocr-edge-001'
  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
    ...newState({ runId: 'case-active', runType: 'quick_review', bpSha256: 'b'.repeat(64) }),
    phase: 'basis',
    session_id: boundaryLead,
  }))
  const badCalls = [
    { name: 'read', args: { file_path: '../case-other/state.json' } },
    { name: 'read', args: { file_path: `${home}/sessions/other/session.v4.jsonl` } },
    { name: 'read', args: { file_path: `${home}/profiles/bizsim/node_modules/dsh-bizsim-pack/lib/index.js` } },
    { name: 'bash', args: { command: `node "${cliScript}" check "${runDir}" && cat /etc/hosts` } },
    { name: 'bash', args: { command: 'cd /opt/other && cat secret.md' } },
    { name: 'bash', args: { command: 'cat -n /etc/hosts' } },
    { name: 'bash', args: { command: "sed -n '1,5p' /etc/hosts" } },
    { name: 'bash', args: { command: 'grep -n foo /etc/hosts' } },
    { name: 'bash', args: { command: 'rg -n foo /etc/hosts' } },
    { name: 'bash', args: { command: 'wc -c /etc/hosts' } },
    { name: 'bash', args: { command: 'sort -n /etc/hosts' } },
  ]
  writeJsonl(path.join(home, 'sessions', '--ocr-allow--', boundaryLead, 'session.v4.jsonl'), [
    { type: 'session', id: boundaryLead, formatVersion: 4, createdAt: t(0), cwd: runDir, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    ...badCalls.flatMap((call, idx) => [
      { type: 'tool/call', seq: 1 + idx * 2, time: t(1 + idx), data: { callId: `b${idx}`, name: call.name, arguments: call.args } },
      { type: 'tool/result', seq: 2 + idx * 2, time: t(1 + idx), data: { callId: `b${idx}`, isError: false, content: 'x' } },
    ]),
    { type: 'turn/end', seq: 99, time: t(50), data: { turn: 1, reason: { kind: 'completed' } } },
  ])
  const edgeReport = diagnoseRun(runDir, { home })
  const edgeOcr = edgeReport.smells.filter(item => item.kind === 'outside-case-read')
  assert.equal(edgeOcr.length, 11, `expected 11 boundary outside-case-read smells, got ${JSON.stringify(edgeReport.smells)}`)
})

test('tool-desc-language-drift catches known-bad zh fixture and skips en, unset, Chinese, and child descriptions', () => {
  const home = makeTempDir('bizsim-lang-home-')
  const workspace = makeTempDir('bizsim-lang-ws-')
  const runDir = path.join(workspace, 'runs', 'case-lang')
  const leadId = 'session-lang-001'
  const childId = '55555555-5555-4555-8555-555555555555'
  onTestFinished(() => {
    fs.rmSync(home, { recursive: true, force: true })
    fs.rmSync(workspace, { recursive: true, force: true })
  })

  fs.mkdirSync(runDir, { recursive: true })
  const fixtureText = loadSessionFixture('tool-desc-language-drift.known-bad.v4.jsonl', {
    'session:1': leadId,
    workspace,
  })
  const leadLog = path.join(home, 'sessions', '--lang-ws--', leadId, 'session.v4.jsonl')
  fs.mkdirSync(path.dirname(leadLog), { recursive: true })
  const catalogLine = JSON.stringify({ type: 'subagent/catalog', seq: 11, time: 1796001009500, data: { childId, mode: 'one-shot' } })
  fs.writeFileSync(leadLog, `${fixtureText.trimEnd()}\n${catalogLine}\n`, 'utf8')
  writeJsonl(path.join(home, 'sessions', '--lang-ws--', childId, 'session.v4.jsonl'), [
    { type: 'session', id: childId, parentSession: leadId, formatVersion: 4, createdAt: 1796001003000, cwd: workspace, agentPreset: 'analyst', origin: 'subagent', delegationDepth: 1 },
    { type: 'tool/call', seq: 1, time: 1796001003500, data: { callId: 'c1', name: 'bash', arguments: { command: 'echo hi', description: 'Child English description' } } },
    { type: 'turn/end', seq: 2, time: 1796001004000, data: { turn: 1, reason: { kind: 'completed' } } },
  ])

  const writeState = (language?: 'zh' | 'en') => {
    const state = newState({ runId: 'case-lang', runType: 'quick_review', bpSha256: 'c'.repeat(64) })
    const raw: Record<string, unknown> = { ...state, phase: 'basis', session_id: leadId }
    if (language === undefined) delete raw.language
    else raw.language = language
    fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify(raw))
  }

  writeState('zh')
  const zhReport = diagnoseRun(runDir, { home })
  const drift = zhReport.smells.filter(item => item.kind === 'tool-desc-language-drift')
  assert.equal(drift.length, 1, `expected 1 drift smell on zh case, got ${JSON.stringify(zhReport.smells)}`)
  assert.equal(drift[0]!.count, 2)
  assert.equal(drift[0]!.total, 3)
  assert.equal(drift[0]!.ratio, 0.6667)
  assert.deepEqual(drift[0]!.samples, ['bash: Run basis gate check', 'analyst: Delegate finance lens check'])
  assert.match(drift[0]!.detail, /2\/3/)
  assert.match(drift[0]!.detail, /67%/)

  writeState('en')
  const enReport = diagnoseRun(runDir, { home })
  assert.equal(enReport.smells.filter(item => item.kind === 'tool-desc-language-drift').length, 0)

  writeState(undefined)
  const unsetReport = diagnoseRun(runDir, { home })
  assert.equal(unsetReport.smells.filter(item => item.kind === 'tool-desc-language-drift').length, 0)

  const zhCleanLead = 'session-lang-clean-001'
  writeJsonl(path.join(home, 'sessions', '--lang-ws--', zhCleanLead, 'session.v4.jsonl'), [
    { type: 'session', id: zhCleanLead, formatVersion: 4, createdAt: 1796001000000, cwd: workspace, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    { type: 'tool/call', seq: 1, time: 1796001001000, data: { callId: 'z1', name: 'bash', arguments: { command: 'echo ok', description: '运行 basis 门禁检查' } } },
    { type: 'turn/end', seq: 2, time: 1796001002000, data: { turn: 1, reason: { kind: 'completed' } } },
  ])
  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
    ...newState({ runId: 'case-lang', runType: 'quick_review', bpSha256: 'c'.repeat(64) }),
    language: 'zh',
    phase: 'basis',
    session_id: zhCleanLead,
  }))
  const zhCleanReport = diagnoseRun(runDir, { home })
  assert.equal(zhCleanReport.smells.filter(item => item.kind === 'tool-desc-language-drift').length, 0)
})

test('outside-case-read ignores output and fd-duplication redirects while keeping input redirects and real escapes', () => {
  const home = makeTempDir('bizsim-redir-home-')
  const workspace = makeTempDir('bizsim-redir-ws-')
  const runDir = path.join(workspace, 'runs', 'case-redir')
  const leadId = 'session-redir-clean-001'
  const badLeadId = 'session-redir-bad-001'
  const t = (sec: number) => 1796002000000 + sec * 1000
  onTestFinished(() => {
    fs.rmSync(home, { recursive: true, force: true })
    fs.rmSync(workspace, { recursive: true, force: true })
  })

  fs.mkdirSync(runDir, { recursive: true })
  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
    ...newState({ runId: 'case-redir', runType: 'quick_review', bpSha256: 'd'.repeat(64) }),
    phase: 'basis',
    session_id: leadId,
  }))
  const cleanCmds = [
    'ls input/ 2>/dev/null',
    `cd /tmp && cat ${runDir}/input/BP.md 2>/dev/null`,
    'cat input/BP.md 2>&1',
    'cat input/BP.md &>/dev/null',
    'cat input/BP.md 1>>logs/out.txt',
    'cat input/BP.md 2>> logs/err.txt',
    'cat input/BP.md >&2',
    'cat input/BP.md 2>&-',
    'cat 0<input/BP.md',
    `cat <>${runDir}/input/BP.md`,
    'cat <<EOF',
    'cat <<<hello',
  ]
  writeJsonl(path.join(home, 'sessions', '--redir-ws--', leadId, 'session.v4.jsonl'), [
    { type: 'session', id: leadId, formatVersion: 4, createdAt: t(0), cwd: runDir, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    ...cleanCmds.flatMap((command, idx) => [
      { type: 'tool/call', seq: 1 + idx * 2, time: t(1 + idx), data: { callId: `c${idx}`, name: 'bash', arguments: { command } } },
      { type: 'tool/result', seq: 2 + idx * 2, time: t(1 + idx), data: { callId: `c${idx}`, isError: false, content: 'ok' } },
    ]),
    { type: 'turn/end', seq: 99, time: t(50), data: { turn: 1, reason: { kind: 'completed' } } },
  ])
  const cleanReport = diagnoseRun(runDir, { home })
  assert.deepEqual(
    cleanReport.smells.filter(item => item.kind === 'outside-case-read'),
    [],
    `output/fd-dup redirects must not trigger outside-case-read: ${JSON.stringify(cleanReport.smells)}`,
  )

  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
    ...newState({ runId: 'case-redir', runType: 'quick_review', bpSha256: 'd'.repeat(64) }),
    phase: 'basis',
    session_id: badLeadId,
  }))
  const badCmds = [
    'cat /etc/passwd 2>/dev/null',
    'cat ../../secret.txt 2>/dev/null',
    'cat </etc/passwd',
    'cat 0</etc/passwd',
    'cat <> /etc/passwd',
    'cat <>/etc/passwd',
    'echo hi <> /etc/passwd',
    'echo hi <>/etc/passwd',
    'echo hi < /etc/passwd',
    'echo hi 0</etc/passwd',
  ]
  writeJsonl(path.join(home, 'sessions', '--redir-ws--', badLeadId, 'session.v4.jsonl'), [
    { type: 'session', id: badLeadId, formatVersion: 4, createdAt: t(0), cwd: runDir, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    ...badCmds.flatMap((command, idx) => [
      { type: 'tool/call', seq: 1 + idx * 2, time: t(1 + idx), data: { callId: `b${idx}`, name: 'bash', arguments: { command } } },
      { type: 'tool/result', seq: 2 + idx * 2, time: t(1 + idx), data: { callId: `b${idx}`, isError: false, content: 'x' } },
    ]),
    { type: 'turn/end', seq: 99, time: t(50), data: { turn: 1, reason: { kind: 'completed' } } },
  ])
  const badReport = diagnoseRun(runDir, { home })
  const badOcr = badReport.smells.filter(item => item.kind === 'outside-case-read')
  assert.equal(badOcr.length, 10, `expected 10 genuine outside-case-read smells, got ${JSON.stringify(badOcr)}`)
})

test('diagnoseRun inspects deep typed tool path arguments for outside-case-read, source fishing, and tmp writes', () => {
  const tmp = makeTempDir('bizsim-traj-deep-')
  onTestFinished(() => { fs.rmSync(tmp, { recursive: true, force: true }) })
  const home = path.join(tmp, 'home')
  const ws = path.join(tmp, 'ws')
  const runDir = path.join(ws, 'runs', 'case-deep-diag')
  const leadId = 'session-deep-diag'
  fs.mkdirSync(runDir, { recursive: true })
  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
    ...newState({ runId: 'case-deep-diag', runType: 'quick_review', bpSha256: 'e'.repeat(64) }),
    phase: 'basis',
    session_id: leadId,
  }))
  const t = (sec: number) => 1_700_000_000_000 + sec * 1000
  writeJsonl(path.join(home, 'sessions', '--deep-diag--', leadId, 'session.v4.jsonl'), [
    { type: 'session', id: leadId, formatVersion: 4, createdAt: t(0), cwd: runDir, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    { type: 'tool/call', seq: 1, time: t(1), data: { callId: 'd1', name: 'bizsim_case', arguments: { action: 'init', bp: '/etc/passwd' } } },
    { type: 'tool/result', seq: 2, time: t(2), data: { callId: 'd1', isError: true, content: 'denied' } },
    { type: 'tool/call', seq: 3, time: t(3), data: { callId: 'd2', name: 'bizsim_case', arguments: { action: 'ingest', source: 'node_modules/dsh-bizsim-pack/src/index.ts' } } },
    { type: 'tool/result', seq: 4, time: t(4), data: { callId: 'd2', isError: true, content: 'denied' } },
    { type: 'tool/call', seq: 5, time: t(5), data: { callId: 'd3', name: 'bizsim_project', arguments: { action: 'research', subcommand: 'plan', file: '/tmp/evil-plan.json' } } },
    { type: 'tool/result', seq: 6, time: t(6), data: { callId: 'd3', isError: true, content: 'denied' } },
    { type: 'turn/end', seq: 7, time: t(7), data: { turn: 1, reason: { kind: 'completed' } } },
  ])
  const report = diagnoseRun(runDir, { home })
  assert.ok(report.smells.some(item => item.kind === 'outside-case-read' && item.tool === 'bizsim_case'))
  assert.ok(report.smells.some(item => item.kind === 'source-tree-fishing'))
  assert.ok(report.smells.some(item => item.kind === 'tmp-out-of-workspace'))
})
