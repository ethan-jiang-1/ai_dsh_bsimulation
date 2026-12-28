import path from 'node:path'
import { verifyRecordedHumanDecisions } from '../ask-receipt.ts'
import { GrammarError, findSection, isPlaceholderText, parseDocument, unfencedText } from '../document.ts'
import { sectionBody } from '../md.ts'
import { canonicalPath } from '../paths.ts'
import { caseFiles } from '../read.ts'
import {
  LOG_CANDIDATES,
  SUPPORTED_GENERATIONS,
  describeSessionLookup,
  summarizeSessionLog,
  type SessionSummary,
} from '../session-log.ts'
import { effectiveStateSchemaVersion, readState, type RunState } from '../state-core.ts'
import {
  VERDICT_PAYLOAD_HINT,
  VERDICT_REDIRECT_RE,
  auditSessionMutatingCalls,
  isVerdictTarget,
  matchedWriteTargets,
  targetBasename,
} from '../tamper-audit.ts'
import { childSessionsForRun, type ChildSessionRecord } from '../trace-read.ts'
import { asText, errorMessageOf } from '../value.ts'
import { checkPev } from './pev.ts'
import type { GateCheckResult } from './read-state.ts'
import { gateData } from './gate-data.ts'

/** Require the run-level goal once the run reached a terminal phase. */
function checkRunGoal(state: RunState, summary: SessionSummary, errors: string[]): void {
  const closed = state.phase === 'closed'
  // blocked/superseded are statuses, not phases: a blocked run keeps its
  // simulated/reviewed phase, so the goal check checks status directly.
  const blocked = state.status === 'blocked' || state.status === 'superseded'
  if (!closed && !blocked) return
  if (!summary.goal) {
    errors.push('no run goal recorded in the Lead log')
    return
  }
  const objective = asText(summary.goal.objective).trim()
  if (!objective) {
    errors.push('run goal has no objective')
    return
  }
  const allowed = closed ? ['complete'] : ['complete', 'blocked']
  const goalPhase = asText(summary.goal.phase)
  if (!allowed.includes(goalPhase)) {
    errors.push(`run goal phase is ${goalPhase || 'missing'}, not ${allowed.join('|')}`)
  }
}

/** Collect presets of available child sessions that completed a turn with visible output. */
function completedChildPresets(childSessions: readonly ChildSessionRecord[], errors: string[]): Set<string> {
  const completed = new Set<string>()
  for (const child of childSessions) {
    if (child.unavailable) continue
    const roleLabel = child.agentPreset ?? 'unknown'
    if (child.lastTurnOutcome !== 'end') {
      errors.push(
        child.lastTurnOutcome
          ? `child session ${child.id} (${roleLabel}) last turn ended as ${child.lastTurnOutcome}, not completed`
          : `child session ${child.id} (${roleLabel}) has no completed turn/end`,
      )
      continue
    }
    if (!child.hasAssistantText) {
      errors.push(`child session ${child.id} (${roleLabel}) has no assistant message`)
      continue
    }
    if (child.agentPreset) completed.add(child.agentPreset)
  }
  return completed
}

function hasAnyPevLane(runDir: string, files: ReturnType<typeof caseFiles>): boolean {
  const pevA = path.join(runDir, 'pev/a')
  if (files.exists(pevA) && files.list(pevA).some(name => name.startsWith('iter-'))) return true
  const cands = path.join(runDir, 'candidates')
  if (files.exists(cands)) {
    for (const id of files.list(cands)) {
      const pevC = path.join(cands, id, 'pev/c')
      if (files.exists(pevC) && files.list(pevC).some(name => name.startsWith('iter-'))) return true
    }
  }
  return false
}

function workSectionHasContent(doc: ReturnType<typeof parseDocument>, sectionName: string): boolean {
  const section = findSection(doc, sectionName)
  if (!section) return false
  const coveredTables = [
    ...section.tables,
    ...doc.sections
      .filter(entry => entry.start >= section.bodyStart && entry.start < section.bodyEnd)
      .flatMap(entry => entry.tables),
  ]
  if (coveredTables.some(table => table.data.some(row => row.some(cell => !isPlaceholderText(cell))))) {
    return true
  }
  const headingLines = new Set(doc.sections.map(entry => entry.start))
  for (let i = section.bodyStart; i < section.bodyEnd; i += 1) {
    if (doc.fences[i] || doc.comments[i] || headingLines.has(i)) continue
    const inTable = coveredTables.some(table => i >= table.startLine && i < table.endLine)
    if (inTable) continue
    const line = (doc.visible[i] ?? '').trim()
    if (line !== '' && !isPlaceholderText(line)) return true
  }
  return false
}

