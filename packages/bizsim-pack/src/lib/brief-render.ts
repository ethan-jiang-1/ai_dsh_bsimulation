import fs from 'node:fs'
import path from 'node:path'
import { GrammarError, RULE, findSection, isPlaceholderBlock, keyLines, normalizeLines, parseDocument, scanStructure } from './document.ts'
import { assertContainedPath } from './paths.ts'
import { effectiveStateSchemaVersion, readState } from './state-core.ts'
import { writeAtomic, writeTransaction, type RenameSyncFn } from './write.ts'
import { caseFiles, finalFile } from './read.ts'
import { FINAL_OUTCOME_BY_DISPOSITION, decisionRows, latestDecision } from './decisions.ts'
import { replaceSectionTable } from './basis-render.ts'
import { renderScenarioSummaryTable } from './scenario-render.ts'
import { upsertDocumentHeader } from './scaffold.ts'
import { asText, errorMessageOf } from './value.ts'
import {
  BRIEF_SCHEMA,
  BRIEF_SCHEMA_VERSION,
  REGION_END,
  REGION_START,
  array,
  assessmentPath,
  briefDigest,
  briefPath,
  adoptionGuardsRejection,
  hasActiveAdoptDisposition,
  readBrief,
  text,
  validateBrief,
  parseValidatedBrief,
  type DecisionBrief,
  type ParsedBriefRecord,
} from './brief-core.ts'

export interface RegionSlice {
  readonly start: number
  readonly end: number
  readonly body: string
}

export type WriteBriefResult =
  | { readonly ok: true; readonly digest: string; readonly files: string[] }
  | { readonly ok: false; readonly errors: string[] }

function lineSlices(raw: string): { readonly start: number; readonly line: string }[] {
  const slices: { readonly start: number; readonly line: string }[] = []
  let offset = 0
  for (const part of raw.split(/(\r\n|\r|\n)/)) {
    if (part === '\r\n' || part === '\r' || part === '\n') {
      offset += part.length
      continue
    }
    slices.push({ start: offset, line: part })
    offset += part.length
  }
  return slices
}

/**
 * The marked region in a rendered document, or null. A marker counts only as
 * structure: a standalone line that is neither fenced nor swallowed by an HTML
 * comment. An inline-code mention of the marker is prose, not a region opening.
 * Fails closed on G4/G21.
 */
export function readRegion(documentText: unknown): RegionSlice | null {
  const raw = asText(documentText)
  const slices = lineSlices(raw)
  const lines = normalizeLines(raw)
  const { fences, issues } = scanStructure(lines)
  if (issues[0]) throw new GrammarError(issues[0].rule, issues[0].message)
  // The marker is itself an HTML comment, so "is this line a comment" cannot
  // discriminate it from a hidden mention; "was a comment still open when this
  // line began" can.
  const insideComment = (index: number): boolean => index > 0
    && scanStructure(lines.slice(0, index)).issues.some(issue => issue.rule === RULE.COMMENT)
  const markerAt = (index: number, marker: string): boolean => !fences[index]
    && lines[index] !== undefined
    && lines[index].trim() === marker
    && !insideComment(index)
  let startSlice = -1
  for (let index = 0; index < slices.length; index += 1) {
    if (markerAt(index, REGION_START)) {
      startSlice = index
      break
    }
  }
  if (startSlice < 0) return null
  const firstSlice = slices[startSlice]
  if (!firstSlice) return null
  // Offsets come from the raw slices: `normalizeLines` strips a BOM, so a
  // marker on line 0 of a BOM document would shift by one.
  const startInLine = firstSlice.line.indexOf(REGION_START)
  const start = firstSlice.start + startInLine
  for (let index = startSlice; index < slices.length; index += 1) {
    if (!markerAt(index, REGION_END)) continue
    const slice = slices[index]
    if (!slice) continue
    const hit = slice.line.indexOf(REGION_END)
    const endOffset = slice.start + hit
    return {
      start,
      end: endOffset + REGION_END.length,
      body: raw.slice(start + REGION_START.length, endOffset).trim(),
    }
  }
  return null
}

