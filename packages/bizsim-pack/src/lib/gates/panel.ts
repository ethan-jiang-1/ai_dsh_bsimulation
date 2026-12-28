import path from 'node:path'
import { RECOMMENDATIONS } from '../brief-core.ts'
import { isPlaceholderText, labeledLines, parseDocument, unfencedText } from '../document.ts'
import { sectionBody, sectionContentLines, topHeaderValue } from '../md.ts'
import { caseFiles, describeReadFailure, readJsonObject } from '../read.ts'
import { RUN_SCHEMA_VERSION, effectiveStateSchemaVersion, readState, unsupportedSchemaError } from '../state-core.ts'
import { asText, errorMessageOf, isRecord } from '../value.ts'
import type { GateCheckResult } from './read-state.ts'
import { gateData } from './gate-data.ts'

export const VERDICT_KEYS = ['lens', 'verdict', 'confidence', 'top_strengths', 'top_risks', 'must_answer', 'kill_criteria', 'basis_refs'] as const

/**
 * The one panel vocabulary: a seat's verdict is one of these five. The gate
 * enforces it and the cockpit surfaces bucket on it; neither keeps its own copy.
 */
export const PANEL_VERDICTS = ['support', 'strong_support', 'conditional', 'oppose', 'strong_oppose'] as const

/** Fields where content is the point; `kill_criteria` may honestly be empty. */
const NON_EMPTY_ARRAYS = ['top_strengths', 'top_risks', 'must_answer', 'basis_refs'] as const
const ARRAY_KEYS = [...NON_EMPTY_ARRAYS, 'kill_criteria'] as const

/** A string with words, a finite number, or a container with content. */
function hasContent(value: unknown): boolean {
  if (typeof value === 'string') return value.trim() !== ''
  if (typeof value === 'number') return Number.isFinite(value)
  if (Array.isArray(value)) return value.some(hasContent)
  if (isRecord(value)) return Object.values(value).some(hasContent)
  return false
}

const ANCHORING_LABEL_RE = new RegExp([
  '^(?:recommendation|recommended|verdict|panel\\s*verdict|chair\\s*verdict|final\\s*verdict|decision|conclusion',
  '|建议|推荐|结论|最终结论|裁决|推荐结论)$',
].join(''), 'i')
let cachedLeakedEnumRe: RegExp | null = null
function leakedEnumRe(): RegExp {
  // Compute lazily to avoid circular initialization between brief-core.ts and gates/panel.ts.
  if (!cachedLeakedEnumRe) {
    const tokens = [
      ...RECOMMENDATIONS.filter(value => value !== 'go'),
      ...PANEL_VERDICTS.filter(value => value === 'strong_support' || value === 'strong_oppose'),
    ]
    cachedLeakedEnumRe = new RegExp(`\\b(?:${tokens.join('|')})\\b`, 'i')
  }
  return cachedLeakedEnumRe
}
const INLINE_CONCLUSION_RE = /(?:recommended|recommendation|verdict|推荐结论|建议结论|主控建议|最终结论)\s*[:：]/i

function checkBriefAntiAnchoring(doc: ReturnType<typeof parseDocument>, rows: ReturnType<typeof labeledLines>): string[] {
  const errors: string[] = []
  for (const row of rows) {
    if (ANCHORING_LABEL_RE.test(row.label.trim())) {
      errors.push(`brief.md: anchoring conclusion label "${row.label}" leaks a verdict into blind review`)
    }
  }
  const unfenced = unfencedText(doc)
  const enumMatch = leakedEnumRe().exec(unfenced)
  if (enumMatch) {
    errors.push(`brief.md: leaked conclusion enum "${enumMatch[0]}" must not appear in blind review brief`)
  }
  const inlineMatch = INLINE_CONCLUSION_RE.exec(unfenced)
  if (inlineMatch) {
    errors.push(`brief.md: anchoring conclusion marker "${inlineMatch[0].trim()}" must not appear in blind review brief`)
  }
  return errors
}

/**
 * Validate rendered `panel/brief.md` text against blind-review anti-anchoring rules
 * using the single gate owner so generators and gates can never drift.
 */
export function findBriefAnchoringErrors(text: string): string[] {
  const doc = parseDocument(text)
  return checkBriefAntiAnchoring(doc, labeledLines(doc))
}

