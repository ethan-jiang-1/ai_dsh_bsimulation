import path from 'node:path'
import {
  DECISION_OPTIONS,
  DECISION_PHASES,
  comparisonSet,
  decisionNoteValue,
  decisionRejection,
  decisionRows,
  parseDecisionRows,
  hasDecisionTypeAt,
  latestDecision,
  retryExhausted,
} from './decisions.ts'
import { parseDocument, splitRow, tableRows } from './document.ts'
import { adoptionGuardsRejection } from './brief-core.ts'
import { planDigest } from './digest.ts'
import { headerValue } from './md.ts'
import { assertAgentPack } from './gates/agent-pack.ts'
import { verifyHumanDecisionProof } from './ask-receipt.ts'
import { portableCaseText } from './paths.ts'
import {
  effectiveStateSchemaVersion,
  mutateStateWithAudit,
  nowIso,
  readState,
  withLock,
  type AuditAppend,
  type RunState,
} from './state.ts'
import { appendContained, writeTransaction, type TransactionEntry } from './write.ts'
import { caseFiles } from './read.ts'
import { asText } from './value.ts'

export {
  DECISION_OPTIONS,
  DECISION_PHASES,
  decisionNoteValue,
  decisionRejection,
  decisionRows,
  parseDecisionRows,
  hasDecisionTypeAt,
  latestDecision,
}

const DECISION_HEADER = '# Decisions (append-only)\n\n| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n'

export const DECISION_TYPES = [
  'frame_run',
  'basis_authorize',
  'review_route',
  'research_approve',
  'block_disposition',
  'candidate_selection',
  'candidate_disposition',
] as const
export const FEEDBACK_SOURCES = ['human', 'system'] as const
export const FEEDBACK_DISPOSITIONS = ['pending', 'accepted', 'deferred', 'rejected'] as const
export const FEEDBACK_ROUTES = ['polish', 'rerun', 'new_run', 'new_project', 'human_decision'] as const

export interface AppendDecisionInput {
  readonly type: string
  readonly option: string
  readonly candidate?: string | undefined
  readonly candidates?: string | null | undefined
  readonly note?: string | undefined
  readonly owner?: string | undefined
  readonly digest?: string | null | undefined
  readonly callId?: string | null | undefined
  readonly authorizeCandidates?: boolean | undefined
  /**
   * Whole documents that must land in the same commit as the row, rendered from
   * the id this row is issued: a decision and the artifact that mirrors it are
   * one fact (BUG-784).
   */
  readonly documents?: ((id: string) => readonly TransactionEntry[]) | undefined
}

export interface AppendFeedbackInput {
  readonly source?: string | undefined
  readonly text?: unknown
  readonly disposition?: string | undefined
  readonly route?: string | undefined
  readonly evidence?: string | undefined
}

function cell(value: unknown): string {
  return asText(value)
    .replaceAll('\\', '\\\\')
    .replaceAll('|', '\\|')
    .replaceAll('`', '\\`')
    .replaceAll('<!--', '&lt;!--')
    .replaceAll('-->', '--&gt;')
    .replace(/[\r\n]+/g, ' ')
}

const FEEDBACK_FILE = 'human/FEEDBACK.md'
const FEEDBACK_HEADER = '# Feedback (append-only)\n\n| timestamp | phase | source | session_id | feedback | disposition | route | evidence |\n|---|---|---|---|---|---|---|---|\n'

/** Append one gate pass/fail row to `logs/checks.md`. */
export function appendCheckLog(runDir: string, gate: string, ok: boolean, detail = ''): void {
  appendContained(runDir, 'logs/checks.md', checkRow(runDir, gate, ok, detail))
}

/** The audit append one commit carries, for a command that also writes state. */
export function checkAppend(runDir: string, gate: string, ok: boolean, detail = ''): AuditAppend {
  return { file: 'logs/checks.md', text: checkRow(runDir, gate, ok, detail) }
}