/** Parse and validate `brief_digest` from the marked region, or return null. */
export function regionDigest(documentText: unknown): string | null {
  const region = readRegion(documentText)
  if (!region) return null
  const entry = keyLines(parseDocument(region.body)).find(row => row.key === 'brief_digest')
  return entry && /^[a-f0-9]{64}$/.test(entry.value) ? entry.value : null
}

function list(value: unknown): string {
  return array(value).map(item => asText(item)).filter(Boolean).join(', ') || 'none'
}

function renderCall(brief: DecisionBrief): string {
  const call = brief.call ?? {}
  return [
    `- recommendation: ${asText(call.recommendation, 'missing')}`,
    `- confidence: ${asText(call.confidence, 'missing')} — ${asText(call.confidence_reason, 'missing reason')}`,
    `- owner: ${asText(call.owner, 'missing')}`,
    `- clock: ${asText(call.clock) || 'not declared'}`,
    `- reversibility: ${asText(call.reversibility) || 'not declared'}`,
    `- review date: ${asText(call.review_date) || 'not set'}`,
  ].join('\n')
}

function renderCrux(brief: DecisionBrief): string {
  return (brief.crux ?? []).map((item) => {
    const refs = (item.refs ?? []).map(r => asText(r)).filter(Boolean).join(', ')
      || asText(item.formula_ref)
      || 'no ref'
    const hasOwnerRoute = Boolean(item.owner || item.route)
    const tail = item.status === 'verified' && !hasOwnerRoute
      ? refs
      : `${refs}; ${asText(item.owner) || 'no owner'}/${asText(item.route) || 'no route'}`
    return `- [${asText(item.status)}] ${asText(item.claim)} — ${asText(item.why)} (${tail})`
  }).join('\n')
}

/** One table cell: a pipe is data (G10 `\|`), and a newline cannot break the row. */
function cell(value: unknown): string {
  return asText(value)
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/`/g, '\\`')
    .replaceAll('<!--', '&lt;!--')
    .replaceAll('-->', '--&gt;')
    .replace(/[\r\n]+/g, ' ')
}

function renderChange(brief: DecisionBrief): string {
  const rows = (brief.change ?? []).map((item) => {
    const current = item.current ?? item.baseline ?? 'not stated'
    const threshold = typeof item.threshold === 'number' && Number.isFinite(item.threshold)
      ? String(item.threshold)
      : (text(item.threshold) || 'not computed')
    const source = text(item.source)
      || (item.refs ?? []).map(r => asText(r)).filter(Boolean).join(', ')
      || text(item.reason)
      || 'not stated'
    return (
      `| ${cell(item.variable)} | ${cell(current)} | ${cell(threshold)} `
      + `| ${cell(item.effect)} | ${cell(item.unit)} | ${cell(item.period)} | ${cell(source)} |`
    )
  })
  return ['| variable | current | threshold | effect | unit | period | source |', '|---|---|---|---|---|---|---|', ...rows].join('\n')
}

function renderAgainst(brief: DecisionBrief): string {
  const dissent = (brief.against?.dissent ?? []).map((item) => {
    const claim = text(item.claim) || text(item.dissent) || '(not provided)'
    const resolve = text(item.what_would_resolve) || text(item.resolved_by) || '(not stated)'
    return `- dissent ${text(item.lens) || '(unnamed lens)'}: ${claim} — resolve: ${resolve}`
  })
  const red = (brief.against?.red_team ?? []).map((item) => {
    const failure = text(item.failure_mode) || text(item.criterion) || '(not named)'
    const kill = text(item.kill_criterion) || text(item.criterion) || '(not stated)'
    return `- red team: ${failure} — kill: ${kill}`
  })
  return [...dissent, ...red].join('\n') || '- none recorded'
}