function loadValidBasisIds(runDir: string): { ids: Set<string> | null; error: string | null } {
  const res = readJsonObject(runDir, 'basis/basis.json')
  if (!res.ok) {
    return {
      ids: null,
      error: res.status === 'absent' ? 'missing basis/basis.json for v14+ panel basis_refs check' : `basis/basis.json: ${describeReadFailure(res)}`,
    }
  }
  if (!Array.isArray(res.value.items)) {
    return { ids: null, error: 'basis/basis.json items must be an array for v14+ panel basis_refs check' }
  }
  const ids = new Set<string>()
  for (const item of res.value.items) {
    if (isRecord(item) && typeof item.basis_id === 'string' && /^B-\d+$/.test(item.basis_id)) {
      ids.add(item.basis_id)
    }
  }
  return { ids, error: null }
}

function checkBrief(text: string, runId: string | null = null, v14 = false): string[] {
  const errors: string[] = []
  const doc = parseDocument(text)
  const rows = labeledLines(doc)
  const run = rows.find(row => row.label.toLowerCase() === 'run')
  if (!run) errors.push('brief.md: missing - Run field')
  if (runId && run && run.value !== '' && run.value !== runId) {
    errors.push(`brief.md: - Run is ${run.value}, not this run (${runId})`)
  }
  for (const row of rows) {
    if (row.value === '') errors.push(`brief.md: unfilled field "${row.label}"`)
  }
  if (rows.length === 0) errors.push('brief.md: no labeled fields; copy the template and fill it')
  const unfenced = unfencedText(doc)
  if (!/B-\d+/.test(unfenced)) errors.push('brief.md: does not name a B-* Basis input')
  if (!/S-\d+|\bbase\b|\bupside\b|\bdownside\b/i.test(unfenced)) {
    errors.push('brief.md: does not name a scenario input')
  }
  if (v14) errors.push(...checkBriefAntiAnchoring(doc, rows))
  return errors
}

/** The four chair sections required in `panel/PANEL.md`. */
export const PANEL_REPORTS = ['consensus', 'dissent', 'conditions', 'unanswered'] as const

/** The content of one report: all real grammar section lines or a document-header key. */
function reportContent(text: string, label: string): string | null {
  const body = sectionBody(text, label)
  if (body !== null) return sectionContentLines(text, label).join('\n')
  return topHeaderValue(text, label)
}

const SPLIT_CONSENSUS = new RegExp([
  '\\b(mixed|split|divided)\\b|分歧|分化|未达成一致|意见不一|保留意见|混合',
  '|(?<!有条件|附条件)(?:支持|同意|通过|赞成)[\\s\\S]*(?:反对|否决|有条件|附条件)',
  '|(?:反对|否决)[\\s\\S]*(?:支持|同意|通过|赞成|有条件|附条件)',
  '|(?:有条件|附条件)[\\s\\S]*(?:反对|否决|(?<!有条件|附条件)(?:支持|同意|通过|赞成))',
].join(''))
const FALSE_UNANIMITY = new RegExp([
  '(?<!\\b(?:not|no|never)\\s+)(?<!\\bnon-)\\b(?:unanimous(?:ly)?|full\\s+consensus|complete\\s+agreement|all\\s+(?:seats|panelists)\\s+agree)\\b',
  '|\\b(?:no|without)\\s+(?:split|dissent|disagreement|division|objection)\\b',
  '|无分歧|无异议|没有分歧|全票一致|一致通过|完全一致|共识一致',
].join(''), 'i')
const NO_DISSENT = /^(?:none|no dissent|n\/a|—|-|无|无分歧|无异议|暂无|没有分歧)$/i

