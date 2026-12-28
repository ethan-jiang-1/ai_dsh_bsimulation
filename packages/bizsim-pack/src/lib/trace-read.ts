import path from 'node:path'
import { canonicalPath, type ContainedPath } from './paths.ts'
import { readJsonObject } from './read.ts'
import {
  childSessionCandidates,
  readSessionHeader,
  resolveSessionLog,
  summarizeSessionLog,
  type SessionEventRecord,
  type SessionSummary,
} from './session-log.ts'
import { errorMessageOf, isRecord } from './value.ts'

export const SUMMARY_FILE = 'logs/session-summary.json'

export interface WorkspaceKeys {
  readonly runPath: string
  readonly workspace: string
  readonly runKey: ContainedPath
  readonly workspaceKey: ContainedPath
}

export type TraceSummarySnapshot = Pick<
  SessionSummary,
  | 'eventCount'
  | 'skippedLines'
  | 'counts'
  | 'lastAssistant'
  | 'lastError'
  | 'agentPreset'
  | 'cwd'
  | 'workingDirectory'
  | 'parentSession'
  | 'origin'
  | 'delegationDepth'
  | 'label'
  | 'turnEnded'
  | 'lastTurnOutcome'
  | 'goal'
>

export interface ChildSessionRecord {
  readonly id: string
  readonly agentPreset: string | null
  readonly delegationDepth: number | null
  readonly label: string | null
  readonly unavailable: string | null
  readonly turnEnded: boolean
  readonly lastTurnOutcome: string | null
  readonly aborted: number
  readonly hasAssistantText: boolean
}

export interface FrozenTraceRecord {
  readonly schema: number
  readonly frozen_at: string
  readonly source?: { readonly session_id?: string | null; readonly log?: string | null; readonly preset?: string | null } | undefined
  readonly summary: TraceSummarySnapshot
  readonly childSessions?: readonly ChildSessionRecord[] | undefined
}

export function workspaceKeysOf(runDir: string): WorkspaceKeys {
  const runPath = path.resolve(runDir)
  const parent = path.dirname(runPath)
  const workspace = path.basename(parent) === 'runs' ? path.dirname(parent) : parent
  return {
    runPath,
    workspace,
    runKey: canonicalPath(runPath),
    workspaceKey: canonicalPath(workspace),
  }
}

export function stringField(record: SessionEventRecord | null, key: string): string | null {
  if (!record) return null
  const val = record[key]
  return typeof val === 'string' ? val : null
}

export function intField(record: SessionEventRecord | null, key: string): number | null {
  if (!record) return null
  const val = record[key]
  return typeof val === 'number' && Number.isInteger(val) ? val : null
}

/**
 * Child sessions of one linked Lead, filtered by `parentSession` and
 * `origin: subagent`. Candidates come strictly from the parent session's own
 * `subagent/catalog` events, so the read is bounded by this case rather than by
 * the DSH home. A readable header with an unreadable body is returned as
 * `unavailable`, not omitted; the caller decides whether that is a warning.
 */
export function childSessionsForRun(runDir: string, leadSessionId: unknown): ChildSessionRecord[] {
  if (typeof leadSessionId !== 'string' || leadSessionId.trim() === '') return []
  const { runKey, workspaceKey } = workspaceKeysOf(runDir)
  let candidates: { name: string; dir: string }[] = []
  try {
    candidates = childSessionCandidates(leadSessionId, { includeMissing: true })
  } catch {
    // bizsim-lint-allow no-silent-error-collapse: child-session lookup returns empty list when DSH_HOME is unset
    return []
  }
  const children: ChildSessionRecord[] = []
  for (const candidate of candidates) {
    const unavailableChild = (reason: string): ChildSessionRecord => ({
      id: candidate.name, agentPreset: null, delegationDepth: null, label: null, unavailable: reason,
      turnEnded: false, lastTurnOutcome: null, aborted: 0, hasAssistantText: false,
    })
    if (!candidate.dir) {
      children.push(unavailableChild('session directory missing'))
      continue
    }
    const log = resolveSessionLog(candidate.dir)
    if (!log) {
      children.push(unavailableChild('session log unavailable'))
      continue
    }
    let header: SessionEventRecord | null = null
    try {
      header = readSessionHeader(log)
    } catch (cause) {
      children.push(unavailableChild(errorMessageOf(cause)))
      continue
    }
    if (!header) {
      children.push(unavailableChild('session header unreadable or missing'))
      continue
    }
    if (header.origin !== 'subagent' || header.parentSession !== leadSessionId) continue
    if (typeof header.cwd !== 'string') continue
    const cwdKey = canonicalPath(header.cwd)
    if (cwdKey !== runKey && cwdKey !== workspaceKey) continue
    let summary: SessionSummary | null = null
    let error: string | null = null
    try {
      summary = summarizeSessionLog(log)
    } catch (cause) {
      error = errorMessageOf(cause)
    }
    // A child's header cwd is inherited from the parent; the directory it actually
    // ran in is its working-directory change. A workspace child bound to another
    // run belongs to that run, exactly as findWorkspaceSessions decided before the
    // candidate set moved to the parent's catalog.
    if (cwdKey !== runKey && typeof summary?.workingDirectory === 'string'
      && canonicalPath(summary.workingDirectory) !== runKey) continue
    children.push({
      id: candidate.name,
      agentPreset: summary?.agentPreset ?? stringField(header, 'agentPreset'),
      delegationDepth: summary?.delegationDepth ?? intField(header, 'delegationDepth'),
      label: summary?.label ?? null,
      unavailable: error,
      turnEnded: summary ? summary.turnEnded : false,
      lastTurnOutcome: summary?.lastTurnOutcome ?? null,
      aborted: summary?.counts.aborted ?? 0,
      hasAssistantText: Boolean(summary?.assistantText.trim()),
    })
  }
  return children
}

function isFrozenTraceRecord(record: Record<string, unknown>): record is Record<string, unknown> & FrozenTraceRecord {
  if (record.schema !== 1 || !isRecord(record.summary)) return false
  const summary = record.summary
  if (typeof summary.eventCount !== 'number' || typeof summary.skippedLines !== 'number') return false
  if (!isRecord(summary.counts)) return false
  return typeof summary.counts.turns === 'number' && typeof summary.counts.steps === 'number'
}

/** The frozen summary of a closed run, or null when none was taken. */
export function readTraceSummary(runDir: string): FrozenTraceRecord | null {
  const res = readJsonObject(runDir, SUMMARY_FILE)
  if (!res.ok) return null
  const record = res.value
  return isFrozenTraceRecord(record) ? record : null
}
