#!/usr/bin/env node
/**
 * Read one DSH session log and summarize the model-visible surface.
 *
 * This is the raw-trace inspection path: it reads `$DSH_HOME/sessions/...`,
 * decodes native zstd frames, and reports event types, request tools, system
 * text, assistant text, and turn completion. It does not create or drive a
 * session.
 *
 * Usage:
 *   DSH_HOME="$PWD/runtime/harness-home" node probes/session/session-trace-probe.ts --session session-…
 */
import { findSessionDir, resolveSessionLog, summarizeSessionLog } from './session-log.ts'

function flag(name: string, fallback: string | null): string | null {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback
}

const sessionId = flag('--session', null)
if (!sessionId) {
  console.error('session-trace-probe: missing --session')
  process.exit(2)
}
const dir = findSessionDir(sessionId)
if (!dir) throw new Error(`session dir not found for ${sessionId} under DSH_HOME/sessions`)
const logPath = resolveSessionLog(dir)
if (!logPath) throw new Error(`session log not found in ${dir}`)
const summary = summarizeSessionLog(logPath)
console.log(JSON.stringify({
  sessionId,
  logPath,
  eventCount: summary.eventCount,
  agentPreset: summary.agentPreset,
  types: summary.types,
  tools: summary.tools.map(tool => typeof tool === 'string' ? tool : tool.name).filter(Boolean),
  turnEnded: summary.turnEnded,
  systemHasBizSim: /BizSim|推演主编|商业推演/.test(summary.systemText),
  systemPreview: summary.systemText.slice(0, 300),
  assistantPreview: summary.assistantText.slice(0, 500),
}, null, 2))
