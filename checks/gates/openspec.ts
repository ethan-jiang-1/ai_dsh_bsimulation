import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { auditArchive } from '../../probes/analyze/archive.ts'
import { archiveIndexErrors } from '../../tools/openspec/archive-index.ts'
import { statusAuditErrors } from './archive-status.ts'
import { deltaCounts } from '../../tools/openspec/delta.ts'
import { discoverSpecFiles, errorMessage, exists, repoRoot, resolveChange, spawnCommandAsync, stripSourceComments } from './lib.ts'
import { expectedRejectedDomains, loadRejectedCorpus, mentionsChangeId } from './rejected.ts'
import {
  type Card,
  BUG_SOURCES,
  acceptanceIds,
  cardIdOf,
  extractDeclaredPaths,
  field,
  isGenericPlaceholder,
  landingLines,
  namedChangesOf,
  normalizeRepoPath,
  openSpecSeedErrors,
  parseChangeMap,
  poolOf,
  readCard,
  redGreenErrors,
  resolveChangeModifiedFiles,
  reviewErrors,
  REVIEWED,
  section,
  STATES,
  tokens,
} from '../../tools/backlog/card.ts'
import { classGateErrors } from '../../tools/backlog/defect-class.ts'
import {
  BACKLOG_CAPACITY_WARN_BUGS,
  BACKLOG_CAPACITY_WARN_FILES,
  backlogArchiveCapacityStats,
  backlogArchiveLedgerErrors,
} from '../../tools/backlog/archive-ledger.ts'
import {
  OPENSPEC_CAPACITY_WARN_DIRS,
  extractRetiredRequirementsFromChange,
  openspecArchiveDirCount,
  openspecArchiveLedgerErrors,
  readOpenspecLedger,
} from '../../tools/openspec/archive-ledger.ts'
import { parseFrontmatter } from '../../tools/backlog/frontmatter.ts'
import { checkResearchShape } from './research.ts'
import {
  computeCloseoutDigests,
  isCacheBypassed,
  readReceipt,
  receiptCommandKeys,
} from '../../tools/dev/closeout-receipt.ts'

const PROPOSAL_SECTIONS = [
  'Why',
  'What Changes',
  'Capabilities',
  'Impact',
  'Decomposition',
  'Change Focus',
  'Approval',
  'Routing',
] as const

const DECOMPOSITION_FIELDS = ['source_issue', 'change_count', 'why_this_many', 'not_split_because', 'landing_order'] as const
const DESIGN_SECTIONS = ['Context', 'Goals / Non-Goals', 'Decisions', 'Alternatives', 'Risks / Trade-offs'] as const
const FOCUS_FIELDS = [
  'primary owner',
  'seam',
  'bounded question',
  'adjacent contracts',
  'evidence seam',
  'not in scope',
  'triggered policies',
] as const
const ROUTING_FIELDS = ['single home', 'discovery entry', 'earliest capture layer'] as const
const DELIVERY_FIELDS = ['外部行为', '影响面', '验收面', '证据等级', '实际跑了什么', '未执行的检查'] as const
/** The subtraction obligation: what this change deleted, or why it could not yet. */
export const SUBTRACTION_FIELD = '删除项' as const
const OBSERVABLE_FIELDS = ['入口', '看到', '反例'] as const
const PROOF_FIELDS = ['证据坐标', '先红检查'] as const

export const LADDER_FIELDS = ['失败类', '选层理由', '台阶'] as const
export const LADDER_RUNGS = [
  '导出形态守卫',
  '行为 spec',
  '注册生命周期',
  'REAL composition',
  '组装转录',
] as const

const UNCOLLECTED = /^(not collected|not run|planned|未采集|未跑|无)/i
const ACCEPTANCE_FACES = /^(none|L[0-4](\s*[+,、]\s*L[0-4])*)$/
const EVIDENCE_CLASSES = ['deterministic test', 'accepted-contract consistency', 'controlled observation', 'human review'] as const
const SEAMS = ['config', 'skill', 'protocol', 'state', 'gate', 'ui', 'distribution', 'tooling', 'docs'] as const
const NON_HUMAN = /^(operator|agent|assistant|model|ai|system|bot)\b/i

const MAX_DELTA_CAPABILITIES = 2
const MAX_DELTA_REQUIREMENTS = 4
const MAX_DELTA_BLOCKS = 6

export function supportedSchemaMin(root: string = repoRoot()): number {
  const candidates = [
    root ? path.join(root, 'packages/bizsim-pack/src/lib/state-core.ts') : null,
    path.join(repoRoot(), 'packages/bizsim-pack/src/lib/state-core.ts'),
    root ? path.join(root, 'packages/bizsim-pack/src/lib/state.ts') : null,
    path.join(repoRoot(), 'packages/bizsim-pack/src/lib/state.ts'),
    root ? path.join(root, 'packages/bizsim-pack/src/lib/compat.ts') : null,
    path.join(repoRoot(), 'packages/bizsim-pack/src/lib/compat.ts'),
  ].filter((c): c is string => Boolean(c))
  for (const file of candidates) {
    if (!exists(file)) continue
    const match = /\bSUPPORTED_SCHEMA_MIN\s*=\s*(\d+)/.exec(fs.readFileSync(file, 'utf8'))
    if (match?.[1]) return Number(match[1])
  }
  return 7
}

export const SUPPORTED_SCHEMA_MIN = supportedSchemaMin()
export const MAX_SPEC_REQUIREMENTS = 25
export const MAX_SPEC_NONEMPTY_LINES = 500

export const LEGACY_SPEC_RATCHET: Record<string, {
  reqs?: number
  nonEmpty?: number
  ticketIds?: number
  repoPaths?: number
  deadSchemaVersions?: number
}> = {}

const PACK_PREFIX = 'packages/bizsim-pack/'
const PACK_NON_BEHAVIOR_DOCS = new Set(['LICENSE', 'README.md', 'CHANGELOG.md'])
const CAPABILITY_PATH_RE = /^([a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)*)::(.+)$/
const CONFORMS_PLACEHOLDER = /^(?:none|n\/a|tbd|pending|<[^>]+>)$/i
const TEST_EVIDENCE_SIGNAL = new RegExp(
  String.raw`(?:^|[\s\`'"])(?:tests\/[^\s\`'"]+|node\s+--test|pnpm\s+(?:test|verify|backlog:prove-red)|\S+\.(?:spec|e2e|test)\.(?:mjs|ts|tsx))`,
  'i',
)

const ISSUE_STATES: readonly string[] = STATES.issues
const BUG_STATES: readonly string[] = STATES.bugs

function stripComments(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, '')
}

function isPlaceholderValue(value: string | null | undefined): boolean {
  if (value === null || value === undefined) return true
  const text = value.replaceAll('`', '').trim()
  if (!text) return true
  if (/^<[^>]*>(\s*:.*)?$/.test(text)) return true
  if (/^<[^>]*>(\s*\|\s*<[^>]*>)*$/.test(text)) return true
  if (/^(approved\s*\|\s*rejected)$/i.test(text)) return true
  if (/^(pending|tbd|n\/a)\b/i.test(text)) return true
  if (new RegExp(`^(?:${SEAMS.join('|')})(?:\\s*\\|\\s*(?:${SEAMS.join('|')}))+$`, 'i').test(text)) return true
  return false
}

