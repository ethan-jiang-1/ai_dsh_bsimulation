/**
 * Idempotent, locked generators for `panel/brief.md` (blind anti-anchored
 * projection checked against `gates/panel.ts:findBriefAnchoringErrors`) and
 * `panel/PANEL.md` (deterministic seat tally without score averaging).
 */
import path from 'node:path'
import { readKernelText } from './case-ops.ts'
import { findSection, normalizeLines, parseDocument } from './document.ts'
import { sectionTable } from './md.ts'
import {
  PANEL_REPORTS,
  PANEL_VERDICTS,
  VERDICT_KEYS,
  findBriefAnchoringErrors,
  panelVerdictClass,
} from './gates/panel.ts'
import { templateDir } from './paths.ts'
import { caseFiles, describeReadFailure, readJsonObject, readTextResult } from './read.ts'
import { readQuestionSafe } from './run-question.ts'
import { readState, withGuardedCaseLock, type RunState } from './state.ts'
import { asText, errorMessageOf, isRecord } from './value.ts'
import { writeAtomic } from './write.ts'

const WRITE_BLOCKED_STATUSES = new Set([
  'blocked',
  'superseded',
  'closed_unpublished',
  'accepted_working_view',
])

const BRIEF_FIELDS = ['Run', 'Question', 'Basis', 'Scenarios', 'Ask', 'Constraints'] as const

/** Result returned by `previewPanelBrief` / `writePanelBrief`. */
export type PanelBriefResult =
  | { readonly ok: true; readonly file: 'panel/brief.md'; readonly wrote: boolean; readonly changed: boolean; readonly content: string }
  | { readonly ok: false; readonly errors: readonly string[] }

/** One normalized seat verdict read from `panel/verdicts/*.json`. */
export interface PanelTallySeat {
  readonly file: string
  readonly lens: string
  readonly verdict: string
  readonly bucket: 'support' | 'conditional' | 'oppose' | 'other'
  readonly confidence: number
  readonly topRisk: string
  readonly mustAnswer: readonly string[]
  readonly killCriteria: readonly string[]
}

/** Deterministic tally payload returned by `tallyPanel` / `writePanelTally`. */
export type PanelTallyResult =
  | {
    readonly ok: true
    readonly file: 'panel/PANEL.md'
    readonly wrote: boolean
    readonly changed: boolean
    readonly seats: number
    readonly unanimous: boolean
    readonly distribution: Readonly<Record<string, number>>
    readonly buckets: Readonly<Record<string, number>>
    readonly sections: Readonly<Record<(typeof PANEL_REPORTS)[number], string>>
  }
  | { readonly ok: false; readonly errors: readonly string[] }

function singleLine(raw: unknown): string {
  return asText(raw).replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim()
}

function summarizeBasisForBrief(runDir: string): { text: string; errors: string[] } {
  const res = readJsonObject(runDir, 'basis/basis.json', { rejectSymlinks: true })
  if (!res.ok) {
    return { text: '', errors: [res.status === 'absent' ? 'missing basis/basis.json' : `basis/basis.json: ${describeReadFailure(res)}`] }
  }
  const items = Array.isArray(res.value.items) ? res.value.items : []
  const parts: string[] = []
  for (const entry of items) {
    if (!isRecord(entry) || typeof entry.basis_id !== 'string' || !/^B-\d+$/.test(entry.basis_id.trim())) continue
    const id = entry.basis_id.trim()
    const role = singleLine(entry.role)
    const val = singleLine(entry.value)
    const unit = singleLine(entry.unit)
    const status = singleLine(entry.status)
    const detail = [role, [val, unit].filter(Boolean).join(' '), status].filter(Boolean).join(', ')
    parts.push(detail ? `${id} (${detail})` : id)
  }
  if (parts.length === 0) return { text: '', errors: ['basis/basis.json has no B-* items for panel brief'] }
  return { text: parts.join('; '), errors: [] }
}

