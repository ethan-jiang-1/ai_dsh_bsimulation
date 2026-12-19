import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseCommand } from '../../../packages/bizsim-pack/scripts/bsim/args.ts'
import { decide, block } from '../../../packages/bizsim-pack/scripts/bsim/commands/ledger.ts'
import { rerun } from '../../../packages/bizsim-pack/scripts/bsim/commands/rerun.ts'
import { findBlockRow, removeRows } from '../../../packages/bizsim-pack/scripts/bsim/profile-patch.ts'
import { writeProfilePatch } from '../../../packages/bizsim-pack/scripts/bsim/env.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { portableCaseText } from '../../../packages/bizsim-pack/src/lib/paths.ts'
import { parseDocument } from '../../../packages/bizsim-pack/src/lib/document.ts'
import { nextGate } from '../../../packages/bizsim-pack/src/lib/navigation.ts'
import { phaseGates } from '../../../packages/bizsim-pack/src/lib/gates/phase-gates.ts'
import { summarizeSessionLog } from '../../../packages/bizsim-pack/src/lib/session-log.ts'
import { checkTrace } from '../../../packages/bizsim-pack/src/lib/gates/trace.ts'
import { diagnoseRun } from '../../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts'
import { traceSummaryDocument } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { traceRun as traceRunAgain } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { checkAgentPack } from '../../../packages/bizsim-pack/src/lib/gates/agent-pack.ts'
import { checkRecord } from '../../../packages/bizsim-pack/src/lib/gates/record.ts'
import { bsim } from '../../helpers/run.ts'
import { BP } from '../../helpers/paths.ts'