function renderGaps(brief: DecisionBrief): string {
  return (brief.gaps ?? []).map((item) => {
    const kind = asText(item.route_kind)
    const rawRoute = asText(item.route)
    const prefix = `${kind}:`
    const route = kind && rawRoute.toLowerCase().startsWith(prefix.toLowerCase())
      ? rawRoute.slice(prefix.length).trimStart()
      : rawRoute
    const criticalTag = item.critical ? ' (critical)' : ''
    const gap = asText(item.gap).replace(/^(\s*[A-Za-z_][A-Za-z0-9_-]*\s*):/, '$1\\:')
    return `- ${gap}${criticalTag} — ${asText(item.impact)}; owner ${asText(item.owner)}; route ${kind}:${route}; due ${asText(item.due)}`
  }).join('\n') || '- none'
}

function renderInstrument(brief: DecisionBrief): string {
  const instrument = brief.instrument ?? {}
  const panel = instrument.panel ?? {}
  const validation = instrument.validation ?? {}
  const conditions = (validation.conditions ?? [])
    .map(item => `${asText(item.id)} ${asText(item.severity)} ${asText(item.status)}: ${asText(item.text)}`)
    .join('; ') || 'none'
  return [
    `- inputs: ${asText(instrument.inputs, 'missing')}`,
    `- analysis: ${asText(instrument.analysis, 'missing')}`,
    `- panel: ${asText(panel.nature, 'missing')}; ${asText(panel.confidence, '?')} on ${asText(panel.scale, 'missing scale')}`,
    `- validation: assessment ${asText(validation.assessment, 'missing')}; candidate ${asText(validation.candidate, 'missing')}; conditions ${conditions}`,
    `- not done: ${asText(instrument.not_done, 'missing')}`,
  ].join('\n')
}

function renderAsk(brief: DecisionBrief): string {
  const ask = brief.ask ?? {}
  const options = (ask.options ?? [])
    .map(item => `- ${asText(item.label)} — ${asText(item.consequence)} (protocol: ${asText(item.protocol_option)})`)
    .join('\n')
  const recommended = asText(ask.recommended, 'not stated')
  return [`Question: ${asText(ask.question, 'missing')}`, '', options, '', `Recommended: ${recommended}`].join('\n')
}

/** Render a validated decision brief and its digest into the bounded comment block. */
export function renderBriefText(brief: DecisionBrief, digest: string): string {
  return [
    REGION_START,
    '',
    '## Decision brief',
    '',
    `- brief_digest: ${digest}`,
    `- as_of: ${asText(brief.provenance?.as_of, 'missing')}`,
    `- schema: ${asText(brief.schema, BRIEF_SCHEMA)}`,
    '',
    '### The call',
    '',
    renderCall(brief),
    '',
    '### The crux',
    '',
    renderCrux(brief),
    '',
    '### What would change the answer',
    '',
    renderChange(brief),
    '',
    '### The case against',
    '',
    renderAgainst(brief),
    '',
    '### What we don\'t know',
    '',
    renderGaps(brief),
    '',
    '### How this run was made',
    '',
    renderInstrument(brief),
    '',
    '### Your call',
    '',
    renderAsk(brief),
    '',
    '### Provenance',
    '',
    `- decisions recorded: ${list(brief.provenance?.decisions_recorded)}`,
    `- source iteration: ${asText(brief.provenance?.source_iteration, 'missing')}`,
    `- source basis digest: ${asText(brief.provenance?.source_basis_digest, 'null')}`,
    '',
    REGION_END,
  ].join('\n')
}

