import path from 'node:path'
import { briefDigest, readBrief, validateBrief, type DecisionBrief } from './brief.ts'
import { briefBindingErrors, checkBrief } from './gates/brief.ts'
import { caseFiles, finalFile, readJsonObject, type CaseFilesHandle } from './read.ts'
import { parseDocument, unfencedText } from './document.ts'
import { topHeaderValue } from './md.ts'
import { readQuestionSafe } from './navigation.ts'
import { stateSchemaVersion } from './compat.ts'
import { languageOf, readState, type RunLanguage, type RunState } from './state.ts'
import { asText, errorMessageOf, isRecord } from './value.ts'

interface PackCopy {
  readonly title: string
  readonly caseLabel: string
  readonly statusLabel: string
  readonly legacyStatus: string
  readonly legacyNote: string
  readonly notReady: string
  readonly missingLabel: string
  readonly notProvided: string
  readonly question: string
  readonly recommendation: string
  readonly confidence: string
  readonly owner: string
  readonly clock: string
  readonly reversibility: string
  readonly review: string
  readonly reasons: string
  readonly topRisk: string
  readonly unknown: string
  readonly decision: string
  readonly recommended: string
  readonly date: string
  readonly trigger: string
  readonly appendix: string
  readonly evidence: string
  readonly scenarios: string
  readonly panel: string
  readonly validation: string
  readonly asOf: string
  readonly digest: string
  readonly noAgainst: string
  readonly noGaps: string
  readonly critical: string
  readonly resolve: string
  readonly kill: string
  readonly falsifier: string
  readonly data: string
  readonly rows: string
  readonly usable: string
  readonly conditional: string
  readonly missingCount: string
  readonly conflicting: string
  readonly source: string
  readonly recommendations: Readonly<Record<string, string>>
  readonly confidences: Readonly<Record<string, string>>
  readonly crux: Readonly<Record<string, string>>
  readonly separator: string
  readonly listSeparator: string
  readonly paren: (value: string) => string
}

const COPY: Readonly<Record<RunLanguage, PackCopy>> = {
  zh: {
    title: '决策包',
    caseLabel: '案件',
    statusLabel: '状态',
    legacyStatus: '旧版（schema < 9）',
    legacyNote: '说明：这个案件早于决策简报，只提供 FINAL；不重建结论。',
    notReady: '未就绪',
    missingLabel: '缺',
    notProvided: '未提供',
    question: '问题',
    recommendation: '建议',
    confidence: '置信',
    owner: '负责人',
    clock: '截止',
    reversibility: '可逆性',
    review: '复查',
    reasons: '三条理由',
    topRisk: '最大风险',
    unknown: '还不知道的',
    decision: '你的决定',
    recommended: '推荐',
    date: '日期',
    trigger: '触发条件',
    appendix: '附录',
    evidence: '证据',
    scenarios: '情景',
    panel: '评审',
    validation: '验证',
    asOf: '数据截止',
    digest: '指纹',
    noAgainst: '无已记录的反方',
    noGaps: '无已记录缺口',
    critical: '关键',
    resolve: '解决',
    kill: '止损',
    falsifier: '什么会推翻',
    data: '数据',
    rows: '条',
    usable: '可用',
    conditional: '有条件',
    missingCount: '缺',
    conflicting: '冲突',
    source: '来源',
    recommendations: { go: '进入', conditional_go: '有条件进入', no_go: '不进入', insufficient_evidence: '证据不足' },
    confidences: { low: '低', medium: '中', high: '高' },
    crux: { verified: '已验证', not_verified: '未验证', rejected: '被推翻' },
    separator: '：',
    listSeparator: '；',
    paren: value => `（${value}）`,
  },
  en: {
    title: 'Decision pack',
    caseLabel: 'Case',
    statusLabel: 'Status',
    legacyStatus: 'Legacy (schema < 9)',
    legacyNote: 'Note: this case predates the decision brief; only FINAL is available and no conclusion is rebuilt.',
    notReady: 'Not ready',
    missingLabel: 'Missing',
    notProvided: 'Not provided',
    question: 'Question',
    recommendation: 'Recommendation',
    confidence: 'Confidence',
    owner: 'Owner',
    clock: 'Deadline',
    reversibility: 'Reversibility',
    review: 'Review',
    reasons: 'Three reasons',
    topRisk: 'Top risk',
    unknown: "What we don't know",
    decision: 'Your decision',
    recommended: 'Recommended',
    date: 'Date',
    trigger: 'Trigger',
    appendix: 'Appendix',
    evidence: 'Evidence',
    scenarios: 'Scenarios',
    panel: 'Panel',
    validation: 'Validation',
    asOf: 'As of',
    digest: 'Digest',
    noAgainst: 'No recorded case against',
    noGaps: 'No recorded gaps',
    critical: 'critical',
    resolve: 'Resolve',
    kill: 'Kill',
    falsifier: 'What would change it',
    data: 'Data',
    rows: 'rows',
    usable: 'usable',
    conditional: 'conditional',
    missingCount: 'missing',
    conflicting: 'conflicting',
    source: 'Source',
    recommendations: { go: 'Go', conditional_go: 'Conditional go', no_go: 'No-go', insufficient_evidence: 'Insufficient evidence' },
    confidences: { low: 'Low', medium: 'Medium', high: 'High' },
    crux: { verified: 'Verified', not_verified: 'Not verified', rejected: 'Rejected' },
    separator: ': ',
    listSeparator: '; ',
    paren: value => ` (${value})`,
  },
}