function checkPresentWorkArtifacts(
  runDir: string,
  files: ReturnType<typeof caseFiles>,
  errors: string[],
): void {
  const workDir = path.join(runDir, 'work')
  if (files.kind(workDir) !== 'dir') return
  const entries = files.list(workDir).sort()
  for (const name of entries) {
    const lower = name.toLowerCase()
    if (!lower.endsWith('.md') || lower.endsWith('.template.md')) continue
    const rel = `work/${name}`
    const fullPath = path.join(workDir, name)
    const kind = files.kind(fullPath)
    if (kind !== 'file') {
      errors.push(`${rel} is ${kind === 'dir' ? 'a directory' : 'unreadable or non-file'}, not a regular file`)
      continue
    }
    let raw: string
    try {
      raw = files.read(fullPath)
    } catch (error) {
      errors.push(`${rel}: ${errorMessageOf(error)}`)
      continue
    }
    if (raw.trim() === '') {
      errors.push(`${rel} is empty`)
      continue
    }
    try {
      const doc = parseDocument(raw)
      const unfenced = unfencedText(doc)
      const requiredSections = lower === 'red-team.md'
        ? ['failure modes', 'attacked assumptions']
        : ['conclusion', 'evidence']
      for (const sectionName of requiredSections) {
        if (findSection(doc, sectionName) === null) {
          errors.push(`${rel} is missing required section "${sectionName}"`)
        } else if (!workSectionHasContent(doc, sectionName)) {
          errors.push(`${rel} section "${sectionName}" is empty or placeholder-only`)
        }
      }
      if (!/\bB-\d+\b/.test(unfenced)) {
        errors.push(`${rel} does not cite any B-* Basis reference`)
      } else if (lower !== 'red-team.md') {
        const evidenceBody = sectionBody(raw, 'evidence')
        if (evidenceBody !== null && !/\bB-\d+\b/.test(evidenceBody)) {
          errors.push(`${rel} section "evidence" does not cite any B-* Basis reference`)
        }
      }
    } catch (error) {
      if (error instanceof GrammarError) errors.push(`${rel}: ${error.message}`)
      else throw error
    }
  }
}