/** The audit row one commit appends to `logs/checks.md`. */
function checkRow(runDir: string, gate: string, ok: boolean, detail = ''): string {
  return `| ${nowIso()} | ${gate} | ${ok ? 'PASS' : 'FAIL'} | ${cell(portableCaseText(runDir, detail))} |\n`
}

/** The journal entry one commit appends, for a command that also writes state. */
export function journalAppend(actor: string, text: string): AuditAppend {
  return { file: 'journal.md', text: `\n## ${nowIso()} · ${actor}\n\n${text}\n` }
}

/** Append one dated actor entry to `journal.md` under the run lock. */
export function appendJournal(runDir: string, actor: string, text: string): void {
  // A read-modify-write outside the writer lock can lose a row; the journal is
  // an append-only ledger like the audit row, so it takes the same lock.
  withLock(runDir, () => {
    writeTransaction(runDir, [{ ...journalAppend(actor, text), append: true }])
  })
}

/** Next free DEC-NNN, derived from the ledger through the artifact grammar. */
/**
 * Raw ledger lines of one confirmed decision type from an archived iteration.
 *
 * `bsim rerun` rotates `decisions/` per iteration, so a whole-case fact (H0's
 * `frame_run confirm`) is carried forward as the same row rather than lost with
 * the iteration it was recorded in (BUG-737). The id stays unique, and the
 * allocator reads archived ids so it is never reused.
 */
export function archivedDecisionLines(runDir: string, iteration: string | number, type: string): string[] {
  const files = caseFiles(runDir)
  const file = path.join(runDir, 'history', `iter-${iteration}`, 'decisions/DECISIONS.md')
  if (!files.exists(file)) return []
  let rows: ReturnType<typeof parseDecisionRows>
  try {
    rows = parseDecisionRows(files.read(file), `history/iter-${iteration}/decisions/DECISIONS.md`)
  } catch (error) {
    if (!(error instanceof Error && error.name === 'GrammarError')) throw error
    return []
  }
  const ids = new Set(
    rows
      .filter(row => row.type === type && row.status === 'confirmed' && (type !== 'frame_run' || row.option === 'confirm'))
      .map(row => row.id),
  )
  const lines: string[] = []
  for (const raw of files.read(file).split('\n')) {
    const line = raw.trim()
    if (!line.startsWith('| DEC-')) continue
    const [id = ''] = splitRow(line)
    if (ids.has(id.trim())) lines.push(line)
  }
  return lines
}

/**
 * The highest id any archived iteration already issued.
 *
 * A case rerun before the ledger stayed put has its earlier rows under
 * `history/iter-<n>/decisions/`; the protocol forbids reusing an id "even after
 * deletion", so the allocator must read those copies too (BUG-737).
 */
function highestArchivedDecisionId(runDir: string): number {
  const files = caseFiles(runDir)
  const history = path.join(runDir, 'history')
  if (!files.exists(history)) return 0
  let highest = 0
  for (const name of files.list(history)) {
    if (!name.startsWith('iter-')) continue
    const ledger = path.join(history, name, 'decisions/DECISIONS.md')
    if (!files.exists(ledger)) continue
    const text = files.read(ledger)
    let rows
    try {
      rows = parseDecisionRows(text, `history/${name}/decisions/DECISIONS.md`)
      for (const row of rows) {
        const match = /^DEC-(\d+)$/.exec(row.id)
        if (match?.[1]) highest = Math.max(highest, Number(match[1]))
      }
      continue
    } catch (error) {
      if (!(error instanceof Error && error.name === 'GrammarError')) throw error
    }
    // A malformed archived ledger still names ids: scan its text so a reuse is
    // impossible even when the rows cannot be parsed (the protocol forbids a
    // reused id "even after deletion"). The carry stays skipped.
    for (const match of text.matchAll(/\bDEC-(\d+)\b/g)) {
      if (match[1]) highest = Math.max(highest, Number(match[1]))
    }
  }
  return highest
}