export interface RenderDecisionPackResult {
  readonly markdown: string
  readonly degraded: boolean
  readonly errors: string[]
}

/** The copy table for a case language; an unknown value falls back to Chinese. */
function copyFor(language: RunLanguage): PackCopy {
  return COPY[language]
}

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

/** Leading Markdown block syntax a rendered scalar must not carry. */
const BLOCK_PREFIX = /^\s*(?:#{1,6}\s+|>\s+|[-*+]\s+|\d+[.)]\s+|```+\s*)/

/**
 * One rendered value: a line break cannot start structure, and a leading block
 * marker is stripped so a case scalar can never inject a heading, quote, or
 * bullet into the page (BUG-742).
 */
function scalar(value: unknown): string {
  let text = asText(value).replace(/[\r\n]+/g, ' ').trim()
  while (BLOCK_PREFIX.test(text)) text = text.replace(BLOCK_PREFIX, '')
  return text.trim()
}

/** Fold every string in the brief once, so no nested field can inject a line. */
function foldValue(value: unknown): unknown {
  if (typeof value === 'string') return scalar(value)
  if (Array.isArray(value)) return value.map(foldValue)
  if (isRecord(value)) return foldRecord(value)
  return value
}

function foldRecord(record: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(record).map(([key, item]) => [key, foldValue(item)]))
}

function line(label: string, value: unknown, c: PackCopy): string {
  return `- ${label}${c.separator}${scalar(value)}`
}

/** A contained case text, or null when the file is missing; an escape throws G18. */
function caseText(files: CaseFilesHandle, rel: string): string | null {
  return files.exists(rel) ? files.read(rel) : null
}

function evidenceAppendix(runDir: string, c: PackCopy): string[] {
  const lines: string[] = []
  const basisRes = readJsonObject(runDir, 'basis/basis.json')
  if (basisRes.status === 'escaped') throw basisRes.error
  if (!basisRes.ok || !Array.isArray(basisRes.value.items)) {
    lines.push(line(c.data, c.notProvided, c))
  } else {
    const items = basisRes.value.items.filter(isRecord)
    const count = (status: string): number => items.filter(item => item.status === status).length
    lines.push(
      `- ${c.data}${c.separator}${basisRes.value.items.length} ${c.rows}${c.paren(
        `${c.usable} ${count('usable')} / ${c.conditional} ${count('conditional')} / ${c.missingCount} ${count('missing')} / ${c.conflicting} ${count('conflicting')}`,
      )}`,
    )
  }
  const sourcesRes = readJsonObject(runDir, 'basis/sources.json')
  if (sourcesRes.status === 'escaped') throw sourcesRes.error
  if (!sourcesRes.ok) {
    lines.push(line(c.source, c.notProvided, c))
  } else {
    const rawSources = Array.isArray(sourcesRes.value.sources) ? sourcesRes.value.sources : []
    const sources: string[] = []
    for (const src of rawSources) {
      if (isRecord(src) && typeof src.source_id === 'string' && src.source_id !== '') sources.push(src.source_id)
    }
    lines.push(line(c.source, sources.length ? sources.join(', ') : c.notProvided, c))
  }
  return lines
}