function replaceRegion(documentText: string, block: string): string | null {
  const region = readRegion(documentText)
  if (!region) return null
  const prefix = documentText
    .slice(0, region.start)
    .replace(/(?:^|\n)##\s+Decision brief[ \t]*\r?\n\s*$/i, match => (match.startsWith('\n') ? '\n' : ''))
  return `${prefix}${block}${documentText.slice(region.end)}`
}

/** A writable regular file inside the case, with no symlinked component. */
function targetProblem(runDir: string, file: string): string | null {
  try {
    assertContainedPath(runDir, file, { rejectSymlinks: true })
  } catch (error) {
    return errorMessageOf(error)
  }
  // A target must be an existing writable *regular* file: a directory passes
  // `exists` and `W_OK` but can never be replaced atomically (BUG-745).
  const regular = caseFiles(runDir).requireFile(file)
  if (regular !== null) return regular
  const rel = path.relative(runDir, file)
  try {
    // bizsim-lint-allow no-raw-case-fs: W_OK precheck after assertContainedPath(rejectSymlinks) and the regular-file check
    fs.accessSync(file, fs.constants.W_OK)
  } catch {
    return `${rel} is not writable`
  }
  return null
}

function syncRecordedDecisions(runDir: string, brief: ParsedBriefRecord): ParsedBriefRecord {
  const confirmed = decisionRows(runDir)
    .filter(row => row.status.toLowerCase() === 'confirmed')
    .map(row => row.id)
  if (confirmed.length === 0) return brief
  const current = array(brief.provenance?.decisions_recorded)
    .map(item => text(item))
    .filter(Boolean)
  const merged = [...new Set([...current, ...confirmed])]
  return { ...brief, provenance: { ...(brief.provenance ?? {}), decisions_recorded: merged } }
}

function readOpenBriefState(
  runDir: string,
  action: string,
): { readonly ok: true; readonly state: ReturnType<typeof readState> } | { readonly ok: false; readonly errors: readonly string[] } {
  let state
  try {
    state = readState(runDir)
  } catch (error) {
    return { ok: false, errors: [`state: ${errorMessageOf(error)}`] }
  }
  if (
    state.phase === 'closed'
    || state.status === 'blocked'
    || state.status === 'superseded'
    || state.status === 'accepted_working_view'
    || state.status === 'closed_unpublished'
  ) {
    return { ok: false, errors: [`cannot ${action} on ${state.phase} (${state.status}) run`] }
  }
  return { ok: true, state }
}

/**
 * Render the brief into ASSESSMENT (required) and FINAL (when it exists).
 * Returns the digest and the files written; refuses before writing anything.
 */
export function writeBrief(runDir: string, deps: { readonly rename?: RenameSyncFn | undefined } = {}): WriteBriefResult {
  const rename = deps.rename ?? fs.renameSync
  let brief: DecisionBrief | null
  let raw: ParsedBriefRecord | null
  try {
    ({ brief, raw } = readBrief(runDir))
  } catch (error) {
    return { ok: false, errors: [errorMessageOf(error)] }
  }
  if (!brief || !raw) return { ok: false, errors: ['assessment/DECISION.json is missing'] }
  const open = readOpenBriefState(runDir, 'write brief')
  if (!open.ok) return { ok: false, errors: [...open.errors] }
  const { state } = open
  const schemaVersion = effectiveStateSchemaVersion(runDir, state) ?? 0
  if (schemaVersion < BRIEF_SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [`run_schema_version ${state.run_schema_version ?? (schemaVersion || 'legacy')} is brief-legacy; --write requires v${BRIEF_SCHEMA_VERSION} and does not migrate`],
    }
  }
  const rawRecorded = raw.provenance?.decisions_recorded
  if (rawRecorded !== undefined && !Array.isArray(rawRecorded)) {
    return { ok: false, errors: ['provenance.decisions_recorded: must be an array'] }
  }
  let synced: ParsedBriefRecord
  try {
    synced = syncRecordedDecisions(runDir, raw)
  } catch (error) {
    return { ok: false, errors: [errorMessageOf(error)] }
  }
  const validation = validateBrief(synced, { runType: state.run_type, state, schemaVersion })
  if (validation.errors.length > 0) return { ok: false, errors: validation.errors }
  if (hasActiveAdoptDisposition(runDir)) {
    const guardRejection = adoptionGuardsRejection(runDir, state)
    if (guardRejection) return { ok: false, errors: [guardRejection] }
  }
  const digest = briefDigest(runDir, synced)
  const block = renderBriefText(parseValidatedBrief(synced)?.value ?? brief, digest)
  if (/(?::|\|)\s*undefined(?:\s*[—|]|\s*$)/m.test(block) || block.includes('[object Object]')) {
    return {
      ok: false,
      errors: [
        'rendered brief contains undefined or [object Object]; '
        + 'name against.dissent[].claim, against.red_team[].failure_mode/kill_criterion, and change[].current/source',
      ],
    }
  }
  const targets = [assessmentPath(runDir)]
  const final = finalFile(runDir)
  // "present but not a regular file" is a preflight failure, not an absent
  // document to skip: silently committing the other two would hide it (BUG-745).
  if (final.isFile) targets.push(final.path)
  else if (final.exists) {
    const problem = caseFiles(runDir).requireFile(final.path)
    return { ok: false, errors: [problem ?? 'deliverables/FINAL.md is not a regular file'] }
  }
  const decisionFile = briefPath(runDir)
  const problems = [...targets, decisionFile]
    .map(file => targetProblem(runDir, file))
    .filter((item): item is string => item !== null)
  if (problems.length > 0) return { ok: false, errors: problems }
  const writes: { readonly file: string; readonly text: string }[] = []
  for (const file of targets) {
    const rel = path.relative(runDir, file)
    const sourceText = caseFiles(runDir).read(file)
    let replaced: string | null = null
    try {
      replaced = replaceRegion(sourceText, block)
      if (replaced !== null && readRegion(replaced) === null) {
        return { ok: false, errors: [`${rel}: rendered brief breaks ${REGION_START}/${REGION_END} region boundaries`] }
      }
    } catch (error) {
      return { ok: false, errors: [`${rel}: ${errorMessageOf(error)}`] }
    }
    if (replaced === null) return { ok: false, errors: [`${rel} has no marked ${REGION_START} region`] }
    writes.push({ file, text: replaced })
  }
  const next: ParsedBriefRecord = { ...synced, provenance: { ...(synced.provenance ?? {}), brief_digest: digest } }
  try {
    writeTransaction(
      runDir,
      [...writes, { file: decisionFile, text: `${JSON.stringify(next, null, 2)}\n` }],
      { rename, rejectSymlinks: true },
    )
  } catch (error) {
    return { ok: false, errors: [errorMessageOf(error)] }
  }
  return { ok: true, digest, files: targets.map(file => path.relative(runDir, file)) }
}