function nextDecisionId(runDir: string): string {
  let highest = highestArchivedDecisionId(runDir)
  for (const row of decisionRows(runDir)) {
    const match = /^DEC-(\d+)$/.exec(row.id)
    if (match?.[1]) highest = Math.max(highest, Number(match[1]))
  }
  // The last issued id also counts: deleting the newest row must not recycle it,
  // and `state.active_decision` is the one durable record of that issue.
  let state: RunState | null = null
  try {
    state = readState(runDir)
  } catch {
    state = null
  }
  const active = /^DEC-(\d+)$/.exec(state?.active_decision ?? '')
  if (active?.[1]) highest = Math.max(highest, Number(active[1]))
  return `DEC-${String(highest + 1).padStart(3, '0')}`
}

/**
 * Resolve the candidate an H2 row names. A finalize route records `none`; the
 * candidates route uses the active slot for a one-member/legacy selection, and
 * at validated may name a member of the confirmed multi-member set (which has no
 * single active slot by design).
 */
function resolveDispositionCandidate(
  runDir: string,
  state: RunState,
  candidate: string,
  setMembers: readonly string[] | null,
): string {
  if (!state.active_candidate) {
    const route = latestDecision(runDir, 'review_route', ['reviewed', 'validated', 'closed'])
    if (route && route.option === 'finalize') return 'none'
    if (setMembers && setMembers.length > 0) {
      if (state.phase !== 'validated' || candidate === 'none') {
        throw new Error(`candidate_disposition on a confirmed set requires --candidate <id> (${setMembers.join('|')})`)
      }
      if (!setMembers.includes(candidate)) {
        throw new Error(`candidate_disposition candidate ${candidate} is not in the confirmed set ${setMembers.join(',')}`)
      }
      return candidate
    }
    throw new Error('candidate_disposition requires an active candidate unless H1 finalize is recorded')
  }
  if (candidate !== 'none' && candidate !== state.active_candidate) {
    throw new Error(`candidate_disposition candidate ${candidate} is not the active candidate ${state.active_candidate}`)
  }
  return candidate === 'none' ? state.active_candidate : candidate
}

const CALL_ID_RE = /^[A-Za-z0-9._:@/-]{1,128}$/

function normalizeCallId(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null
  if (typeof raw !== 'string' || raw === 'none' || !CALL_ID_RE.test(raw)) {
    throw new Error('invalid call_id: expected 1-128 characters [A-Za-z0-9._:@/-] (excluding "none")')
  }
  return raw
}

function findIdempotentDecision(
  runDir: string,
  callId: string,
  params: {
    readonly type: string
    readonly option: string
    readonly candidate: string
    readonly candidates: string | null
    readonly ownerColumn: string
    readonly digest: string | null
    readonly authorizeCandidates: boolean
  },
): string | null {
  const { type, option, candidate, candidates, ownerColumn, digest, authorizeCandidates } = params
  const existing = decisionRows(runDir).find(row => decisionNoteValue(row.note, 'call_id') === callId)
  if (!existing) return null
  if (existing.type !== type || existing.option !== option) {
    throw new Error(`call_id ${callId} already recorded for ${existing.id} (${existing.type} ${existing.option})`)
  }
  if (existing.owner !== ownerColumn) {
    throw new Error(`call_id ${callId} already recorded for ${existing.id} with owner ${existing.owner}`)
  }
  const normalizedCandidates = candidates
    ? asText(candidates).split(',').map(id => id.trim()).filter(Boolean).join(',')
    : null
  const missingSelectionCandidate = normalizedCandidates === null
    && candidate === 'none'
    && type === 'candidate_selection'
    && option === 'select'
    && existing.candidate !== 'none'
  const candidateConflict = (normalizedCandidates !== null && existing.candidate !== normalizedCandidates)
    || (normalizedCandidates === null && candidate !== 'none' && existing.candidate !== candidate)
    || missingSelectionCandidate
  if (candidateConflict) {
    throw new Error(`call_id ${callId} already recorded for ${existing.id} with candidate ${existing.candidate}`)
  }
  if (digest !== null && decisionNoteValue(existing.note, 'basis_digest') !== digest) {
    throw new Error(`call_id ${callId} already recorded for ${existing.id} with different basis_digest`)
  }
  if (type === 'frame_run') {
    const expectedDrafting = authorizeCandidates ? 'authorized' : 'not_authorized'
    if (decisionNoteValue(existing.note, 'candidate_drafting') !== expectedDrafting) {
      throw new Error(`call_id ${callId} already recorded for ${existing.id} with different candidate_drafting`)
    }
  }
  return existing.id
}