const UNANIMOUS_SUPPORT_NEGATED_EN = new RegExp([
  '(?<!\\b(?:not|no|never|without)\\s+)\\b(?:oppose[sd]?|strong_oppose|conditional(?:ly)?|reject(?:s|ed|ing)?|veto(?:es|ed|ing)?'
  + '|declin(?:e|es|ed)\\s+to|refus(?:e|es|ed)\\s+to|fail(?:s|ed)\\s+to|unable\\s+to)\\b',
  '\\b(?:neither|zero)\\s+(?:[A-Za-z-]+\\s+){0,3}(?:approv(?:e|es|ed)|endors(?:e|es|ed)|support(?:s|ed)?|recommend(?:s|ed)?)\\b',
  '\\b(?:do(?:es)?\\s+not|did\\s+not|can\\s+not|could\\s+not|will\\s+not|would\\s+not|should\\s+not|must\\s+not|may\\s+not'
  + '|might\\s+not|is\\s+not|are\\s+not|was\\s+not|were\\s+not|cannot'
  + '|(?:ca|wo|do|does|did|could|would|should|must|is|are|was|were|has|have|had|need|ai)n[\\x27\\u2019]t|not|never)\\b'
  + '[^.!?;]{0,40}\\b(?:support(?:s|ed)?|approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))\\b',
  '\\bno\\s+(?!(?:split\\s+)?(?:dissent|disagreement|objection|opposition)\\b)(?:[A-Za-z-]+\\s+){0,3}'
  + '(?:support(?:s|ed)?|approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))\\b',
  '\\b(?:nobody|none|no-one)\\b[^.!?;]{0,30}'
  + '(?:support(?:s|ed)?|approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))\\b',
  '\\bwithout\\s+(?:[A-Za-z-]+\\s+){0,3}'
  + '(?:support(?:ing|s|ed)?|approv(?:ing|e|es|ed)|endors(?:ing|e|es|ed)|recommend(?:ing|s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))\\b',
  '\\b(?:support(?:s|ed)?|approv(?:e|es|ed)|endors(?:e|es|ed))\\s+(?:nothing|rejecting|rejection|opposition)\\b',
  '\\?\\s*no\\b',
  '(?<!不|无|无人|没有|非)(?:有条件|附条件|反对|否决|拒绝)|不(?:再|作|予|能|会|愿|再予)?(?:支持|同意|赞成|通过)'
  + '|未(?:获)?(?:通过|同意|赞成|支持)|(?:无人|没有[^，,。；;]{0,8})(?:支持|同意|赞成|通过)',
].join('|'), 'i')

const UNANIMOUS_OPPOSE_CONTRADICT = new RegExp([
  '(?<!\\b(?:not|no|never|without|neither|zero|nobody|none)\\s+'
  + '(?:(?:of|the|them|a|single|seats?|panelists?|members?|one|three|all)\\s+){0,4})'
  + '\\b(?:support(?:s|ed)?|strong_support|approv(?:e|es|ed)|endors(?:e|es|ed))\\b',
].join('|'), 'i')

interface UnanimousRule {
  readonly match: RegExp
  readonly contradict: RegExp
  readonly checkZhContradict?: boolean
}

const UNANIMOUS_AGREEMENT: Readonly<Record<string, UnanimousRule>> = {
  support: {
    match: new RegExp([
      '\\bsupport\\b',
      '\\b(?:approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))\\b',
      '支持|赞成|通过|同意',
    ].join('|'), 'i'),
    contradict: UNANIMOUS_SUPPORT_NEGATED_EN,
  },
  strong_support: {
    match: new RegExp([
      '\\b(?:strong[_\\s-]?support|support|approv(?:e|es|ed)|endors(?:e|es|ed))\\b',
      '\\brecommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal))\\b',
      '强烈支持|强力支持|全力支持|支持|赞成|通过',
    ].join('|'), 'i'),
    contradict: UNANIMOUS_SUPPORT_NEGATED_EN,
  },
  conditional: {
    match: /\bconditional\b|有条件|附条件|附加条件|条件性/i,
    contradict: new RegExp([
      '(?<!\\b(?:not|no|never|without)\\s+)\\b(?:oppose[sd]?|strong_oppose|reject(?:s|ed|ing)?|veto(?:es|ed|ing)?)\\b',
      '一致反对|全票反对|一致否决|强烈反对',
    ].join('|'), 'i'),
  },
  oppose: {
    match: new RegExp([
      '\\boppos(?:e|es|ed)\\b',
      '\\b(?:advises?\\s+against|recommend(?:s|ed)?\\s+rejection|do(?:es)?\\s+not\\s+recommend)\\b',
      '反对|否决|拒绝|不通过|不支持|不建议推进|不建议进入|建议否决|建议拒绝',
    ].join('|'), 'i'),
    contradict: UNANIMOUS_OPPOSE_CONTRADICT,
    checkZhContradict: true,
  },
  strong_oppose: {
    match: new RegExp([
      '\\b(?:strong[_\\s-]?oppos(?:e|es|ed)|oppos(?:e|es|ed))\\b',
      '\\b(?:advises?\\s+against|recommend(?:s|ed)?\\s+rejection|do(?:es)?\\s+not\\s+recommend)\\b',
      '强烈反对|坚决反对|反对|否决|拒绝|不通过|不建议推进|建议否决|建议拒绝',
    ].join('|'), 'i'),
    contradict: UNANIMOUS_OPPOSE_CONTRADICT,
    checkZhContradict: true,
  },
}

