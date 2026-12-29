import { normalizePath } from './store.ts'
import { tr } from './style.ts'
import {
  asList,
  isArrayOf,
  type CaseRunRow,
  type CaseWorkspaceGroupRow,
  type JoinedCaseItem,
  type SessionsSnapshot,
  type Translator,
  type WorkspaceItem,
  type WorkspacesSnapshot,
} from './types.ts'

export function caseReadiness(t: Translator | undefined | null, ready: unknown): string {
  if (ready === true) return tr(t, 'readiness.ready')
  if (ready === false) return tr(t, 'readiness.not_ready')
  if (typeof ready === 'string' && ready !== '') return tr(t, `readiness.${ready}`, ready)
  return '—'
}

export function caseQuestion(t: Translator | undefined | null, question: unknown): string {
  const q = typeof question === 'string' ? question.trim() : ''
  if (!q || q === '(H0 pending)') return tr(t, 'cases.pendingQuestion')
  return q
}

function isEmptyDefaultBsimWorkspace(pathValue: string, row: CaseWorkspaceGroupRow | null | undefined): boolean {
  if (!row || row.error || row.legacyRun || !isArrayOf(row.runs) || row.runs.length > 0) return false
  if (row.isDefaultWorkspace === true) return true
  const parts = (pathValue || '').replace(/\\/g, '/').replace(/\/+$/, '').split('/')
  return parts[parts.length - 1] === 'default-bsim-workspace' && parts[parts.length - 2] === 'deepseek-harness'
}

export function joinCases(
  items: readonly WorkspaceItem[],
  rows: readonly CaseWorkspaceGroupRow[],
  paths: readonly string[],
): { cases: JoinedCaseItem[]; notRun: number; workspaceCount: number } {
  const byPath: Record<string, CaseWorkspaceGroupRow> = {}
  const posted: Record<string, boolean> = {}
  for (const row of rows) {
    const rowPath = normalizePath(row.path)
    if (rowPath) byPath[rowPath] = row
  }
  for (const p of paths) posted[p] = true
  const cases: JoinedCaseItem[] = []
  let notRun = 0
  const caseWorkspaces: Record<string, boolean> = {}
  const seen: Record<string, boolean> = {}
  for (const item of items) {
    const itemPath = normalizePath(item.path)
    if (!itemPath || !posted[itemPath] || seen[itemPath]) continue
    seen[itemPath] = true
    const row = byPath[itemPath]
    if (!row) continue
    if (!row.isWorkspace || !isArrayOf(row.runs)) {
      if (!isEmptyDefaultBsimWorkspace(itemPath, row)) notRun += 1
      continue
    }
    if (row.error) {
      // A workspace whose run set could not be read is a degraded row, not an
      // empty one: dropping it here rendered "no cases yet" and offered to start
      // a new case in a directory that already holds some (BUG-769).
      cases.push({ workspace: item, row: { path: itemPath, error: row.error } })
      continue
    }
    if (row.runs.length > 0) caseWorkspaces[itemPath] = true
    for (const run of row.runs) {
      cases.push({ workspace: item, row: run })
    }
  }
  cases.sort((left, right) => (right.row.updatedAt ?? '').localeCompare(left.row.updatedAt ?? ''))
  return { cases, notRun, workspaceCount: Object.keys(caseWorkspaces).length }
}

export function isClosedCaseRow(row?: CaseRunRow | null): boolean {
  return Boolean(row && (row.phase === 'closed' || row.status === 'superseded'))
}

/**
 * Check whether a linked session ID is currently live in DSH stores
 * (`!archived && summary && summary.blank === false && !summary.archived`).
 */
export function isLinkedSessionLive(
  sessionSnapshot: SessionsSnapshot | null | undefined,
  listed: WorkspacesSnapshot | null | undefined,
  sessionId?: string | null,
): boolean {
  if (typeof sessionId !== 'string' || !sessionId) return false
  const archived = asList(listed?.archivedSessionIds)
  if (archived.includes(sessionId)) return false
  const byId = sessionSnapshot?.byId
  if (!byId) return false
  const summary = byId[sessionId]
  return Boolean(summary && summary.blank === false && !summary.archived)
}

/**
 * Shared liveness verdict for a case row: `'live' | 'stale' | 'unlinked'`.
 */
export function sessionLivenessOf(
  row: CaseRunRow | null | undefined,
  sessionSnapshot: SessionsSnapshot | null | undefined,
  listed: WorkspacesSnapshot | null | undefined,
): 'live' | 'stale' | 'unlinked' {
  if (!row || row.session === 'unlinked' || !row.sessionId) return 'unlinked'
  const archived = asList(listed?.archivedSessionIds)
  if (archived.includes(row.sessionId)) return 'stale'
  const byId = sessionSnapshot?.byId
  if (!sessionSnapshot || !byId) return row.session === 'linked' ? 'live' : 'unlinked'
  const summary = byId[row.sessionId]
  if (summary) {
    return summary.blank !== true && !summary.archived ? 'live' : 'stale'
  }
  const hasLoadedRoster = isArrayOf(sessionSnapshot.ids)
    || sessionSnapshot.phase === 'ready'
    || Object.keys(byId).length > 0
  return hasLoadedRoster ? 'stale' : (row.session === 'linked' ? 'live' : 'unlinked')
}

export function unreadableRowHint(t: Translator | undefined | null, row?: CaseRunRow | null): string {
  const err = row?.error ?? ''
  if (/^decisions\/DECISIONS\.md:/i.test(err)) return tr(t, 'cases.unreadableDecisionsHint')
  if (/^(?:basis|research|panel|assessment)\//i.test(err)) return tr(t, 'cases.unreadableArtifactHint')
  return tr(t, 'cases.unreadableHint')
}

export function rowNeedsHuman(row?: CaseRunRow | null): boolean {
  if (!row || row.status === 'superseded') return false
  return Boolean(row.pending || (!isClosedCaseRow(row) && row.status === 'human_review_needed'))
}

export interface GroupedCases {
  needsYou: JoinedCaseItem[]
  active: JoinedCaseItem[]
  closed: JoinedCaseItem[]
  unreadable: JoinedCaseItem[]
}

export function groupCases(cases: readonly JoinedCaseItem[], currentCwd?: string | null): GroupedCases {
  const groups: GroupedCases = { needsYou: [], active: [], closed: [], unreadable: [] }
  const current = normalizePath(currentCwd)
  for (const item of cases) {
    if (item.row.error) groups.unreadable.push(item)
    else if (rowNeedsHuman(item.row)) groups.needsYou.push(item)
    else if (isClosedCaseRow(item.row)) groups.closed.push(item)
    else groups.active.push(item)
  }
  for (const list of [groups.needsYou, groups.active, groups.closed, groups.unreadable]) {
    list.sort((left, right) => {
      const leftCurrent = normalizePath(left.row.path) === current ? 0 : 1
      const rightCurrent = normalizePath(right.row.path) === current ? 0 : 1
      if (leftCurrent !== rightCurrent) return leftCurrent - rightCurrent
      return (right.row.updatedAt ?? '').localeCompare(left.row.updatedAt ?? '')
    })
  }
  return groups
}