function checkV14TraceIntegrity(
  runDir: string,
  state: RunState,
  files: ReturnType<typeof caseFiles>,
  childSessions: readonly ChildSessionRecord[],
  errors: string[],
): void {
  errors.push(...verifyRecordedHumanDecisions(runDir, state))
  const fullReview = state.run_type === 'decision_review' || state.run_type === 'stress_test'
  if (!fullReview) return
  checkPresentWorkArtifacts(runDir, files, errors)

  const verdictsDir = path.join(runDir, 'panel/verdicts')
  const verdictFiles = files.exists(verdictsDir)
    ? files.list(verdictsDir).filter(name => name.toLowerCase().endsWith('.json'))
    : []
  const completedPanelists = childSessions.filter(
    child => !child.unavailable && child.agentPreset === 'panelist' && child.lastTurnOutcome === 'end' && child.hasAssistantText,
  )
  const requiredPanelists = Math.max(3, verdictFiles.length)
  if (completedPanelists.length < requiredPanelists) {
    errors.push(
      `v14 panel independence requires at least ${requiredPanelists} completed panelist child session(s) `
      + `(found ${completedPanelists.length} for ${verdictFiles.length} verdict file(s))`,
    )
  }
  const auditOpts = { payloadHintRe: VERDICT_PAYLOAD_HINT, isCandidateTarget: isVerdictTarget, redirectRe: VERDICT_REDIRECT_RE }
  if (state.session_id) {
    const leadAudit = auditSessionMutatingCalls(state.session_id, auditOpts)
    if (leadAudit.logError) {
      errors.push(`lead session log unreadable during verdict tamper audit: ${leadAudit.logError}`)
    } else {
      const leadWrites = matchedWriteTargets(leadAudit.calls, isVerdictTarget)
      for (const target of leadWrites.targets) {
        const tool = leadWrites.toolByTarget.get(target) ?? 'write'
        errors.push(`Lead session directly modified panel verdict ${targetBasename(target)} (${tool})`)
      }
    }
  }
  const nonPanelists = childSessions.filter(child => !child.unavailable && child.agentPreset !== 'panelist')
  for (const child of nonPanelists) {
    const childAudit = auditSessionMutatingCalls(child.id, auditOpts)
    const role = child.agentPreset ?? 'unknown'
    if (childAudit.logError) {
      errors.push(`child ${child.id} (${role}) log unreadable during verdict tamper audit: ${childAudit.logError}`)
      continue
    }
    const writes = matchedWriteTargets(childAudit.calls, isVerdictTarget)
    for (const target of writes.targets) {
      const tool = writes.toolByTarget.get(target) ?? 'write'
      errors.push(`non-panelist child ${child.id} (${role}) directly modified panel verdict ${targetBasename(target)} (${tool})`)
    }
  }
  const completedPanelistIds = new Set(completedPanelists.map(child => child.id))
  const availablePanelists = childSessions.filter(child => !child.unavailable && child.agentPreset === 'panelist')
  const verdictWriters = new Map<string, Set<string>>()
  for (const panelist of availablePanelists) {
    const seatAudit = auditSessionMutatingCalls(panelist.id, auditOpts)
    if (seatAudit.logError) {
      errors.push(`panelist child ${panelist.id} log unreadable during verdict tamper audit: ${seatAudit.logError}`)
      continue
    }
    const writes = matchedWriteTargets(seatAudit.calls, isVerdictTarget)
    const distinctVerdicts = new Set(writes.targets.map(targetBasename))
    if (distinctVerdicts.size > 1) {
      errors.push(`panelist child ${panelist.id} wrote multiple verdict files (${[...distinctVerdicts].sort().join(', ')})`)
    }
    if (completedPanelistIds.has(panelist.id)) {
      for (const file of distinctVerdicts) {
        const writers = verdictWriters.get(file) ?? new Set<string>()
        writers.add(panelist.id)
        verdictWriters.set(file, writers)
      }
    }
  }
  for (const file of verdictFiles) {
    if ((verdictWriters.get(file.toLowerCase())?.size ?? 0) === 0) {
      errors.push(`v14 panel independence: verdict file ${file} has no writing completed panelist child session`)
    }
  }
  const pevApplies = hasAnyPevLane(runDir, files) || ['reviewed', 'candidates', 'validated', 'closed'].includes(state.phase)
  if (pevApplies) {
    const pevRes = checkPev(runDir)
    if (!pevRes.ok || pevRes.validator_provenance !== 'session_verified') {
      const prov = pevRes.validator_provenance ?? 'missing'
      errors.push(`v14 trace requires passing PEV with validator_provenance=session_verified (ok=${pevRes.ok}, prov=${prov})`)
    }
  }
}

