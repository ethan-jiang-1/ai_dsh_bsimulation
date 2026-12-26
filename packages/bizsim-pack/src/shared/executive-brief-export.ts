/**
 * Zero-Node pure renderer for clean executive exports of BizSim decision briefs.
 * Compiled identically by host (`tsconfig.host.json`) and client (`tsconfig.client.json`).
 * Serves `bsim pack`, `GET /bizsim/final?format=clean`, and browser copy helpers.
 */

import type { LocaleId } from './contracts.ts'

/** Supported output layout modes for executive brief exports. */
export type ExecutiveBriefExportMode = 'one_pager' | 'board_memo' | 'full_pack'

/** Narrowed export language tag (`'zh'` or `'en'`). */
export type ExportLanguage = LocaleId

/** Aggregated `basis/basis.json` item counts passed into the pure exporter. */
export interface ExportBasisCounts {
  readonly total: number
  readonly usable: number
  readonly conditional: number
  readonly missing: number
  readonly conflicting: number
}

/** Normalized panel verdict row rendered in `board_memo`, `full_pack`, and footer stats. */
export interface ExportPanelVerdict {
  readonly lens: string
  readonly verdict: string
  readonly confidence?: number | string | null | undefined
  readonly dissentNote?: string | null | undefined
  readonly fileLabel?: string | undefined
  readonly invalid?: boolean | undefined
}

/** Normalized latest validation lane verdict row rendered in `full_pack` mode. */
export interface ExportValidationLane {
  readonly dir: string
  readonly iteration: string
  readonly verdict: string
}

/** Optional supporting appendix facts already loaded by host or client callers. */
export interface ExportAppendixData {
  readonly basis?: ExportBasisCounts | null | undefined
  readonly sources?: readonly string[] | null | undefined
  readonly scenarioRows?: readonly string[] | null | undefined
  readonly scenarioSource?: string | null | undefined
  readonly panelVerdicts?: readonly ExportPanelVerdict[] | null | undefined
  readonly panelSeats?: number | null | undefined
  readonly panelDissentCount?: number | null | undefined
  readonly validationLanes?: readonly ExportValidationLane[] | null | undefined
}

/** Input contract for {@link renderExecutiveBriefExport}. Zero filesystem access. */
export interface ExecutiveBriefExportInput {
  readonly language?: ExportLanguage | undefined
  readonly mode?: ExecutiveBriefExportMode | undefined
  readonly postureOutput?: string | null | undefined
  readonly runId?: string | null | undefined
  readonly runType?: string | null | undefined
  readonly schemaVersion?: number | null | undefined
  readonly asOf?: string | null | undefined
  readonly question?: string | null | undefined
  readonly finalPath?: string | null | undefined
  readonly brief?: Readonly<Record<string, unknown>> | null | undefined
  readonly appendix?: ExportAppendixData | null | undefined
  readonly hasDeterministicCalc?: boolean | null | undefined
  readonly notReadyMissing?: string | undefined
  /**
   * When `true`, preserves machine audit tokens (`digest`, raw panel verdict,
   * validation lane paths) for backward-compatible `bsim pack` output.
   * Defaults to `false` so clean exports strip all hashes and raw enums.
   */
  readonly includeAuditProvenance?: boolean | undefined
  readonly digest?: string | null | undefined
}

/** Rendered output returned by {@link renderExecutiveBriefExport}. */
export interface ExecutiveBriefExportResult {
  readonly markdown: string
  readonly mode: ExecutiveBriefExportMode
  readonly language: ExportLanguage
}

interface ExportCopy {
  readonly titles: Readonly<Record<ExecutiveBriefExportMode, string>>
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
  readonly criteria: string
  readonly oppositeBranch: string
  readonly reasons: string
  readonly allReasons: string
  readonly sensitivity: string
  readonly topRisk: string
  readonly caseAgainst: string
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
  readonly redTeam: string
  readonly falsifier: string
  readonly data: string
  readonly rows: string
  readonly usable: string
  readonly conditional: string
  readonly missingCount: string
  readonly conflicting: string
  readonly source: string
  readonly verificationTitle: string
  readonly calcLabel: string
  readonly calcDeterministic: string
  readonly calcQualitative: string
  readonly calcUnknown: string
  readonly panelCheckLabel: string
  readonly panelQuickReview: string
  readonly panelCount: (seats: number, dissent: number) => string
  readonly panelNone: (dissent: number) => string
  readonly missingEvidenceLabel: string
  readonly missingEvidenceCount: (missing: number, total: number, conflicting: number) => string
  readonly missingEvidenceUnknown: (gapCount: number) => string
  readonly scopeLabel: string
  readonly variableHeader: string
  readonly currentHeader: string
  readonly thresholdHeader: string
  readonly effectHeader: string
  readonly candidateLane: (candidate: string, round: string) => string
  readonly assessmentLane: (round: string) => string
  readonly legacyLane: (round: string) => string
  readonly separator: string
  readonly listSeparator: string
  readonly paren: (value: string) => string
}