function summarizeScenariosForBrief(runDir: string): { text: string; errors: string[] } {
  const tsRes = readJsonObject(runDir, 'scenarios/timeseries.json', { rejectSymlinks: true })
  if (tsRes.ok && Array.isArray(tsRes.value.strategies) && tsRes.value.strategies.length > 0) {
    const currency = singleLine(tsRes.value.currency)
    const parts: string[] = []
    for (const s of tsRes.value.strategies) {
      if (!isRecord(s) || typeof s.id !== 'string' || s.id.trim() === '') continue
      const summary = isRecord(s.computed) && isRecord(s.computed.summary) ? s.computed.summary : null
      if (summary) {
        parts.push(`${s.id.trim()} (min_cash=${asText(summary.min_cash)} ${currency}, ending_cash=${asText(summary.ending_cash)} ${currency})`)
      } else {
        parts.push(s.id.trim())
      }
    }
    if (parts.length > 0) return { text: parts.join('; '), errors: [] }
  }
  const modelRes = readJsonObject(runDir, 'scenarios/model.json', { rejectSymlinks: true })
  if (modelRes.ok) {
    const scenarios = Array.isArray(modelRes.value.scenarios) ? modelRes.value.scenarios : []
    const parts: string[] = []
    for (const s of scenarios) {
      if (!isRecord(s) || typeof s.id !== 'string' || s.id.trim() === '') continue
      if (isRecord(s.outputs)) {
        const kv = Object.entries(s.outputs).map(([k, v]) => `${k}=${v === null ? 'unrecoverable' : asText(v)}`).join(', ')
        parts.push(kv ? `${s.id.trim()} (${kv})` : s.id.trim())
      } else {
        parts.push(s.id.trim())
      }
    }
    if (parts.length > 0) return { text: parts.join('; '), errors: [] }
    if (Array.isArray(modelRes.value.derived) && modelRes.value.derived.length > 0) {
      const baseKv = modelRes.value.derived
        .filter((d): d is Record<string, unknown> => isRecord(d) && typeof d.metric_id === 'string')
        .map(d => `${d.metric_id as string}=${asText(d.output)} ${singleLine(d.unit)}`.trim())
      if (baseKv.length > 0) return { text: `base (${baseKv.join(', ')})`, errors: [] }
    }
  }
  return { text: '', errors: ['no scenarios/model.json or scenarios/timeseries.json scenario entries found'] }
}

function summarizeConstraintsForBrief(runDir: string): string {
  const goalRes = readTextResult(runDir, 'frame/GOAL.md', { rejectSymlinks: true })
  if (!goalRes.ok) return 'none declared'
  const parts: string[] = []
  try {
    for (const heading of ['Fixed constraints', 'Decision preferences']) {
      const table = sectionTable(goalRes.value, heading)
      if (!table) continue
      const idIdx = table.headers.indexOf('id')
      const descIdx = table.headers.findIndex(h => h !== 'id')
      for (const row of table.data) {
        const id = idIdx >= 0 ? singleLine(row[idIdx]) : ''
        const desc = descIdx >= 0 ? singleLine(row[descIdx]) : ''
        if (id && !/^<.*>$/.test(id)) parts.push(desc ? `${id}: ${desc}` : id)
      }
    }
  } catch {
    return 'none declared'
  }
  return parts.length > 0 ? parts.join('; ') : 'none declared'
}

function mergePanelBriefFields(existingText: string | null, fields: Readonly<Record<string, string>>): string {
  const renderedFields = BRIEF_FIELDS.map(label => `- ${label}: ${fields[label] ?? ''}`)
  if (existingText === null) {
    return ['# Panel brief', '', ...renderedFields, ''].join('\n')
  }
  const lines = normalizeLines(existingText)
  const doc = parseDocument(existingText)
  const firstSection = doc.sections.find(s => s.level === 2)?.start ?? lines.length
  const extraLines: string[] = []
  const labelSet = new Set(BRIEF_FIELDS.map(l => l.toLowerCase()))
  let title = '# Panel brief'
  let sawTitle = false
  for (let i = 0; i < firstSection; i += 1) {
    const raw = lines[i] ?? ''
    const trimmed = raw.trim()
    if (!sawTitle && !doc.fences[i] && doc.title !== null && (doc.visible[i] ?? '').trim() === `# ${doc.title}`) {
      title = raw
      sawTitle = true
      continue
    }
    const labelMatch = /^[-*]\s+([A-Za-z][A-Za-z0-9 _-]*)\s*:/.exec(trimmed)
    if (labelMatch?.[1] && labelSet.has(labelMatch[1].trim().toLowerCase())) continue
    if (trimmed === '' && extraLines.length === 0) continue
    if (/^<!--[\s\S]*-->$/.test(trimmed) && !sawTitle) continue
    extraLines.push(raw)
  }
  const tail = lines.slice(firstSection)
  const body = [title, '', ...renderedFields]
  if (extraLines.length > 0) body.push('', ...extraLines)
  if (tail.length > 0) body.push('', ...tail)
  const joined = body.join('\n')
  return joined.endsWith('\n') ? joined : `${joined}\n`
}