function assertCandidateDir(runDir: string, files: ReturnType<typeof caseFiles>, id: string): void {
  if (!/^[A-Za-z0-9._-]+$/.test(id)) throw new Error(`invalid candidate id: ${id}`)
  const dir = path.join(runDir, 'candidates', id)
  if (!files.exists(dir) || !files.stat(dir)?.isDirectory()) {
    throw new Error(`candidate ${id} has no candidates/${id}/ directory`)
  }
}

function resolveSelectionCandidate(
  runDir: string,
  files: ReturnType<typeof caseFiles>,
  option: string,
  candidate: string,
  candidates: string | null,
): string {
  if (option === 'select' && candidate === 'none' && !candidates) {
    throw new Error('candidate_selection select requires --candidate <id> or --candidates <id,id,id>')
  }
  if (candidates) {
    // One H1 answer records the complete comparison set: 1-3 distinct,
    // existing candidate ids in one row. Baseline/no-action lives outside
    // this column and never counts toward the cap. Only the retry flow may
    // open another round: an unchanged-set H1 reconfirmation, allowed only
    // after an owner PLAN revision that invalidated a recorded PEV-C
    // digest for at least one member.
    const ids = asText(candidates).split(',').map(id => id.trim()).filter(Boolean)
    const prior = comparisonSet(runDir)
    if (prior) {
      if (ids.join(',') !== prior.join(',')) {
        throw new Error('retry confirmation must reconfirm the unchanged comparison set')
      }
      if (retryExhausted(runDir, ids)) {
        throw new Error('retry cap exhausted for the comparison set; the candidate route is terminal-blocked with no H2 or FINAL')
      }
      const revised = ids.some((id) => {
        const recorded = latestPevDigest(runDir, id)
        return recorded !== null && recorded !== planDigest(runDir, id)
      })
      if (!revised) {
        throw new Error('comparison set already confirmed; a retry needs an owner PLAN revision that invalidates a recorded PEV-C digest')
      }
    }
    if (ids.length < 1 || ids.length > 3) {
      throw new Error('the comparison set allows at most 3 user candidates')
    }
    if (new Set(ids).size !== ids.length) {
      throw new Error('comparison set members must be distinct candidate ids')
    }
    for (const id of ids) {
      assertCandidateDir(runDir, files, id)
    }
    return ids.join(',')
  }
  if (option === 'select' && candidate !== 'none') {
    // A confirmed set is the H1 fact; one selection may pick a member, but a
    // candidate outside the set would silently replace it (BUG-167).
    const members = comparisonSet(runDir)
    if (members && retryExhausted(runDir, members)) {
      throw new Error('retry cap exhausted for the comparison set; the candidate route is terminal-blocked with no H2 or FINAL')
    }
    if (members && !members.includes(candidate)) {
      throw new Error('a single selection cannot replace the confirmed comparison set; record a PLAN revision and reconfirm the set')
    }
    if (members && members.length > 1) {
      throw new Error(
        'a single selection cannot shrink the multi-candidate comparison set; '
        + 'reconfirm the full set with --candidates after a PLAN revision',
      )
    }
    assertCandidateDir(runDir, files, candidate)
  }
  return candidate
}