function scenarioAppendix(runDir: string, c: PackCopy): string[] {
  const files = caseFiles(runDir)
  const raw = caseText(files, 'scenarios/SCENARIOS.md')
  if (raw === null) return [`- ${c.notProvided}`]
  let rows: string[] = []
  try {
    rows = unfencedText(parseDocument(raw)).split('\n').filter(row => row.trim()).slice(0, 8)
  } catch {
    return [`- ${c.notProvided}`]
  }
  return rows.length ? [line(c.source, 'scenarios/SCENARIOS.md', c), ...rows.map(row => `  ${row}`)] : [`- ${c.notProvided}`]
}

function panelAppendix(runDir: string, c: PackCopy): string[] {
  const files = caseFiles(runDir)
  const dir = 'panel/verdicts'
  if (!files.exists(dir) || files.kind(dir) !== 'dir') return [`- ${c.notProvided}`]
  const lines: string[] = []
  for (const name of files.list(dir).filter(item => item.endsWith('.json')).sort()) {
    const raw = caseText(files, `${dir}/${name}`)
    try {
      const verdict: unknown = raw !== null ? JSON.parse(raw) : null
      if (!isRecord(verdict)) {
        lines.push(`- ${name}${c.separator}${c.notProvided}`)
        continue
      }
      const conf = verdict.confidence
      const confidence = typeof conf === 'number' && Number.isFinite(conf)
        ? `${conf}/5`
        : text(conf, '')
          ? `${scalar(text(conf, ''))}/5`
          : c.notProvided
      const lens = scalar(text(verdict.lens, name.replace(/\.json$/, '')))
      const call = scalar(text(verdict.verdict, c.notProvided))
      const dissent = text(verdict.dissent_note, '')
      lines.push(`- ${lens}${c.separator}${call}${c.paren(confidence)}${dissent ? ` — ${scalar(dissent)}` : ''}`)
    } catch {
      lines.push(`- ${name}${c.separator}${c.notProvided}`)
    }
  }
  return lines.length ? lines : [`- ${c.notProvided}`]
}

interface LaneVerdict {
  readonly dir: string
  readonly iteration: string
  readonly verdict: string
}

function latestLaneVerdict(files: CaseFilesHandle, dir: string): LaneVerdict | null {
  if (!files.exists(dir) || files.kind(dir) !== 'dir') return null
  let best: LaneVerdict | null = null
  for (const name of files.list(dir).filter(item => /^iter-\d+$/.test(item))) {
    const raw = caseText(files, `${dir}/${name}/VALIDATE.md`)
    if (raw === null) continue
    let rawVerdict: string | null = null
    try {
      rawVerdict = topHeaderValue(raw, 'validation_verdict')
    } catch {
      rawVerdict = null
    }
    if (!rawVerdict) continue
    const candidate: LaneVerdict = { dir, iteration: name, verdict: (rawVerdict.split(/\s+/)[0] ?? '').toLowerCase() }
    const rank = (item: LaneVerdict): number => Number(item.iteration.slice(5))
    if (!best || rank(candidate) > rank(best)) best = candidate
  }
  return best
}

function validationAppendix(runDir: string, c: PackCopy): string[] {
  const files = caseFiles(runDir)
  const lanes = ['pev/a', 'pev/c']
  if (files.exists('candidates') && files.kind('candidates') === 'dir') {
    for (const candidate of files.list('candidates').sort()) {
      if (/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(candidate)) lanes.push(`candidates/${candidate}/pev/c`)
    }
  }
  const lines: string[] = []
  for (const laneDir of lanes) {
    const best = latestLaneVerdict(files, laneDir)
    if (best) lines.push(`- ${best.iteration}${c.paren(best.dir)}${c.separator}${best.verdict}`)
  }
  return lines.length ? lines : [`- ${c.notProvided}`]
}

function recommendedLabel(ask: Record<string, unknown>, c: PackCopy): string {
  const rec = ask.recommended
  const options: unknown[] | null = Array.isArray(ask.options) ? ask.options : null
  if (typeof rec === 'number' && Number.isInteger(rec) && rec >= 0 && options && rec < options.length) {
    const picked = options[rec]
    return text(isRecord(picked) ? picked.label : undefined, String(rec))
  }
  return text(rec, c.notProvided)
}