const COPY: Readonly<Record<ExportLanguage, ExportCopy>> = {
  zh: {
    titles: {
      one_pager: '决策一页纸',
      board_memo: '董事会备忘录',
      full_pack: '决策包',
    },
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
    criteria: '决策准则',
    oppositeBranch: '转向条件',
    reasons: '三条理由',
    allReasons: '核心依据',
    sensitivity: '关键变量与阈值',
    topRisk: '最大风险',
    caseAgainst: '反对意见与红队挑战',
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
    redTeam: '红队挑战',
    falsifier: '什么会推翻',
    data: '数据',
    rows: '条',
    usable: '可用',
    conditional: '有条件',
    missingCount: '缺',
    conflicting: '冲突',
    source: '来源',
    verificationTitle: '核验说明',
    calcLabel: '算账性质',
    calcDeterministic: '确定性公式重算（模型数值由闭式公式计算，非主观臆测）',
    calcQualitative: '定性估算与人工判断（当前未产出确定性重算）',
    calcUnknown: '未声明确定性重算状态（请结合来源证据复核）',
    panelCheckLabel: '独立评审与分歧',
    panelQuickReview: '快速复核不含独立专家评审',
    panelCount: (seats, dissent) => `${seats} 席独立评审，保留 ${dissent} 项分歧`,
    panelNone: dissent => `未记录独立评审席位（已记录 ${dissent} 项分歧）`,
    missingEvidenceLabel: '显式缺失证据',
    missingEvidenceCount: (missing, total, conflicting) => (
      `${missing} 项显式缺失（共 ${total} 项证据${conflicting > 0 ? `，另 ${conflicting} 项冲突` : ''}）`
    ),
    missingEvidenceUnknown: gapCount => (
      gapCount > 0
        ? `缺失证据数未提供（basis.json 不可用；简报列出 ${gapCount} 项待补缺口）`
        : '缺失证据数未提供（basis.json 不可用）'
    ),
    scopeLabel: '推演边界（未做事项）',
    variableHeader: '变量',
    currentHeader: '当前值',
    thresholdHeader: '阈值',
    effectHeader: '影响',
    candidateLane: (candidate, round) => `方案 ${candidate} 校验（第 ${round} 轮）`,
    assessmentLane: round => `评估校验（第 ${round} 轮）`,
    legacyLane: round => `候选方案校验（第 ${round} 轮）`,
    separator: '：',
    listSeparator: '；',
    paren: value => `（${value}）`,
  },
  en: {
    titles: {
      one_pager: 'Executive one-pager',
      board_memo: 'Board decision memo',
      full_pack: 'Decision pack',
    },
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
    criteria: 'Decision criteria',
    oppositeBranch: 'Alternative branch',
    reasons: 'Three reasons',
    allReasons: 'Core rationale',
    sensitivity: 'Key variables and thresholds',
    topRisk: 'Top risk',
    caseAgainst: 'Dissent and red-team challenges',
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
    redTeam: 'Red team',
    falsifier: 'What would change it',
    data: 'Data',
    rows: 'rows',
    usable: 'usable',
    conditional: 'conditional',
    missingCount: 'missing',
    conflicting: 'conflicting',
    source: 'Source',
    verificationTitle: 'Verification summary',
    calcLabel: 'Calculation nature',
    calcDeterministic: 'Deterministic formula calculation (model numbers computed by closed formulas)',
    calcQualitative: 'Qualitative estimate and human judgment (no deterministic formula output recorded)',
    calcUnknown: 'Deterministic calculation status not provided (verify against cited sources)',
    panelCheckLabel: 'Independent panel & dissent',
    panelQuickReview: 'Independent panel not required for quick review',
    panelCount: (seats, dissent) => `${seats} independent panel seat(s), ${dissent} dissent(s) preserved`,
    panelNone: dissent => `No independent panel seats recorded (${dissent} dissent(s) recorded)`,
    missingEvidenceLabel: 'Explicit missing evidence',
    missingEvidenceCount: (missing, total, conflicting) => (
      `${missing} explicit missing evidence item(s) (of ${total} total${conflicting > 0 ? `, ${conflicting} conflicting` : ''})`
    ),
    missingEvidenceUnknown: gapCount => (
      gapCount > 0
        ? `Missing evidence count not provided (basis.json unavailable; ${gapCount} open gap(s) listed in brief)`
        : 'Missing evidence count not provided (basis.json unavailable)'
    ),
    scopeLabel: 'Scope boundary (not done)',
    variableHeader: 'Variable',
    currentHeader: 'Current',
    thresholdHeader: 'Threshold',
    effectHeader: 'Effect',
    candidateLane: (candidate, round) => `Candidate ${candidate} validation (round ${round})`,
    assessmentLane: round => `Assessment validation (round ${round})`,
    legacyLane: round => `Candidate validation (round ${round})`,
    separator: ': ',
    listSeparator: '; ',
    paren: value => ` (${value})`,
  },
}