const ZH_CLAUSE_SPLIT = /[，,。；;：:（）()、.!！\n—]+|(?=(?:但|不过|然而|只是|唯独|却|而))/
const ZH_CLAUSE_NEGATION = /(?:没有|无一|无人|绝无|并无|均无|均不|并不|并未|不再|不予|不作|不会|不能|不应|不可(?!否认)|无法|难以|未能|未见|未予|并非|绝非|不建议)/
const ZH_IMMEDIATE_NEGATION = /(?:(?<!得)不|无|未|没|非)$/

function hasUnnegatedChineseSupport(consensus: string): boolean {
  const clauses = consensus.split(ZH_CLAUSE_SPLIT)
  for (const clause of clauses) {
    for (const match of clause.matchAll(/支持|赞成|通过|同意/g)) {
      const prefix = clause.slice(0, match.index)
      if (!ZH_CLAUSE_NEGATION.test(prefix) && !ZH_IMMEDIATE_NEGATION.test(prefix)) return true
    }
  }
  return false
}

function matchesUnanimousVerdict(consensus: string, verdict: string): boolean {
  const rule = UNANIMOUS_AGREEMENT[verdict]
  if (rule) {
    if (!rule.match.test(consensus) || rule.contradict.test(consensus)) return false
    return rule.checkZhContradict ? !hasUnnegatedChineseSupport(consensus) : true
  }
  return new RegExp(`\\b${verdict.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(consensus)
}

function isSplitConsensus(consensus: string): boolean {
  return !FALSE_UNANIMITY.test(consensus) && SPLIT_CONSENSUS.test(consensus)
}

function isNoDissent(dissent: string): boolean {
  const lines = dissent.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  if (lines.length === 0) return true
  return lines.every((line) => {
    const cleaned = line.replace(/^[-*•]\s+/, '').replace(/[.!。！]+$/g, '').trim()
    return NO_DISSENT.test(cleaned)
  })
}

function stripUnansweredSections(text: string): string {
  const doc = parseDocument(text)
  const skipped = doc.sections.filter(s => s.level === 2 && /^unanswered\b/i.test(s.name.trim()))
  if (skipped.length === 0) return text
  return doc.lines
    .filter((_, idx) => !skipped.some(s => idx >= s.start && idx < s.end))
    .join('\n')
}

function hasStrongOpposeH1Option(text: string): boolean {
  const withoutUnanswered = stripUnansweredSections(text)
    .replace(/^(?:[-*]\s*)?unanswered\s*[:：][^\n]*$/gim, ' ')
    .toLowerCase()
  const negatedH1Re = new RegExp([
    '\\b(?:no|without|zero|lacks?|do(?:es)?\\s+not|cannot|can\\s+not|never|not)\\s+',
    '(?:new\\s+|more\\s+|further\\s+)?(?:evidence|rerun|re-?run|conditional)\\b',
  ].join(''), 'g')
  const cleaned = withoutUnanswered
    .replace(negatedH1Re, ' ')
    .replace(/(?:无|没有|缺乏|不)(?:新|更多)?(?:证据|重跑|有条件)/g, ' ')
  return /\b(?:evidence|rerun|re-?run|conditional)\b|证据|重跑|有条件/.test(cleaned)
}

/** The chair's consensus and dissent must agree with the verdict values (BUG-156, BUG-320, BUG-341, BUG-419, BUG-463, BUG-464). */
function checkChairConsistency(text: string, verdicts: readonly unknown[], errors: string[]): void {
  const values = [...new Set(verdicts.map(verdict => asText(verdict).trim().toLowerCase()).filter(Boolean))]
  if (values.length === 0) return
  const consensus = (reportContent(text, 'consensus') ?? '').toLowerCase()
  const dissent = (reportContent(text, 'dissent') ?? '').trim().toLowerCase()
  const buckets = [...new Set(values.map(v => panelVerdictClass(v)))]
  // A blocking verdict owes the human an H1 route whether or not the panel is
  // unanimous: the bucketed early return below used to short-circuit this check
  // (BUG-738). Run it before the shape branches.
  if (values.includes('strong_oppose') && !hasStrongOpposeH1Option(text)) {
    errors.push('PANEL has a strong_oppose verdict but surfaces no H1 option (more evidence, rerun, or conditional progression)')
  }
  if (buckets.length === 1 && buckets[0] !== 'other') {
    const target = (values.length === 1 ? values[0] : buckets[0]) ?? ''
    if (!matchesUnanimousVerdict(consensus, target)) {
      errors.push(`PANEL consensus "${consensus}" does not agree with the verdicts (all ${target})`)
    }
    return
  }
  if (!isSplitConsensus(consensus)) {
    errors.push('PANEL consensus must indicate mixed/split (or Chinese 分歧) when the verdicts differ')
  }
  if (isNoDissent(dissent)) errors.push('PANEL dissent is none while the verdicts differ')
}

/**
 * The bucket a surface renders for a panel verdict: the one place the five
 * vocabulary values map onto three bars.
 */
export function panelVerdictClass(verdict: unknown): 'support' | 'conditional' | 'oppose' | 'other' {
  const value = asText(verdict).trim()
  if (value === 'support' || value === 'strong_support') return 'support'
  if (value === 'conditional') return 'conditional'
  if (value === 'oppose' || value === 'strong_oppose') return 'oppose'
  return 'other'
}

/** The chair must report the four things the spec names, not just create the file. */
function checkPanelReport(text: string): string[] {
  const errors: string[] = []
  for (const label of PANEL_REPORTS) {
    const content = reportContent(text, label)
    if (content === null) errors.push(`PANEL.md does not report ${label}`)
    else if (content === '' || content.split('\n').every(isPlaceholderText)) {
      errors.push(`PANEL.md ${label} is empty or a placeholder`)
    }
  }
  return errors
}

/** The normative spec calls this `must_answer_questions`; accept the writer's legacy name too. */
function normalizeVerdictFields(record: Record<string, unknown>): Record<string, unknown> {
  if ('must_answer' in record || !('must_answer_questions' in record)) return record
  return { ...record, must_answer: record.must_answer_questions }
}

function checkVerdict(file: string, record: Record<string, unknown>, basisIds: ReadonlySet<string> | null = null): string[] {
  const verdict = normalizeVerdictFields(record)
  const errors: string[] = []
  for (const key of VERDICT_KEYS) {
    if (!(key in verdict)) errors.push(`${file} missing ${key}`)
  }
  if ('lens' in verdict && (typeof verdict.lens !== 'string' || verdict.lens.trim() === '')) {
    errors.push(`${file}: lens is empty`)
  }
  if (typeof verdict.verdict !== 'string' || verdict.verdict.trim() === '') {
    errors.push(`${file}: verdict is empty`)
  } else if (!(PANEL_VERDICTS as readonly string[]).includes(verdict.verdict.trim())) {
    errors.push(`${file}: verdict "${verdict.verdict}" is not ${PANEL_VERDICTS.join('|')}`)
  }
  if (typeof verdict.confidence !== 'number' || !Number.isFinite(verdict.confidence)) {
    errors.push(`${file}: confidence is not a finite number`)
  } else if (verdict.confidence < 1 || verdict.confidence > 5) {
    errors.push(`${file}: confidence "${verdict.confidence}" must be between 1 and 5`)
  }
  for (const key of ARRAY_KEYS) {
    if (key in verdict && !Array.isArray(verdict[key])) {
      errors.push(`${file}: ${key} must be an array`)
    }
  }
  for (const key of NON_EMPTY_ARRAYS) {
    const field = verdict[key]
    if (Array.isArray(field) && !field.some(hasContent)) {
      errors.push(`${file}: ${key} has no content`)
    }
  }
  if (basisIds && Array.isArray(verdict.basis_refs)) {
    for (const ref of verdict.basis_refs) {
      if (typeof ref !== 'string' || !/^B-\d+$/.test(ref)) {
        errors.push(`${file}: basis_refs entry "${asText(ref)}" is not a valid B-* id`)
      } else if (!basisIds.has(ref)) {
        errors.push(`${file}: basis_refs "${ref}" is not in basis/basis.json`)
      }
    }
  }
  if (Array.isArray(verdict.kill_criteria) && verdict.kill_criteria.length > 0 && !verdict.kill_criteria.some(hasContent)) {
    errors.push(`${file}: kill_criteria has empty items`)
  }
  return errors
}

/** Validate `panel/RUBRIC.md`, `panel/brief.md`, `panel/PANEL.md`, and `panel/verdicts/*.json`. */
function checkPanelInner(runDir: string): GateCheckResult {
  const files = caseFiles(runDir)
  const errors: string[] = []
  for (const rel of ['panel/RUBRIC.md', 'panel/brief.md', 'panel/PANEL.md']) {
    const problem = files.requireFile(path.join(runDir, rel))
    if (problem !== null) errors.push(problem)
  }
  let runId: string | null = null
  let v14 = false
  if (files.kind(path.join(runDir, 'state.json')) !== 'missing') {
    try {
      const state = readState(runDir)
      const version = effectiveStateSchemaVersion(runDir, state) ?? 0
      if (version > RUN_SCHEMA_VERSION) {
        errors.push(unsupportedSchemaError(version))
      } else {
        runId = state.run_id
        v14 = version >= 14
      }
    } catch (error) {
      errors.push(`state: ${errorMessageOf(error)}`)
    }
  }
  const basisCheck = v14 ? loadValidBasisIds(runDir) : { ids: null, error: null }
  if (basisCheck.error) errors.push(basisCheck.error)
  const briefPath = path.join(runDir, 'panel/brief.md')
  if (files.kind(briefPath) === 'file') errors.push(...checkBrief(files.read(briefPath), runId, v14))
  const panelPath = path.join(runDir, 'panel/PANEL.md')
  const panelReadable = files.kind(panelPath) === 'file'
  if (panelReadable) errors.push(...checkPanelReport(files.read(panelPath)))
  const dir = path.join(runDir, 'panel/verdicts')
  if (files.kind(dir) !== 'dir') {
    errors.push('missing panel/verdicts/')
  } else {
    const names = files.list(dir).filter(file => file.endsWith('.json'))
    if (names.length < 3) errors.push(`panel needs >=3 verdicts, found ${names.length}`)
    const verdicts: unknown[] = []
    const lenses: string[] = []
    for (const file of names) {
      const rel = `panel/verdicts/${file}`
      let raw: string
      try {
        raw = files.read(path.join(dir, file))
      } catch (error) {
        // The read error already names the artifact; prefixing the basename again
        // produced `cfo.json: panel/verdicts/cfo.json: …` (BUG-775).
        errors.push(errorMessageOf(error))
        continue
      }
      let parsed: unknown
      try {
        parsed = JSON.parse(raw)
      } catch {
        errors.push(`${rel} is not valid JSON`)
        continue
      }
      if (!isRecord(parsed)) {
        errors.push(`${rel}: verdict must be a JSON object`)
        continue
      }
      verdicts.push(parsed.verdict)
      if (typeof parsed.lens === 'string' && parsed.lens.trim() !== '') lenses.push(parsed.lens.trim().toLowerCase())
      try {
        errors.push(...checkVerdict(file, parsed, basisCheck.ids))
      } catch (error) {
        errors.push(`${rel}: ${errorMessageOf(error)}`)
      }
    }
    // A seat is its lens, not its filename: three copies of one lens are one seat.
    if (new Set(lenses).size < 3) {
      errors.push(`panel needs >=3 distinct lenses; found ${lenses.join(', ') || 'none'}`)
    }
    const repeated = [...new Set(lenses.filter((lens, index) => lenses.indexOf(lens) !== index))]
    if (repeated.length > 0) errors.push(`panel verdicts repeat lens ${repeated.join(', ')}`)
    if (panelReadable) checkChairConsistency(files.read(panelPath), verdicts, errors)
  }
  return { ok: errors.length === 0, errors }
}

export function checkPanel(runDir: string): GateCheckResult {
  return gateData(() => checkPanelInner(runDir))
}