function buildPanelBrief(runDir: string, state: RunState): PanelBriefResult {
  const basis = summarizeBasisForBrief(runDir)
  const scenarios = summarizeScenariosForBrief(runDir)
  const errors = [...basis.errors, ...scenarios.errors]
  if (errors.length > 0) return { ok: false, errors }
  let question = 'Assess this run independently against its Basis and scenario outputs.'
  try {
    const q = readQuestionSafe(runDir)
    if (q && q.trim() !== '') question = singleLine(q)
  } catch {
    // Fall back to neutral placeholder only when RUN.md has no readable question.
  }
  const existing = readTextResult(runDir, 'panel/brief.md', { rejectSymlinks: true })
  if (!existing.ok && existing.status !== 'absent') {
    return { ok: false, errors: [`panel/brief.md: ${describeReadFailure(existing)}`] }
  }
  const content = mergePanelBriefFields(existing.ok ? existing.value : null, {
    Run: state.run_id,
    Question: question,
    Basis: basis.text,
    Scenarios: scenarios.text,
    Ask: 'Independently evaluate the factual Basis and scenario trade-offs for the stated decision question.',
    Constraints: summarizeConstraintsForBrief(runDir),
  })
  const anchorErrors = findBriefAnchoringErrors(content)
  if (anchorErrors.length > 0) {
    return { ok: false, errors: anchorErrors }
  }
  return {
    ok: true,
    file: 'panel/brief.md',
    wrote: false,
    changed: !existing.ok || existing.value !== content,
    content,
  }
}

/** Preview a blind anti-anchored `panel/brief.md` read-only. */
export function previewPanelBrief(runDir: string): PanelBriefResult {
  try {
    return buildPanelBrief(runDir, readState(runDir))
  } catch (error) {
    return { ok: false, errors: [errorMessageOf(error)] }
  }
}

/** Generate and atomically write blind anti-anchored `panel/brief.md` under lock. */
export function writePanelBrief(runDir: string): PanelBriefResult {
  return withGuardedCaseLock(runDir, (state) => {
    if (state.phase === 'closed' || WRITE_BLOCKED_STATUSES.has(state.status)) {
      return { ok: false, errors: [`cannot write panel/brief.md: case is ${state.phase} (${state.status})`] }
    }
    const built = buildPanelBrief(runDir, state)
    if (!built.ok) return built
    if (built.changed) {
      try {
        writeAtomic(runDir, 'panel/brief.md', built.content, { rejectSymlinks: true })
      } catch (error) {
        return { ok: false, errors: [`panel/brief.md: ${errorMessageOf(error)}`] }
      }
    }
    return { ...built, wrote: built.changed }
  })
}

function readStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map(item => singleLine(item)).filter(Boolean)
}