function assertAdoptionGuardsReady(runDir: string, state: RunState): void {
  const err = adoptionGuardsRejection(runDir, state)
  if (err) throw new Error(err)
}

function resolveDispositionCommitCandidate(
  runDir: string,
  state: RunState,
  option: string,
  candidate: string,
): string {
  if (option === 'adopt') {
    assertAdoptionGuardsReady(runDir, state)
  }
  if (state.run_type === 'decision_review') {
    const setMembers = comparisonSet(runDir)
    return resolveDispositionCandidate(runDir, state, candidate, setMembers)
  }
  if (candidate !== 'none') {
    throw new Error(`candidate_disposition on ${state.run_type} must not name a candidate`)
  }
  return 'none'
}

/** Append one confirmed human decision row and update `state.json` under the run lock. */
export function appendDecision(runDir: string, input: AppendDecisionInput): string {
  const {
    type,
    option,
    candidate = 'none',
    candidates = null,
    note = '',
    owner = 'human',
    digest = null,
    callId: rawCallId = null,
    authorizeCandidates = false,
  } = input
  const callId = normalizeCallId(rawCallId)
  const files = caseFiles(runDir)
  assertAgentPack(runDir)
  if (!(DECISION_TYPES as readonly string[]).includes(type)) {
    throw new Error(`unknown decision type: ${type} (expected ${DECISION_TYPES.join('|')})`)
  }
  if (authorizeCandidates && (type !== 'frame_run' || option !== 'confirm')) {
    throw new Error('--authorize-candidates is only valid for frame_run confirm')
  }
  if (authorizeCandidates && owner !== 'human') {
    throw new Error('candidate drafting authorization requires owner human')
  }
  const allowedOptions = DECISION_OPTIONS[type]
  if (allowedOptions && !allowedOptions.includes(option)) {
    throw new Error(`unknown option for ${type}: ${option} (expected ${allowedOptions.join('|')})`)
  }
  const allowsCandidateFlag = type === 'candidate_disposition' || (type === 'candidate_selection' && option === 'select')
  if (!allowsCandidateFlag && (candidate !== 'none' || candidates)) {
    throw new Error(
      `--candidate/--candidates is only valid for candidate_selection select or candidate_disposition (got ${type} ${option})`,
    )
  }
  if (digest !== null) {
    if (type !== 'basis_authorize') throw new Error('--digest is only valid for basis_authorize')
    if (option !== 'approve') throw new Error('--digest is only valid for basis_authorize --option approve')
    if (!/^[a-f0-9]{64}$/.test(digest)) throw new Error('--digest must be 64 lowercase hex')
  }
  if (type === 'basis_authorize' && option === 'approve' && !digest) {
    throw new Error('basis_authorize approve requires --digest <64-hex>')
  }
  const ownerColumn = owner === 'human' ? 'user' : owner === 'operator' ? 'operator' : null
  if (!ownerColumn) throw new Error(`unknown decision owner: ${owner} (expected human|operator)`)
  const baseFacts: string[] = []
  if (digest) baseFacts.push(`basis_digest=${digest}`)
  if (type === 'frame_run') baseFacts.push(`candidate_drafting=${authorizeCandidates ? 'authorized' : 'not_authorized'}`)
  if (callId) baseFacts.push(`call_id=${callId}`)
  const noteSpoofsCallId = /(?:^|[;\s])call_id=/i.test(note)
  const noteSpoofsTurnSeq = /(?:^|[;\s])turn_seq=/i.test(note)
  return withLock(runDir, () => {
    if (callId) {
      const existingId = findIdempotentDecision(runDir, callId, {
        type,
        option,
        candidate,
        candidates,
        ownerColumn,
        digest,
        authorizeCandidates,
      })
      if (existingId) return existingId
    }
    const state = readState(runDir)
    const rejection = decisionRejection(runDir, state, type, option)
    if (rejection) throw new Error(rejection)
    let effectiveCandidate = candidate
    if (type === 'candidate_selection') {
      effectiveCandidate = resolveSelectionCandidate(runDir, files, option, candidate, candidates)
    } else if (type === 'candidate_disposition') {
      effectiveCandidate = resolveDispositionCommitCandidate(runDir, state, option, candidate)
    }
    const facts = [...baseFacts]
    let resolvedCallId: string | null = callId
    let resolvedTurnSeq: number | null = null
    if ((effectiveStateSchemaVersion(runDir, state) ?? 0) >= 14) {
      if (owner === 'operator') {
        facts.unshift('proof=operator')
      } else {
        const verified = verifyHumanDecisionProof(runDir, state, { type, callId })
        if (!verified.ok) throw new Error(verified.error)
        facts.unshift(`proof=${verified.proof}`)
        if (verified.proof === 'user_turn') {
          resolvedTurnSeq = verified.turnSeq
          facts.push(`turn_seq=${verified.turnSeq}`)
        } else if (!callId && verified.callId) {
          resolvedCallId = verified.callId
          facts.push(`call_id=${verified.callId}`)
        }
      }
    }
    if (!resolvedCallId && noteSpoofsCallId) facts.push('call_id=none')
    if (resolvedTurnSeq === null && noteSpoofsTurnSeq) facts.push('turn_seq=none')
    // Machine facts come first: a user note that repeats a fact key must not
    // shadow the recorded value for the readers.
    const noteText = [...facts, note].filter(Boolean).join('; ')
    const id = nextDecisionId(runDir)
    const row = `| ${id} | ${cell(type)} | ${state.phase} | ${cell(option)} | ${cell(effectiveCandidate)} | ${ownerColumn} | confirmed | ${cell(noteText)} |\n`
    // Row, state, and compass are one commit. The derivation reads the ledger (the
    // H0 confirmation and the review route), so the row being committed is passed
    // through or the compass describes the world before it (BUG-768).
    const pending = { type, option }
    mutateStateWithAudit(runDir, (next) => {
      next.active_decision = id
      // A multi-member set is the H1 fact; the single-slot active candidate is
      // only set by a one-member selection (the legacy single-candidate path).
      if (type === 'candidate_selection') {
        if (candidates) {
          const ids = effectiveCandidate.split(',')
          const firstId = ids[0]
          if (ids.length === 1 && firstId) next.active_candidate = firstId
          next.comparison_round = (next.comparison_round ?? 0) + 1
        } else if (candidate !== 'none') {
          next.active_candidate = candidate
        }
      } else if (candidate !== 'none') {
        next.active_candidate = candidate
      }
      if (type === 'block_disposition') {
        if (option === 'block') next.status = 'blocked'
        else if (option === 'supersede') next.status = 'superseded'
        else next.status = state.phase === 'reviewed' ? 'human_review_needed' : 'draft_by_agent'
      } else {
        next.status = 'human_review_needed'
      }
    }, {
      // A recorded disposition answers the block request that opened it: the
      // answer row and the decision row are one fact, so both land or neither
      // does (BUG-783).
      appends: type === 'block_disposition'
        ? [feedbackAppend(runDir, {
          source: 'system',
          text: `block_disposition ${option}`,
          disposition: 'accepted',
          route: 'human_decision',
          evidence: id,
        }), { file: 'decisions/DECISIONS.md', text: row, header: DECISION_HEADER }]
        : [{ file: 'decisions/DECISIONS.md', text: row, header: DECISION_HEADER }],
      ...(input.documents ? { entries: input.documents(id) } : {}),
      pending,
    })
    return id
  })
}