/** Result returned by `syncFinalSections`. */
export type SyncFinalSectionsResult =
  | {
    readonly ok: true
    readonly changed: boolean
    readonly updated: readonly string[]
    readonly file: 'deliverables/FINAL.md'
  }
  | { readonly ok: false; readonly errors: readonly string[] }

function syncHumanDecisionRecordSection(docText: string, runDir: string): { text: string; changed: boolean } {
  const confirmed = decisionRows(runDir).filter(row => row.status.toLowerCase() === 'confirmed')
  if (confirmed.length === 0) return { text: docText, changed: false }
  const doc = parseDocument(docText)
  const section = findSection(doc, 'Human decision record')
  if (!section) return { text: docText, changed: false }
  const lines = normalizeLines(docText)
  const bodyLines = lines.slice(section.bodyStart, section.bodyEnd)
  const bodyText = bodyLines.join('\n')
  const missingRows = confirmed.filter(row => !new RegExp(`(?<![A-Za-z0-9_])${row.id}(?![A-Za-z0-9_])`).test(bodyText))
  if (missingRows.length === 0) return { text: docText, changed: false }
  const rendered = missingRows.map(
    row => `- ${row.id}: ${row.type}=${row.option} (owner: ${row.owner}, phase: ${row.phase}, candidate: ${row.candidate})`,
  )
  const isEmptyOrPlaceholder = bodyText.trim() === '' || isPlaceholderBlock(bodyText, { allowTable: true })
  let nextLines: string[]
  if (isEmptyOrPlaceholder) {
    nextLines = [
      ...lines.slice(0, section.bodyStart),
      '',
      ...rendered,
      '',
      ...lines.slice(section.bodyEnd),
    ]
  } else {
    let endTrim = section.bodyEnd
    while (endTrim > section.bodyStart && (lines[endTrim - 1] ?? '').trim() === '') endTrim -= 1
    nextLines = [
      ...lines.slice(0, endTrim),
      ...rendered,
      ...lines.slice(endTrim),
    ]
  }
  const joined = nextLines.join('\n')
  return { text: joined.endsWith('\n') ? joined : `${joined}\n`, changed: true }
}