function loadSeats(runDir: string): { seats: PanelTallySeat[]; errors: string[] } {
  const files = caseFiles(runDir)
  const dir = path.join(runDir, 'panel/verdicts')
  if (files.kind(dir) !== 'dir') return { seats: [], errors: ['missing panel/verdicts/'] }
  const names = files.list(dir).filter(name => name.endsWith('.json')).sort()
  if (names.length < 3) return { seats: [], errors: [`panel tally needs >=3 verdicts, found ${names.length}`] }

  const seats: PanelTallySeat[] = []
  const seenLenses = new Set<string>()
  const errors: string[] = []
  for (const name of names) {
    const rel = `panel/verdicts/${name}`
    const res = readJsonObject(runDir, rel, { rejectSymlinks: true })
    if (!res.ok) {
      errors.push(`${rel}: ${describeReadFailure(res)}`)
      continue
    }
    const record = res.value
    for (const key of VERDICT_KEYS) {
      if (!(key in record) && !(key === 'must_answer' && 'must_answer_questions' in record)) {
        errors.push(`${rel}: missing ${key}`)
      }
    }
    const lens = singleLine(record.lens)
    if (!lens) {
      errors.push(`${rel}: lens is empty`)
      continue
    }
    const lensKey = lens.toLowerCase()
    if (seenLenses.has(lensKey)) {
      errors.push(`${rel}: repeats lens ${lens}`)
      continue
    }
    seenLenses.add(lensKey)
    const verdict = singleLine(record.verdict).toLowerCase()
    if (!(PANEL_VERDICTS as readonly string[]).includes(verdict)) {
      errors.push(`${rel}: verdict "${verdict}" is not ${PANEL_VERDICTS.join('|')}`)
      continue
    }
    const confidence = typeof record.confidence === 'number' && Number.isFinite(record.confidence) ? record.confidence : Number.NaN
    if (!Number.isFinite(confidence) || confidence < 1 || confidence > 5) {
      errors.push(`${rel}: confidence must be between 1 and 5`)
      continue
    }
    const risks = readStringList(record.top_risks)
    const rawMust = 'must_answer' in record ? record.must_answer : record.must_answer_questions
    seats.push({
      file: name,
      lens,
      verdict,
      bucket: panelVerdictClass(verdict),
      confidence,
      topRisk: risks[0] ?? 'no risk recorded',
      mustAnswer: readStringList(rawMust),
      killCriteria: readStringList(record.kill_criteria),
    })
  }
  if (errors.length === 0 && seenLenses.size < 3) {
    errors.push(`panel tally needs >=3 distinct lenses, found ${seenLenses.size}`)
  }
  return { seats: seats.sort((a, b) => a.lens.toLowerCase().localeCompare(b.lens.toLowerCase())), errors }
}

function buildPanelTallySections(seats: readonly PanelTallySeat[]): {
  unanimous: boolean
  distribution: Record<string, number>
  buckets: Record<string, number>
  sections: Record<(typeof PANEL_REPORTS)[number], string>
} {
  const distribution: Record<string, number> = {}
  const buckets: Record<string, number> = { support: 0, conditional: 0, oppose: 0 }
  for (const seat of seats) {
    distribution[seat.verdict] = (distribution[seat.verdict] ?? 0) + 1
    if (seat.bucket in buckets) buckets[seat.bucket] = (buckets[seat.bucket] ?? 0) + 1
  }
  const activeBuckets = Object.entries(buckets).filter(([, count]) => count > 0)
  const uniqueVerdicts = [...new Set(seats.map(s => s.verdict))]
  const lensList = seats.map(s => s.lens).join(', ')
  const seatSummary = seats.map(s => `${s.lens}: ${s.verdict} (confidence ${s.confidence}/5)`).join('; ')
  const hasStrongOppose = seats.some(s => s.verdict === 'strong_oppose')
  const h1Note = hasStrongOppose
    ? ' H1 options: request more evidence, rerun, or conditional progression.'
    : ''

  let unanimous = false
  let consensus: string
  let dissent: string
  if (activeBuckets.length === 1) {
    unanimous = true
    const onlyBucket = activeBuckets[0]?.[0] ?? ''
    if (uniqueVerdicts.length === 1) {
      consensus = `All ${seats.length} seats (${lensList}) returned ${uniqueVerdicts[0]}.${h1Note}`
    } else {
      consensus = `All ${seats.length} seats (${lensList}) are in the ${onlyBucket} bucket (${seatSummary}).${h1Note}`
    }
    dissent = '- none'
  } else {
    const bucketSummary = activeBuckets.map(([name, count]) => `${name}: ${count}`).join(', ')
    consensus = `Split (${bucketSummary}) — ${seatSummary}.${h1Note}`
    dissent = seats.map(s => `- ${s.lens} (${s.verdict}, ${s.confidence}/5): ${s.topRisk}`).join('\n')
  }

  const condLines: string[] = []
  const seenCond = new Set<string>()
  for (const seat of seats) {
    if (seat.bucket === 'support' && seat.killCriteria.length === 0) continue
    for (const item of seat.killCriteria) {
      const key = `${seat.lens.toLowerCase()}::${item.toLowerCase()}`
      if (seenCond.has(key)) continue
      seenCond.add(key)
      condLines.push(`- ${seat.lens}: ${item}`)
    }
  }
  const conditions = condLines.length > 0 ? condLines.join('\n') : '- none'

  const openLines: string[] = []
  const seenOpen = new Set<string>()
  for (const seat of seats) {
    for (const item of seat.mustAnswer) {
      const key = item.toLowerCase()
      if (seenOpen.has(key)) continue
      seenOpen.add(key)
      openLines.push(`- ${seat.lens}: ${item}`)
    }
  }
  const unanswered = openLines.length > 0 ? openLines.join('\n') : '- none'

  return {
    unanimous,
    distribution,
    buckets,
    sections: { consensus, dissent, conditions, unanswered },
  }
}