const ENUM_LABELS: Readonly<Record<string, Readonly<Record<ExportLanguage, string>>>> = {
  go: { zh: '进入', en: 'Go' },
  conditional_go: { zh: '有条件进入', en: 'Conditional go' },
  no_go: { zh: '不进入', en: 'No-go' },
  insufficient_evidence: { zh: '证据不足', en: 'Insufficient evidence' },
  stop_and_verify: { zh: '暂停并先核验', en: 'Pause and verify' },
  hold: { zh: '暂缓', en: 'Hold' },
  low: { zh: '低', en: 'Low' },
  medium: { zh: '中', en: 'Medium' },
  high: { zh: '高', en: 'High' },
  two_way: { zh: '可逆（双向门）', en: 'Reversible (two-way)' },
  one_way: { zh: '不可逆（单向门）', en: 'Irreversible (one-way)' },
  partially_reversible: { zh: '部分可逆', en: 'Partially reversible' },
  not_declared: { zh: '未声明', en: 'Not declared' },
  verified: { zh: '已验证', en: 'Verified' },
  not_verified: { zh: '未验证', en: 'Not verified' },
  rejected: { zh: '被推翻', en: 'Rejected' },
  support: { zh: '支持', en: 'Support' },
  strong_support: { zh: '强烈支持', en: 'Strong support' },
  conditional: { zh: '有条件支持', en: 'Conditional support' },
  conditional_support: { zh: '有条件支持', en: 'Conditional support' },
  oppose: { zh: '反对', en: 'Oppose' },
  strong_oppose: { zh: '强烈反对', en: 'Strong oppose' },
  split: { zh: '存在分歧', en: 'Split' },
  abstain: { zh: '弃权', en: 'Abstain' },
  pass: { zh: '通过', en: 'Pass' },
  pass_with_conditions: { zh: '附条件通过', en: 'Pass with conditions' },
  fail: { zh: '未通过', en: 'Fail' },
  revise: { zh: '需修订', en: 'Needs revision' },
  not_run: { zh: '未执行', en: 'Not run' },
  not_computed: { zh: '未计算', en: 'Not computed' },
  stress: { zh: '压力测试', en: 'Stress test' },
  stress_test: { zh: '压力测试', en: 'Stress test' },
  illustrative: { zh: '示意推演', en: 'Illustrative' },
  decision_review: { zh: '决策评审', en: 'Decision review' },
  quick_review: { zh: '快速复核', en: 'Quick review' },
  cfo: { zh: '财务席（CFO）', en: 'Finance (CFO)' },
  cmo: { zh: '营销席（CMO）', en: 'Marketing (CMO)' },
  ceo: { zh: '首席执行官席（CEO）', en: 'Chief Executive (CEO)' },
  ops: { zh: '运营席', en: 'Operations' },
  cto: { zh: '技术席（CTO）', en: 'Technology (CTO)' },
  legal: { zh: '法务合规席', en: 'Legal & Compliance' },
  risk: { zh: '风控席', en: 'Risk' },
  finance: { zh: '财务席', en: 'Finance' },
  outside_director: { zh: '外部董事', en: 'Outside director' },
  red_team: { zh: '红队挑战席', en: 'Red team' },
  operator: { zh: '经营负责人', en: 'Operator' },
  adopt: { zh: '采纳', en: 'Adopt' },
  alternative: { zh: '采用替代方案', en: 'Alternative' },
  reject: { zh: '拒绝', en: 'Reject' },
  confirm: { zh: '确认', en: 'Confirm' },
  approve: { zh: '批准', en: 'Approve' },
  stop: { zh: '终止', en: 'Stop' },
  finalize: { zh: '直接定稿', en: 'Finalize' },
  candidates: { zh: '生成备选方案', en: 'Build candidates' },
  select: { zh: '选定方案', en: 'Select' },
  build_alternatives: { zh: '补充备选方案', en: 'Build alternatives' },
  adopted: { zh: '已采纳', en: 'Adopted' },
  revised: { zh: '已修订', en: 'Revised' },
  critical: { zh: '关键', en: 'Critical' },
  major: { zh: '重要', en: 'Major' },
  minor: { zh: '一般', en: 'Minor' },
  open: { zh: '未关闭', en: 'Open' },
  satisfied: { zh: '已满足', en: 'Satisfied' },
  outcome_kind: { zh: '结论类型', en: 'Outcome' },
}

/** Unambiguous snake_case enums safe to translate inside free-text prose. */
const PROSE_ENUM_KEYS = [
  'conditional_go',
  'insufficient_evidence',
  'stop_and_verify',
  'no_go',
  'two_way',
  'one_way',
  'partially_reversible',
  'not_declared',
  'not_verified',
  'not_computed',
  'not_run',
  'pass_with_conditions',
  'conditional_support',
  'strong_support',
  'strong_oppose',
  'outside_director',
  'red_team',
  'decision_review',
  'stress_test',
  'quick_review',
  'build_alternatives',
  'outcome_kind',
] as const

