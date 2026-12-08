import { onTestFinished, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as zlib from 'node:zlib'
import { startMockLlmServer } from '../../../vendor/dsh/packages/test-support/llm-mock-server/lib/index.js'
import {
  diagnoseExportZip,
  diagnoseRun,
  formatDiagnosisReport,
} from '../../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts'
import { newState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { errorMessage } from '../../../checks/gates/lib.ts'

function crc32(buf: Buffer) {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i]!
    for (let j = 0; j < 8; j += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return (crc ^ 0xffffffff) >>> 0
}

function buildZip(entries: { name: string; content: string }[]) {
  const localChunks = []
  const centralChunks = []
  let offset = 0
  for (const { name, content } of entries) {
    const nameBuf = Buffer.from(name, 'utf8')
    const rawBuf = Buffer.from(content, 'utf8')
    const compressed = zlib.deflateRawSync(rawBuf)
    const crc = crc32(rawBuf)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(rawBuf.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    localChunks.push(local, nameBuf, compressed)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(8, 10)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(compressed.length, 20)
    central.writeUInt32LE(rawBuf.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt32LE(offset, 42)
    centralChunks.push(central, nameBuf)
    offset += local.length + nameBuf.length + compressed.length
  }
  const centralSize = centralChunks.reduce((sum, buf) => sum + buf.length, 0)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralSize, 12)
  eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([...localChunks, ...centralChunks, eocd])
}

async function consumeMessagesRequest(baseURL: string) {
  try {
    const res = await fetch(`${baseURL}/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'mock-model', messages: [{ role: 'user', content: 'hi' }] }),
    })
    const text = await res.text()
    return { status: res.status, text, transportError: null }
  } catch (error) {
    return { status: null, text: '', transportError: errorMessage(error) }
  }
}

test('trajectory-diagnose reports interrupted/incomplete LLM streams accurately without crashing', async () => {
  const observedEvents: Array<{ type?: string; behavior?: string }> = []
  const server = await startMockLlmServer({
    sequence: ['partial_disconnect', 'stream_eof', 'malformed_json'],
    partialText: 'Analyzing basis table...',
    chunkSize: 8,
    chunkDelayMs: 1,
    disconnectDelayMs: 2,
    onEvent: (event: { type?: string; behavior?: string }) => observedEvents.push(event),
  })
  onTestFinished(() => { server.close() })

  const firstAttempt = await consumeMessagesRequest(server.baseURL)
  const secondAttempt = await consumeMessagesRequest(server.baseURL)
  const thirdAttempt = await consumeMessagesRequest(server.baseURL)
  assert.ok(
    firstAttempt.transportError !== null || firstAttempt.text.includes('Analyzing basis table'),
    'partial_disconnect must drop mid-stream after partial chunk or reset',
  )
  assert.match(secondAttempt.text, /message_start/)
  assert.match(thirdAttempt.text, /\{not-json/)
  assert.deepEqual(
    observedEvents.filter(e => e.type === 'result').map(e => e.behavior),
    ['partial_disconnect', 'stream_eof', 'malformed_json'],
  )

  // Translate those interrupted stream outcomes into an incomplete DSH session.v4.jsonl
  // (mid-step retry, dangling tool/call without tool/result, turn/aborted, plus a truncated trailing line).
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-diag-int-home-'))
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-diag-int-ws-'))
  onTestFinished(() => {
    fs.rmSync(home, { recursive: true, force: true })
    fs.rmSync(workspace, { recursive: true, force: true })
  })

  const runDir = path.join(workspace, 'runs', 'case-interrupted')
  const leadId = 'session-lead-interrupted'
  const baseTime = Date.parse('2026-11-29T10:00:00.000Z')
  const tAt = (sec: number) => baseTime + sec * 1000

  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({
    ...newState({ runId: 'case-interrupted', runType: 'quick_review', bpSha256: 'b'.repeat(64) }),
    phase: 'framed',
    session_id: leadId,
  }))

  const events = [
    { type: 'session', id: leadId, version: 4, createdAt: tAt(0), cwd: workspace, agentPreset: 'lead', origin: 'user', delegationDepth: 0 },
    { type: 'turn/start', seq: 1, time: tAt(1), data: { turn: 1 } },
    { type: 'step/start', seq: 2, time: tAt(1), data: { turn: 1, step: 1 } },
    { type: 'llm/retry', seq: 3, time: tAt(2), data: { attempt: 1, reason: 'partial_disconnect' } },
    { type: 'llm/retry', seq: 4, time: tAt(3), data: { attempt: 2, reason: 'stream_eof' } },
    { type: 'assistant/message', seq: 5, time: tAt(4), data: { turn: 1, step: 1, message: { role: 'assistant', content: [{ type: 'text', text: 'Partial check' }] }, usage: { inputTokens: 500, outputTokens: 25 } } },
    { type: 'tool/call', seq: 6, time: tAt(5), data: { turn: 1, step: 1, callId: 'call-dangling', name: 'read', arguments: JSON.stringify({ path: `${runDir}/basis/BASIS.md` }) } },
    { type: 'turn/aborted', seq: 7, time: tAt(6), data: { turn: 1, reason: 'malformed_json' } },
  ]
  const rawLog = `${events.map(e => JSON.stringify(e)).join('\n')}\n{"type":"turn/end","truncated":`

  const bucket = path.join(home, 'sessions', '--interrupted-ws--')
  fs.mkdirSync(path.join(bucket, leadId), { recursive: true })
  fs.writeFileSync(path.join(bucket, leadId, 'session.v4.jsonl'), rawLog, 'utf8')

  const runReport = diagnoseRun(runDir, { home })
  assert.equal(runReport.sessions.length, 1)
  const lead = runReport.sessions[0]
  assert.equal(lead!.turnEnded, false, 'aborted/incomplete stream must report turnEnded=false')
  assert.equal(lead!.turns, 0)
  assert.equal(lead!.steps, 0)
  assert.equal(lead!.retries, 2)
  assert.equal(lead!.aborted, 1)
  assert.equal(lead!.toolCalls, 1)
  assert.equal(lead!.toolErrors, 0, 'dangling tool/call without tool/result must not invent a tool error')
  assert.equal(lead!.usage.inputTokens, 500)
  assert.equal(lead!.usage.outputTokens, 25)

  const zipPath = path.join(workspace, 'interrupted.zip')
  fs.writeFileSync(zipPath, buildZip([{ name: 'session.v4.jsonl', content: rawLog }]))
  const zipReport = diagnoseExportZip(zipPath)
  assert.equal(zipReport.totals.retries, 2)
  assert.equal(zipReport.totals.aborted, 1)
  assert.equal(zipReport.sessions[0]!.turnEnded, false)

  const formatted = formatDiagnosisReport(runReport)
  assert.match(formatted, /case-interrupted/)
  assert.match(formatted, /retries: 2/)
})
