import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readEvents, readSessionHeader, summarizeSessionLog } from '../../../packages/bizsim-pack/src/lib/session-log.ts'
import { ROOT } from '../../helpers/paths.ts'

interface ReplayContentPart {
  text?: string
}

interface ReplayEvent {
  type: string
  data?: {
    header?: { tools?: Array<{ name: string }>; config?: { provider?: string } }
    message?: { content?: ReplayContentPart[] }
  } | undefined
}

const FIXTURE = path.join(ROOT, 'tests/fixtures/session/lead-l1.v4.jsonl')

test('the session header rebuilds the preset and cwd', () => {
  const header = readSessionHeader(FIXTURE)
  assert.equal(header!.id, 'session-fixture-l1')
  assert.equal(header!.agentPreset, 'lead')
  assert.equal(header!.cwd, '/fixture/l1-workspace')
})

test('the model-visible request rebuilds from the recorded events', () => {
  const events: ReplayEvent[] = readEvents(FIXTURE).map(event => ({
    type: String(event.type),
    data: event.data as ReplayEvent['data'],
  }))
  assert.deepEqual(
    events.map(event => event.type),
    ['session', 'system/message', 'request/header', 'assistant/message', 'turn/end'],
  )

  const request = events.find(event => event.type === 'request/header')
  assert.deepEqual(
    request!.data?.header?.tools?.map(tool => tool.name),
    ['ask_user_question', 'present', 'spawn_teammate', 'bash', 'skill'],
  )
  assert.equal(request!.data?.header?.config?.provider, 'fixture')

  const system = events.find(event => event.type === 'system/message')
  const systemText = system!.data?.message?.content?.map(part => part.text ?? '').join('') ?? ''
  assert.match(systemText, /You are an AI agent powered by DeepSeek Harness/)
  assert.match(systemText, /BizSim 的推演主编/)

  const assistant = events.find(event => event.type === 'assistant/message')
  assert.equal(assistant!.data?.message?.content?.[0]?.text, 'BIZSIM-L1-OK')
})

test('a later seat selection outranks the creation header', () => {
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-preset-'))
  const file = path.join(runDir, 'session.v4.jsonl')
  const events = [
    { type: 'session', version: 4, id: 'session-seat-0001', cwd: runDir, agentPreset: 'standard' },
    { type: 'agent-preset/selected', seq: 4, data: { agentPreset: 'lead' } },
    { type: 'turn/end', seq: 5 },
  ]
  fs.writeFileSync(file, `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  try {
    assert.equal(readSessionHeader(file)!.agentPreset, 'standard')
    assert.equal(summarizeSessionLog(file).agentPreset, 'lead')
  } finally {
    fs.rmSync(runDir, { recursive: true, force: true })
  }
})

test('the summary agrees with the rebuilt facts', () => {
  const summary = summarizeSessionLog(FIXTURE)
  assert.equal(summary.agentPreset, 'lead')
  assert.equal(summary.cwd, '/fixture/l1-workspace')
  assert.equal(summary.eventCount, 5)
  assert.equal(summary.lastAssistant, 'BIZSIM-L1-OK')
})
