import fs from 'node:fs'
import path from 'node:path'
import { briefStatus } from '../lib/brief.ts'
import { comparisonSet } from '../lib/decisions.ts'
import { caseFiles, isArtifactReadError, readJsonObject } from '../lib/read.ts'
import { readQuestionSafe } from '../lib/navigation.ts'
import { readState, type RunState } from '../lib/state.ts'
import { errorCodeOf, errorMessageOf } from '../lib/value.ts'
import { hasRunSetMarker, qualifiesAsRunSet, qualifiesAsWorkspace, readRunSetEntries, runSetDir } from '../lib/workspace.ts'
import { isRunDir, pendingHitl, portableProjectionText } from './projection.ts'
import type {
  CaseRunRow as SharedCaseRunRow,
  WorkspaceCasesRow as SharedWorkspaceCasesRow,
} from '../shared/contracts.ts'

/** The client-side workspace bound the cases route accepts. */
export const MAX_CASE_PATHS = 50

/** Optional configuration accepted by `readCases`. */
export interface ReadCasesOptions {
  readonly defaultWorkspacePath?: string | null | undefined
}

/** Summary row describing one BizSim run bundle inside a project workspace. */
export interface CaseRunRow extends SharedCaseRunRow {
  readonly isRun: true
  readonly slug: string
  readonly question: string | null
  readonly phase: string | null
  readonly status: string | null
  readonly updatedAt: string | null
  readonly ready: string | null
  readonly recommendation: string | null
  readonly session: 'linked' | 'unlinked'
  readonly sessionId: string | null
  readonly pending: string | null
  readonly error: string | null
}

/** Per-workspace summary row returned by `readCases`. */
export interface WorkspaceCasesRow extends SharedWorkspaceCasesRow {
  readonly path: string | null
  readonly isWorkspace: boolean
  readonly runs: CaseRunRow[]
  readonly error?: string | undefined
  readonly legacyRun?: boolean | undefined
  readonly isDefaultWorkspace?: boolean | undefined
  /** The posted path is a run set, not a project workspace. */
  readonly runSet?: boolean | undefined
  /** The project workspace a run set belongs to (its parent). */
  readonly workspace?: string | undefined
}

/** The derived readiness state & optional call recommendation, or nulls when unreadable. */
function briefMetaOf(runDir: string): {
  readonly ready: string | null
  readonly recommendation: string | null
  readonly error: string | null
} {
  try {
    const status = briefStatus(runDir)
    const readyState = status.readiness.state
    const canRecommend = readyState === 'ready' || readyState === 'ready_with_gaps'
    const unreadableBrief = status.readErrors?.[0]
      ?? (status.readiness.completeness === 'unreadable:brief'
        ? 'assessment/DECISION.json: unreadable or invalid JSON'
        : null)
    return {
      ready: readyState,
      recommendation: canRecommend ? (status.brief?.call?.recommendation ?? null) : null,
      error: unreadableBrief,
    }
  } catch (error) {
    const name = error instanceof Error ? error.name : undefined
    const code = errorCodeOf(error)
    if (name === 'GrammarError' || name === 'SyntaxError'
      || code === 'ENOENT' || code === 'ENOTDIR' || code === 'EISDIR' || code === 'EACCES') {
      return {
        ready: null,
        recommendation: null,
        error: code === 'ENOENT' ? null : `assessment/DECISION.json: ${errorMessageOf(error)}`,
      }
    }
    throw error
  }
}

function checkCaseArtifactReadErrors(runDir: string): string | null {
  const basisRes = readJsonObject(runDir, 'basis/basis.json')
  if (basisRes.status !== 'absent' && !basisRes.ok) {
    return `basis/basis.json: ${basisRes.error.message}`
  }
  const researchRes = readJsonObject(runDir, 'research/plan.json')
  if (researchRes.status !== 'absent' && !researchRes.ok) {
    return `research/plan.json: ${researchRes.error.message}`
  }
  const files = caseFiles(runDir)
  const verdictsDir = path.join(runDir, 'panel/verdicts')
  let verdictsKind: string
  try {
    verdictsKind = files.kind(verdictsDir)
  } catch (error) {
    if (isArtifactReadError(error)) return `panel/verdicts: ${errorMessageOf(error)}`
    throw error
  }
  if (verdictsKind === 'unreadable') return 'panel/verdicts: unreadable'
  if (verdictsKind === 'dir') {
    let entries: string[]
    try {
      entries = files.list(verdictsDir)
    } catch (error) {
      if (isArtifactReadError(error)) return `panel/verdicts: ${errorMessageOf(error)}`
      throw error
    }
    for (const name of entries) {
      if (!name.endsWith('.json')) continue
      const res = readJsonObject(runDir, `panel/verdicts/${name}`)
      if (res.status !== 'absent' && !res.ok) {
        return `panel/verdicts/${name}: ${res.error.message}`
      }
    }
  }
  return null
}

/**
 * Read one workspace run directory as a case row. `readWorkspace` pre-filters
 * entries with `isRunDir` and handles workspace-level `isRunDir`; an unreadable
 * ledger degrades this row (with `error`) instead of rejecting the whole cases request.
 */