function replaceSectionBody(mdText: string, heading: string, body: string): string {
  const lines = normalizeLines(mdText)
  const doc = parseDocument(mdText)
  const section = findSection(doc, heading)
  if (!section) throw new Error(`panel/PANEL.md is missing ## ${heading} section`)
  const nextLines = [
    ...lines.slice(0, section.bodyStart),
    '',
    ...body.split('\n'),
    '',
    ...lines.slice(section.bodyEnd),
  ]
  const joined = nextLines.join('\n')
  return joined.endsWith('\n') ? joined : `${joined}\n`
}

function renderPanelMarkdown(existingText: string, sections: Readonly<Record<(typeof PANEL_REPORTS)[number], string>>): string {
  const titles: readonly [(typeof PANEL_REPORTS)[number], string][] = [
    ['consensus', 'Consensus'],
    ['dissent', 'Dissent'],
    ['conditions', 'Conditions'],
    ['unanswered', 'Unanswered'],
  ]
  let next = existingText
  for (const [key, title] of titles) {
    next = replaceSectionBody(next, title, sections[key])
  }
  return next
}

function computeTally(runDir: string): PanelTallyResult {
  const loaded = loadSeats(runDir)
  if (loaded.errors.length > 0) return { ok: false, errors: loaded.errors }
  const tally = buildPanelTallySections(loaded.seats)
  const existing = readTextResult(runDir, 'panel/PANEL.md', { rejectSymlinks: true })
  if (!existing.ok && existing.status !== 'absent') {
    return { ok: false, errors: [`panel/PANEL.md: ${describeReadFailure(existing)}`] }
  }
  const baseText = existing.ok
    ? existing.value
    : readKernelText(path.join(templateDir(), 'panel/PANEL.md'))
  let nextText: string
  try {
    nextText = renderPanelMarkdown(baseText, tally.sections)
  } catch (error) {
    return { ok: false, errors: [errorMessageOf(error)] }
  }
  return {
    ok: true,
    file: 'panel/PANEL.md',
    wrote: false,
    changed: !existing.ok || existing.value !== nextText,
    seats: loaded.seats.length,
    unanimous: tally.unanimous,
    distribution: tally.distribution,
    buckets: tally.buckets,
    sections: tally.sections,
  }
}

/** Tally `panel/verdicts/*.json` deterministically read-only without averaging scores. */
export function tallyPanel(runDir: string): PanelTallyResult {
  return computeTally(runDir)
}

/** Tally `panel/verdicts/*.json` and update `panel/PANEL.md` atomically under lock. */
export function writePanelTally(runDir: string): PanelTallyResult {
  return withGuardedCaseLock(runDir, (state) => {
    if (state.phase === 'closed' || WRITE_BLOCKED_STATUSES.has(state.status)) {
      return { ok: false, errors: [`cannot write panel/PANEL.md: case is ${state.phase} (${state.status})`] }
    }
    const tally = computeTally(runDir)
    if (!tally.ok) return tally
    const existing = readTextResult(runDir, 'panel/PANEL.md', { rejectSymlinks: true })
    const baseText = existing.ok
      ? existing.value
      : readKernelText(path.join(templateDir(), 'panel/PANEL.md'))
    const nextText = renderPanelMarkdown(baseText, tally.sections)
    if (!existing.ok || nextText !== existing.value) {
      try {
        writeAtomic(runDir, 'panel/PANEL.md', nextText, { rejectSymlinks: true })
      } catch (error) {
        return { ok: false, errors: [`panel/PANEL.md: ${errorMessageOf(error)}`] }
      }
    }
    return { ...tally, wrote: !existing.ok || nextText !== existing.value }
  })
}