/** The plan_digest recorded by the newest PEV-C iteration of one candidate. */
function latestPevDigest(runDir: string, candidate: string): string | null {
  const lane = path.join(runDir, 'candidates', candidate, 'pev/c')
  const files = caseFiles(runDir)
  if (!files.exists(lane)) return null
  const iters = files.list(lane)
    .filter(name => /^iter-(\d+)$/.test(name))
    .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)))
  const newest = iters[iters.length - 1]
  if (!newest) return null
  const validate = path.join(lane, newest, 'VALIDATE.md')
  if (!files.exists(validate)) return null
  return headerValue(files.read(validate), 'plan_digest')
}

/** The feedback row one commit appends; validates the finite options. */
function feedbackRow(state: RunState, input: AppendFeedbackInput): string {
  const { source = 'human', text, disposition = 'pending', route = 'polish', evidence = '' } = input
  if (typeof text !== 'string' || text.trim() === '') throw new Error('feedback text is required')
  if (!(FEEDBACK_SOURCES as readonly string[]).includes(source)) {
    throw new Error(`unknown feedback source: ${source} (expected ${FEEDBACK_SOURCES.join('|')})`)
  }
  if (!(FEEDBACK_DISPOSITIONS as readonly string[]).includes(disposition)) {
    throw new Error(`unknown feedback disposition: ${disposition} (expected ${FEEDBACK_DISPOSITIONS.join('|')})`)
  }
  if (!(FEEDBACK_ROUTES as readonly string[]).includes(route)) {
    throw new Error(`unknown feedback route: ${route} (expected ${FEEDBACK_ROUTES.join('|')})`)
  }
  const sessionToken = state.session_id ?? 'none'
  return `| ${nowIso()} | ${state.phase} | ${source} | ${sessionToken} | ${cell(text)} | ${cell(disposition)} | ${cell(route)} | ${cell(evidence)} |\n`
}