const tempDirs: string[] = []
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-r1g-${prefix}-`))
  tempDirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

function setState(runDir: string, patch: Record<string, unknown>): void {
  const file = path.join(runDir, 'state.json')
  const current = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  fs.writeFileSync(file, `${JSON.stringify({ ...current, ...patch }, null, 2)}\n`)
}

function restoreDshHome(previous: string | undefined): void {
  if (previous === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = previous
}

test('CLI flags refuse help-like values instead of swallowing them', () => {
  const root = tempDir('851')
  const runDir = path.join(root, 'ws', 'runs', 'case-a')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  assert.throws(() => parseCommand([runDir, '--type', 'frame_run', '--option', 'confirm', '--note', '--help'], decide.flags), /missing --note/)
  assert.throws(() => parseCommand([runDir, '--reason', '--help'], block.flags), /missing --reason/)
  assert.throws(() => parseCommand([runDir, '--reason', '--bogus'], rerun.flags), /missing --reason/)
  const result = bsim(['block', runDir, '--reason', '--help'])
  assert.equal(result.status, 0)
  assert.equal(fs.readFileSync(path.join(runDir, 'human/FEEDBACK.md'), 'utf8').includes('--help'), false)
})

test('profile patch preserves sibling rows and comments while refusing symlink ancestry', () => {
  const root = tempDir('852')
  const delBare = removeRows('- id: ui-trajectory\n  disabled: true\n-\n  id: my-plugin\n  disabled: false\n', id => id === 'ui-trajectory').text
  assert.notEqual(delBare, '[]\n')
  assert.ok(delBare.includes('my-plugin'))
  const yComment = '- id: ui-trajectory\n  disabled: true\n\n# Keep locale\n- id: locale\n  config:\n    preference: en\n'
  const exact = removeRows(yComment, (_id, blockText) => blockText === '- id: ui-trajectory\n  disabled: true')
  assert.deepEqual(exact.removed, ['ui-trajectory'])
  assert.ok(exact.text.includes('# Keep locale'))
  assert.ok(exact.text.includes('- id: locale'))
  const byId = removeRows(yComment, id => id === 'ui-trajectory')
  assert.ok(byId.text.includes('# Keep locale'))

  assert.equal(findBlockRow('- disabled: true\n  id: workspace-controller\n', 'workspace-controller').found, true)
  const apos = findBlockRow("- id: workspace-controller\n  config:\n    documentsDirectory: '/Users/O''Brien/ws'\n    disabled: true\n", 'workspace-controller')
  assert.equal(apos.documentsDirectory, "/Users/O'Brien/ws")
  assert.equal(apos.disabled, false)

  const fakeGlobal = path.join(root, 'fake-global')
  const isoHome = path.join(root, 'iso-home')
  fs.mkdirSync(path.join(fakeGlobal, 'profiles/bizsim'), { recursive: true })
  fs.mkdirSync(path.join(isoHome, 'profiles'), { recursive: true })
  const globalPatch = path.join(fakeGlobal, 'profiles/bizsim/cordis.patch.yml')
  fs.writeFileSync(globalPatch, '# original global\n')
  fs.symlinkSync(path.join(fakeGlobal, 'profiles/bizsim'), path.join(isoHome, 'profiles/bizsim'))
  const linkedPatch = path.join(isoHome, 'profiles/bizsim/cordis.patch.yml')
  assert.throws(() => { writeProfilePatch(linkedPatch, '# OVERWRITTEN THROUGH SYMLINK\n') }, /symbolic link/)
  assert.equal(fs.readFileSync(globalPatch, 'utf8'), '# original global\n')
})

test('doctor rejects every DSH-home workspace and failed setup leaves no home or profile', () => {
  const root = tempDir('853')
  const fakeUserHome = path.join(root, 'userhome')
  const isoHome = path.join(root, 'isohome')
  const globalDsh = path.join(fakeUserHome, '.dsh')
  const badWs = path.join(isoHome, 'bad-ws')
  const profDir = path.join(isoHome, 'profiles/bizsim')
  fs.mkdirSync(globalDsh, { recursive: true })
  fs.mkdirSync(badWs, { recursive: true })
  fs.mkdirSync(path.join(profDir, 'node_modules/@deepseek-ai/dsh-web-app'), { recursive: true })
  fs.mkdirSync(path.join(profDir, 'node_modules/dsh-bizsim-pack/presets/lead/skills'), { recursive: true })
  fs.mkdirSync(path.join(profDir, 'node_modules/dsh-bizsim-pack/scripts/bsim'), { recursive: true })
  fs.writeFileSync(path.join(profDir, 'package.json'), JSON.stringify({
    name: 'bizsim',
    dependencies: { 'dsh-bizsim-pack': '0.7.3', '@deepseek-ai/dsh-web-app': '0.3.0-rc.4' },
    dsh: { profile: { bundles: ['dsh-bizsim-pack', '@deepseek-ai/dsh-web-app'] } },
  }))
  fs.writeFileSync(path.join(profDir, 'node_modules/@deepseek-ai/dsh-web-app/package.json'), JSON.stringify({ name: '@deepseek-ai/dsh-web-app', version: '0.3.0-rc.4' }))
  fs.writeFileSync(path.join(profDir, 'node_modules/dsh-bizsim-pack/presets/lead/skills/SKILL.md'), '# lead\n')
  fs.writeFileSync(path.join(profDir, 'node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs'), '// stub\n')
  fs.writeFileSync(path.join(profDir, 'node_modules/dsh-bizsim-pack/patch.json'), '{}')
  fs.writeFileSync(path.join(profDir, 'node_modules/dsh-bizsim-pack/package.json'), JSON.stringify({ name: 'dsh-bizsim-pack', version: '0.7.3', dsh: { bundle: { patch: './patch.json' } } }))
  const stubDsh = path.join(root, 'stub-dsh.sh')
  fs.writeFileSync(stubDsh, '#!/usr/bin/env sh\nif [ "$1" = "--version" ]; then echo "0.3.0-rc.4"; exit 0; fi\nmkdir -p "$DSH_HOME/profiles/bizsim"\necho "{}" > "$DSH_HOME/profiles/bizsim/package.json"\necho "[]"\nexit 0\n', { mode: 0o755 })

  const docEnv = { ...process.env, HOME: fakeUserHome, DSH_HOME: isoHome, BSIM_HOME: isoHome }
  const docBadWs = bsim(['doctor', '--home', isoHome, '--workspace', badWs, '--dsh', stubDsh, '--no-port'], docEnv)
  const docGlobal = bsim(['doctor', '--home', isoHome, '--workspace', globalDsh, '--dsh', stubDsh, '--no-port'], docEnv)
  assert.notEqual(docBadWs.status, 0)
  assert.match(docBadWs.stdout + docBadWs.stderr, /workspace-in-home/)
  assert.notEqual(docGlobal.status, 0)
  assert.match(docGlobal.stdout + docGlobal.stderr, /workspace-in-home/)

  const freshHome = path.join(root, 'fresh-home')
  const setupRes = bsim(['setup', '--home', freshHome, '--profile', 'bizsim', '--dsh', stubDsh], {
    ...process.env, HOME: fakeUserHome, DSH_HOME: freshHome, BSIM_HOME: freshHome,
  })
  assert.notEqual(setupRes.status, 0)
  assert.equal(fs.existsSync(freshHome), false)
  assert.equal(fs.existsSync(path.join(freshHome, 'profiles/bizsim')), false)
})

test('trace summary, portable path prefixes, and rendered TRACE tables stay sound', () => {
  const root = tempDir('854')
  const home = path.join(root, 'home')
  const ws = path.join(root, 'ws')
  const runDir = path.join(ws, 'runs', 'case-tr')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  const logDir = path.join(home, 'sessions', 'ws', 'session-tr')
  fs.mkdirSync(logDir, { recursive: true })
  const log = path.join(logDir, 'session.v4.jsonl')
  const events = [
    JSON.stringify({ type: 'session', id: 'session-tr', cwd: ws, agentPreset: 'lead' }),
    JSON.stringify({ type: 'turn/start', data: { turn: 1 } }),
    JSON.stringify({ type: 'assistant/message', data: { turn: 1, content: [{ type: 'text', text: 'done' }] } }),
    JSON.stringify({ type: 'turn/end', data: { reason: { kind: 'completed' } } }),
  ]
  fs.writeFileSync(log, `${events.join('\n')}\n`)
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    setState(runDir, { session_id: 'session-tr' })
    const summaryDocument = traceSummaryDocument(runDir)
    assert.ok(summaryDocument)
    const record = JSON.parse(summaryDocument.text) as { summary?: { cwd?: unknown } }
    assert.notEqual(record.summary?.cwd, ws)
    assert.equal(summaryDocument.text.includes(ws), false)

    const checks = path.join(runDir, 'logs/checks.md')
    const header = '| ts | gate | ok | detail |\n|---|---|---|---|\n'
    fs.writeFileSync(checks, `${header}${Array.from({ length: 24 }, (_, i) => `| t${i} | gate | PASS | row${i} |`).join('\n')}\n`)
    const doc = parseDocument(traceRunAgain(runDir))
    assert.ok(doc.documentTables.length + doc.sections.reduce((sum, section) => sum + section.tables.length, 0) > 0)

    const mangled = '/private/tmp/my-dsh-home/sessions/g/s1/session.v4.jsonl'
    assert.equal(portableCaseText(runDir, mangled), mangled)
  } finally {
    restoreDshHome(previousHome)
  }
})

test('session summary takes the latest request header and corrupt zstd yields one unreadable smell', () => {
  const root = tempDir('855')
  const home = path.join(root, 'home')
  const ws = path.join(root, 'ws')
  const runDir = path.join(ws, 'runs', 'case-tr')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const leadLogDir = path.join(home, 'sessions/ws/session-tr')
    fs.mkdirSync(leadLogDir, { recursive: true })
    const leadLog = path.join(leadLogDir, 'session.v4.jsonl')
    fs.writeFileSync(leadLog, [
      JSON.stringify({ type: 'session', id: 'session-tr', cwd: ws, agentPreset: 'lead' }),
      JSON.stringify({ type: 'request/header', data: { header: { tools: [{ name: 'bash' }, { name: 'read' }] } } }),
      JSON.stringify({ type: 'agent-preset/selected', data: { agentPreset: 'lead' } }),
      JSON.stringify({ type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } }),
    ].join('\n') + '\n')
    setState(runDir, { session_id: 'session-tr' })
    const summary = summarizeSessionLog(leadLog)
    assert.equal(summary.agentPreset, 'lead')
    assert.deepEqual(summary.tools?.map(tool => (typeof tool === 'string' ? tool : tool.name)), ['ask_user_question', 'present', 'analyst', 'critic', 'panelist', 'validator'])
    assert.equal(checkTrace(runDir).errors.some(error => error.startsWith('lead tool face missing')), false)

    const badLogDir = path.join(home, 'sessions/ws/session-badz')
    fs.mkdirSync(badLogDir, { recursive: true })
    fs.writeFileSync(path.join(badLogDir, 'session.v4.jsonl.zstd'), Buffer.from([0x28, 0xb5, 0x2f, 0xfd]))
    setState(runDir, { session_id: 'session-badz' })
    assert.doesNotThrow(() => diagnoseRun(runDir, { home }))
    const report = diagnoseRun(runDir, { home })
    assert.equal(report.smells.filter(smell => smell.kind === 'unreadable-session').length, 1)
  } finally {
    restoreDshHome(previousHome)
  }
})

test('v8 navigation matches its phase gates; migration, adopt, and missing start nest fail closed', () => {
  const root = tempDir('856')
  const v8State = { run_id: 'case-v8', run_type: 'quick_review', phase: 'simulated', status: 'draft_by_agent', run_schema_version: 8 }
  assert.deepEqual(nextGate(v8State as never).gates, phaseGates('quick_review', 'reviewed', 8))

  const ws = path.join(root, 'ws')
  const oldRun = path.join(ws, 'runs', 'case-v99')
  initRun({ runDir: oldRun, bpPath: BP, runType: 'quick_review', question: 'Launch in Q3?' })
  const stateFile = path.join(oldRun, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  delete state.run_schema_version
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2))
  const recordFile = path.join(oldRun, 'RUN_RECORD.md')
  fs.writeFileSync(recordFile, fs.readFileSync(recordFile, 'utf8').replace(/\| run_schema_version \| \d+ \|/, '| run_schema_version | 99 |'))
  assert.equal(checkAgentPack(oldRun).ok, false)
  assert.equal(checkRecord(oldRun).ok, false)
  const laundered = path.join(ws, 'runs', 'case-laundered')
  const migRes = bsim(['migrate-case', oldRun, laundered])
  assert.notEqual(migRes.status, 0)
  assert.equal(fs.existsSync(laundered), false)

  const goodRun = path.join(ws, 'runs', 'case-question')
  initRun({ runDir: goodRun, bpPath: BP, runType: 'quick_review', question: 'Launch in Q3?' })
  const goodStateFile = path.join(goodRun, 'state.json')
  const goodState = JSON.parse(fs.readFileSync(goodStateFile, 'utf8')) as Record<string, unknown>
  delete goodState.run_schema_version
  fs.writeFileSync(goodStateFile, JSON.stringify(goodState, null, 2))
  const migrated = path.join(ws, 'runs', 'case-migrated')
  const migratedResult = bsim(['migrate-case', goodRun, migrated])
  assert.equal(migratedResult.status, 0, migratedResult.stderr)
  assert.ok(fs.readFileSync(path.join(migrated, 'RUN.md'), 'utf8').includes('Launch in Q3?'))

  const archiveSource = path.join(root, '.archive')
  initRun({ runDir: archiveSource, bpPath: BP, runType: 'quick_review', question: 'q' })
  const adoptWs = path.join(root, 'adopt-ws')
  fs.mkdirSync(path.join(adoptWs, 'runs'), { recursive: true })
  const adoptRes = bsim(['adopt', archiveSource, '--workspace', adoptWs])
  assert.notEqual(adoptRes.status, 0)
  assert.equal(fs.existsSync(path.join(adoptWs, 'runs/.archive/state.json')), false)

  const startRes = bsim(['start', '--dsh', '/nonexistent/dsh-bin-xyz'], { DSH_HOME: path.join(root, 'start-home') })
  assert.notEqual(startRes.status, 0)
  assert.match(startRes.stderr, /bsim: start failed/)
})