/** The FINAL label every page variant shares: a symlinked FINAL reads as absent. */
function finalLabel(runDir: string, c: PackCopy): string {
  try {
    return finalFile(runDir).isFile ? 'deliverables/FINAL.md' : c.notProvided
  } catch {
    return c.notProvided
  }
}

function footer(runDir: string, state: RunState, brief: Record<string, unknown>, c: PackCopy): string[] {
  const provenance = isRecord(brief.provenance) ? brief.provenance : {}
  return [
    line('FINAL', finalLabel(runDir, c), c),
    line(c.caseLabel, text(state.run_id, path.basename(runDir)), c),
    line(c.asOf, text(state.updated_at, c.notProvided), c),
    line(c.digest, text(provenance.brief_digest, text(brief.brief_digest, text(provenance.source_basis_digest, c.notProvided))), c),
  ]
}

function legacyPage(runDir: string, state: RunState, c: PackCopy): string {
  return [
    `# ${c.title}`,
    '',
    line(c.caseLabel, text(state.run_id, path.basename(runDir)), c),
    line(c.statusLabel, c.legacyStatus, c),
    `- ${c.legacyNote}`,
    line('FINAL', finalLabel(runDir, c), c),
    '',
  ].join('\n')
}

function notReadyPage(runDir: string, state: RunState, c: PackCopy): string {
  return [
    `# ${c.title}`,
    '',
    line(c.caseLabel, text(state.run_id, path.basename(runDir)), c),
    line(c.statusLabel, c.notReady, c),
    line(c.missingLabel, 'assessment/DECISION.json', c),
    line('FINAL', finalLabel(runDir, c), c),
    '',
  ].join('\n')
}

function recField(obj: unknown): Record<string, unknown> {
  return isRecord(obj) ? obj : {}
}

function recArray(obj: unknown): Record<string, unknown>[] {
  return Array.isArray(obj) ? obj.filter(isRecord) : []
}

function formatCruxItem(item: Record<string, unknown>, index: number, c: PackCopy): string {
  const statusKey = typeof item.status === 'string' ? item.status : ''
  const badge = statusKey
    ? c.paren(`${c.crux[statusKey] ?? statusKey}${c.listSeparator}${c.falsifier}${c.separator}${text(item.falsifier, c.notProvided)}`)
    : ''
  return `${index + 1}. ${text(item.claim, c.notProvided)} — ${text(item.why, c.notProvided)}${badge}`
}

function formatTopRisk(topRisk: Record<string, unknown>, c: PackCopy): string {
  const claim = topRisk.claim
    ? `${text(topRisk.lens, c.notProvided)}${c.separator}${text(topRisk.claim, c.notProvided)}`
    : text(topRisk.failure_mode, c.notProvided)
  const resolve = topRisk.what_would_resolve ? ` — ${c.resolve}${c.separator}${asText(topRisk.what_would_resolve)}` : ''
  const kill = topRisk.kill_criterion ? ` — ${c.kill}${c.separator}${asText(topRisk.kill_criterion)}` : ''
  return `- ${claim}${resolve}${kill}`
}

/**
 * Render one portable decision page from case files. Read-only: it never writes
 * the case, never invents a missing field, and degrades legacy/not-ready cases.
 */