/** The feedback append one commit carries, with the skeleton an absent file needs. */
export function feedbackAppend(runDir: string, input: AppendFeedbackInput): AuditAppend {
  return { file: FEEDBACK_FILE, text: feedbackRow(readState(runDir), input), header: FEEDBACK_HEADER }
}

/** Append one curated feedback row. The DSH session log remains the raw trace. */
export function appendFeedback(runDir: string, input: AppendFeedbackInput): string {
  return withLock(runDir, () => {
    const append = feedbackAppend(runDir, input)
    writeTransaction(runDir, [{ ...append, append: true }])
    return append.text
  })
}

/**
 * The newest pending block request, or null. A caller may pass an array to be
 * told when the feedback ledger exists but is not a regular file.
 */
export function pendingBlockRequest(runDir: string, problems: string[] | null = null): string | null {
  const file = path.join(runDir, 'human/FEEDBACK.md')
  const files = caseFiles(runDir)
  const kind = files.kind(file)
  if (kind === 'missing') return null
  if (kind !== 'file') {
    // A directory or an unreadable entry is not "no pending block": it is an
    // artifact a caller may want to name.
    if (Array.isArray(problems)) {
      problems.push(`human/FEEDBACK.md is ${kind === 'dir' ? 'a directory' : 'unreadable'}, not a regular file`)
    }
    return null
  }
  let latest: string | null = null
  for (const { cells } of tableRows(parseDocument(files.read(file)))) {
    if (cells.length < 8 || cells[6] !== 'human_decision') continue
    const textVal = cells[4] ?? ''
    const source = cells[2] ?? ''
    const disposition = cells[5] ?? ''
    // Only the writer's own answer resolves a request. A free-form human row on
    // the same route (`bsim feedback --route human_decision`) is not a
    // block_disposition and must not clear one.
    const evidence = cells[7] ?? ''
    if (source === 'system' && disposition === 'accepted' && /^block_disposition\b/.test(textVal)) {
      const decId = /\b(DEC-\d+)\b/.exec(evidence)?.[1] ?? null
      const confirmed = decId !== null && decisionRows(runDir).some(
        row => row.id === decId && row.type === 'block_disposition' && row.status === 'confirmed',
      )
      if (confirmed) {
        latest = null
        continue
      }
    }
    if (disposition === 'pending') latest = textVal
  }
  return latest
}
