import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { attachSession, findWorkspaceSessions, traceFacts, traceRun } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { freshRun, withHome } from '../../helpers/run.ts'

test('traceRun projects symptoms from a real session log', () => {
  const runDir = freshRun({ type: 'quick_review' })
  withHome(undefined, () => attachSession(runDir, 'session-trace-0001'))
  const home = path.join(path.dirname(runDir), 'home')
  const dir = path.join(home, 'sessions', '--group--', 'session-trace-0001')
  fs.mkdirSync(dir, { recursive: true })
  const events = [
    { type: 'session', id: 'session-trace-0001', agentPreset: 'lead', cwd: runDir },
    { type: 'system/message', data: { message: { content: [{ type: 'text', text: '你是 BizSim 的推演主编（Lead）。' }] } } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
    { type: 'tool/result', data: { message: { isError: true, content: [{ type: 'text', text: 'missing file: basis.json' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'Could not read the basis.' }] } } },
    { type: 'turn/end' },
  ]
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')

  const text = withHome(home, () => traceRun(runDir))
  assert.match(text, /## Execution symptoms/)
  assert.match(text, /session cwd: this case/)
  assert.ok(!text.includes(runDir), 'TRACE must not write an absolute case path')
  assert.match(text, /tool errors: 1/)
  assert.match(text, /missing file: basis\.json/)
  assert.match(text, /Could not read the basis/)
  assert.ok(text.indexOf('## Execution symptoms') < text.indexOf('## Human decisions'))

  const facts = withHome(home, () => traceFacts(runDir))
  assert.equal(facts.summary!.counts.toolErrors, 1)
  assert.match(facts.summary!.lastError ?? '', /basis\.json/)
})

function writeSession(home: string, sessionId: string, cwd: string, workingDirectory: string | null = null) {
  const dir = path.join(home, 'sessions', '--group--', sessionId)
  fs.mkdirSync(dir, { recursive: true })
  const events = [
    { type: 'session', id: sessionId, agentPreset: 'lead', cwd },
    ...(workingDirectory ? [{ type: 'working-directory/change', data: { cwd: workingDirectory } }] : []),
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'ok' }] } } },
    { type: 'turn/end' },
  ]
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
}

test('findWorkspaceSessions separates linked from sibling sessions by log cwd', () => {
  const runDir = freshRun({ type: 'quick_review' })
  withHome(undefined, () => attachSession(runDir, 'session-linked-0001'))
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-orphans-'))
  writeSession(home, 'session-linked-0001', runDir)
  writeSession(home, 'session-sibling-0002', runDir)
  writeSession(home, 'session-elsewhere-0003', path.join(path.dirname(runDir), 'other-run'))

  const sessions = withHome(home, () => findWorkspaceSessions(runDir))
  assert.deepEqual(sessions.map(session => session.id).sort(), ['session-linked-0001', 'session-sibling-0002'])
  const orphanIds = sessions.filter(session => session.id !== 'session-linked-0001').map(session => session.id)
  assert.deepEqual(orphanIds, ['session-sibling-0002'])
})

test('findWorkspaceSessions sees modern project-workspace sessions and skips another run', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const workspace = path.dirname(path.dirname(runDir))
  const otherRun = path.join(path.dirname(runDir), 'case-other')
  withHome(undefined, () => attachSession(runDir, 'session-modern-0001'))
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-orphans-modern-'))
  writeSession(home, 'session-modern-0001', workspace, runDir)
  writeSession(home, 'session-unbound-0002', workspace)
  writeSession(home, 'session-other-run-0003', workspace, otherRun)
  writeSession(home, 'session-outside-0004', fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-outside-')))

  const sessions = withHome(home, () => findWorkspaceSessions(runDir))
  assert.deepEqual(
    sessions.map(session => session.id).sort(),
    ['session-modern-0001', 'session-unbound-0002'],
    'a workspace-bound session (R-020) has cwd = project workspace; another run\'s session must not appear',
  )
})

test('childSessionsForRun reports missing and unreadable-header cataloged children as unavailable', async () => {
  const { childSessionsForRun } = await import('../../../packages/bizsim-pack/src/lib/trace.ts')
  const runDir = freshRun({ type: 'quick_review' })
  const workspace = path.dirname(path.dirname(runDir))
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-trace-children-'))
  const leadId = 'session-lead-children'
  const missingId = '22222222-2222-4222-8222-222222222222'
  const badHeaderId = '33333333-3333-4333-8333-333333333333'
  const leadDir = path.join(home, 'sessions', '--ws--', leadId)
  const badHeaderDir = path.join(home, 'sessions', '--ws--', badHeaderId)
  fs.mkdirSync(leadDir, { recursive: true })
  fs.mkdirSync(badHeaderDir, { recursive: true })
  fs.writeFileSync(path.join(badHeaderDir, 'session.v4.jsonl'), '{not valid json\n', 'utf8')
  const leadEvents = [
    { type: 'session', id: leadId, cwd: workspace, agentPreset: 'lead' },
    { type: 'subagent/catalog', data: { childId: missingId, mode: 'one-shot' } },
    { type: 'subagent/catalog', data: { childId: badHeaderId, mode: 'one-shot' } },
    { type: 'subagent/catalog', data: { childId: '44444444-4444-4444-8444-444444444444', mode: 'external' } },
  ]
  fs.writeFileSync(path.join(leadDir, 'session.v4.jsonl'), `${leadEvents.map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
  const children = withHome(home, () => childSessionsForRun(runDir, leadId))
  const missing = children.find(c => c.id === missingId)
  const badHeader = children.find(c => c.id === badHeaderId)
  assert.ok(missing?.unavailable, 'missing cataloged child must be reported as unavailable')
  assert.ok(badHeader?.unavailable, 'unreadable-header cataloged child must be reported as unavailable')
  assert.equal(children.find(c => c.id === '44444444-4444-4444-8444-444444444444'), undefined)
})