function readCase(pathValue: string): CaseRunRow {
  const runDir = path.resolve(pathValue)
  let state: RunState | null = null
  let error: string | null = null
  try {
    state = readState(runDir)
  } catch (failure) {
    error = errorMessageOf(failure)
  }
  let pending = null
  if (state) {
    const ledgerErrors: string[] = []
    // Read the ledger for every run: a closed case with a corrupt DECISIONS.md
    // must not look healthy just because no pending ask reads it.
    try {
      comparisonSet(runDir)
    } catch (failure) {
      if (isArtifactReadError(failure)) ledgerErrors.push(`decisions/DECISIONS.md: ${errorMessageOf(failure)}`)
      else throw failure
    }
    try {
      pending = pendingHitl(runDir, state, ledgerErrors)
    } catch (failure) {
      error = error ?? errorMessageOf(failure)
    }
    // The pending prompt swallows an unreadable ledger to stay renderable; the
    // row still has to name what it could not read.
    const unreadableLedger = ledgerErrors.find(line => /^decisions\/DECISIONS\.md:/.test(line))
    const artifactError = checkCaseArtifactReadErrors(runDir)
    error = error ?? unreadableLedger ?? artifactError ?? null
  }
  const briefMeta = briefMetaOf(runDir)
  error = error ?? briefMeta.error ?? null
  return {
    path: runDir,
    isRun: true,
    slug: state?.run_id ?? path.basename(runDir),
    question: readQuestionSafe(runDir),
    phase: state?.phase ?? null,
    status: state?.status ?? null,
    updatedAt: state?.updated_at ?? null,
    ready: briefMeta.ready,
    recommendation: briefMeta.recommendation,
    session: state?.session_id ? 'linked' : 'unlinked',
    sessionId: state?.session_id ?? null,
    pending: pending ? pending.type : (state?.status === 'human_review_needed' && state.phase !== 'closed' ? 'human_review' : null),
    error: error === null ? null : portableProjectionText(runDir, error),
  }
}

/**
 * Read one client-posted project workspace and its runs.
 *
 * A workspace whose `runs` directory cannot be read (permissions, a dead mount)
 * degrades to its own error row instead of failing the whole batch: the other
 * workspaces' cases must still render. A symlinked or non-directory run set
 * stays a refusal — that is a payload/exposure problem, not a read failure.
 */
function readWorkspace(pathValue: unknown, defaultWorkspaceDir: string | null = null): WorkspaceCasesRow {
  if (typeof pathValue !== 'string') {
    return { path: null, isWorkspace: false, runs: [], error: 'workspace must be an absolute path' }
  }
  if (!path.isAbsolute(pathValue)) {
    return { path: pathValue, isWorkspace: false, runs: [], error: 'workspace must be an absolute path' }
  }
  const dir = path.resolve(pathValue)
  if (isRunDir(dir)) {
    return { path: dir, isWorkspace: false, runs: [], legacyRun: true }
  }
  // A run set opened as a workspace is the one input the read model used to
  // misread: name it (and the project it belongs to) instead of answering an
  // empty workspace, matching `/bizsim/projection`'s `run-set-as-workspace`.
  if (qualifiesAsRunSet(dir) && !qualifiesAsWorkspace(dir)) {
    return { path: dir, isWorkspace: false, runs: [], runSet: true, workspace: path.dirname(dir) }
  }
  // The run set is a real directory inside the workspace; `runSetDir` refuses a
  // symlink or non-directory, and `readCases` lets that refusal reach the route.
  const runsDir = runSetDir(dir)
  let entries: fs.Dirent[]
  try {
    entries = readRunSetEntries(runsDir)
  } catch (error) {
    const code = errorCodeOf(error)
    if (code !== 'EACCES' && code !== 'EPERM' && code !== 'EIO') throw error
    return { path: dir, isWorkspace: true, runs: [], error: 'runs directory is unreadable' }
  }
  const runs = entries
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'))
    .map(entry => path.join(runsDir, entry.name))
    .filter(isRunDir)
    .map(readCase)
  const marked = hasRunSetMarker(runsDir)
  const isWorkspace = marked || runs.length > 0
  const isDefaultWorkspace = !isWorkspace && Boolean(defaultWorkspaceDir) && dir === defaultWorkspaceDir
  return isDefaultWorkspace
    ? { path: dir, isWorkspace: false, runs, isDefaultWorkspace: true }
    : { path: dir, isWorkspace, runs }
}

/** Read the client-posted project paths, in order; no browser root walk. */
export function readCases(paths: readonly unknown[], options: ReadCasesOptions = {}): WorkspaceCasesRow[] {
  const defaultWorkspaceDir = typeof options.defaultWorkspacePath === 'string' && path.isAbsolute(options.defaultWorkspacePath)
    ? path.resolve(options.defaultWorkspacePath)
    : null
  return paths.map((value) => {
    try {
      return readWorkspace(value, defaultWorkspaceDir)
    } catch (error) {
      const code = errorCodeOf(error)
      if (code !== 'EACCES' && code !== 'EPERM' && code !== 'EIO') throw error
      const resolved = typeof value === 'string' && path.isAbsolute(value) ? path.resolve(value) : null
      return { path: resolved, isWorkspace: true, runs: [], error: 'runs directory is unreadable' }
    }
  })
}
