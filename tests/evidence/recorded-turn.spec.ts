import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { assertSessionFixtureVersion } from '../../vendor/dsh/packages/test-support/session-snapshot/lib/index.js'
import { at } from '../helpers/paths.ts'

/**
 * Static fixture-shape contract. It pins the projected `session.v4.jsonl`
 * (header, seq/time projection, `{{system}}`/`{{tools}}` tokens, answer, no
 * credential) so a fixture corruption or an accidental `refresh` rewrite fails
 * here. The request surface itself — prompt text and tool schemas — lives once,
 * in the pin owner's sidecars, and is pinned by
 * `tests/evidence/snapshot-manifests.spec.ts`; this file only asserts the
 * fixture carries the tokens. It does NOT run the host: runtime execution of
 * the same fixture through the real Lead assembly is
 * `tests/evidence/recorded-turn-replay.e2e.ts`.
 */

const FIXTURE = at('snapshots/session/lead-short/session.v4.jsonl')
const SCHEMA_SIDECAR = at('snapshots/session/lead-short/tool-schemas.expected.json')

interface TextBlock { type?: string; text?: string }
interface RowData {
  content?: TextBlock[]
  message?: { content?: TextBlock[] }
  header?: { tools?: unknown }
  provider?: string
  [key: string]: unknown
}
export interface SessionRow {
  type?: string
  version?: number
  agentPreset?: string
  surfaceOp?: string
  seq?: unknown
  time?: unknown
  data?: RowData
  [key: string]: unknown
}

function load(): SessionRow[] {
  return fs.readFileSync(FIXTURE, 'utf8').trim().split('\n').filter(Boolean)
    .map(line => JSON.parse(line) as SessionRow)
}

function rowOf(rows: SessionRow[], type: string): SessionRow {
  const row = rows.find(entry => entry.type === type)
  assert.ok(row, `fixture has no ${type} row`)
  return row
}

function messageText(message: { content?: TextBlock[] } | undefined) {
  return (message?.content ?? []).filter(part => part.type === 'text').map(part => part.text ?? '').join('\n')
}

/** The fixture contract; exported for the tamper tests below. */
export function inspect(rows: SessionRow[]) {
  const errors: string[] = []
  const header = rows.find(row => row.type === 'session')
  if (!header) errors.push('missing session header')
  else {
    if (header.version !== 4) errors.push(`header version ${header.version} is not 4`)
    if (header.agentPreset !== 'lead') errors.push(`header preset ${header.agentPreset} is not lead`)
  }
  for (const row of rows) {
    if ('seq' in row || 'time' in row) errors.push(`${row.type}: body seq/time envelope must be projected away`)
  }
  const messages = rows.filter(row => /^(system|user|assistant)\/message$/.test(row.type ?? ''))
  for (const message of messages) {
    if (message.surfaceOp !== 'append') errors.push(`${message.type}: surfaceOp must be append`)
  }
  const system = messages.find(row => row.type === 'system/message')
  const systemText = messageText(system?.data?.message)
  if (systemText !== '{{system}}') errors.push('system prompt must be the {{system}} token, not inline text')
  const request = rows.find(row => row.type === 'request/header')
  if (request?.data?.header?.tools !== '{{tools}}') errors.push('request tools must be the {{tools}} token, not inline schemas')
  const context = rows.find(row => row.type === 'request/context')
  if (context?.data?.provider !== 'deepseek-official') errors.push('provider is not deepseek-official')
  const assistant = messages.find(row => row.type === 'assistant/message')
  const answer = messageText(assistant?.data?.message)
  if (answer !== 'BIZSIM-LEAD-RECORD-OK') errors.push(`answer changed: ${JSON.stringify(answer)}`)
  if (/sk-[A-Za-z0-9]{20,}/.test(JSON.stringify(rows))) errors.push('fixture carries a credential-shaped string')
  return { errors, header, systemText, tools: request?.data?.header?.tools, answer }
}

const rows = load()

test('the recorded turn keeps its header, projection, and answer', () => {
  const raw = fs.readFileSync(FIXTURE, 'utf8')
  assert.equal(assertSessionFixtureVersion('session.v4.jsonl', raw), 4)
  const result = inspect(rows)
  assert.deepEqual(result.errors, [])
  assert.equal(result.header?.version, 4)
  assert.equal(result.answer, 'BIZSIM-LEAD-RECORD-OK')
})

test('the request surface lives in the sidecars, not the fixture', () => {
  // One home per fact: the fixture carries the tokens; the pin owner's
  // sidecar carries the tool schemas the tokens stand for.
  const result = inspect(rows)
  assert.equal(result.systemText, '{{system}}')
  assert.equal(result.tools, '{{tools}}')
  const schemas = (JSON.parse(fs.readFileSync(SCHEMA_SIDECAR, 'utf8')) as { initial: Array<{ name?: string }> }).initial.map(tool => tool.name)
  assert.ok(schemas.includes('panelist') && schemas.includes('validator'), 'the schema sidecar owns the tool face')
})

test('tampering the transcript goes red', () => {
  const clone = (): SessionRow[] => JSON.parse(JSON.stringify(rows)) as SessionRow[]
  const dropAnswer = clone()
  const dropRow = rowOf(dropAnswer, 'assistant/message')
  if (dropRow.data?.message) dropRow.data.message.content = []
  assert.match(inspect(dropAnswer).errors.join('; '), /answer changed/)

  const inlinePrompt = clone()
  const inlineRow = rowOf(inlinePrompt, 'system/message')
  if (inlineRow.data?.message) inlineRow.data.message.content = [{ type: 'text', text: 'You are BizSim Lead' }]
  assert.match(inspect(inlinePrompt).errors.join('; '), /system prompt must be the \{\{system\}\} token/)

  const addEnvelope = clone()
  const second = addEnvelope[1]
  if (second) second.seq = 0
  assert.match(inspect(addEnvelope).errors.join('; '), /seq\/time envelope/)

  const inlineTools = clone()
  const inlineHeader = rowOf(inlineTools, 'request/header')
  if (inlineHeader.data?.header) inlineHeader.data.header.tools = [{ name: 'panelist' }]
  assert.match(inspect(inlineTools).errors.join('; '), /request tools must be the \{\{tools\}\} token/)

  const secret = clone()
  const secretRow = rowOf(secret, 'user/message')
  const block = secretRow.data?.content?.[0]
  if (block) block.text = `${block.text ?? ''} sk-abcdefghijklmnopqrstuvwx`
  assert.match(inspect(secret).errors.join('; '), /credential-shaped/)
})
