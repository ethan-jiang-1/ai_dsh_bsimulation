import fs from 'node:fs'
import path from 'node:path'
import { GrammarError, RULE, keyLines, normalizeLines, parseDocument, scanStructure } from './document.ts'
import { assertContainedPath } from './paths.ts'
import { readState } from './state.ts'
import { writeTransaction, type RenameSyncFn } from './write.ts'
import { caseFiles, finalFile } from './read.ts'
import { decisionRows } from './decisions.ts'
import { asText, errorMessageOf, isRecord } from './value.ts'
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
  readBrief,
  text,
  validateBrief,
  type DecisionBrief,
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
  return array(brief.crux).filter(isRecord).map((item) => {
    const refs = array(item.refs).map(r => asText(r)).filter(Boolean).join(', ')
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
  const rows = array(brief.change).filter(isRecord).map((item) => {
    const current = item.current ?? item.baseline ?? 'not stated'
    const threshold = typeof item.threshold === 'number' && Number.isFinite(item.threshold)
      ? String(item.threshold)
      : (text(item.threshold) || 'not computed')
    const source = text(item.source)
      || array(item.refs).map(r => asText(r)).filter(Boolean).join(', ')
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
  const dissent = array(brief.against?.dissent).filter(isRecord).map((item) => {
    const claim = text(item.claim) || text(item.dissent) || '(not provided)'
    const resolve = text(item.what_would_resolve) || text(item.resolved_by) || '(not stated)'
    return `- dissent ${text(item.lens) || '(unnamed lens)'}: ${claim} — resolve: ${resolve}`
  })
  const red = array(brief.against?.red_team).filter(isRecord).map((item) => {
    const failure = text(item.failure_mode) || text(item.criterion) || '(not named)'
    const kill = text(item.kill_criterion) || text(item.criterion) || '(not stated)'
    return `- red team: ${failure} — kill: ${kill}`
  })
  return [...dissent, ...red].join('\n') || '- none recorded'
}

function renderGaps(brief: DecisionBrief): string {
  return array(brief.gaps).filter(isRecord).map((item) => {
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
  const panel = isRecord(instrument.panel) ? instrument.panel : {}
  const validation = isRecord(instrument.validation) ? instrument.validation : {}
  const conditions = array(validation.conditions)
    .filter(isRecord)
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
  const rawOptions = array(ask.options)
  const options = rawOptions
    .filter(isRecord)
    .map(item => `- ${asText(item.label)} — ${asText(item.consequence)} (protocol: ${asText(item.protocol_option)})`)
    .join('\n')
  const rawRecommended = ask.recommended
  const selected = typeof rawRecommended === 'number' && Number.isInteger(rawRecommended) && rawRecommended >= 0 && rawRecommended < rawOptions.length
    ? rawOptions[rawRecommended]
    : undefined
  const recommended = isRecord(selected) ? asText(selected.label, 'not stated') : asText(rawRecommended, 'not stated')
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

function syncRecordedDecisions(runDir: string, brief: DecisionBrief): DecisionBrief {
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

/**
 * Render the brief into ASSESSMENT (required) and FINAL (when it exists).
 * Returns the digest and the files written; refuses before writing anything.
 */
export function writeBrief(runDir: string, deps: { readonly rename?: RenameSyncFn | undefined } = {}): WriteBriefResult {
  const rename = deps.rename ?? fs.renameSync
  let brief: DecisionBrief | null
  try {
    ({ brief } = readBrief(runDir))
  } catch (error) {
    return { ok: false, errors: [errorMessageOf(error)] }
  }
  if (!brief) return { ok: false, errors: ['assessment/DECISION.json is missing'] }
  const state = readState(runDir)
  if (typeof state.run_schema_version !== 'number' || !Number.isInteger(state.run_schema_version) || state.run_schema_version < BRIEF_SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [`run_schema_version ${state.run_schema_version ?? 'legacy'} is brief-legacy; --write requires v${BRIEF_SCHEMA_VERSION} and does not migrate`],
    }
  }
  const rawRecorded = brief.provenance?.decisions_recorded
  if (rawRecorded !== undefined && !Array.isArray(rawRecorded)) {
    return { ok: false, errors: ['provenance.decisions_recorded: must be an array'] }
  }
  let synced: DecisionBrief
  try {
    synced = syncRecordedDecisions(runDir, brief)
  } catch (error) {
    return { ok: false, errors: [errorMessageOf(error)] }
  }
  const validation = validateBrief(synced, { runType: state.run_type, state })
  if (validation.errors.length > 0) return { ok: false, errors: validation.errors }
  const guardRejection = adoptionGuardsRejection(runDir, state)
  if (guardRejection) return { ok: false, errors: [guardRejection] }
  const digest = briefDigest(runDir, synced)
  const block = renderBriefText(synced, digest)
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
  const next: DecisionBrief = { ...synced, provenance: { ...(synced.provenance ?? {}), brief_digest: digest } }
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