export function renderDecisionPack(runDir: string): RenderDecisionPackResult {
  const state = readState(runDir)
  const c = copyFor(languageOf(state))
  if (stateSchemaVersion(state) < 9) return { markdown: legacyPage(runDir, state, c), degraded: true, errors: [] }

  let brief: DecisionBrief | null = null
  let errors: string[] = []
  try {
    brief = readBrief(runDir).brief
  } catch (error) {
    errors = [`assessment/DECISION.json: ${errorMessageOf(error)}`]
  }
  if (!brief) return { markdown: notReadyPage(runDir, state, c), degraded: true, errors }
  // Any brief the gate would reject degrades the page explicitly: an incomplete
  // or invalid brief is not a clean page, and the reason is named (BUG-742).
  // The gate passes `state`; the pack did not, so the two state-bound provenance
  // checks never ran and a clean page rendered for a brief the gate rejects (BUG-759).
  const invalid = validateBrief(brief, { runType: state.run_type, state })
  // The brief gate's own digest and confirmed-decision bindings decide too:
  // a rendered region that no longer matches the authored brief must degrade
  // exactly as the gate rejects it (BUG-922). A case without a rendered region
  // still renders; a region that is there must match.
  let bindingErrors: string[] = []
  try {
    bindingErrors = briefBindingErrors(runDir, brief, briefDigest(runDir, brief), { optional: true })
  } catch (error) {
    bindingErrors = [`assessment/DECISION.json: ${errorMessageOf(error)}`]
  }
  const gateErrors = checkBrief(runDir).errors.filter(line => (line.startsWith('FINAL section ') || line.startsWith('FINAL Evidence map claim '))
    && !errors.includes(line) && !bindingErrors.includes(line)
    && !invalid.errors.some(validationError => line === validationError || line.endsWith(validationError)))
  const degraded = invalid.errors.length > 0 || bindingErrors.length > 0 || gateErrors.length > 0
  errors = [
    ...errors,
    ...invalid.errors.map(errLine => `assessment/DECISION.json: ${errLine}`),
    ...bindingErrors,
    ...gateErrors,
  ]
  const safe = foldRecord(brief)

  const call = recField(safe.call)
  const crux = recArray(safe.crux).slice(0, 3)
  const against = recField(safe.against)
  const gaps = recArray(safe.gaps).slice(0, 3)
  const ask = recField(safe.ask)
  const question = readQuestionSafe(runDir) ?? text(ask.question, c.notProvided)
  const recKey = typeof call.recommendation === 'string' ? call.recommendation : ''
  const recommendation = c.recommendations[recKey] ?? text(call.recommendation, c.notProvided)
  const confKey = typeof call.confidence === 'string' ? call.confidence : ''
  const confidence = c.confidences[confKey] ?? text(call.confidence, c.notProvided)
  const topRisk = recArray(against.dissent)[0] ?? recArray(against.red_team)[0] ?? null

  const lines = [
    `# ${c.title}`,
    '',
    line(c.question, text(question, c.notProvided), c),
    line(c.recommendation, recommendation, c),
    line(c.confidence, `${confidence}${call.confidence_reason ? ` — ${asText(call.confidence_reason)}` : ''}`, c),
    line(c.owner, text(call.owner, c.notProvided), c),
    line(c.clock, text(call.clock, c.notProvided), c),
    line(c.reversibility, text(call.reversibility, c.notProvided), c),
    line(c.review, text(call.review_date, c.notProvided), c),
    '',
    `## ${c.reasons}`,
    '',
    ...(crux.length ? crux.map((item, index) => formatCruxItem(item, index, c)) : [`- ${c.notProvided}`]),
    '',
    `## ${c.topRisk}`,
    '',
    topRisk ? formatTopRisk(topRisk, c) : `- ${c.noAgainst}`,
    '',
    `## ${c.unknown}`,
    '',
    ...(gaps.length
      ? gaps.map(item => (
        `- ${text(item.gap, c.notProvided)} — ${c.owner}${c.separator}${text(item.owner, c.notProvided)} `
          + `/ ${c.clock}${c.separator}${text(item.due, c.notProvided)}${item.critical ? c.paren(c.critical) : ''}`
      ))
      : [`- ${c.noGaps}`]),
    '',
    `## ${c.decision}`,
    '',
    `${c.question}${c.separator}${text(ask.question, text(question, c.notProvided))}`,
    '',
    ...recArray(ask.options).map((option, index) => (
      `${index + 1}. ${text(option.label, c.notProvided)}${option.consequence ? ` — ${asText(option.consequence)}` : ''}`
    )),
    '',
    line(c.recommended, recommendedLabel(ask, c), c),
    '',
    `## ${c.review}`,
    '',
    line(c.date, text(call.review_date, c.notProvided), c),
    line(c.trigger, text(call.trigger, c.notProvided), c),
    '',
    `## ${c.appendix}`,
    '',
    `### ${c.evidence}`,
    '',
    ...evidenceAppendix(runDir, c),
    '',
    `### ${c.scenarios}`,
    '',
    ...scenarioAppendix(runDir, c),
    '',
    `### ${c.panel}`,
    '',
    ...panelAppendix(runDir, c),
    '',
    `### ${c.validation}`,
    '',
    ...validationAppendix(runDir, c),
    '',
    '---',
    '',
    ...footer(runDir, state, safe, c),
    '',
  ]
  return { markdown: lines.join('\n'), degraded, errors }
}