/** The Delivery Record 删除项 field only, ignoring fenced examples and sibling fields. */
// (See BUG-1187: the earlier field() reader borrowed the next indented line and saw fence text.)
function subtractionDeliveryValue(delivery: string): string | null {
  let fenced = false
  for (const line of delivery.split('\n')) {
    if (/^\s*(?:```|~~~)/.test(line)) { fenced = !fenced; continue }
    if (fenced) continue
    const match = /^\s*[-*]\s+删除项\s*[:：]\s*(.*)$/.exec(line)
    if (match) return (match[1] ?? '').trim()
  }
  return null
}

function isSubtractionPlaceholder(value: string): boolean {
  const text = value.replaceAll('`', '').trim()
  return text === '' || isPlaceholderValue(value) || /^[—–-]+$/.test(text) || /^(?:todo|none)\b/i.test(text)
}

function subSection(text: string | null | undefined, name: string): string | null {
  const lines = (text ?? '').split('\n')
  const start = lines.findIndex(line => new RegExp(`^###\\s+${name}\\s*$`, 'i').test(line.trim()))
  if (start < 0) return null
  const out: string[] = []
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    if (/^#{2,3}\s+/.test(line)) break
    out.push(line)
  }
  return out.join('\n')
}

function cleanSection(text: string, name: string): string | null {
  const body = section(text, name)
  if (body === null) return null
  return stripComments(body)
    .split('\n')
    .map(line => line.trimEnd())
    .filter((line) => {
      const trimmed = line.trim()
      if (!trimmed) return false
      if (/^#{3,6}\s+/.test(trimmed)) return false
      const value = trimmed.replace(/^[-*]\s*/, '').replace(/^[A-Za-z][\w /-]*:\s*/, '').trim()
      return !isPlaceholderValue(value)
    })
    .join('\n')
}

function hasContent(text: string, name: string): boolean {
  const clean = cleanSection(text, name)
  return Boolean(clean && clean.trim())
}

function capabilityTokens(body: string | null | undefined): string[] {
  const out: string[] = []
  for (const line of stripComments(body ?? '').split('\n')) {
    const item = line.trim().match(/^[-*]\s+(.*)$/)
    if (!item?.[1]) continue
    const value = item[1].trim()
    if (!value || /^none(?:\s*:|$)/i.test(value)) continue
    const backtick = value.match(/`([^`]+)`/)
    if (backtick?.[1]) {
      out.push(backtick[1].trim())
      continue
    }
    const head = value.split(/[;:]/)[0]?.trim()
    if (head) out.push(head)
  }
  return out.filter(Boolean)
}

function nonScope(proposal: string): string | null {
  const body = section(proposal, 'What Changes')
  if (body === null) return null
  const match = stripComments(body).match(/^[-*]\s*明确不做[：:]\s*(.*)$/m)
  return match?.[1] !== undefined ? match[1].trim() : null
}

const DESIGN_REJECTED_SEAMS = new Set(['gate', 'protocol', 'state', 'ui', 'distribution', 'skill'])
const MAX_REJECTED_RANGE_SPAN = 500

function stripBackticks(value: string | null | undefined): string {
  return (value ?? '').replaceAll('`', '').trim()
}

function extractRejectedIds(
  rawValue: string | null | undefined,
  label: string,
  errors: string[],
): { refs: string[]; hadRangeError: boolean } {
  const src = stripBackticks(rawValue)
  const refs: string[] = []
  const before = errors.length
  for (const match of src.matchAll(/\bR-(\d{3,})\.\.R-(\d{3,})\b/g)) {
    const startStr = match[1] ?? ''
    const endStr = match[2] ?? ''
    const start = Number(startStr)
    const end = Number(endStr)
    const canonStart = String(start).padStart(3, '0')
    const canonEnd = String(end).padStart(3, '0')
    if (startStr !== canonStart || endStr !== canonEnd) {
      errors.push(`${label} uses non-canonical range endpoint: ${match[0]} (expected R-${canonStart}..R-${canonEnd})`)
      continue
    }
    if (end < start) {
      errors.push(`${label} range is inverted: ${match[0]}`)
      continue
    }
    if (end - start > MAX_REJECTED_RANGE_SPAN) {
      errors.push(`${label} range exceeds ${MAX_REJECTED_RANGE_SPAN} entries: ${match[0]}`)
      continue
    }
    for (let n = start; n <= end; n += 1) refs.push(`R-${String(n).padStart(3, '0')}`)
  }
  const withoutRanges = src.replace(/\bR-\d{3,}\.\.R-\d{3,}\b/g, '')
  for (const match of withoutRanges.matchAll(/\bR-(\d{3,})\b/g)) {
    if (match[1]) refs.push(`R-${match[1]}`)
  }
  return { refs: [...new Set(refs)], hadRangeError: errors.length > before }
}

function extractSupersededIdsFromText(text: string): Set<string> {
  const value = stripBackticks(text)
  const out = new Set<string>()
  for (const match of value.matchAll(/\bsupersedes\s+((?:R-\d{3,}(?:\.\.R-\d{3,})?)(?:\s*[,，]\s*R-\d{3,}(?:\.\.R-\d{3,})?)*)/gi)) {
    const dummyErrors: string[] = []
    for (const id of extractRejectedIds(match[1], 'supersedes', dummyErrors).refs) {
      out.add(id)
    }
  }
  return out
}

function designDeclaredSupersedes(designText: string): Set<string> {
  if (!designText) return new Set()
  const contextBody = stripComments((section(designText, 'Context')) ?? '')
  const raw = stripBackticks(field(contextBody, 'Supersedes'))
  if (!raw || /^none\b/i.test(raw) || isPlaceholderValue(raw)) return new Set()
  const dummyErrors: string[] = []
  return new Set(extractRejectedIds(raw, 'design.md Supersedes', dummyErrors).refs)
}

export function proposalDeclaredSupersedes(proposalText: string | null | undefined): Set<string> {
  if (!proposalText) return new Set()
  const approval = stripComments((section(proposalText, 'Approval')) ?? '')
  const raw = field(approval, 'rejected_impact')
  if (!raw) return new Set()
  return extractSupersededIdsFromText(raw)
}

function rejectedImpactErrors(
  root: string,
  rawValue: string | null | undefined,
  designSupersededIds: Set<string> = new Set(),
  { changeId = '', revision = 1 }: { changeId?: string; revision?: number } = {},
): string[] {
  const value = stripBackticks(rawValue)
  if (!value) return ['Approval.rejected_impact is empty; write `R-NNN` (or `supersedes R-NNN`) or `none: <reason>`']
  if (/^none\b/i.test(value)) {
    const rest = value.replace(/^none\s*[:：]?\s*/i, '').trim()
    if (!rest || isPlaceholderValue(rest)) return ['Approval.rejected_impact `none` requires a concrete reason']
    return []
  }
  const corpus = loadRejectedCorpus(root)
  const activeIds = new Set(corpus.active.map(item => item.id))
  const errors: string[] = []
  const supersededDeclared = new Set([...extractSupersededIdsFromText(value), ...designSupersededIds])
  const { refs, hadRangeError } = extractRejectedIds(value, 'Approval.rejected_impact', errors)
  if (refs.length === 0) {
    if (hadRangeError) return errors
    return [`Approval.rejected_impact must cite active R-NNN id(s) or \`none: <reason>\` (got ${value})`]
  }
  for (const id of refs) {
    const entry = corpus.byId.get(id)
    if (!entry) {
      errors.push(`Approval.rejected_impact does not resolve: ${id}`)
    } else if (!activeIds.has(id)) {
      if (!supersededDeclared.has(id)) {
        errors.push(`Approval.rejected_impact cites superseded ${id}; write \`supersedes ${id}\` if reopening`)
      } else if (revision >= 4 && changeId) {
        const supBy = 'supersededBy' in entry ? entry.supersededBy : undefined
        if (!mentionsChangeId(supBy, changeId)) {
          errors.push(`Approval.rejected_impact supersedes ${id}, which was already superseded by another change (${supBy ?? 'unknown'})`)
        }
      }
    }
  }
  return errors
}

function validateCheckedRejected(
  checkedRaw: string | null | undefined,
  required: boolean,
  corpus: ReturnType<typeof loadRejectedCorpus>,
  activeIds: Set<string>,
  supersededIds: Set<string>,
  errors: string[],
): void {
  const value = stripBackticks(checkedRaw)
  if (checkedRaw === null || checkedRaw === undefined || value === '') {
    if (required) {
      errors.push('design.md missing `Checked rejected:` in ## Context (schema_rev: 4) — cite active R-NNN id(s) or `none: <reason>`')
    }
    return
  }
  if (isPlaceholderValue(value)) {
    errors.push('design.md `Checked rejected:` is a placeholder')
    return
  }
  if (/^none\b/i.test(value)) {
    const rest = value.replace(/^none\s*[:：]?\s*/i, '').trim()
    if (!rest || isPlaceholderValue(rest)) {
      errors.push('design.md `Checked rejected: none` requires a concrete reason (checked domain(s))')
    }
    return
  }
  const { refs, hadRangeError } = extractRejectedIds(value, 'design.md Checked rejected', errors)
  if (refs.length === 0) {
    if (!hadRangeError) {
      errors.push(`design.md \`Checked rejected:\` must cite active R-NNN id(s) or \`none: <reason>\` (got ${value})`)
    }
    return
  }
  for (const id of refs) {
    if (!corpus.byId.has(id)) {
      errors.push(`design.md Checked rejected does not resolve: ${id}`)
    } else if (!activeIds.has(id) && !supersededIds.has(id)) {
      errors.push(`design.md Checked rejected cites superseded ${id}; cite active guardrails only (reopen via Supersedes)`)
    }
  }
}

function validateSupersedes(
  supersedesRaw: string | null | undefined,
  corpus: ReturnType<typeof loadRejectedCorpus>,
  activeIds: Set<string>,
  changeId: string,
  enforcingArchive: boolean,
  errors: string[],
): Set<string> {
  const declared = new Set<string>()
  const value = stripBackticks(supersedesRaw)
  if (supersedesRaw === null || supersedesRaw === undefined || value === '' || /^none\b/i.test(value)) return declared
  if (isPlaceholderValue(value)) {
    errors.push('design.md `Supersedes:` is a placeholder')
    return declared
  }
  const { refs, hadRangeError } = extractRejectedIds(value, 'design.md Supersedes', errors)
  if (refs.length === 0) {
    if (!hadRangeError) {
      errors.push(`design.md \`Supersedes:\` must cite R-NNN id(s) (got ${value})`)
    }
    return declared
  }
  for (const id of refs) {
    declared.add(id)
    const entry = corpus.byId.get(id)
    if (!entry) {
      errors.push(`design.md Supersedes does not resolve: ${id}`)
    } else if (activeIds.has(id)) {
      if (enforcingArchive) {
        errors.push(`design.md Supersedes ${id} is still Active in openspec/rejected/; move it to ## Superseded before archiving`)
      }
    } else {
      const supBy = 'supersededBy' in entry ? entry.supersededBy : undefined
      if (changeId && !mentionsChangeId(supBy, changeId)) {
        errors.push(
          enforcingArchive
            ? `design.md Supersedes ${id} is in ## Superseded but its tombstone does not cite ${changeId}`
            : `design.md Supersedes ${id} was already superseded by another change (${supBy ?? 'unknown'})`,
        )
      }
    }
  }
  return declared
}

function parsePromoteYesClause(clause: string): { rawDomain: string; domain: string; route: string } | null {
  const trimmed = clause.trim()
  const head = /^yes\s*\(/i.exec(trimmed)
  if (!head || !trimmed.endsWith(')')) return null
  let depth = 0
  for (let i = head[0].length - 1; i < trimmed.length; i += 1) {
    const ch = trimmed[i]
    if (ch === '(') depth += 1
    else if (ch === ')') {
      depth -= 1
      if (depth === 0 && i < trimmed.length - 1) return null
    }
  }
  if (depth !== 0) return null
  const inner = trimmed.slice(head[0].length, -1).trim()
  const split = /^([A-Za-z0-9-]+)\s*[:：]\s*(.+)$/.exec(inner)
  if (!split?.[1] || !split[2]) return null
  return { rawDomain: split[1].trim(), domain: split[1].trim().toLowerCase(), route: split[2].trim() }
}

function validatePromote(
  promoteRaw: string | null | undefined,
  required: boolean,
  corpus: ReturnType<typeof loadRejectedCorpus>,
  domains: readonly string[],
  changeId: string,
  enforcingArchive: boolean,
  errors: string[],
): void {
  const value = stripBackticks(promoteRaw)
  if (promoteRaw === null || promoteRaw === undefined || value === '') {
    if (required) {
      errors.push('design.md missing `Promote to openspec/rejected/:` in ## Alternatives (schema_rev: 4) — write `yes (<domain>: <route>)` or `no (<reason>)`')
    }
    return
  }
  if (isPlaceholderValue(value)) {
    errors.push('design.md `Promote to openspec/rejected/:` is a placeholder')
    return
  }
  const noMatch = /^no\s*(?:\((.+)\)|[:：]\s*(.+))$/i.exec(value)
  if (noMatch) {
    const reason = (noMatch[1] ?? noMatch[2] ?? '').trim()
    if (!reason || isPlaceholderValue(reason)) {
      errors.push('design.md `Promote to openspec/rejected/: no (...)` requires a concrete reason')
    }
    return
  }
  const clauses = value.split(/\s*[;；]\s*(?=yes\s*\()/i)
  for (const clause of clauses) {
    const parsed = parsePromoteYesClause(clause)
    if (!parsed) {
      errors.push(`design.md \`Promote to openspec/rejected/:\` must be \`yes (<domain>: <route>)\` or \`no (<reason>)\` (got ${clause.trim()})`)
      continue
    }
    const { rawDomain, domain, route } = parsed
    if (!domains.includes(domain)) {
      errors.push(`design.md Promote to openspec/rejected/ uses unknown domain '${rawDomain}' (expected one of ${domains.join(', ')})`)
      continue
    }
    if (!route || isPlaceholderValue(route)) {
      errors.push('design.md `Promote to openspec/rejected/: yes (<domain>: <route>)` requires a concrete route description')
      continue
    }
    if (enforcingArchive) {
      const vol = corpus.volumes.get(domain)
      const promoted = (vol?.active ?? []).some(entry => mentionsChangeId(entry.origin, changeId))
      if (!promoted) {
        errors.push(`design.md Promote to openspec/rejected/ declared yes (${domain}: ...) for ${changeId}, but openspec/rejected/${domain}.md has no Active R-NNN citing ${changeId} in Origin`)
      }
    }
  }
}

export function designRejectedErrors(
  root: string,
  designText: string | null | undefined,
  {
    changeId = '',
    revision = 1,
    seam = null,
    changeClass = null,
    skipSpecs = false,
    enforcingArchive = false,
    proposalSupersededIds = new Set<string>(),
  }: {
    changeId?: string
    revision?: number
    seam?: string | null
    changeClass?: string | null
    skipSpecs?: boolean
    enforcingArchive?: boolean
    proposalSupersededIds?: Iterable<string>
  } = {},
): string[] {
  if (revision < 4) return []
  const required = !skipSpecs || changeClass === 'protected' || DESIGN_REJECTED_SEAMS.has((seam ?? '').trim())
  const src = designText ?? ''
  const contextBody = stripComments((section(src, 'Context')) ?? '')
  const alternativesBody = stripComments((section(src, 'Alternatives')) ?? '')
  const checkedRaw = field(contextBody, 'Checked rejected')
  const supersedesRaw = field(contextBody, 'Supersedes')
  const promoteRaw = field(alternativesBody, 'Promote to openspec/rejected/')
  const proposalSupersedes = new Set(proposalSupersededIds)
  if (!required && checkedRaw === null && supersedesRaw === null && promoteRaw === null && proposalSupersedes.size === 0) return []

  const corpus = loadRejectedCorpus(root)
  const activeIds = new Set(corpus.active.map(item => item.id))
  const domains = expectedRejectedDomains(root)
  const errors: string[] = []
  const supersededIds = validateSupersedes(supersedesRaw, corpus, activeIds, changeId, enforcingArchive, errors)
  for (const id of proposalSupersedes) {
    if (!supersededIds.has(id)) {
      errors.push(`Approval.rejected_impact declares supersedes ${id}, but design.md ## Context omits \`Supersedes: ${id}\``)
      if (enforcingArchive && activeIds.has(id)) {
        errors.push(`Approval.rejected_impact supersedes ${id}, which is still Active in openspec/rejected/; move it to ## Superseded before archiving`)
      }
    }
  }
  validateCheckedRejected(checkedRaw, required, corpus, activeIds, new Set([...supersededIds, ...proposalSupersedes]), errors)
  validatePromote(promoteRaw, required, corpus, domains, changeId, enforcingArchive, errors)
  return errors
}

export function unrunEvidenceErrors(tasksText: string | null | undefined): string[] {
  const errors: string[] = []
  const text = tasksText ?? ''
  const checked: Array<{ id: string }> = []
  for (const line of text.split('\n')) {
    const match = line.match(/^\s*-\s*\[[xX]\]\s*(\d+\.\d+)\b(.*)$/)
    if (!match?.[1]) continue
    const claim = (match[2] ?? '').trim()
    const statement = claim
      .replace(/`[^`]*`/g, '')
      .replace(/"[^"]*"/g, '')
      .replace(/“[^”]*”/g, '')
    checked.push({ id: match[1] })
    if (/(not exercised|not run|未跑|未执行)/i.test(statement)) {
      errors.push(`task ${match[1]} is checked but says it was not run: "${claim.slice(0, 80)}"`)
    }
  }
  const record = section(text, 'Delivery Record')
  const unrun = record === null ? null : (field(stripComments(record), '未执行的检查'))
  if (!unrun) return errors
  for (const task of checked) {
    const pattern = new RegExp(`(?:^|[^0-9.])${task.id.replaceAll('.', '\\.')}(?![0-9])`)
    if (pattern.test(unrun)) {
      errors.push(`Delivery Record.未执行的检查 names task ${task.id}, which is checked; run it, or re-scope the task`)
    }
  }
  return errors
}

/**
 * A completed change that touches shipped pack code must have content-addressed
 * evidence that the two full test lanes ran: the receipt slot for the current
 * `codeDigest` must name `test:spec` and `test:e2e` (or a command that runs
 * them, `test`/`test:coverage`). A prose claim in `实际跑了什么` is not evidence.
 * `pnpm verify` is static/structure only; it cannot stand in for either lane.
 */
const CLOSEOUT_CORE_DIRS = ['packages/bizsim-pack/src', 'packages/bizsim-pack/scripts'] as const
const CLOSEOUT_LANE_COMMANDS = ['test:spec', 'test:e2e'] as const
const CLOSEOUT_FULL_TEST_COMMANDS = ['test', 'test:coverage'] as const

function impactTouchesShippedCode(impact: string): boolean {
  for (const token of extractDeclaredPaths(impact)) {
    const norm = normalizeRepoPath(token).replace(/\/+$/, '')
    if (CLOSEOUT_CORE_DIRS.some(dir => norm === dir || norm.startsWith(`${dir}/`) || `${dir}/`.startsWith(`${norm}/`))) {
      return true
    }
  }
  return false
}

export interface CloseoutLaneEvidenceOptions {
  root?: string | undefined
  env?: NodeJS.ProcessEnv | undefined
  noCache?: boolean | undefined
}

export function closeoutLaneEvidenceErrors(
  tasksText: string | null | undefined,
  options: CloseoutLaneEvidenceOptions = {},
): string[] {
  const text = tasksText ?? ''
  const record = section(text, 'Delivery Record')
  if (record === null) return []
  const boxes = text.split('\n').filter(line => /^\s*-\s*\[[ xX]\]/.test(line))
  if (boxes.length === 0 || boxes.some(line => /^\s*-\s*\[ \]/.test(line))) return []
  const body = stripComments(record)
  const impact = field(body, '影响面') ?? ''
  if (!impactTouchesShippedCode(impact)) return []
  const root = options.root
  if (!root) {
    return [
      'closeout-lane evidence needs the repository root to resolve the content-addressed receipt for this codeDigest',
    ]
  }
  // CI and --no-cache bypass digest storage; there is no receipt to demand and
  // a clean clone must not fail for the absence of gitignored runtime state.
  if (isCacheBypassed({ noCache: options.noCache, env: options.env })) return []
  const digests = computeCloseoutDigests(root)
  if (!digests) return []
  const receipt = readReceipt(root, digests.codeDigest)
  if (!receipt) {
    return [
      `Delivery Record has no verified closeout-lane receipt for codeDigest ${digests.codeDigest.slice(0, 12)}; `
      + 'run `pnpm verify:closeout` or `pnpm closeout -- --apply` before closeout — a prose claim in 实际跑了什么 is not evidence',
    ]
  }
  const commands = receiptCommandKeys(root, digests.codeDigest)
  if (CLOSEOUT_FULL_TEST_COMMANDS.some(command => commands.includes(command))) return []
  const missing = CLOSEOUT_LANE_COMMANDS.filter(command => !commands.includes(command))
  if (missing.length === 0) return []
  return [
    `Delivery Record has no verified closeout-lane receipt for ${missing.join(' + ')} at codeDigest `
    + `${digests.codeDigest.slice(0, 12)}; run \`pnpm verify:closeout\` (records test:spec + test:e2e for this exact tree) `
    + '— `pnpm verify` alone is not the test suite',
  ]
}

export function landingEvidenceErrors(tasksText: string | null | undefined): string[] {
  const record = section(tasksText ?? '', 'Delivery Record')
  if (record === null) return []
  const body = stripComments(record)
  const impact = field(body, '影响面')
  if (!impact) return []
  const paths = (impact.match(/`[^`]+`/g) ?? []).map(token => token.slice(1, -1))
  const system = paths.filter((token) => {
    const rel = token.replace(/^\.\//, '')
    return !rel.startsWith('_backlog/') && !rel.startsWith('openspec/changes/') && !rel.startsWith('runtime/')
  })
  if (system.length > 0) return []
  if (/delivery:\s*docs\b/i.test(body)) return []
  return ['Delivery Record.影响面 names no system path; landing touches code, tests, docs, gates, or specs — write `- delivery: docs` with the reason if this round is bookkeeping only']
}

export function uncollectedEvidenceErrors(tasksText: string | null | undefined): string[] {
  const text = tasksText ?? ''
  const boxes = text.split('\n').filter(line => /^\s*-\s*\[[ xX]\]/.test(line))
  if (boxes.length === 0 || boxes.some(line => /^\s*-\s*\[ \]/.test(line))) return []
  const record = section(text, 'Delivery Record')
  if (record === null) return []
  const body = stripComments(record)
  const errors: string[] = []
  for (const label of ['实际跑了什么', ...PROOF_FIELDS]) {
    const value = field(body, label)
    if (!value) continue
    if (UNCOLLECTED.test(value.trim())) {
      errors.push(`Delivery Record.${label} says the evidence was not collected, but every task is checked; an applied change reports the coordinate`)
    }
  }
  return errors
}

export { resolveChangeModifiedFiles }

function packGlobToRegExp(glob: string): RegExp {
  let out = '^'
  for (let i = 0; i < glob.length; i += 1) {
    const ch = glob[i] ?? ''
    if (ch === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          out += '(?:.*/)?'
          i += 2
        } else {
          out += '.*'
          i += 1
        }
      } else {
        out += '[^/]*'
      }
    } else if (ch === '?') {
      out += '[^/]'
    } else {
      out += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    }
  }
  return new RegExp(`${out}$`)
}

function packSurfaceEntries(root: string): string[] {
  const localManifest = root ? path.join(root, PACK_PREFIX, 'package.json') : null
  const manifestFile = localManifest && exists(localManifest)
    ? localManifest
    : path.join(repoRoot(), PACK_PREFIX, 'package.json')
  const entries = new Set(['package.json', 'src/**', 'scripts/**'])
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')) as { files?: unknown }
    for (const raw of Array.isArray(manifest.files) ? manifest.files : []) {
      const pattern = String(raw).replace(/^\.\//, '').replace(/\/$/, '')
      if (!pattern || pattern.startsWith('!')) continue
      if (PACK_NON_BEHAVIOR_DOCS.has(pattern)) continue
      entries.add(pattern)
    }
  } catch {
    for (const fallback of ['presets/**', 'scaffold/**', 'scripts/**', 'src/**', 'lib/**', 'cordis.patch.yml', 'locale/*.json']) {
      entries.add(fallback)
    }
  }
  return [...entries]
}

export function isShippedPackPath(rawPath: string, root: string = repoRoot()): boolean {
  const norm = normalizeRepoPath(rawPath)
  if (norm === 'packages/bizsim-pack' || norm === 'packages/bizsim-pack/') return true
  const underPack = norm.startsWith(PACK_PREFIX)
  const packRel = (underPack ? norm.slice(PACK_PREFIX.length) : norm).replace(/\/$/, '')
  if (!packRel || PACK_NON_BEHAVIOR_DOCS.has(packRel)) return false
  for (const entry of packSurfaceEntries(root)) {
    if (!underPack && entry === 'package.json') continue
    if (entry.endsWith('/**')) {
      const dir = entry.slice(0, -3)
      if (packRel === dir || packRel.startsWith(`${dir}/`) || packRel.startsWith(`${dir}*`)) return true
      continue
    }
    if (entry.includes('*')) {
      if (packGlobToRegExp(entry).test(packRel)) return true
      const prefix = (entry.split('*')[0] ?? '').replace(/\/$/, '')
      if (prefix && (packRel === prefix || prefix.startsWith(`${packRel}/`))) return true
      continue
    }
    if (packRel === entry || packRel.startsWith(`${entry}/`) || entry.startsWith(`${packRel}/`)) return true
  }
  return false
}

function stripYamlComment(text: string | null | undefined): string {
  const src = text ?? ''
  let quote: string | null = null
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i]
    if (quote === '"') {
      if (ch === '\\') { i += 1; continue }
      if (ch === '"') quote = null
      continue
    }
    if (quote === "'") {
      if (ch === "'" && src[i + 1] === "'") { i += 1; continue }
      if (ch === "'") quote = null
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      continue
    }
    if (ch === '#' && (i === 0 || /\s/.test(src[i - 1] ?? ''))) {
      return src.slice(0, i).trimEnd()
    }
  }
  return src.trimEnd()
}

function splitYamlFlowArray(inner: string): { ok: true; items: string[] } | { ok: false; error: string } {
  const items: string[] = []
  let current = ''
  let quote: string | null = null
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i] ?? ''
    if (quote === '"') {
      current += ch
      if (ch === '\\' && i + 1 < inner.length) {
        current += inner[i + 1] ?? ''
        i += 1
      } else if (ch === '"') {
        quote = null
      }
      continue
    }
    if (quote === "'") {
      current += ch
      if (ch === "'" && inner[i + 1] === "'") {
        current += "'"
        i += 1
      } else if (ch === "'") {
        quote = null
      }
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      current += ch
      continue
    }
    if (ch === ',') {
      items.push(current.trim())
      current = ''
      continue
    }
    current += ch
  }
  if (quote !== null) return { ok: false, error: `unclosed quote in x-conforms-to array: [${inner}]` }
  if (current.trim() !== '' || items.length > 0) items.push(current.trim())
  return { ok: true, items }
}

function decodeYamlScalar(raw: string | null | undefined): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return { ok: true, value: '' }
  if (trimmed.startsWith('"')) {
    if (trimmed.length < 2 || !trimmed.endsWith('"')) {
      return { ok: false, error: `malformed double-quoted x-conforms-to value: ${trimmed}` }
    }
    try {
      const parsed: unknown = JSON.parse(trimmed)
      if (typeof parsed !== 'string') return { ok: false, error: `malformed double-quoted x-conforms-to value: ${trimmed}` }
      return { ok: true, value: parsed.trim() }
    } catch {
      return { ok: false, error: `invalid escape in double-quoted x-conforms-to value: ${trimmed}` }
    }
  }
  if (trimmed.startsWith("'")) {
    if (trimmed.length < 2 || !trimmed.endsWith("'")) {
      return { ok: false, error: `malformed single-quoted x-conforms-to value: ${trimmed}` }
    }
    return { ok: true, value: trimmed.slice(1, -1).replaceAll("''", "'").trim() }
  }
  if (trimmed.startsWith('`') && trimmed.endsWith('`') && trimmed.length >= 2) {
    return { ok: true, value: trimmed.slice(1, -1).trim() }
  }
  return { ok: true, value: trimmed }
}

export function parseConformsTo(metadataText: string | null | undefined): {
  declared: boolean
  targets: string[]
  parseErrors: string[]
} {
  const lines = (metadataText ?? '').split('\n')
  const start = lines.findIndex(line => /^x-conforms-to\s*:/.test(line))
  if (start < 0) return { declared: false, targets: [], parseErrors: [] }

  const parseErrors: string[] = []
  const rawRest = stripYamlComment((lines[start] ?? '').replace(/^x-conforms-to\s*:/, '')).trim()
  const rawTokens: string[] = []
  if (rawRest) {
    if (rawRest.startsWith('[')) {
      if (!rawRest.endsWith(']')) {
        parseErrors.push(`unclosed inline x-conforms-to array in .openspec.yaml: ${rawRest}`)
      } else {
        const inner = rawRest.slice(1, -1).trim()
        if (inner) {
          const split = splitYamlFlowArray(inner)
          if (!split.ok) parseErrors.push(split.error)
          else rawTokens.push(...split.items)
        }
      }
    } else {
      rawTokens.push(rawRest)
    }
  } else {
    for (let i = start + 1; i < lines.length; i += 1) {
      const line = lines[i] ?? ''
      if (/^\s*(?:#.*)?$/.test(line)) continue
      if (/^\S/.test(line)) break
      const item = /^\s+-\s+(.+?)\s*$/.exec(line)
      if (!item?.[1]) {
        return {
          declared: true,
          targets: [],
          parseErrors: [`malformed x-conforms-to list line in .openspec.yaml: "${line.trim()}"`],
        }
      }
      rawTokens.push(stripYamlComment(item[1]).trim())
    }
  }

  const targets: string[] = []
  const seen = new Set<string>()
  if (rawTokens.length === 0 && parseErrors.length === 0) {
    parseErrors.push('x-conforms-to is empty; name `<capability>::<existing-requirement>`')
  }
  for (const token of rawTokens) {
    const decoded = decodeYamlScalar(token)
    if (!decoded.ok) {
      parseErrors.push(decoded.error)
      continue
    }
    const item = decoded.value
    if (!item || CONFORMS_PLACEHOLDER.test(item)) {
      parseErrors.push(`x-conforms-to contains an empty or placeholder target: "${item}"`)
      continue
    }
    if (seen.has(item)) {
      parseErrors.push(`x-conforms-to repeats target: "${item}"`)
      continue
    }
    seen.add(item)
    targets.push(item)
  }
  return { declared: true, targets, parseErrors }
}

function specRequirementNames(specFile: string): string[] {
  const text = fs.readFileSync(specFile, 'utf8')
  return [...text.matchAll(/^### Requirement:\s*(.+?)\s*$/gm)].map(match => (match[1] ?? '').trim())
}

export function conformsToErrors(
  root: string,
  metadataText: string | null | undefined,
  tasksText = '',
  { applied = false, changedFiles = [] }: { applied?: boolean; changedFiles?: readonly string[] } = {},
): string[] {
  const parsed = parseConformsTo(metadataText)
  if (!parsed.declared) return []
  const errors = [...parsed.parseErrors]
  const skipSpecs = /^skip_specs:\s*true\b/m.test(metadataText ?? '')
  if (!skipSpecs) {
    errors.push('x-conforms-to requires skip_specs: true in .openspec.yaml (drop x-conforms-to when shipping a spec delta)')
  }
  for (const target of parsed.targets) {
    const match = CAPABILITY_PATH_RE.exec(target)
    if (!match?.[1] || !match[2]) {
      errors.push(`invalid x-conforms-to target "${target}" (expected <capability>::<existing-requirement>)`)
      continue
    }
    const capability = match[1]
    const requirement = match[2].trim()
    const specFile = path.join(root, 'openspec/specs', capability, 'spec.md')
    if (!exists(specFile)) {
      errors.push(`x-conforms-to capability does not exist: openspec/specs/${capability}/spec.md`)
      continue
    }
    if (!specRequirementNames(specFile).includes(requirement)) {
      errors.push(`x-conforms-to requirement not found in openspec/specs/${capability}/spec.md: "${requirement}"`)
    }
  }

  const boxes = tasksText.split('\n').filter(line => /^\s*-\s*\[[ xX]\]/.test(line))
  const isApplied = applied || (boxes.length > 0 && boxes.every(line => /^\s*-\s*\[[xX]\]/.test(line)))
  if (isApplied) {
    const record = stripComments((section(tasksText, 'Delivery Record')) ?? '')
    const evidenceText = [
      (field(record, '实际跑了什么')) ?? '',
      (field(record, '证据坐标')) ?? '',
      (field(record, '先红检查')) ?? '',
      (field(record, '影响面')) ?? '',
      ...changedFiles,
    ].join('\n')
    if (!TEST_EVIDENCE_SIGNAL.test(evidenceText)) {
      errors.push('x-conforms-to change must record deterministic regression test evidence in Delivery Record or changed files before closeout')
    }
  }
  return errors
}

export function skipSpecsRuntimeErrors(
  proposalText: string | null | undefined,
  tasksText: string | null | undefined,
  changedFiles: readonly string[] = [],
  options: { root?: string; metadata?: string } = {},
): string[] {
  const root = options.root ?? repoRoot()
  const parsedConforms = parseConformsTo(options.metadata ?? '')
  if (parsedConforms.declared) return []
  const proposal = stripComments(proposalText ?? '')
  const impact = (section(proposal, 'Impact')) ?? ''
  const focus = (section(proposal, 'Change Focus')) ?? ''
  const routing = (section(proposal, 'Routing')) ?? ''
  const delivery = stripComments((section(tasksText ?? '', 'Delivery Record')) ?? '')
  const declared = [
    ...(extractDeclaredPaths(field(impact, 'Owner files'))),
    ...(extractDeclaredPaths(field(focus, 'primary owner'))),
    ...(extractDeclaredPaths(field(routing, 'single home'))),
    ...(extractDeclaredPaths(field(delivery, '影响面'))),
  ]
  const all = [...declared, ...changedFiles]
    .map(rel => normalizeRepoPath(rel))
    .filter(rel => isShippedPackPath(rel, root))
  const hits = [...new Set(all)]
  if (hits.length === 0) return []
  return [
    `skip_specs: true cannot modify shipped pack surface (${hits.join(', ')}) without x-conforms-to; `
    + 'write a capability spec delta or declare x-conforms-to: <capability>::<requirement>',
  ]
}

function isCoreImpactFile(rel: string, root: string = repoRoot()): boolean {
  if (rel === 'CHARTER.md' || rel.startsWith('checks/') || rel.startsWith('tools/')) return true
  if (!rel.startsWith(PACK_PREFIX) || rel === PACK_PREFIX) return false
  return isShippedPackPath(rel, root)
}

function isAllowedCoreDirPrefix(dir: string): boolean {
  return (dir.startsWith('packages/bizsim-pack/') && dir !== 'packages/bizsim-pack/' && dir !== 'packages/bizsim-pack/src/')
    || (dir.startsWith('checks/') && dir !== 'checks/')
    || (dir.startsWith('tools/') && dir !== 'tools/')
}

/**
 * Optional per-change changed-files manifest: the Delivery Record `归属文件`
 * field. When several changes share a commit, the git-derived changed set is
 * their union; this manifest names only this change's own files and narrows the
 * reconciliation set. Every named file must still be in the git diff.
 */
export function changeFileManifest(
  tasksText: string | null | undefined,
  changedFiles: readonly string[] | null | undefined,
): { files: string[] | null; errors: string[] } {
  const record = section(tasksText ?? '', 'Delivery Record')
  if (!record) return { files: null, errors: [] }
  const value = field(stripComments(record), '归属文件')
  if (!value) return { files: null, errors: [] }
  const files = extractDeclaredPaths(value).map(normalizeRepoPath).filter(Boolean)
  if (files.length === 0) return { files: null, errors: ['Delivery Record.归属文件 names no concrete file'] }
  if (!Array.isArray(changedFiles)) return { files: null, errors: [] }
  const changedSet = new Set(changedFiles.map(normalizeRepoPath))
  const errors: string[] = []
  for (const file of files) {
    if (!changedSet.has(file)) errors.push(`Delivery Record.归属文件 names \`${file}\`, which is not in this change's git diff`)
  }
  return { files: files.filter(file => changedSet.has(file)), errors }
}

export function impactReconciliationErrors(
  tasksText: string | null | undefined,
  changedFiles: readonly string[] | null = null,
  { force = false, root = repoRoot() }: { force?: boolean; root?: string } = {},
): string[] {
  if (!Array.isArray(changedFiles)) return []
  const text = tasksText ?? ''
  if (!force) {
    const boxes = text.split('\n').filter(line => /^\s*-\s*\[[ xX]\]/.test(line))
    if (boxes.length === 0 || boxes.some(line => /^\s*-\s*\[ \]/.test(line))) return []
  }
  const record = section(text, 'Delivery Record')
  if (record === null) return []
  const body = stripComments(record)
  const impact = field(body, '影响面')
  if (!impact) return []
  const rawTokens = (extractDeclaredPaths(impact)).filter((token) => {
    const norm = normalizeRepoPath(token)
    return !norm.startsWith('_backlog/') && !norm.startsWith('openspec/changes/') && !norm.startsWith('runtime/')
  })
  const changedSet = new Set(changedFiles.map(rel => normalizeRepoPath(rel)))
  const declaredFiles = new Set<string>()
  const declaredDirs: string[] = []
  const errors: string[] = []

  for (const token of rawTokens) {
    if (token.includes('*')) {
      errors.push(`Delivery Record.影响面 must name concrete files or narrow directories, not wildcard \`${token}\``)
      continue
    }
    const norm = normalizeRepoPath(token)
    if (norm.endsWith('/')) {
      declaredDirs.push(norm)
      if (![...changedSet].some(file => file.startsWith(norm))) {
        errors.push(`Delivery Record.影响面 names untouched directory \`${token}\` (0 changed files under it)`)
      }
      continue
    }
    declaredFiles.add(norm)
    const asDir = `${norm}/`
    if (changedSet.has(norm)) continue
    if ([...changedSet].some(file => file.startsWith(asDir))) {
      declaredDirs.push(asDir)
      continue
    }
    errors.push(`Delivery Record.影响面 names untouched file \`${token}\` (not in git diff for this change)`)
  }

  for (const file of changedSet) {
    if (!isCoreImpactFile(file, root)) continue
    if (declaredFiles.has(file) || declaredDirs.some(dir => isAllowedCoreDirPrefix(dir) && file.startsWith(dir))) continue
    errors.push(`Delivery Record.影响面 omits modified core file \`${file}\``)
  }
  return errors
}

export function specPollutionFindings(
  text: string | null | undefined,
  { minSchemaVersion = SUPPORTED_SCHEMA_MIN }: { minSchemaVersion?: number } = {},
): { ticketIds: string[]; repoPaths: string[]; deadSchemaVersions: string[] } {
  const src = text ?? ''
  const ticketIds = [...src.matchAll(/\b(?:BUG|ISSUE)-\d+\b/gi)].map(m => m[0])
  const repoPaths = [...src.matchAll(/(?<![A-Za-z0-9_/-])(?:checks|tests)\/[A-Za-z0-9_./-]+/g)].map(m => m[0])
  const deadSchemaVersions: string[] = []
  for (const m of src.matchAll(/\bv(\d+)\+\s+(?:run\b|(?:approved-)?plan\b)/gi)) {
    if (Number(m[1]) < minSchemaVersion) deadSchemaVersions.push(m[0])
  }
  for (const m of src.matchAll(/\bv(\d+)[–-]v(\d+)\s+run\b/gi)) {
    if (Number(m[1]) < minSchemaVersion || Number(m[2]) < minSchemaVersion) deadSchemaVersions.push(m[0])
  }
  for (const m of src.matchAll(/\b(?:a|the)\s+v(\d+)\s+run\b/gi)) {
    if (Number(m[1]) < minSchemaVersion) deadSchemaVersions.push(m[0])
  }
  for (const m of src.matchAll(/\brun_schema_version`?\s*(?::|=|\(|is\s+)\s*`?v?(\d+)\b/gi)) {
    if (Number(m[1]) < minSchemaVersion) deadSchemaVersions.push(m[0])
  }
  return { ticketIds, repoPaths, deadSchemaVersions }
}

export function deltaPollutionErrors(
  specsDir: string,
  { minSchemaVersion = SUPPORTED_SCHEMA_MIN }: { minSchemaVersion?: number } = {},
): string[] {
  const errors: string[] = []
  for (const { capability, file } of discoverSpecFiles(specsDir)) {
    const text = fs.readFileSync(file, 'utf8')
    const checkedBlocks = text
      .split(/^## /m)
      .slice(1)
      .filter(block => /^(?:ADDED|MODIFIED)\s+Requirements\b/i.test((block.split('\n', 1)[0] ?? '').trim()))
      .join('\n')
    if (!checkedBlocks) continue
    const { ticketIds, repoPaths, deadSchemaVersions } = specPollutionFindings(checkedBlocks, { minSchemaVersion })
    if (ticketIds.length > 0) {
      errors.push(`delta ${capability}/spec.md contains ticket ID(s) (${[...new Set(ticketIds)].slice(0, 4).join(', ')}); describe behavior, not tickets`)
    }
    if (repoPaths.length > 0) {
      errors.push(
        `delta ${capability}/spec.md names repo-internal path(s) (${[...new Set(repoPaths)].slice(0, 4).join(', ')}); `
        + 'main specs describe shipped product behavior, not repo checks/tests',
      )
    }
    if (deadSchemaVersions.length > 0) {
      errors.push(
        `delta ${capability}/spec.md names dead run_schema_version clause(s) (${[...new Set(deadSchemaVersions)].slice(0, 4).join(', ')}); `
        + `minimum supported schema is v${minSchemaVersion}`,
      )
    }
  }
  return errors
}

export function mainSpecHealthErrors(
  root: string,
  { ratchet = LEGACY_SPEC_RATCHET, minSchemaVersion = supportedSchemaMin(root) }: {
    ratchet?: typeof LEGACY_SPEC_RATCHET
    minSchemaVersion?: number
  } = {},
): string[] {
  const errors: string[] = []
  for (const { capability, file } of discoverSpecFiles(path.join(root, 'openspec/specs'))) {
    const text = fs.readFileSync(file, 'utf8')
    const reqs = [...text.matchAll(/^### Requirement:\s*(.+)$/gm)].length
    const nonEmpty = text.split('\n').filter(line => line.trim() !== '').length
    const findings = specPollutionFindings(text, { minSchemaVersion })
    const capRatchet = ratchet[capability] ?? {}
    const maxReqs = capRatchet.reqs ?? MAX_SPEC_REQUIREMENTS
    const maxLines = capRatchet.nonEmpty ?? MAX_SPEC_NONEMPTY_LINES
    const maxTickets = capRatchet.ticketIds ?? 0
    const maxRepoPaths = capRatchet.repoPaths ?? 0
    const maxDead = capRatchet.deadSchemaVersions ?? 0

    if (reqs > maxReqs) {
      errors.push(`openspec/specs/${capability}/spec.md has ${reqs} requirements (ceiling ${maxReqs}); consolidate or split the capability`)
    }
    if (nonEmpty > maxLines) {
      errors.push(`openspec/specs/${capability}/spec.md has ${nonEmpty} non-empty lines (ceiling ${maxLines}); trim prose or split the capability`)
    }
    if (findings.ticketIds.length > maxTickets) {
      errors.push(
        `openspec/specs/${capability}/spec.md has ${findings.ticketIds.length} ticket ID reference(s) `
        + `(ceiling ${maxTickets}: ${[...new Set(findings.ticketIds)].slice(0, 4).join(', ')})`,
      )
    }
    if (findings.repoPaths.length > maxRepoPaths) {
      errors.push(
        `openspec/specs/${capability}/spec.md has ${findings.repoPaths.length} repo-internal checks/tests path(s) `
        + `(ceiling ${maxRepoPaths}: ${[...new Set(findings.repoPaths)].slice(0, 4).join(', ')})`,
      )
    }
    if (findings.deadSchemaVersions.length > maxDead) {
      errors.push(
        `openspec/specs/${capability}/spec.md has ${findings.deadSchemaVersions.length} dead run_schema_version reference(s) `
        + `(ceiling ${maxDead}: ${[...new Set(findings.deadSchemaVersions)].slice(0, 4).join(', ')})`,
      )
    }
  }
  return errors
}

const INTERNAL_HELPER_SUITES = new Set([
  'bp-source', 'calc', 'document', 'env', 'isolation', 'md', 'pack', 'paths', 'permissions', 'run-record',
])

export function internalHelperSuites(text: string | null | undefined): string[] {
  const paths = [...(text ?? '').matchAll(/[\w./-]*tests\/[\w./-]+\.(?:spec|e2e)\.(?:mjs|ts|tsx)/g)].map(match => match[0])
  return paths.filter((suite) => {
    const fileName = suite.split('/').pop() ?? ''
    const name = fileName.replace(/\.(?:spec|e2e)\.(?:mjs|ts|tsx)$/, '')
    if (!INTERNAL_HELPER_SUITES.has(name)) return false
    return !(suite.startsWith('tests/cli/') && /\.e2e\.(?:mjs|ts)$/.test(suite))
  })
}

export function testTitles(text: string): string[] {
  const titles: string[] = []
  const re = /\b(?:test|it)\s*\(\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1\s*,/g
  for (const match of stripSourceComments(text).matchAll(re)) {
    if (match[2] !== undefined) titles.push(match[2].replace(/\\(['"`\\])/g, '$1'))
  }
  return titles
}

export function proofTitleErrors(root: string): string[] {
  const traceFile = path.join(root, 'docs/reference/spec-trace.md')
  if (!exists(traceFile)) return []
  const errors: string[] = []
  for (const line of fs.readFileSync(traceFile, 'utf8').split('\n')) {
    if (!line.trim().startsWith('|')) continue
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
    if (cells.length !== 3 || cells[0] === 'Capability' || /^[-:]+$/.test(cells[0] ?? '')) continue
    const requirement = cells[1] ?? ''
    const proof = cells[2] ?? ''
    if (proof.startsWith('human:') || /^gate:\s*/i.test(proof)) continue
    const match = proof.match(/^`([^`]+)`\s*::\s*(.+)$/)
    if (!match?.[1] || !match[2]) continue
    const file = match[1]
    const title = match[2]
    const target = path.join(root, file)
    if (!exists(target)) {
      errors.push(`docs/reference/spec-trace.md: ${requirement} names a missing file ${file}`)
      continue
    }
    if (!testTitles(fs.readFileSync(target, 'utf8')).includes(title)) {
      errors.push(`docs/reference/spec-trace.md: ${requirement} does not name an exact test title in ${file}: ${title}`)
    }
  }
  return errors
}

export function seamProofErrors(root: string): string[] {
  const errors: string[] = []
  const traceFile = path.join(root, 'docs/reference/spec-trace.md')
  if (exists(traceFile)) {
    for (const line of fs.readFileSync(traceFile, 'utf8').split('\n')) {
      if (!line.trim().startsWith('|')) continue
      const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
      if (cells.length !== 3 || (cells[0] !== 'run-gates' && cells[0] !== 'run/gates')) continue
      const capability = cells[0]
      const requirement = cells[1] ?? ''
      const proof = cells[2] ?? ''
      const helpers = internalHelperSuites(proof)
      if (helpers.length > 0) {
        errors.push(`docs/reference/spec-trace.md: ${capability} :: ${requirement} points at an internal helper suite (${helpers.join(', ')}); prove through runGate or CLI`)
      }
    }
  }
  const mutantsFile = path.join(root, 'checks/mutants/run.ts')
  if (exists(mutantsFile)) {
    const text = fs.readFileSync(mutantsFile, 'utf8')
    for (const match of text.matchAll(/\bsuite\s*:\s*(['"`])([^'"`]+)\1/g)) {
      const rawSuite = match[2] ?? ''
      const normSuite = rawSuite.trim().replaceAll('\\', '/').replace(/^\.\//, '')
      if (internalHelperSuites(normSuite).length > 0) {
        const near = text.slice(Math.max(0, match.index - 300), match.index + 300)
        const id = near.match(/\bid\s*:\s*(['"`])([^'"`]+)\1/)?.[2] ?? 'entry'
        errors.push(`checks/mutants/run.ts: mutant ${id} points at an internal helper suite ${rawSuite}; target a gate or CLI suite`)
      }
    }
  }
  return errors
}

export function checkChangeShape(
  root: string,
  changeDir: string,
  options: { changedFiles?: readonly string[] | null; env?: NodeJS.ProcessEnv | undefined } = {},
): string[] {
  const errors: string[] = []
  const changeId = path.basename(changeDir)
  const proposalFile = path.join(changeDir, 'proposal.md')
  const proposal = exists(proposalFile) ? fs.readFileSync(proposalFile, 'utf8') : null
  if (!proposal) return ['missing proposal.md']

  const metadataFile = path.join(changeDir, '.openspec.yaml')
  const metadata = exists(metadataFile) ? fs.readFileSync(metadataFile, 'utf8') : ''
  if (!exists(metadataFile)) errors.push('missing .openspec.yaml')
  else if (!/^schema:\s*bizsim\s*$/m.test(metadata)) {
    errors.push('.openspec.yaml schema must be bizsim (the project schema owns the change shape)')
  }
  const skipSpecs = /^skip_specs:\s*true/m.test(metadata)
  const revision = Number(/^x-schema-rev:\s*(\d+)/m.exec(metadata)?.[1] ?? 1)

  for (const name of PROPOSAL_SECTIONS) {
    if (section(proposal, name) === null) errors.push(`proposal.md missing section: ${name}`)
    else if (!hasContent(proposal, name)) errors.push(`proposal.md empty section: ${name}`)
  }
  if (revision >= 2) {
    const claim = section(proposal, '可观察断言')
    if (claim === null) {
      errors.push('proposal.md missing ## 可观察断言 (schema_rev: 2) — who sees what at which entry')
    } else {
      for (const label of OBSERVABLE_FIELDS) {
        const value = field(stripComments(claim), label)
        if (!value) errors.push(`可观察断言.${label} is empty — name the page or command a person reaches, not a test file`)
        else if (isPlaceholderValue(value)) errors.push(`可观察断言.${label} is a placeholder`)
      }
    }
  }

  const decomposition = stripComments((section(proposal, 'Decomposition')) ?? '')
  const fields: Record<string, string | null> = {}
  for (const name of DECOMPOSITION_FIELDS) {
    const val = field(decomposition, name)
    fields[name] = val
    if (!val) errors.push(`Decomposition.${name} is empty`)
    else if (isPlaceholderValue(val)) errors.push(`Decomposition.${name} is a placeholder`)
  }
  if (fields.change_count && !/^(0|1|N|\d+)$/.test(fields.change_count)) {
    errors.push(`Decomposition.change_count must be 0, 1, N, or a number (got ${fields.change_count})`)
  }
  const sources = tokens(fields.source_issue)
  if (fields.change_count && fields.change_count !== '0' && sources.length === 0) {
    errors.push('Decomposition.source_issue is empty for a non-zero change')
  }
  if (sources.length > 1) {
    errors.push('Decomposition.source_issue names more than one card; use carried_issues for co-delivery')
  }

  for (const source of sources) {
    const card = readCard(root, source) as {
      pool: string
      fm?: { fix?: string; status?: string }
      header: { status?: string; fix?: string }
      map?: { count?: string; changes: string[]; carriedBy?: string }
    } | null
    if (!card) {
      errors.push(`source_issue does not resolve: ${source}`)
      continue
    }
    const { header, map } = card
    if (card.pool === 'bugs') {
      if (!header.status || !['修就绪', '已落修', '需要人'].includes(header.status)) {
        errors.push(`source bug ${source} is not ready (status ${header.status ?? 'missing'})`)
      }
      const fix = (card.fm?.fix ?? header.fix ?? '').replaceAll('`', '').trim()
      if (fix && !/^none\b/i.test(fix) && fix !== changeId && resolveChange(root, fix)?.id !== changeId) {
        errors.push(`source bug ${source} names a different fix: ${fix}`)
      }
      continue
    }
    if (!header.status || !['待落地', '需要人'].includes(header.status)) {
      errors.push(`source issue ${source} is not 待落地 (status ${header.status ?? 'missing'})`)
    }
    if (!map) {
      errors.push(`source issue ${source} has no Change map`)
      continue
    }
    if (map.count === 'pending') {
      errors.push(`source issue ${source} has a pending Change map; decide it before opening a change`)
      continue
    }
    if (map.count === '0') {
      errors.push(`source issue ${source} claims no owned change; use carried_by for co-delivery`)
      continue
    }
    const ownsChange = map.changes.some(id => id === changeId || resolveChange(root, id)?.id === changeId)
    if (!ownsChange) errors.push(`source issue ${source} does not name this change in its Change map`)
    if (fields.change_count && map.count && fields.change_count !== map.count) {
      errors.push(`Decomposition.change_count ${fields.change_count} does not match source issue ${source} count ${map.count}`)
    }
    if (/^\d+$/.test(map.count ?? '') && Number(map.count) > 1) {
      const thisChange = field(decomposition, 'this_change')
      if (!thisChange) {
        errors.push('Decomposition.this_change is empty for a multi-change source')
      } else {
        const match = thisChange.match(/^(\d+)\/(\d+|N)$/)
        if (!match?.[1] || !match[2]) errors.push(`Decomposition.this_change must be n/N (got ${thisChange})`)
        else if (match[2] !== 'N' && Number(match[2]) !== Number(map.count)) {
          errors.push(`Decomposition.this_change denominator ${match[2]} does not match source count ${map.count ?? ''}`)
        } else if (Number(match[1]) < 1 || (match[2] !== 'N' && Number(match[1]) > Number(match[2]))) {
          errors.push(`Decomposition.this_change is outside 1..${match[2]}`)
        }
      }
    }
  }

  const carried = tokens(field(decomposition, 'carried_issues'))
  for (const id of carried) {
    const card = readCard(root, id) as {
      pool: string
      fm?: { fix?: string }
      header: { status?: string }
      map?: { count?: string; changes: string[]; carriedBy?: string }
    } | null
    if (!card) {
      errors.push(`carried_issues does not resolve: ${id}`)
      continue
    }
    if (card.pool === 'bugs') {
      if (!card.header.status || !['修就绪', '已落修'].includes(card.header.status)) {
        errors.push(`carried bug ${id} is not 修就绪/已落修 (status ${card.header.status ?? 'missing'})`)
      }
      const fix = (card.fm?.fix ?? '').replaceAll('`', '').trim()
      if (fix && !['none', changeId].includes(fix)) {
        errors.push(`carried bug ${id} already names ${fix}, not ${changeId}`)
      }
      continue
    }
    if (!card.header.status || !['待落地', '需要人'].includes(card.header.status)) {
      errors.push(`carried issue ${id} is not 待落地 (status ${card.header.status ?? 'missing'})`)
    }
    if (!card.map) {
      errors.push(`carried issue ${id} has no Change map`)
      continue
    }
    if (card.map.count !== '0' || card.map.changes.length > 0) {
      errors.push(`carried issue ${id} must use change_count: 0 with changes: none`)
    }
    if ((card.map.carriedBy ?? '').replaceAll('`', '').trim() !== changeId) {
      errors.push(`carried issue ${id} must name carried_by: ${changeId}`)
    }
  }

  const whatChanges = section(proposal, 'What Changes')
  if (whatChanges !== null) {
    const scope = nonScope(proposal)
    if (scope === null) errors.push('What Changes must carry `- 明确不做：<non-scope>`')
    else if (!scope || isPlaceholderValue(scope)) errors.push('What Changes non-scope is empty or a placeholder')
  }

  const impact = stripComments((section(proposal, 'Impact')) ?? '')
  for (const name of ['Owner files', 'Compatibility', 'Acceptance'] as const) {
    const value = field(impact, name)
    if (!value) errors.push(`Impact.${name} is empty`)
    else if (isPlaceholderValue(value)) errors.push(`Impact.${name} is a placeholder`)
  }

  const routing = stripComments((section(proposal, 'Routing')) ?? '')
  const changeClass = field(routing, 'class')
  if (!changeClass) errors.push('Routing.class is empty')
  else if (!/^(contract|protected)$/.test(changeClass)) {
    errors.push(`Routing.class must be contract or protected (got ${changeClass})`)
  }
  for (const name of ROUTING_FIELDS) {
    const value = field(routing, name)
    if (!value) errors.push(`Routing.${name} is empty`)
    else if (isPlaceholderValue(value)) errors.push(`Routing.${name} is a placeholder`)
  }

  const approval = stripComments((section(proposal, 'Approval')) ?? '')
  const noneMatch = approval.match(/^[-*]\s*none[：:]\s*(.*)$/m)
  const approvalNone = noneMatch?.[1] !== undefined ? noneMatch[1].trim() : null

  if (changeClass === 'contract') {
    if (approvalNone === null) {
      errors.push('a contract change must write `- none: not a protected surface`; a named approval belongs to protected')
    } else if (!approvalNone || isPlaceholderValue(approvalNone)) {
      errors.push('Approval.none needs a real reason')
    }
  }

  if (changeClass === 'protected') {
    if (approvalNone !== null) errors.push('a protected change needs a named approval, not `none`')
    const approver = field(approval, 'approver')
    if (!approver) errors.push('Approval.approver is empty')
    else if (!/^human:\s*\S+/i.test(approver)) errors.push('a protected change needs `approver: human: <name>`')
    else if (NON_HUMAN.test(approver.replace(/^human:\s*/i, ''))) {
      errors.push('Approval.approver must be a human, not an operator/agent/system')
    } else if (/^(human:\s*)?(pending|tbd|n\/a)\b/i.test(approver)) {
      errors.push('Approval.approver must name a human, not pending/TBD/n/a')
    }
    const decision = field(approval, 'decision')
    if (!decision) errors.push('Approval.decision is empty')
    else if (decision !== 'approved') errors.push('a protected change needs `decision: approved`')
    const approvalDate = field(approval, 'date')
    if (!approvalDate) errors.push('Approval.date is empty')
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(approvalDate)) errors.push('Approval.date must be YYYY-MM-DD')
    const conditions = field(approval, 'conditions')
    if (!conditions) errors.push('Approval.conditions is empty')
    else if (isPlaceholderValue(conditions)) errors.push('Approval.conditions is a placeholder')
    const legacyDecisionId = field(approval, 'decision_id')
    if (legacyDecisionId) {
      errors.push('Approval.decision_id is retired with docs/reference/decisions.md; use `rejected_impact: R-NNN... | none: <reason>`')
    }
    const rejectedImpact = field(approval, 'rejected_impact')
    const designPreviewFile = path.join(changeDir, 'design.md')
    const designPreview = exists(designPreviewFile) ? fs.readFileSync(designPreviewFile, 'utf8') : ''
    errors.push(...rejectedImpactErrors(root, rejectedImpact, designDeclaredSupersedes(designPreview), { changeId, revision }))
  }

  const focus = stripComments((section(proposal, 'Change Focus')) ?? '')
  for (const name of FOCUS_FIELDS) {
    const value = field(focus, name)
    if (!value) errors.push(`Change Focus.${name} is empty`)
    else if (isPlaceholderValue(value)) errors.push(`Change Focus.${name} is a placeholder`)
  }
  const seam = field(focus, 'seam')
  if (seam && !SEAMS.includes(seam as typeof SEAMS[number])) errors.push(`Change Focus.seam must be one of ${SEAMS.join('|')}`)
  const policies = field(focus, 'triggered[_ ]policies')
  if (policies && !/^none\b/i.test(policies)) {
    for (const rel of tokens(policies)) {
      if (!exists(path.join(root, rel))) errors.push(`triggered policy does not resolve: ${rel}`)
    }
  }

  const tasksFile = path.join(changeDir, 'tasks.md')
  const tasks = exists(tasksFile) ? fs.readFileSync(tasksFile, 'utf8') : null
  if (!tasks) {
    errors.push('missing tasks.md')
  } else {
    if (!/^- \[[ x]\]/m.test(tasks)) errors.push('tasks.md has no task checkbox')
    const delivery = section(tasks, 'Delivery Record')
    if (delivery === null) errors.push('tasks.md missing Delivery Record')
    else {
      for (const label of DELIVERY_FIELDS) {
        const value = field(stripComments(delivery), label)
        if (!value) errors.push(`Delivery Record.${label} is empty`)
        else if (isPlaceholderValue(value)) errors.push(`Delivery Record.${label} is a placeholder`)
      }
      if (revision >= 2) {
        for (const label of PROOF_FIELDS) {
          const value = field(stripComments(delivery), label)
          if (!value) errors.push(`Delivery Record.${label} is empty — where you saw it, or which check goes red`)
          else if (isPlaceholderValue(value)) errors.push(`Delivery Record.${label} is a placeholder`)
        }
      }
      if (revision >= 3) {
        for (const label of LADDER_FIELDS) {
          const value = field(stripComments(delivery), label)
          if (!value) errors.push(`Delivery Record.${label} is empty — name the failure class, the lane reason, and the rung`)
          else if (!(label === '台阶' && /^n\/a\b/i.test(value.trim())) && isPlaceholderValue(value)) {
            errors.push(`Delivery Record.${label} is a placeholder`)
          }
        }
      }
      if (revision >= 4) {
        const value = subtractionDeliveryValue(stripComments(delivery))
        if (!value) {
          errors.push(
            `Delivery Record.${SUBTRACTION_FIELD} is empty — name the rule, doc sentence, gate, or lane this change made `
            + 'redundant and deleted, or say why nothing could be deleted yet',
          )
        } else if (isSubtractionPlaceholder(value)) {
          errors.push(`Delivery Record.${SUBTRACTION_FIELD} is a placeholder`)
        }
      }
      const face = field(stripComments(delivery), '验收面')
      if (face && !ACCEPTANCE_FACES.test(face.trim())) {
        errors.push('Delivery Record.验收面 must be none or L0..L4 (comma-separated)')
      }
      const evidence = field(stripComments(delivery), '证据等级')
      if (evidence) {
        const values = evidence.split(/[,，、]/).map(item => item.trim()).filter(Boolean)
        const unknown = values.filter(item => !EVIDENCE_CLASSES.includes(item as typeof EVIDENCE_CLASSES[number]))
        if (unknown.length > 0) {
          errors.push(`Delivery Record.证据等级 must use: ${EVIDENCE_CLASSES.join(', ')} (got ${unknown.join(', ')})`)
        }
      }
    }
    const deviation = section(tasks, 'Deviation Register')
    if (deviation === null) errors.push('tasks.md missing Deviation Register')
    else if (!hasContent(tasks, 'Deviation Register')) errors.push('tasks.md Deviation Register is empty')
    for (const error of unrunEvidenceErrors(tasks)) errors.push(error)
    for (const error of closeoutLaneEvidenceErrors(tasks, { root, env: options.env })) errors.push(error)
    for (const error of landingEvidenceErrors(tasks)) errors.push(error)
    if (revision >= 2) for (const error of uncollectedEvidenceErrors(tasks)) errors.push(error)
  }
  const changedFiles = options.changedFiles !== undefined
    ? options.changedFiles
    : (resolveChangeModifiedFiles(root, changeDir))
  const manifest = changeFileManifest(tasks, changedFiles)
  for (const error of manifest.errors) errors.push(error)
  // Only the 影响面 attribution narrows to this change's manifest: the
  // shipped-surface guards still see the full git-derived set, so a manifest
  // cannot self-attest away a pack file the change actually touched.
  const impactFiles = manifest.files ?? changedFiles
  if (tasks) {
    for (const error of impactReconciliationErrors(tasks, impactFiles, { root })) errors.push(error)
  }
  for (const error of conformsToErrors(root, metadata, tasks ?? '', { changedFiles: changedFiles ?? [] })) {
    errors.push(error)
  }
  if (skipSpecs) {
    for (const error of skipSpecsRuntimeErrors(proposal, tasks, changedFiles ?? [], { root, metadata })) errors.push(error)
  }

  const designFile = path.join(changeDir, 'design.md')
  const design = exists(designFile) ? fs.readFileSync(designFile, 'utf8') : null
  if (!design) {
    errors.push('missing design.md')
  } else {
    for (const name of DESIGN_SECTIONS) {
      if (section(design, name) === null) errors.push(`design.md missing section: ${name}`)
      else if (!hasContent(design, name)) errors.push(`design.md empty section: ${name}`)
    }
    for (const error of designRejectedErrors(root, design, {
      changeId,
      revision,
      seam,
      changeClass,
      skipSpecs,
      enforcingArchive: false,
      proposalSupersededIds: proposalDeclaredSupersedes(proposal),
    })) {
      errors.push(error)
    }
  }

  const specsDir = path.join(changeDir, 'specs')
  const discoveredSpecs = discoverSpecFiles(specsDir)
  const specFiles = discoveredSpecs.map(entry => entry.file)
  const deltaCapabilities = new Set(discoveredSpecs.map(entry => entry.capability))

  const capabilitiesBody = (section(proposal, 'Capabilities')) ?? ''
  const declaredTokens = [
    ...capabilityTokens(subSection(capabilitiesBody, 'New Capabilities')),
    ...capabilityTokens(subSection(capabilitiesBody, 'Modified Capabilities')),
  ]
  const declared = new Set<string>()
  for (const capability of declaredTokens) {
    if (isPlaceholderValue(capability)) {
      errors.push(`Capabilities contains a placeholder: ${capability}`)
      continue
    }
    declared.add(capability)
  }

  if (skipSpecs) {
    if (specFiles.length > 0) errors.push('skip_specs change has delta specs; remove them or drop skip_specs')
    if (declared.size > 0) errors.push('skip_specs change declares capabilities; a tooling change must declare none')
  } else if (specFiles.length === 0) {
    errors.push('no delta spec under specs/ (set skip_specs: true in .openspec.yaml for a docs/tooling change)')
  } else if (!specFiles.some(file => /^##\s+(ADDED|MODIFIED|REMOVED|RENAMED) Requirements/m.test(fs.readFileSync(file, 'utf8')))) {
    errors.push('delta spec has no ADDED/MODIFIED/REMOVED/RENAMED Requirements heading')
  } else {
    if (deltaCapabilities.size > MAX_DELTA_CAPABILITIES) {
      errors.push(`delta spans ${deltaCapabilities.size} capabilities (${[...deltaCapabilities].sort().join(', ')}); at most ${MAX_DELTA_CAPABILITIES} — split at a landing boundary`)
    }
    for (const capability of declared) {
      if (!deltaCapabilities.has(capability)) errors.push(`declared capability has no delta spec: ${capability}`)
    }
    for (const capability of deltaCapabilities) {
      if (!declared.has(capability)) errors.push(`delta capability is not declared in proposal: ${capability}`)
    }
    const counts = deltaCounts(changeDir) as { added: number; modified: number; removed: number; total: number }
    const requirements = counts.added + counts.modified
    if (requirements > MAX_DELTA_REQUIREMENTS) {
      errors.push(`delta carries ${requirements} added/modified requirements; at most ${MAX_DELTA_REQUIREMENTS} — split or re-scope the issue`)
    }
    if (counts.total > MAX_DELTA_BLOCKS) {
      errors.push(
        `delta carries ${counts.total} requirement blocks (A/M/R ${counts.added}/${counts.modified}/${counts.removed}); `
        + `at most ${MAX_DELTA_BLOCKS} — split or re-scope the issue`,
      )
    }
    for (const error of deltaPollutionErrors(specsDir, { minSchemaVersion: supportedSchemaMin(root) })) errors.push(error)
  }

  return errors
}

interface ChangeMapLike {
  body: string
  count: string | null
  changes: string[]
  carriedBy: string | null
  whyThisMany: string | null
  notSplitBecause: string | null
  landingOrder: string | null
}

function mapErrors(map: ChangeMapLike, { allowPending = false }: { allowPending?: boolean } = {}): string[] {
  const errors: string[] = []
  const fields: Array<[string, string | null]> = [
    ['change_count', map.count],
    ['changes', field(map.body, 'changes')],
    ['why_this_many', map.whyThisMany],
    ['not_split_because', map.notSplitBecause],
    ['landing_order', map.landingOrder],
  ]
  for (const [name, value] of fields) {
    if (!value) errors.push(`Change map.${name} is empty`)
  }
  const count = map.count
  if (count && !/^(pending|0|1|N|\d+)$/.test(count)) {
    errors.push(`Change map.change_count must be pending, 0, 1, N, or a number (got ${count})`)
  }
  if (count === 'pending') {
    if (!allowPending) errors.push('Change map is pending; decide it before this gate')
    if (map.changes.length > 0) errors.push('Change map.change_count: pending must not name changes')
    if (map.carriedBy) errors.push('Change map.change_count: pending must not carry a change')
    if (isGenericPlaceholder(map.whyThisMany)) errors.push('Change map.pending needs a real reason in why_this_many')
  } else if (count === '0') {
    if (map.changes.length > 0) errors.push('Change map.change_count: 0 but names changes')
    if (isGenericPlaceholder(map.whyThisMany)) errors.push('Change map.change_count: 0 needs a direct/decision reason')
  } else if (count === 'N') {
    if (map.changes.length < 2) errors.push('Change map.change_count: N needs at least two changes')
  } else if (/^\d+$/.test(count ?? '')) {
    if (Number(count) !== map.changes.length) {
      errors.push(`Change map.change_count is ${count ?? ''} but names ${map.changes.length} change(s)`)
    }
  }
  if (map.carriedBy && count !== '0') {
    errors.push('Change map.carried_by is only valid with change_count: 0 and changes: none')
  }
  for (const [name, value] of [
    ['why_this_many', map.whyThisMany],
    ['not_split_because', map.notSplitBecause],
    ['landing_order', map.landingOrder],
  ] as const) {
    if (value && count !== 'pending' && isGenericPlaceholder(value)) {
      errors.push(`Change map.${name} is a placeholder for a decided map`)
    }
  }
  return errors
}

export function checkCardShape(root: string, file: string): string[] {
  const errors: string[] = []
  const text = fs.readFileSync(file, 'utf8')
  const parsed = parseFrontmatter(text) as { data: Record<string, string | undefined>; head?: string; errors?: string[] } | null
  if (!parsed) return ['missing frontmatter (run `pnpm backlog:new` or migrate this card)']
  const pool = poolOf(file)
  const archived = file.replaceAll('\\', '/').includes('/_backlog/_archive/')
  const fm = parsed.data
  const card: Card = {
    id: cardIdOf(file),
    file,
    pool,
    text,
    fm,
    fmErrors: parsed.errors ?? [],
    hasFrontmatter: true,
    map: parseChangeMap(text),
    header: {
      status: fm.status ?? null,
      type: fm.type ?? null,
      created: fm.opened ?? null,
      severity: fm.severity ?? null,
      fix: fm.fix ?? null,
      head: parsed.head ?? '',
      legacy: false,
    },
  }
  for (const error of card.fmErrors) errors.push(error)
  const status = fm.status
  const poolStates: readonly string[] = pool === 'issues' ? ISSUE_STATES : BUG_STATES
  if (pool === 'bugs' && fm.source && !(BUG_SOURCES as readonly string[]).includes(fm.source)) {
    errors.push(`source "${fm.source}" is not one of ${BUG_SOURCES.join('|')}`)
  }
  if (!status) errors.push('missing status')
  else if (!poolStates.includes(status)) {
    errors.push(`status "${status}" is not one of ${poolStates.join('|')}`)
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test((fm.opened ?? '').trim())) errors.push('opened must be YYYY-MM-DD')
  if (fm.blocked_by && status !== '需要人') errors.push('blocked_by is only valid at 需要人')
  if (status === '需要人' && !(fm.blocked_by ?? '').trim()) errors.push('需要人 needs blocked_by: human:<name>')
  const hasReview = ['review', 'reviewed', 'reviewer', 'review_note'].some(key => fm[key])
  const reviewedStates = pool ? (REVIEWED as Record<string, readonly string[] | undefined>)[pool] ?? [] : []
  if (hasReview && (!status || !reviewedStates.includes(status))) {
    errors.push('review fields are only valid at a reviewed terminal state')
  }

  if (pool === 'issues') {
    if (!fm.type) errors.push('issue missing type')
    else if (!['Feature', 'Task', '未定'].includes(fm.type)) {
      errors.push(`type "${fm.type}" is not one of Feature|Task|未定`)
    }
    const map = card.map
    if (status === '待落地' || status === '已结') {
      if (!map) errors.push('missing ## Change map')
      else {
        for (const error of mapErrors(map, { allowPending: false })) errors.push(error)
        if (status === '待落地') {
          if (map.count === '0' && !map.carriedBy && !/^(direct|none)\s*:/i.test(map.whyThisMany ?? '')) {
            errors.push('a 0-change 待落地 needs why_this_many starting with direct: or none:')
          }
          if (!hasContent(text, '问题与期望结果')) errors.push('待落地 needs ## 问题与期望结果')
          if (!hasContent(text, '验收标准')) errors.push('待落地 needs ## 验收标准')
          if (!hasContent(text, '方案与取舍')) errors.push('待落地 needs ## 方案与取舍')
          for (const error of openSpecSeedErrors(text)) errors.push(error)
          const opened = (fm.opened ?? '').trim()
          if (opened >= '2026-11-14' && Number(map.count) >= 1 && (acceptanceIds(text)).length === 0) {
            errors.push('待落地 issue opened >= 2026-11-14 with owned changes requires numbered AC1..ACn items in ## 验收标准')
          }
        }
      }
    } else if (map) {
      for (const error of mapErrors(map, { allowPending: true })) errors.push(error)
    }
    if (status === '已结') {
      for (const error of reviewErrors(root, card)) errors.push(error)
      const named = namedChangesOf(card)
      for (const id of named) {
        const change = resolveChange(root, id)
        if (!change) errors.push(`named change not found: ${id}`)
        else if (!change.archived) errors.push(`named change is not archived: ${id}`)
      }
      const lines = landingLines(text) as Array<{ id: string | null; line: string }>
      if (lines.length === 0) errors.push('closed issue missing ## 落地关联 change line')
      for (const id of named) {
        if (!lines.some(line => line.id === id)) errors.push(`closed issue missing landing line: ${id}`)
      }
      if (map?.count === '0' && !map.carriedBy) {
        const none = lines.find(item => /^[-*]\s*change:\s*none\b/i.test(item.line))
        if (!none) errors.push('closed issue with 0 changes needs `- change: none (<reason>)`')
        else if (!/^[-*]\s*change:\s*none\s*[（(].+[)）]\s*$/i.test(none.line)) {
          errors.push('closed issue with 0 changes needs a reason on `- change: none (...)`')
        }
      }
      if (!archived) errors.push('已结 card must be archived under _backlog/_archive/issues/')
    }
    return errors
  }

  if (!fm.severity) errors.push('bug missing severity')
  else if (!['P0', 'P1', 'P2'].includes(fm.severity)) {
    errors.push(`severity "${fm.severity}" is not one of P0|P1|P2`)
  }
  if (!('fix' in fm)) errors.push('bug missing fix (none|direct|<change-id>)')
  const fix = (fm.fix ?? '').replaceAll('`', '').trim()
  if (fix && !/^(none|direct)$/i.test(fix) && !resolveChange(root, fix)) errors.push(`fix change not found: ${fix}`)
  for (const sectionName of ['症状', '根因', '复现', '修好判据', '修复关联'] as const) {
    if (!new RegExp(`^##\\s+${sectionName}`, 'm').test(text)) errors.push(`bug card missing ${sectionName}`)
  }
  if (status && ['修就绪', '已落修', '已修', '不修'].includes(status)) {
    if (!hasContent(text, '根因')) errors.push(`${status} needs ## 根因`)
    if (!hasContent(text, '修好判据')) errors.push(`${status} needs ## 修好判据`)
  }
  const guarded = (fm.opened ?? '').trim() >= '2026-11-13'
  if (guarded) {
    if (!/^##\s+本该红的检查/m.test(text)) errors.push('bug card missing 本该红的检查')
    if (fm.severity && ['P0', 'P1'].includes(fm.severity) && status && ['修就绪', '已落修'].includes(status)) {
      if (!hasContent(text, '本该红的检查')) errors.push(`${status} needs ## 本该红的检查 (which check should have been red)`)
    }
  }
  // Frozen archived cards keep their wave-scoped `family` (R-050); only a live
  // card must name a stable class and answer the recurrence questions.
  if (!archived && pool === 'bugs') {
    for (const error of classGateErrors(root, { id: card.id, text, fm, status: status ?? null })) errors.push(error)
  }
  if (!archived && status && ['已落修', '已修'].includes(status)) {
    if (!fix || fix === 'none') errors.push('已落修 needs a fix change; fix: direct is retired')
    else if (/^direct$/i.test(fix)) errors.push('fix: direct is retired; name a fix change')
    for (const error of redGreenErrors(root, text)) errors.push(error)
  }
  if (status === '已修') {
    if (!/^direct$/i.test(fix)) {
      const change = resolveChange(root, fix)
      if (!change) errors.push(`已修 needs the fix change: ${fix || 'missing'}`)
      else if (!change.archived) errors.push(`已修 needs the fix change archived: ${fix}`)
    }
    if (!hasContent(text, '修复关联')) errors.push('已修 needs ## 修复关联 evidence')
    for (const error of reviewErrors(root, card)) errors.push(error)
    if (!archived) errors.push('已修 card must be archived under _backlog/_archive/bugs/')
  }
  if (status === '不修') {
    if (fm.review === 'agent') errors.push('不修 needs review: user|skipped')
    for (const error of reviewErrors(root, card)) errors.push(error)
    if (!(fm.review_note ?? '').trim()) errors.push('不修 needs review_note with the reason')
    if (!archived) errors.push('不修 card must be archived under _backlog/_archive/bugs/')
  }
  return errors
}

export function resolveCli(root: string): string {
  const local = path.join(root, 'node_modules/.bin/openspec')
  return exists(local) ? local : 'openspec'
}

export function declaredCliVersion(root: string): string | null {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
      devDependencies?: Record<string, string>
      dependencies?: Record<string, string>
    }
    const declared = (pkg.devDependencies?.['@fission-ai/openspec'] ?? pkg.dependencies?.['@fission-ai/openspec'] ?? '').trim()
    return declared || null
  } catch {
    return null
  }
}

export function cliVersionWarning(root: string, version: string): string | null {
  const declared = declaredCliVersion(root)
  if (!declared) return `openspec ${version} (package.json does not declare @fission-ai/openspec)`
  const expected = declared.replace(/^[~^=v>\s]+/, '')
  if (version === expected) return null
  const [major, minor] = expected.split('.')
  if (declared.startsWith('~') && major && minor && version.startsWith(`${major}.${minor}.`)) return null
  if (declared.startsWith('^') && major && version.startsWith(`${major}.`)) return null
  return `openspec ${version} (expected ${expected} from package.json)`
}

function pushTombstoneResurrections(
  sourceLabel: string,
  capability: string,
  main: string,
  removed: Iterable<string>,
  renamedFrom: Iterable<string>,
  errors: string[],
): void {
  for (const name of removed) {
    if (main.includes(`### Requirement: ${name}`)) {
      errors.push(`${sourceLabel}: removed requirement "${name}" still exists in openspec/specs/${capability}/spec.md`)
    }
  }
  for (const name of renamedFrom) {
    const cleanName = name.replace(/^###\s+Requirement:\s*/i, '').trim()
    if (main.includes(`### Requirement: ${cleanName}`)) {
      errors.push(`${sourceLabel}: renamed requirement "${cleanName}" still exists in openspec/specs/${capability}/spec.md`)
    }
  }
}

export function removedRequirementErrors(root: string): string[] {
  const errors: string[] = []
  const mainCache = new Map<string, string | null>()
  const readMainSpec = (capability: string): string | null => {
    if (mainCache.has(capability)) return mainCache.get(capability) ?? null
    const mainFile = path.join(root, 'openspec/specs', capability, 'spec.md')
    const content = exists(mainFile) ? fs.readFileSync(mainFile, 'utf8') : null
    mainCache.set(capability, content)
    return content
  }

  const ledger = readOpenspecLedger(root)
  if (ledger) {
    for (const [capability, tombstones] of Object.entries(ledger.retiredRequirements)) {
      const main = readMainSpec(capability)
      if (!main) continue
      pushTombstoneResurrections(
        'archive ledger',
        capability,
        main,
        tombstones.removed,
        tombstones.renamedFrom,
        errors,
      )
    }
  }

  const archive = path.join(root, 'openspec/changes/archive')
  if (!exists(archive)) return errors
  for (const change of fs.readdirSync(archive)) {
    const dir = path.join(archive, change)
    if (!fs.statSync(dir).isDirectory()) continue
    const extracted = extractRetiredRequirementsFromChange(dir)
    for (const [capability, tombstones] of Object.entries(extracted)) {
      const main = readMainSpec(capability)
      if (!main) continue
      pushTombstoneResurrections(
        `archive ${change}`,
        capability,
        main,
        tombstones.removed,
        tombstones.renamedFrom,
        errors,
      )
    }
  }
  return errors
}

function runOpenspecCli(root: string, cli: string, args: readonly string[], label: string, errors: string[]): void {
  try {
    execFileSync(cli, [...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (error) {
    pushCliFailure(error, label, errors)
  }
}

function pushCliFailure(error: unknown, label: string, errors: string[]): void {
  const errObj = error as { stdout?: unknown; stderr?: unknown }
  const out = `${typeof errObj.stdout === 'string' ? errObj.stdout : ''}${typeof errObj.stderr === 'string' ? errObj.stderr : ''}`
  const detail = out
    .trim()
    .split('\n')
    .filter(Boolean)
    .slice(0, 6)
    .map(line => (line.length > 240 ? `${line.slice(0, 240)}…` : line))
    .join(' | ')
  errors.push(`${label} failed: ${detail || errorMessage(error)}`)
}

/**
 * Run two read-only openspec CLI invocations at once.
 *
 * Every non-trivial `openspec` command pays a ~1.7 s module-load tax that does
 * not depend on what it validates, so `schema validate bizsim` plus
 * `validate --all --strict` cost ~3.5 s back to back and ~1.75 s overlapped —
 * measured 4438 ms sequential vs 1738 ms concurrent, with identical exit codes
 * and identical `17 passed, 0 failed` output. Both commands only read the tree,
 * so overlapping them is safe.
 */
async function runOpenspecCliPair(
  root: string,
  cli: string,
  first: { args: readonly string[]; label: string },
  second: { args: readonly string[]; label: string },
): Promise<string[]> {
  const errors: string[] = []
  const run = async (spec: { args: readonly string[]; label: string }): Promise<void> => {
    const res = await spawnCommandAsync(cli, spec.args, { cwd: root })
    if (res.error) pushCliFailure({ stdout: res.stdout, stderr: res.stderr, message: res.error.message }, spec.label, errors)
    else if (res.status !== 0) pushCliFailure({ stdout: res.stdout, stderr: res.stderr }, spec.label, errors)
  }
  await Promise.all([run(first), run(second)])
  return errors
}

export function checkOpenSpec(
  root: string,
  { skipArchiveIndex = false }: { skipArchiveIndex?: boolean } = {},
): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  const cli = resolveCli(root)

  try {
    const version = execFileSync(cli, ['--version'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
    const versionWarning = cliVersionWarning(root, version)
    if (versionWarning) warnings.push(versionWarning)
  } catch {
    errors.push('openspec CLI not found; run `pnpm install` (the CLI is a pinned devDependency)')
  }

  if (errors.length === 0) {
    runOpenspecCli(root, cli, ['schema', 'validate', 'bizsim'], 'openspec schema validate bizsim', errors)
  }
  if (errors.length === 0) {
    runOpenspecCli(root, cli, ['validate', '--all', '--strict'], 'openspec validate --all --strict', errors)
  }

  return finishOpenSpec(root, errors, warnings, skipArchiveIndex)
}

/**
 * `checkOpenSpec` with the two paid CLI invocations overlapped.
 *
 * The rest of the gate is unchanged and still synchronous; only the pair of
 * read-only `openspec` commands runs concurrently, which is where the gate's
 * wall clock goes. Same errors, same warnings, same order.
 */
export async function checkOpenSpecAsync(
  root: string,
  { skipArchiveIndex = false }: { skipArchiveIndex?: boolean } = {},
): Promise<{ ok: boolean; errors: string[]; warnings: string[] }> {
  const errors: string[] = []
  const warnings: string[] = []
  const cli = resolveCli(root)

  const [versionRes, pairErrors] = await Promise.all([
    spawnCommandAsync(cli, ['--version'], { cwd: root }),
    runOpenspecCliPair(
      root,
      cli,
      { args: ['schema', 'validate', 'bizsim'], label: 'openspec schema validate bizsim' },
      { args: ['validate', '--all', '--strict'], label: 'openspec validate --all --strict' },
    ),
  ])
  if (versionRes.error || versionRes.status !== 0) {
    errors.push('openspec CLI not found; run `pnpm install` (the CLI is a pinned devDependency)')
  } else {
    const versionWarning = cliVersionWarning(root, versionRes.stdout.trim())
    if (versionWarning) warnings.push(versionWarning)
    errors.push(...pairErrors)
  }

  return finishOpenSpec(root, errors, warnings, skipArchiveIndex)
}

function finishOpenSpec(
  root: string,
  errors: string[],
  warnings: string[],
  skipArchiveIndex: boolean,
): { ok: boolean; errors: string[]; warnings: string[] } {
  const changesDir = path.join(root, 'openspec/changes')
  if (exists(changesDir)) {
    for (const name of fs.readdirSync(changesDir)) {
      if (name === 'archive' || name.startsWith('.')) continue
      const dir = path.join(changesDir, name)
      if (!fs.statSync(dir).isDirectory()) continue
      for (const error of checkChangeShape(root, dir)) errors.push(`change ${name}: ${error}`)
    }
  }

  for (const pool of ['_backlog/issues', '_backlog/bugs'] as const) {
    const dir = path.join(root, pool)
    if (!exists(dir)) continue
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.md') || name === 'README.md') continue
      const file = path.join(dir, name)
      for (const error of checkCardShape(root, file)) errors.push(`${pool}/${name}: ${error}`)
    }
  }

  for (const error of checkResearchShape(root).errors) errors.push(error)
  for (const error of backlogArchiveLedgerErrors(root)) errors.push(error)
  for (const error of openspecArchiveLedgerErrors(root)) errors.push(error)

  const backlogCap = backlogArchiveCapacityStats(root)
  if (backlogCap.totalFiles > BACKLOG_CAPACITY_WARN_FILES || backlogCap.bugs > BACKLOG_CAPACITY_WARN_BUGS) {
    warnings.push(
      `_backlog/_archive has ${backlogCap.totalFiles} files (${backlogCap.bugs} bugs); run \`pnpm backlog:gc --pool all --apply\``,
    )
  }
  const openspecArchiveDirs = openspecArchiveDirCount(root)
  if (openspecArchiveDirs > OPENSPEC_CAPACITY_WARN_DIRS) {
    warnings.push(
      `openspec/changes/archive has ${openspecArchiveDirs} directories (limit ${OPENSPEC_CAPACITY_WARN_DIRS}); run \`pnpm openspec:gc --apply\``,
    )
  }

  for (const result of auditArchive(root) as Array<{ name: string; version?: string; errors: string[] }>) {
    for (const error of result.errors) {
      if (result.version === 'v1') warnings.push(`archive ${result.name}: ${error}`)
      else errors.push(`archive ${result.name}: ${error}`)
    }
  }

  for (const error of removedRequirementErrors(root)) errors.push(error)
  for (const error of mainSpecHealthErrors(root)) errors.push(error)
  if (!skipArchiveIndex) {
    for (const error of archiveIndexErrors(root)) errors.push(`archive index: ${error}`)
  }
  for (const error of statusAuditErrors(root)) errors.push(`archive status: ${error}`)
  for (const error of seamProofErrors(root)) errors.push(error)
  for (const error of proofTitleErrors(root)) errors.push(error)

  return { ok: errors.length === 0, errors, warnings }
}