/** Verify the run's DSH session link, Lead log, goal, and required subagent traces. */
function checkTraceInner(runDir: string): GateCheckResult {
  const files = caseFiles(runDir)
  const errors: string[] = []
  let state: RunState
  try {
    state = readState(runDir)
  } catch (error) {
    return { ok: false, errors: [`state: ${errorMessageOf(error)}`] }
  }
  if (!state.session_id) {
    errors.push('session_id not linked; run bsim session <run> --id <sessionId>; bsim trace <run> --orphans lists candidates')
  } else {
    const lookup = describeSessionLookup(state.session_id)
    if (!lookup.home) {
      errors.push(`DSH_HOME is unset; cannot resolve session ${state.session_id}`)
    } else if (!lookup.dir) {
      errors.push(
        `session log not found for ${state.session_id}: no directory under ${lookup.sessions} `
        + `(DSH_HOME=${lookup.home}); set DSH_HOME to the home that ran this session`,
      )
    } else if (lookup.unsupported.length > 0) {
      errors.push(
        `session ${state.session_id} uses an unsupported log generation (${lookup.unsupported.join(', ')}); `
        + `this pack supports ${SUPPORTED_GENERATIONS.join('/')}`,
      )
    } else if (!lookup.log) {
      errors.push(`session log not found for ${state.session_id}: ${lookup.dir} has none of ${LOG_CANDIDATES.join(', ')}`)
    } else {
      try {
        const summary = summarizeSessionLog(lookup.log)
        const runPath = canonicalPath(runDir)
        const parent = path.dirname(runPath)
        const workspace = path.basename(parent) === 'runs' ? path.dirname(parent) : parent
        if (!summary.cwd) {
          errors.push(`session ${state.session_id} has no session.cwd; cannot prove which workspace it belongs to`)
        } else if (canonicalPath(summary.cwd) === runPath) {
          errors.push(`legacy-cwd-is-run: session ${state.session_id} was created on ${summary.cwd}; open a new session on ${workspace}`)
        } else if (canonicalPath(summary.cwd) !== workspace) {
          errors.push(
            `session ${state.session_id} belongs to workspace ${summary.cwd}, not ${workspace}; link this run to its own session`,
          )
        } else if (!summary.workingDirectory) {
          errors.push(`session ${state.session_id} has no workspace-root/change (or legacy working-directory/change); it is not bound to ${runDir}`)
        } else if (canonicalPath(summary.workingDirectory) !== runPath) {
          errors.push(
            `session ${state.session_id} is working in ${summary.workingDirectory}, not ${runDir}; link this run to its own session`,
          )
        }
        if (summary.agentPreset !== 'lead') errors.push(`session preset ${summary.agentPreset ?? 'missing'}, expected lead`)
        if (!summary.assistantText.trim()) errors.push('session has no assistant message')
        if (summary.lastTurnOutcome !== 'end') {
          errors.push(summary.lastTurnOutcome ? `last turn ended as ${summary.lastTurnOutcome}, not turn/end` : 'session has no turn/end')
        }
        const names = summary.tools.map(tool => (typeof tool === 'string' ? tool : tool.name)).filter(Boolean)
        for (const tool of ['ask_user_question', 'present', 'analyst', 'critic', 'panelist', 'validator']) {
          if (!names.includes(tool)) errors.push(`lead tool face missing: ${tool}`)
        }
        checkRunGoal(state, summary, errors)
      } catch (error) {
        errors.push(`session log unreadable: ${errorMessageOf(error)}`)
      }
    }
  }
  if (!files.exists(path.join(runDir, 'human/FEEDBACK.md'))) errors.push('missing human/FEEDBACK.md')
  const childSessions = state.session_id ? childSessionsForRun(runDir, state.session_id) : []
  const roleSet = new Set(['analyst', 'critic', 'panelist', 'validator'])
  const roleClones = childSessions.filter(child => child.agentPreset === 'lead')
  const unknown = childSessions.filter(child => !child.agentPreset || !roleSet.has(child.agentPreset))
  const unavailable = childSessions.filter(child => child.unavailable)
  for (const child of roleClones) errors.push(`role-clone child ${child.id}: agentPreset is lead`)
  for (const child of unknown) {
    if (child.agentPreset) errors.push(`child ${child.id}: agentPreset ${child.agentPreset} is outside the role set`)
    else if (!child.unavailable) errors.push(`child ${child.id}: agentPreset is missing`)
  }
  for (const child of unavailable) errors.push(`child session ${child.id} unavailable: ${child.unavailable}`)
  const completedPresets = completedChildPresets(childSessions, errors)
  const required = state.run_type === 'decision_review' || state.run_type === 'stress_test'
    ? ['analyst', 'critic', 'panelist', 'validator']
    : ['analyst', 'critic']
  for (const preset of required) {
    if (!completedPresets.has(preset)) errors.push(`full run missing ${preset} child`)
  }
  if ((effectiveStateSchemaVersion(runDir, state) ?? 0) >= 14) {
    checkV14TraceIntegrity(runDir, state, files, childSessions, errors)
  }
  const notes: string[] = []
  if (childSessions.length > 0) notes.push(`child sessions: ${childSessions.length}`)
  return {
    ok: errors.length === 0,
    errors,
    ...(notes.length > 0 ? { note: notes.join('; ') } : {}),
  }
}

export function checkTrace(runDir: string): GateCheckResult {
  return gateData(() => checkTraceInner(runDir))
}