/**
 * Atomically sync mechanical sections of `deliverables/FINAL.md` (`- outcome_kind:`,
 * `## Scenario table`, and missing confirmed `DEC-*` rows in `## Human decision record`)
 * while preserving all authored prose and the marked `## Decision brief` region.
 * Caller must hold `withGuardedCaseLock`.
 */
export function syncFinalSections(runDir: string): SyncFinalSectionsResult {
  const open = readOpenBriefState(runDir, 'sync deliverables/FINAL.md')
  if (!open.ok) return open
  const disposition = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])
  if (!disposition) {
    return { ok: false, errors: ['cannot sync deliverables/FINAL.md: no H2 candidate_disposition recorded at reviewed or validated'] }
  }
  const expectedOutcome = FINAL_OUTCOME_BY_DISPOSITION[disposition.option]
  if (!expectedOutcome) {
    return { ok: false, errors: [`cannot derive outcome_kind from H2 option "${disposition.option}"`] }
  }
  const final = finalFile(runDir)
  if (!final.exists) return { ok: false, errors: ['missing deliverables/FINAL.md'] }
  if (!final.isFile) return { ok: false, errors: ['deliverables/FINAL.md is not a regular file inside the case'] }
  const problem = targetProblem(runDir, final.path)
  if (problem !== null) return { ok: false, errors: [problem] }

  const original = caseFiles(runDir).read(final.path)
  let nextText = original
  const updated: string[] = []
  try {
    // Parse once upfront so GrammarError fails closed before any rewrite.
    parseDocument(original)
    const withOutcome = upsertDocumentHeader(nextText, 'outcome_kind', expectedOutcome)
    if (withOutcome !== nextText) {
      nextText = withOutcome
      updated.push('outcome_kind')
    }
    const scenarioTable = renderScenarioSummaryTable(runDir)
    if (scenarioTable !== null && findSection(parseDocument(nextText), 'Scenario table')) {
      const withScenario = replaceSectionTable(nextText, 'Scenario table', scenarioTable.split('\n'), 'deliverables/FINAL.md')
      if (withScenario !== nextText) {
        nextText = withScenario
        updated.push('Scenario table')
      }
    }
    const syncedDecisions = syncHumanDecisionRecordSection(nextText, runDir)
    if (syncedDecisions.changed && syncedDecisions.text !== nextText) {
      nextText = syncedDecisions.text
      updated.push('Human decision record')
    }
  } catch (error) {
    return { ok: false, errors: [errorMessageOf(error)] }
  }

  const changed = nextText !== original
  if (changed) {
    try {
      writeAtomic(runDir, 'deliverables/FINAL.md', nextText, { rejectSymlinks: true })
    } catch (error) {
      return { ok: false, errors: [`deliverables/FINAL.md: ${errorMessageOf(error)}`] }
    }
  }
  return { ok: true, changed, updated, file: 'deliverables/FINAL.md' }
}