const PROSE_ENUM_RE = new RegExp(`\\b(?:${PROSE_ENUM_KEYS.join('|')})\\b`, 'g')
const HTML_COMMENT_RE = /<!--[\s\S]*?-->/g
const STRAY_COMMENT_RE = /<!--|-->/g
const PROTOCOL_TAG_RE = /\s*[（(]\s*protocol\s*:\s*[^)）]+[)）]/gi
const DIGEST_KEYS = [
  'brief_digest',
  'source_basis_digest',
  'source basis digest',
  'basis_digest',
  'bp_sha256',
  'behaviorDigest',
  'assetsDigest',
].join('|')
const DIGEST_LABEL_RE = new RegExp(`\\b(?:${DIGEST_KEYS})\\s*[:：]\\s*(?:[a-f0-9]{64}|null)?`, 'gi')
const HEX64_RE = /(?<![a-z0-9])[a-f0-9]{64}(?![a-z0-9])/gi
const BLOCK_PREFIX_RE = /^\s*(?:#{1,6}\s+|>\s+|[-*+]\s+|\d+[.)]\s+|```+\s*)/

const VALID_MODES: readonly ExecutiveBriefExportMode[] = ['one_pager', 'board_memo', 'full_pack']

/** Return `true` when `value` is one of the supported export modes. */
export function isExecutiveBriefExportMode(value: unknown): value is ExecutiveBriefExportMode {
  return typeof value === 'string' && (VALID_MODES as readonly string[]).includes(value)
}

/**
 * Map a run's `posture.output` value to a clean export mode.
 * Absent, `'auto'`, `'custom'`, `'brief'`, or unknown values map cleanly to `'one_pager'`.
 */
export function resolveExportMode(postureOutput?: string | null): ExecutiveBriefExportMode {
  const normalized = typeof postureOutput === 'string' ? postureOutput.trim().toLowerCase() : ''
  if (normalized === 'board_memo') return 'board_memo'
  if (normalized === 'full_pack') return 'full_pack'
  return 'one_pager'
}

/**
 * Strip HTML comments, protocol annotations, 64-hex digests, and unambiguous
 * snake_case enums from free-text prose into natural bilingual business copy.
 * Preserves short business IDs (`B-001`, `DEC-004`, `SRC-1`), dates, `>50%`,
 * and normal English words.
 */
export function sanitizeExportProse(raw: string, language: ExportLanguage): string {
  return raw
    .replace(HTML_COMMENT_RE, '')
    .replace(STRAY_COMMENT_RE, '')
    .replace(PROTOCOL_TAG_RE, '')
    .replace(DIGEST_LABEL_RE, '')
    .replace(HEX64_RE, '')
    .replace(PROSE_ENUM_RE, token => ENUM_LABELS[token]?.[language] ?? token)
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function safeText(value: unknown, fallback = ''): string {
  if (value === null || value === undefined) return fallback
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return `${value}`
  return fallback
}

function stripBlockPrefix(text: string): string {
  let out = text.trim()
  while (BLOCK_PREFIX_RE.test(out)) out = out.replace(BLOCK_PREFIX_RE, '')
  return out.trim()
}

function cleanScalar(value: unknown, language: ExportLanguage, cleanMode: boolean): string {
  const folded = stripBlockPrefix(safeText(value).replace(/[\r\n]+/g, ' '))
  const stripped = folded
    .replace(HTML_COMMENT_RE, '')
    .replace(STRAY_COMMENT_RE, '')
    .replace(PROTOCOL_TAG_RE, '')
  if (!cleanMode) return stripBlockPrefix(stripped)
  return stripBlockPrefix(sanitizeExportProse(stripped, language))
}

function foldValue(value: unknown, language: ExportLanguage, cleanMode: boolean): unknown {
  if (typeof value === 'string') return cleanScalar(value, language, cleanMode)
  if (Array.isArray(value)) return value.map(item => foldValue(item, language, cleanMode))
  if (isPlainRecord(value)) return foldRecord(value, language, cleanMode)
  return value
}

function foldRecord(
  record: Readonly<Record<string, unknown>>,
  language: ExportLanguage,
  cleanMode: boolean,
): Record<string, unknown> {
  return Object.fromEntries(Object.entries(record).map(([key, item]) => [key, foldValue(item, language, cleanMode)]))
}

function textOr(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

function recField(obj: unknown): Record<string, unknown> {
  return isPlainRecord(obj) ? obj : {}
}

function recArray(obj: unknown): Record<string, unknown>[] {
  return Array.isArray(obj) ? obj.filter(isPlainRecord) : []
}

function enumText(value: unknown, language: ExportLanguage, fallback: string, cleanMode: boolean): string {
  if (typeof value !== 'string' || !value.trim()) return fallback
  const key = value.trim()
  const mapped = ENUM_LABELS[key]?.[language]
  if (mapped) return mapped
  return cleanMode ? sanitizeExportProse(key, language) || fallback : key
}

function line(label: string, value: string, c: ExportCopy): string {
  return `- ${label}${c.separator}${value}`
}

function panelVerdictBucket(verdict: string): 'oppose' | 'other' {
  const key = verdict.trim().toLowerCase()
  return key === 'oppose' || key === 'strong_oppose' || key === 'no_go' || key === 'reject' ? 'oppose' : 'other'
}

function countPanelAndDissent(
  brief: Record<string, unknown>,
  appendix: ExportAppendixData | null | undefined,
): { readonly seats: number | null; readonly dissent: number } {
  const validVerdicts = appendix?.panelVerdicts
    ? appendix.panelVerdicts.filter(item => !item.invalid)
    : null
  const panelMeta = recField(recField(brief.instrument).panel)
  const metaSeats = typeof panelMeta.verdicts === 'number' && Number.isFinite(panelMeta.verdicts)
    ? panelMeta.verdicts
    : null
  const seats = typeof appendix?.panelSeats === 'number' && Number.isFinite(appendix.panelSeats)
    ? appendix.panelSeats
    : (validVerdicts !== null ? validVerdicts.length : metaSeats)
  const dissentRows = recArray(recField(brief.against).dissent).length
  const verdictOpposition = validVerdicts
    ? validVerdicts.filter(item => (
      panelVerdictBucket(item.verdict) === 'oppose'
      || (typeof item.dissentNote === 'string' && item.dissentNote.trim() !== '')
    )).length
    : 0
  const explicitDissent = typeof appendix?.panelDissentCount === 'number' && Number.isFinite(appendix.panelDissentCount)
    ? appendix.panelDissentCount
    : 0
  return { seats, dissent: Math.max(dissentRows, verdictOpposition, explicitDissent) }
}

function verificationFooter(
  input: ExecutiveBriefExportInput,
  brief: Record<string, unknown>,
  c: ExportCopy,
  language: ExportLanguage,
  cleanMode: boolean,
): string[] {
  const calc = input.hasDeterministicCalc === true
    ? c.calcDeterministic
    : (input.hasDeterministicCalc === false ? c.calcQualitative : c.calcUnknown)
  const { seats, dissent } = countPanelAndDissent(brief, input.appendix)
  const panelLine = seats !== null && seats > 0
    ? c.panelCount(seats, dissent)
    : (input.runType === 'quick_review' ? c.panelQuickReview : c.panelNone(dissent))
  const basis = input.appendix?.basis
  const gapCount = recArray(brief.gaps).length
  const missingLine = basis
    ? c.missingEvidenceCount(basis.missing, basis.total, basis.conflicting)
    : c.missingEvidenceUnknown(gapCount)
  const rawNotDone = recField(brief.instrument).not_done
  const notDone = cleanScalar(rawNotDone, language, cleanMode) || c.notProvided
  return [
    `## ${c.verificationTitle}`,
    '',
    line(c.calcLabel, calc, c),
    line(c.panelCheckLabel, panelLine, c),
    line(c.missingEvidenceLabel, missingLine, c),
    line(c.scopeLabel, notDone, c),
  ]
}

function recommendedLabel(ask: Record<string, unknown>, c: ExportCopy): string {
  const rec = ask.recommended
  const rawOptions = ask.options
  const options: readonly unknown[] | null = Array.isArray(rawOptions) ? rawOptions : null
  if (typeof rec === 'number' && Number.isInteger(rec) && rec >= 0 && options && rec < options.length) {
    const picked = options[rec]
    return textOr(isPlainRecord(picked) ? picked.label : undefined, String(rec))
  }
  return textOr(rec, c.notProvided)
}

function formatCruxItem(item: Record<string, unknown>, index: number, c: ExportCopy, language: ExportLanguage): string {
  const statusKey = typeof item.status === 'string' ? item.status.trim() : ''
  const badge = statusKey
    ? c.paren(`${enumText(statusKey, language, statusKey, true)}${c.listSeparator}${c.falsifier}${c.separator}${textOr(item.falsifier, c.notProvided)}`)
    : ''
  return `${index + 1}. ${textOr(item.claim, c.notProvided)} — ${textOr(item.why, c.notProvided)}${badge}`
}

function formatDissentRow(row: Record<string, unknown>, c: ExportCopy, language: ExportLanguage, cleanMode: boolean): string {
  const lens = cleanMode ? enumText(row.lens, language, c.notProvided, true) : textOr(row.lens, c.notProvided)
  const claim = textOr(row.claim, textOr(row.failure_mode, c.notProvided))
  const resolve = row.what_would_resolve ? ` — ${c.resolve}${c.separator}${safeText(row.what_would_resolve)}` : ''
  const kill = row.kill_criterion ? ` — ${c.kill}${c.separator}${safeText(row.kill_criterion)}` : ''
  return `- ${lens}${c.separator}${claim}${resolve}${kill}`
}

function formatRedTeamRow(row: Record<string, unknown>, c: ExportCopy): string {
  const failure = textOr(row.failure_mode, c.notProvided)
  const kill = row.kill_criterion ? ` — ${c.kill}${c.separator}${safeText(row.kill_criterion)}` : ''
  return `- ${c.redTeam}${c.separator}${failure}${kill}`
}

function formatGapRow(item: Record<string, unknown>, c: ExportCopy): string {
  const tag = item.critical ? c.paren(c.critical) : ''
  return `- ${textOr(item.gap, c.notProvided)} — ${c.owner}${c.separator}${textOr(item.owner, c.notProvided)} `
    + `/ ${c.clock}${c.separator}${textOr(item.due, c.notProvided)}${tag}`
}

function formatTopRisk(against: Record<string, unknown>, c: ExportCopy, language: ExportLanguage, cleanMode: boolean): string {
  const firstDissent = recArray(against.dissent)[0]
  if (firstDissent) return formatDissentRow(firstDissent, c, language, cleanMode)
  const firstRed = recArray(against.red_team)[0]
  if (firstRed) {
    const resolve = firstRed.what_would_resolve ? ` — ${c.resolve}${c.separator}${safeText(firstRed.what_would_resolve)}` : ''
    const kill = firstRed.kill_criterion ? ` — ${c.kill}${c.separator}${safeText(firstRed.kill_criterion)}` : ''
    return `- ${textOr(firstRed.failure_mode, c.notProvided)}${resolve}${kill}`
  }
  return `- ${c.noAgainst}`
}

function formatSensitivity(changeRows: readonly Record<string, unknown>[], c: ExportCopy): string[] {
  if (changeRows.length === 0) return []
  const rows = changeRows.map((item) => {
    const variable = textOr(item.variable, c.notProvided)
    const current = textOr(safeText(item.current), c.notProvided)
    const threshold = textOr(safeText(item.threshold), c.notProvided)
    const effect = textOr(safeText(item.effect), c.notProvided)
    const unit = textOr(safeText(item.unit), '')
    const effectText = unit ? `${effect} ${unit}` : effect
    return `| ${variable} | ${current} | ${threshold} | ${effectText} |`
  })
  return [
    `## ${c.sensitivity}`,
    '',
    `| ${c.variableHeader} | ${c.currentHeader} | ${c.thresholdHeader} | ${c.effectHeader} |`,
    '|---|---|---|---|',
    ...rows,
    '',
  ]
}

function formatEvidenceLines(appendix: ExportAppendixData | null | undefined, c: ExportCopy): string[] {
  const lines: string[] = []
  const basis = appendix?.basis
  if (!basis) {
    lines.push(line(c.data, c.notProvided, c))
  } else {
    lines.push(
      `- ${c.data}${c.separator}${basis.total} ${c.rows}${c.paren(
        `${c.usable} ${basis.usable} / ${c.conditional} ${basis.conditional} / `
        + `${c.missingCount} ${basis.missing} / ${c.conflicting} ${basis.conflicting}`,
      )}`,
    )
  }
  const sources = appendix?.sources ? appendix.sources.filter(Boolean) : []
  lines.push(line(c.source, sources.length ? sources.join(', ') : c.notProvided, c))
  return lines
}

function formatPanelLines(
  appendix: ExportAppendixData | null | undefined,
  c: ExportCopy,
  language: ExportLanguage,
  cleanMode: boolean,
): string[] {
  const verdicts = appendix?.panelVerdicts
  if (!verdicts || verdicts.length === 0) return [`- ${c.notProvided}`]
  return verdicts.map((item) => {
    if (item.invalid) {
      return `- ${item.fileLabel ?? c.notProvided}${c.separator}${c.notProvided}`
    }
    const conf = item.confidence
    const confidence = typeof conf === 'number' && Number.isFinite(conf)
      ? `${conf}/5`
      : (typeof conf === 'string' && conf.trim() ? `${cleanScalar(conf, language, cleanMode)}/5` : c.notProvided)
    const lens = cleanMode
      ? enumText(item.lens, language, c.notProvided, true)
      : cleanScalar(item.lens, language, false) || c.notProvided
    const call = cleanMode
      ? enumText(item.verdict, language, c.notProvided, true)
      : cleanScalar(item.verdict, language, false) || c.notProvided
    const dissent = typeof item.dissentNote === 'string' ? cleanScalar(item.dissentNote, language, cleanMode) : ''
    return `- ${lens}${c.separator}${call}${c.paren(confidence)}${dissent ? ` — ${dissent}` : ''}`
  })
}

function formatValidationLaneLine(lane: ExportValidationLane, c: ExportCopy, language: ExportLanguage, cleanMode: boolean): string {
  if (!cleanMode) return `- ${lane.iteration}${c.paren(lane.dir)}${c.separator}${lane.verdict}`
  const round = lane.iteration.replace(/^iter-/, '')
  const candidateMatch = /^candidates\/([^/]+)\/pev\/c$/.exec(lane.dir)
  const label = candidateMatch?.[1]
    ? c.candidateLane(candidateMatch[1], round)
    : (lane.dir === 'pev/a' ? c.assessmentLane(round) : c.legacyLane(round))
  return `- ${label}${c.separator}${enumText(lane.verdict, language, c.notProvided, true)}`
}

function formatScenarioLines(
  appendix: ExportAppendixData | null | undefined,
  c: ExportCopy,
  language: ExportLanguage,
  cleanMode: boolean,
): string[] {
  const rows = appendix?.scenarioRows ?? []
  if (rows.length === 0) return [`- ${c.notProvided}`]
  const body = rows.map(row => `  ${cleanMode ? sanitizeExportProse(row, language) : row}`)
  if (!cleanMode && appendix?.scenarioSource) return [line(c.source, appendix.scenarioSource, c), ...body]
  return body
}

function renderHeaderBlock(
  input: ExecutiveBriefExportInput,
  safe: Record<string, unknown>,
  c: ExportCopy,
  language: ExportLanguage,
  cleanMode: boolean,
): string[] {
  const call = recField(safe.call)
  const ask = recField(safe.ask)
  const rawQuestion = typeof input.question === 'string' && input.question.trim()
    ? (cleanMode && input.question.trim() === '(H0 pending)' ? '' : input.question.trim())
    : ''
  const question = rawQuestion ? cleanScalar(rawQuestion, language, cleanMode) : textOr(ask.question, c.notProvided)
  const recommendation = enumText(call.recommendation, language, c.notProvided, cleanMode)
  const confidence = enumText(call.confidence, language, c.notProvided, cleanMode)
  const reversibility = cleanMode
    ? enumText(call.reversibility, language, c.notProvided, true)
    : textOr(call.reversibility, c.notProvided)
  return [
    line(c.question, question, c),
    line(c.recommendation, recommendation, c),
    line(c.confidence, `${confidence}${call.confidence_reason ? ` — ${safeText(call.confidence_reason)}` : ''}`, c),
    line(c.owner, textOr(call.owner, c.notProvided), c),
    line(c.clock, textOr(call.clock, c.notProvided), c),
    line(c.reversibility, reversibility, c),
    line(c.review, textOr(call.review_date, c.notProvided), c),
  ]
}

function renderCriteriaBlock(safe: Record<string, unknown>, c: ExportCopy): string[] {
  const criteria = recField(safe.criteria)
  const opposite = textOr(criteria.opposite_branch, '')
  if (!opposite) return []
  return [`## ${c.criteria}`, '', line(c.oppositeBranch, opposite, c), '']
}

function renderAgainstBlock(
  against: Record<string, unknown>,
  c: ExportCopy,
  language: ExportLanguage,
  cleanMode: boolean,
  full: boolean,
): string[] {
  if (!full) {
    return [`## ${c.topRisk}`, '', formatTopRisk(against, c, language, cleanMode), '']
  }
  const dissents = recArray(against.dissent).map(row => formatDissentRow(row, c, language, cleanMode))
  const reds = recArray(against.red_team).map(row => formatRedTeamRow(row, c))
  const lines = [...dissents, ...reds]
  return [`## ${c.caseAgainst}`, '', ...(lines.length ? lines : [`- ${c.noAgainst}`]), '']
}

function sortGapsCriticalFirst(gaps: readonly Record<string, unknown>[]): Record<string, unknown>[] {
  return [...gaps].sort((left, right) => Number(Boolean(right.critical)) - Number(Boolean(left.critical)))
}

function renderFallbackPage(
  input: ExecutiveBriefExportInput,
  mode: ExecutiveBriefExportMode,
  c: ExportCopy,
  language: ExportLanguage,
  kind: 'legacy' | 'not_ready',
): string {
  const caseId = textOr(input.runId, c.notProvided)
  const finalShown = textOr(input.finalPath, c.notProvided)
  const lines = [
    `# ${c.titles[mode]}`,
    '',
    line(c.caseLabel, caseId, c),
    line(c.statusLabel, kind === 'legacy' ? c.legacyStatus : c.notReady, c),
    kind === 'legacy' ? `- ${c.legacyNote}` : line(c.missingLabel, input.notReadyMissing ?? 'assessment/DECISION.json', c),
    line('FINAL', finalShown, c),
    '',
    '---',
    '',
    ...verificationFooter(input, {}, c, language, true),
    '',
  ]
  return lines.join('\n')
}

function renderProvenanceFooter(
  input: ExecutiveBriefExportInput,
  safe: Record<string, unknown>,
  c: ExportCopy,
  includeAuditProvenance: boolean,
): string[] {
  const provenance = recField(safe.provenance)
  const digest = textOr(
    input.digest,
    textOr(provenance.brief_digest, textOr(safe.brief_digest, textOr(provenance.source_basis_digest, c.notProvided))),
  )
  const lines = [
    line('FINAL', textOr(input.finalPath, c.notProvided), c),
    line(c.caseLabel, textOr(input.runId, c.notProvided), c),
    line(c.asOf, textOr(input.asOf, c.notProvided), c),
  ]
  if (includeAuditProvenance) lines.push(line(c.digest, digest, c))
  return lines
}

function renderFullPackAppendix(
  appendix: ExportAppendixData | null | undefined,
  c: ExportCopy,
  language: ExportLanguage,
  cleanMode: boolean,
): string[] {
  const lanes = appendix?.validationLanes ?? []
  return [
    `## ${c.appendix}`,
    '',
    `### ${c.evidence}`,
    '',
    ...formatEvidenceLines(appendix, c),
    '',
    `### ${c.scenarios}`,
    '',
    ...formatScenarioLines(appendix, c, language, cleanMode),
    '',
    `### ${c.panel}`,
    '',
    ...formatPanelLines(appendix, c, language, cleanMode),
    '',
    `### ${c.validation}`,
    '',
    ...(lanes.length ? lanes.map(lane => formatValidationLaneLine(lane, c, language, cleanMode)) : [`- ${c.notProvided}`]),
    '',
  ]
}

/**
 * Pure deterministic executive-brief renderer supporting `'one_pager'`,
 * `'board_memo'`, and `'full_pack'` modes in `'zh'` and `'en'`.
 * Always appends the 4-item honest verification footer.
 */
export function renderExecutiveBriefExport(input: ExecutiveBriefExportInput): ExecutiveBriefExportResult {
  const language: ExportLanguage = input.language === 'en' ? 'en' : 'zh'
  const mode = input.mode ?? resolveExportMode(input.postureOutput)
  const c = COPY[language]
  if (typeof input.schemaVersion === 'number' && input.schemaVersion < 9) {
    return { markdown: renderFallbackPage(input, mode, c, language, 'legacy'), mode, language }
  }
  if (!input.brief || !isPlainRecord(input.brief)) {
    return { markdown: renderFallbackPage(input, mode, c, language, 'not_ready'), mode, language }
  }
  const includeAuditProvenance = input.includeAuditProvenance === true
  const cleanMode = !includeAuditProvenance
  const safe = foldRecord(input.brief, language, cleanMode)
  const call = recField(safe.call)
  const ask = recField(safe.ask)
  const against = recField(safe.against)
  const expanded = mode === 'board_memo' || (mode === 'full_pack' && cleanMode)
  const cruxItems = expanded ? recArray(safe.crux) : recArray(safe.crux).slice(0, 3)
  const gapItems = expanded ? sortGapsCriticalFirst(recArray(safe.gaps)) : recArray(safe.gaps).slice(0, 3)
  const askQuestion = textOr(ask.question, textOr(input.question, c.notProvided))
  const lines = [
    `# ${c.titles[mode]}`,
    '',
    ...renderHeaderBlock(input, safe, c, language, cleanMode),
    '',
    ...(expanded ? renderCriteriaBlock(safe, c) : []),
    `## ${expanded ? c.allReasons : c.reasons}`,
    '',
    ...(cruxItems.length ? cruxItems.map((item, idx) => formatCruxItem(item, idx, c, language)) : [`- ${c.notProvided}`]),
    '',
    ...(expanded ? formatSensitivity(recArray(safe.change), c) : []),
    ...renderAgainstBlock(against, c, language, cleanMode, expanded),
    `## ${c.unknown}`,
    '',
    ...(gapItems.length ? gapItems.map(item => formatGapRow(item, c)) : [`- ${c.noGaps}`]),
    '',
    `## ${c.decision}`,
    '',
    `${c.question}${c.separator}${askQuestion}`,
    '',
    ...recArray(ask.options).map((option, idx) => (
      `${idx + 1}. ${textOr(option.label, c.notProvided)}${option.consequence ? ` — ${safeText(option.consequence)}` : ''}`
    )),
    '',
    line(c.recommended, recommendedLabel(ask, c), c),
    '',
    `## ${c.review}`,
    '',
    line(c.date, textOr(call.review_date, c.notProvided), c),
    line(c.trigger, textOr(call.trigger, c.notProvided), c),
    '',
  ]
  if (mode === 'board_memo') {
    lines.push(
      `## ${c.evidence}`,
      '',
      ...formatEvidenceLines(input.appendix, c),
      '',
      `## ${c.panel}`,
      '',
      ...formatPanelLines(input.appendix, c, language, cleanMode),
      '',
    )
  } else if (mode === 'full_pack') {
    lines.push(...renderFullPackAppendix(input.appendix, c, language, cleanMode))
  }
  lines.push('---', '')
  if (mode === 'full_pack') {
    lines.push(...renderProvenanceFooter(input, safe, c, includeAuditProvenance), '')
  }
  lines.push(...verificationFooter(input, safe, c, language, cleanMode), '')
  return { markdown: lines.join('\n'), mode, language }
}
