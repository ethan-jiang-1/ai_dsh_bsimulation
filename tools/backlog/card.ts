import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { exists, formatScalar, resolveChange } from '../../checks/gates/lib.ts'
import { readOpenspecLedger } from '../openspec/archive-ledger.ts'
import { parseFrontmatter } from './frontmatter.ts'

export const CARD_POOLS = [
  '_backlog/issues',
  '_backlog/bugs',
  '_backlog/research',
  '_backlog/_archive/issues',
  '_backlog/_archive/bugs',
  '_backlog/_archive/research',
]

/** One status enum per track. The five gates are shared; the words are not. */
export const STATES = {
  issues: ['推敲中', '待落地', '需要人', '已结'],
  bugs: ['调查中', '修就绪', '已落修', '需要人', '已修', '不修'],
  research: ['调研中', '已定性'],
}

/** Terminal states; an issue/bug terminal is archived, a research terminal may be live. */
export const TERMINAL = {
  issues: ['已结'],
  bugs: ['已修', '不修'],
  research: [],
}

/** States that require a recorded review. */
export const REVIEWED = {
  issues: ['已结'],
  bugs: ['已修', '不修'],
  research: ['已定性'],
}

/** How a bug was found; recorded in the bug frontmatter `source`. */
export const BUG_SOURCES = ['runtime', 'e2e', 'contract', 'audit', 'toolchain', 'gate'] as const

/** The three card pools; one card lives in exactly one. */
export type Pool = 'issues' | 'bugs' | 'research'

/** The header fields a card's gate reads, from frontmatter or the legacy header. */
export interface CardHeader {
  status: string | null
  type: string | null
  created: string | null
  severity: string | null
  fix: string | null
  head: string
  legacy: boolean
}

/** One card's `## Change map`. */
export interface ChangeMap {
  body: string
  count: string | null
  changes: string[]
  carriedBy: string | null
  whyThisMany: string | null
  notSplitBecause: string | null
  landingOrder: string | null
}

/** A card read off disk: the text, its parsed header, and its change map. */
export interface Card {
  id: string
  file: string
  pool: Pool | null
  text: string
  fm: Record<string, string | null | undefined> | null
  fmErrors: string[]
  hasFrontmatter: boolean
  header: CardHeader
  map: ChangeMap | null
}

/** What a change's artifacts declare about its review weight. */
export type ChangeFacts =
  | { id: string; found: false }
  | {
    id: string
    found: true
    archived: boolean
    date: string | null
    skipSpecs: boolean
    class: string
    seam: string | null
    independentReviewRequired: boolean
    hasDelta: boolean
    malformed: boolean
  }

/** The `- 永久回归:` line, split into a test file/title or a `direct:` reason. */
export type PermanentRegression =
  | { direct: true; reason: string; file: null; title: null; raw: string }
  | { direct: false; file: string; title: string; raw: string }

/** The `## 红绿证据` block: three claims and the reverse patch. */
export interface RedGreenEvidence {
  firstRed: string | null
  green: string | null
  mutation: string | null
  patch: string
}

export function section(text: string, name: string): string | null {
  const lines = text.split('\n')
  const start = lines.findIndex(line => new RegExp(`^##\\s+${name}\\s*$`, 'i').test(line.trim()))
  if (start < 0) return null
  const out: string[] = []
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    if (/^##\s+/.test(line)) break
    out.push(line)
  }
  return out.join('\n')
}

export function field(body: string | null | undefined, key: string): string | null {
  if (!body) return null
  const match = body.match(new RegExp(`^[-*][ \\t]*${key}:[ \\t]*(.*)$`, 'm'))
  if (!match) return null
  let value = (match[1] ?? '').trim()
  const rest = body.slice(body.indexOf(match[0]) + match[0].length).split('\n').slice(1)
  for (const line of rest) {
    if (/^\s{2,}\S/.test(line)) value += ` ${line.trim()}`
    else break
  }
  return value.trim()
}

export function tokens(value: unknown): string[] {
  if (!value) return []
  return (formatScalar(value).match(/`[^`]+`/g) ?? formatScalar(value).split(/[,;]/))
    .map(token => token.replaceAll('`', '').trim().replace(/^[-*]\s*/, '').trim())
    .filter(token => token && !/^none(?:\s*:|$)/i.test(token) && token.toLowerCase() !== 'n/a')
}

/** Legacy header reader for archived cards written before frontmatter. */
export function parseHeader(text: string): CardHeader {
  const head = text.split('\n').slice(0, 8).join('\n')
  return {
    head,
    status: head.match(/状态:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    type: head.match(/类型:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    created: head.match(/立卡:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    severity: head.match(/严重级别:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    fix: head.match(/修复:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    legacy: true,
  }
}

/** A field whose legal "nothing" spellings must not read as a carried change. */
function absent(value: string | null | undefined): string | null {
  return value === null || value === undefined || /^(none|n\/a|-|—|--)$/i.test(formatScalar(value).trim())
    ? null
    : value
}

export function parseChangeMap(text: string): ChangeMap | null {
  const body = section(text, 'Change map')
  if (body === null) return null
  return {
    body,
    count: field(body, 'change_count'),
    changes: tokens(field(body, 'changes')),
    carriedBy: absent(field(body, 'carried_by')),
    whyThisMany: field(body, 'why_this_many'),
    notSplitBecause: field(body, 'not_split_because'),
    landingOrder: field(body, 'landing_order'),
  }
}

export function isGenericPlaceholder(value: unknown): boolean {
  if (value === null || value === undefined) return true
  const text = formatScalar(value).replaceAll('`', '').trim()
  if (!text) return true
  if (/^<[^>]*>/.test(text)) return true
  if (/^(pending|tbd|n\/a)\b/i.test(text)) return true
  return /^(待定|未定|待盘点|待决)/.test(text)
}

export const OPENSPEC_SEED_FIELDS = ['capability', '入口', '看到', '反例', '证据面', '明确不做'] as const

/**
 * The ready-issue bridge into an OpenSpec proposal. One reader so the
 * transition guard and checkCardShape cannot disagree about a missing seed.
 */
export function openSpecSeedErrors(text: string): string[] {
  const body = section(text, 'OpenSpec 落点')
  if (body === null) return ['待落地 needs ## OpenSpec 落点 with capability/入口/看到/反例/证据面/明确不做']
  const errors: string[] = []
  for (const key of OPENSPEC_SEED_FIELDS) {
    const value = field(body, key)
    if (!value) errors.push(`OpenSpec 落点.${key} is empty`)
    else if (isGenericPlaceholder(value)) errors.push(`OpenSpec 落点.${key} is a placeholder`)
  }
  return errors
}

/** The card id a file names: the bug/issue stem, or the research directory name. */
export function cardIdOf(file: string): string {
  const normalized = file.replaceAll('\\', '/')
  const base = path.basename(normalized)
  return base === 'README.md' ? path.basename(path.dirname(normalized)) : base.replace(/\.md$/, '')
}

export function poolOf(file: string): Pool | null {
  const normalized = file.replaceAll('\\', '/')
  if (/\/_backlog\/(?:_archive\/)?research\//.test(normalized)) return 'research'
  if (/\/_backlog\/(?:_archive\/)?bugs\//.test(normalized)) return 'bugs'
  if (/\/_backlog\/(?:_archive\/)?issues\//.test(normalized)) return 'issues'
  return null
}

export function cardFile(root: string, id: string): string | null {
  const stem = path.basename(id.replaceAll('`', '').trim()).replace(/\.md$/, '')
  for (const archived of [false, true]) {
    for (const pool of ['issues', 'bugs', 'research']) {
      const dir = archived
        ? path.join(root, '_backlog/_archive', pool)
        : path.join(root, '_backlog', pool)
      const file = pool === 'research' ? path.join(dir, stem, 'README.md') : path.join(dir, `${stem}.md`)
      if (fs.existsSync(file)) return file
    }
  }
  return null
}

export function readCard(root: string, id: string): Card | null {
  const file = cardFile(root, id)
  if (!file) return null
  const text = fs.readFileSync(file, 'utf8')
  const parsed = parseFrontmatter(text)
  const header = parsed
    ? {
      status: parsed.data.status ?? null,
      type: parsed.data.type ?? null,
      created: parsed.data.opened ?? null,
      severity: parsed.data.severity ?? null,
      fix: parsed.data.fix ?? null,
      head: parsed.head,
      legacy: false,
    }
    : parseHeader(text)
  return {
    id: cardIdOf(file),
    file,
    pool: poolOf(file),
    text,
    fm: parsed?.data ?? null,
    fmErrors: parsed?.errors ?? [],
    hasFrontmatter: Boolean(parsed),
    header,
    map: parseChangeMap(text),
  }
}

/** Lines of `- change:` in `## 落地关联`, with the id they name. */
export function landingLines(text: string): Array<{ line: string; id: string | null }> {
  const body = section(text, '落地关联')
  if (!body) return []
  return body
    .split('\n')
    .map(line => line.trim())
    .filter(line => /^[-*]\s*change:/.test(line))
    .map(line => ({
      line,
      id: line.match(/^[-*]\s*change:\s*(?:`([^`]+)`|([^\s(]+))/)?.[1]
        ?? line.match(/^[-*]\s*change:\s*(?:`([^`]+)`|([^\s(]+))/)?.[2]
        ?? null,
    }))
}

/** The change ids a card owns or is carried by. */
export function namedChangesOf(card: Card | null): string[] {
  if (!card) return []
  if (card.pool === 'issues') {
    const ids = [...(card.map?.changes ?? [])]
    if (card.map?.carriedBy) ids.push(card.map.carriedBy.replaceAll('`', '').trim())
    return [...new Set(ids.filter(Boolean))]
  }
  if (card.pool === 'bugs') {
    const fix = (card.fm?.fix ?? card.header.fix ?? '').replaceAll('`', '').trim()
    return fix && !/^(none|direct)$/i.test(fix) ? [fix] : []
  }
  return []
}

const GUARDED_REVIEW_SEAMS = new Set(['gate', 'protocol', 'state'])
const AC_PLACEHOLDER = new RegExp(
  '^(ok|okay|pass|passed|done|verified|good|yes|true|tbd|todo|none|null|nil|skipped|skip|'
  + 'planned|deferred|pending|n/a|na|not collected|未采集|通过|已验|已完成|无|略)$',
  'i',
)
const AC_EVIDENCE_SIGNAL = /\/|\.(?:mjs|cjs|js|ts|json|md|yaml|yml|sh)\b|\bD\d+\b|\bpnpm\s+\S+|\bnode\s+\S+|\b[0-9a-f]{7,40}\b/i

export function normalizeRepoPath(raw: unknown): string {
  let rel = formatScalar(raw).trim().replaceAll('\\', '/').replace(/^\.\//, '').replace(/:\d+(?:-\d+)?$/, '')
  if (rel === 'src' || rel.startsWith('src/')) rel = `packages/bizsim-pack/${rel}`
  return rel
}

export function extractDeclaredPaths(value: unknown): string[] {
  if (!value) return []
  const out = []
  for (const chunk of formatScalar(value).split(/[,;，、\n]/)) {
    const trimmed = chunk.trim()
    if (!trimmed || /^none\b/i.test(trimmed) || trimmed.toLowerCase() === 'n/a') continue
    const strippedParens = trimmed.replace(/[（(][^）)]*[）)]/g, ' ').trim()
    const backticked = [...strippedParens.matchAll(/`([^`]+)`/g)].map(m => (m[1] ?? '').trim())
    const candidates = backticked.length > 0 ? backticked : [strippedParens]
    for (const raw of candidates) {
      const token = raw.replace(/:\d+(?:-\d+)?$/, '').trim()
      if (!token || token.includes('<') || /^none\b/i.test(token)) continue
      if (token.includes('/') || token.includes('*') || /\.[a-z0-9]{1,6}$/i.test(token)) {
        out.push(token)
      }
    }
  }
  return [...new Set(out)]
}

export interface ResolveChangeModifiedFilesOptions {
  /** Include untracked working-tree files (default true unless `BSIM_CHANGE_SCOPE=committed`). */
  includeUntracked?: boolean | undefined
  /** When `'committed'`, inspect committed change history only (skip working-tree `git status`). */
  scope?: 'working' | 'committed' | undefined
}

/** Resolve all files touched across a change's commits (from `.openspec.yaml` creation) plus active working tree. */
export function resolveChangeModifiedFiles(
  root: string | undefined,
  changeDir: string | undefined,
  options: ResolveChangeModifiedFilesOptions = {},
): string[] | null {
  if (!root || !changeDir || !exists(path.join(root, '.git'))) return null
  const relDir = path.relative(root, changeDir).replaceAll('\\', '/')
  if (!relDir || relDir.startsWith('..')) return null
  const metaRel = `${relDir}/.openspec.yaml`
  const archived = relDir.startsWith('openspec/changes/archive/')
  const stem = path.basename(relDir).replace(/^\d{4}-\d{2}-\d{2}-/, '')
  const openMetaRel = archived ? `openspec/changes/${stem}/.openspec.yaml` : metaRel
  const scope = options.scope ?? (process.env.BSIM_CHANGE_SCOPE === 'committed' ? 'committed' : 'working')
  const includeUntracked = options.includeUntracked ?? (scope !== 'committed')
  const files = new Set<string>()
  const addLines = (out: unknown): void => {
    for (const line of formatScalar(out).split('\n')) {
      const trimmed = line.trim()
      if (trimmed) files.add(normalizeRepoPath(trimmed))
    }
  }
  try {
    // The *earliest* add is where the change was introduced. A change that was
    // archived and then reopened re-adds `.openspec.yaml`; taking the latest add
    // would make the baseline HEAD, the diff empty, and every declared impact a
    // phantom. One add is the normal case, so the two agree there.
    const openAdds = execFileSync(
      'git',
      ['-c', 'core.quotePath=false', 'log', '--diff-filter=A', '--reverse', '--format=%H', '--', openMetaRel],
      { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim()
    // `--reverse` orders oldest first; `-n` would slice before reversing.
    const openSha = openAdds ? (openAdds.split('\n')[0] ?? '').trim() : ''
    if (openSha) {
      addLines(execFileSync(
        'git',
        ['-c', 'core.quotePath=false', 'diff-tree', '--root', '--no-commit-id', '--name-only', '-r', openSha],
        { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      ))
      const endRef = archived
        ? (execFileSync(
          'git',
          ['-c', 'core.quotePath=false', 'log', '--diff-filter=A', '--format=%H', '-n', '1', '--', metaRel],
          { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
        ).trim() || 'HEAD')
        : 'HEAD'
      addLines(execFileSync(
        'git',
        ['-c', 'core.quotePath=false', 'diff', '--name-only', openSha, endRef],
        { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      ))
    }
    if (!archived && scope !== 'committed') {
      const untrackedFlag = includeUntracked ? '-uall' : '-uno'
      const status = execFileSync(
        'git',
        ['-c', 'core.quotePath=false', 'status', '--porcelain', untrackedFlag],
        { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      )
      for (const raw of status.split('\n')) {
        if (raw.length < 4) continue
        const body = raw.slice(3).trim()
        if (body.includes(' -> ')) {
          for (const side of body.split(' -> ')) files.add(normalizeRepoPath(side.replace(/^"|"$/g, '')))
        } else if (body) {
          files.add(normalizeRepoPath(body.replace(/^"|"$/g, '')))
        }
      }
    }
    return [...files]
  } catch {
    return null
  }
}

/** Extract numbered `AC1..ACn` identifiers from `## 验收标准` in numeric order. */
export function acceptanceIds(text: string): string[] {
  const body = section(text, '验收标准')
  if (!body) return []
  const seen = new Set<string>()
  for (const match of body.matchAll(/\b(AC\d+)\b/g)) {
    const id = match[1]
    if (id) seen.add(id.toUpperCase())
  }
  return [...seen].sort((a, b) => Number(a.slice(2)) - Number(b.slice(2)))
}

/** Verify every `ACk` on a guarded issue is itemized with a real coordinate at close. */
export function acceptanceReconciliationErrors(
  card: Card | null,
  fields: Record<string, string | null | undefined> = card?.fm ?? {},
): string[] {
  if (!card || card.pool !== 'issues') return []
  const opened = (fields.opened ?? card.fm?.opened ?? card.header.created ?? '').trim()
  const ids = acceptanceIds(card.text)
  const guarded = opened >= '2026-11-14'
  if (!guarded && ids.length === 0) return []
  const errors = []
  if (guarded && ids.length === 0 && namedChangesOf(card).length > 0) {
    errors.push('guarded issue close requires numbered AC1..ACn items in ## 验收标准')
    return errors
  }
  const combined = `${fields.review_note ?? ''}\n${section(card.text, '落地关联') ?? ''}`
  for (const id of ids) {
    const pattern = new RegExp(`\\b${id}\\b(?![\\s-–—]*AC\\d+)\\s*(?:[（(][^）)]*[）)])?\\s*[:：]\\s*([^;\\n]+)`, 'i')
    const match = pattern.exec(combined)
    const rawCoord = match?.[1]?.trim() ?? ''
    const coord = rawCoord.replace(/\bAC\d+\b\s*(?:[（(][^）)]*[）)])?\s*[:：][\s\S]*$/i, '').trim()
    const clean = coord.replace(/^[`'"]+|[`'",.\s]+$/g, '').trim()
    const startsEmpty = /^[,;，、]/.test(rawCoord)
    if (!clean || startsEmpty || clean.length < 4 || AC_PLACEHOLDER.test(clean) || !AC_EVIDENCE_SIGNAL.test(clean)) {
      errors.push(`missing itemized evidence coordinate for ${id} in review_note or ## 落地关联 (write "${id}: <path/test/command>")`)
    }
  }
  return errors
}

/** Extracted per-directory OpenSpec change metadata shared by `changeFacts` and GC. */
export interface ChangeDirFacts {
  skipSpecs: boolean
  class: string
  seam: string | null
  independentReviewRequired: boolean
  hasDelta: boolean
  malformed: boolean
}

const isGuardedChangePath = (rel: string): boolean => rel === 'CHARTER.md'
  || rel === 'checks/gates'
  || rel.startsWith('checks/gates/')
  || rel.startsWith('checks/gates*')

/** Read metadata from an on-disk change directory to determine class, delta, and guarded review weight. */
export function extractChangeDirFacts(root: string, changeDir: string): ChangeDirFacts {
  let meta = ''
  let proposal = ''
  let tasks = ''
  try {
    meta = fs.readFileSync(path.join(changeDir, '.openspec.yaml'), 'utf8')
  } catch {
    meta = ''
  }
  try {
    proposal = fs.readFileSync(path.join(changeDir, 'proposal.md'), 'utf8')
  } catch {
    proposal = ''
  }
  try {
    tasks = fs.readFileSync(path.join(changeDir, 'tasks.md'), 'utf8')
  } catch {
    tasks = ''
  }
  const skipSpecs = /^skip_specs:\s*true/m.test(meta)
  const routing = section(proposal, 'Routing') ?? ''
  const klass = (field(routing, 'class') ?? '').trim() || 'contract'
  const focus = section(proposal, 'Change Focus') ?? ''
  const seam = (field(focus, 'seam') ?? '').trim() || null
  const impact = section(proposal, 'Impact') ?? ''
  const delivery = section(tasks, 'Delivery Record') ?? ''
  const declared = [
    ...extractDeclaredPaths(field(impact, 'Owner files')),
    ...extractDeclaredPaths(field(focus, 'primary owner')),
    ...extractDeclaredPaths(field(routing, 'single home')),
    ...extractDeclaredPaths(field(delivery, '影响面')),
  ].map(normalizeRepoPath)
  const gitTouched = resolveChangeModifiedFiles(root, changeDir) ?? []
  const touched = [...new Set([...declared, ...gitTouched])]
  const independentReviewRequired = (seam !== null && GUARDED_REVIEW_SEAMS.has(seam))
    || touched.some(isGuardedChangePath)
  const specs = path.join(changeDir, 'specs')
  let hasDelta = false
  try {
    hasDelta = fs.existsSync(specs)
      && fs.readdirSync(specs, { recursive: true }).some(file => String(file).endsWith('spec.md'))
  } catch {
    hasDelta = false
  }
  return {
    skipSpecs,
    class: klass,
    seam,
    independentReviewRequired,
    hasDelta,
    malformed: !proposal,
  }
}

/** Read the class/metadata the review level depends on, active, hot-archived, or sealed in ledger. */
export function changeFacts(root: string, id: string): ChangeFacts {
  const change = resolveChange(root, id)
  if (!change) return { id, found: false }
  if (change.pruned) {
    const rec = readOpenspecLedger(root)?.prunedChanges[change.name]
    if (!rec) return { id, found: false }
    return {
      id,
      found: true,
      archived: true,
      date: change.date,
      skipSpecs: rec.skipSpecs,
      class: rec.class,
      seam: null,
      independentReviewRequired: rec.guarded,
      hasDelta: rec.hasDelta,
      malformed: false,
    }
  }
  const facts = extractChangeDirFacts(root, change.path)
  return {
    id,
    found: true,
    archived: change.archived,
    date: change.date,
    ...facts,
  }
}

/**
 * The review level comes from the landed carrier, not from taste:
 * protected → user; contract with a delta → agent|user; skip_specs / 0-change
 * (and research, whose outputs carry their own reviews) → skipped is allowed
 * with a reason. Mechanical checks never enter this function.
 */
export function reviewErrors(root: string, card: Card, fields: Record<string, string | null | undefined> = card.fm ?? {}): string[] {
  const errors = []
  const review = (fields.review ?? '').trim()
  if (!review) return ['missing review (agent|user|skipped)']
  if (!['agent', 'user', 'skipped'].includes(review)) {
    errors.push(`review "${review}" is not one of agent|user|skipped`)
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test((fields.reviewed ?? '').trim())) {
    errors.push('reviewed must be YYYY-MM-DD')
  }
  const reviewer = (fields.reviewer ?? '').trim()
  const note = (fields.review_note ?? '').trim()
  if (review === 'skipped') {
    if (!note) errors.push('review: skipped needs review_note')
  } else if (review === 'user') {
    if (!/^human:\s*\S+/i.test(reviewer)) errors.push('review: user needs reviewer: human:<name>')
  } else if (review === 'agent') {
    if (!/^(agent|subagent)\b/i.test(reviewer)) errors.push('review: agent needs reviewer: agent|subagent')
  }

  const ids = namedChangesOf(card)
  const facts = ids.map(id => changeFacts(root, id))
  const missing = facts.filter(fact => !fact.found).map(fact => fact.id)
  if (missing.length > 0) errors.push(`named change not found: ${missing.join(', ')}`)
  const protectedChange = facts.some(fact => fact.found && fact.class === 'protected')
  const contractChange = facts.some(
    fact => fact.found && (fact.malformed || (fact.class === 'contract' && !fact.skipSpecs && fact.hasDelta)),
  )
  if (protectedChange && review !== 'user') errors.push('a protected change requires review: user')
  else if (contractChange && !['agent', 'user'].includes(review)) {
    errors.push('a contract change requires review: agent|user')
  }
  const opened = (fields.opened ?? card.fm?.opened ?? card.header.created ?? '').trim()
  if (opened >= '2026-11-14' && facts.some(fact => fact.found && fact.independentReviewRequired)) {
    const validIndependent = review === 'user' || (review === 'agent' && /^subagent:\S+/i.test(reviewer))
    if (!validIndependent) {
      errors.push('guarded gate/protocol/state or CHARTER/checks/gates close requires reviewer: subagent:<id> (or review: user), not self-review or skipped')
    }
  }
  if (card.pool === 'issues') {
    for (const error of acceptanceReconciliationErrors(card, fields)) errors.push(error)
  }
  return errors
}

/**
 * The permanent-regression line under `## 修好判据`, parsed. The bug gate and
 * the move guard share this one reader so a title cannot be "present" in one
 * place and missing in the other.
 * @returns the split line: a `direct:` reason, a file/title pair, or null
 */
export function permanentRegression(text: string): PermanentRegression | null {
  const proof = section(text, '修好判据') ?? ''
  const line = proof.match(/^[-*]\s*永久回归:\s*(.+)$/m)?.[1]?.trim()
  if (!line) return null
  if (/^direct\s*:/i.test(line)) {
    return { direct: true, reason: line.replace(/^direct\s*:\s*/i, ''), file: null, title: null, raw: line }
  }
  const [file = '', title = ''] = line.split('::').map(value => value.trim().replaceAll('`', ''))
  return { direct: false, file, title, raw: line }
}

const REGRESSION_FILE_PATTERN = new RegExp(
  '(?:tests|checks)/[A-Za-z0-9_./-]+\\.(?:spec|e2e|entry|test|vitest)\\.(?:mjs|ts|tsx)'
  + '|(?:tests|checks)/[A-Za-z0-9_./-]+\\.mjs',
  'g',
)

/** Collect every test/gate file path cited in `## 修好判据` or `## 红绿证据` (`- 永久回归:` / `- 回归测试:`). */
export function permanentRegressionFiles(text: string): string[] {
  const files: string[] = []
  const seen = new Set<string>()
  const add = (candidate: unknown): void => {
    const clean = formatScalar(candidate).trim().replaceAll('`', '').replace(/^\.\//, '')
    if (!clean || /^direct\s*:/i.test(clean) || seen.has(clean)) return
    seen.add(clean)
    files.push(clean)
  }
  const primary = permanentRegression(text)
  if (primary && !primary.direct && primary.file) {
    for (const part of primary.file.split(/[,;]/)) {
      if (/\.(?:mjs|ts|js)$/i.test(part.trim())) add(part)
    }
    if (files.length === 0) add(primary.file)
  }
  for (const secName of ['修好判据', '红绿证据', '修复关联']) {
    const body = section(text, secName) ?? ''
    for (const line of body.split('\n')) {
      if (!/(?:永久回归|回归测试)\s*:/.test(line)) continue
      for (const match of line.matchAll(REGRESSION_FILE_PATTERN)) {
        add(match[0])
      }
    }
  }
  return files
}

/** The red→green evidence block: the three fields and the first reverse diff. */
export function redGreenEvidence(text: string): RedGreenEvidence | null {
  const body = section(text, '红绿证据')
  if (body === null) return null
  // The closing fence is a line of its own: a patch may quote a code fence
  // (` ```sh ` in context, `-```sh` as a change) and must not be truncated there.
  // The opener may be longer than three backticks (the Markdown escape) and the
  // close must use the same run length; trailing spaces after either are fine.
  const fence = body.match(/(^|\n)(`{3,})diff[ \t]*\r?\n([\s\S]*?)\r?\n\2[ \t]*(?:\r?\n|$)/)
  // Strip newline padding only. A unified diff's blank context line is a single
  // space; `trim()` eats it when it is the last line of the hunk, and the next
  // `git apply` rejects the truncated patch as corrupt (BUG-924/925 round 3,
  // fixed 1cda8f0b via `git diff -U1`; the reader must not need that workaround).
  const patch = (fence?.[3] ?? '').replace(/^\n+/, '').replace(/\n+$/, '')
  return {
    firstRed: field(body, '先红'),
    green: field(body, '后绿'),
    mutation: field(body, '变异'),
    patch,
  }
}

const SYSTEM_PATH = /^(packages|checks|tests|docs|openspec)\//
const SYSTEM_FILES = new Set(['AGENTS.md', 'CHARTER.md', 'README.md'])

/** `## 修复关联` must name an existing system path, not only cards or prose. */
export function repairEvidenceErrors(root: string, text: string): string[] {
  const body = section(text, '修复关联')
  if (body === null || !body.trim()) return ['修复关联 needs the landed system path']
  const tokens = [...body.matchAll(/`([^`]+)`/g)]
    .map(match => (match[1] ?? '').trim().replace(/:\d+(?:-\d+)?$/, ''))
    .filter(Boolean)
  const named = tokens.some((token) => {
    const rel = token.replace(/^\.\//, '')
    if (!SYSTEM_PATH.test(rel) && !SYSTEM_FILES.has(rel)) return false
    return fs.existsSync(path.join(root, rel))
  })
  return named ? [] : ['修复关联 must name an existing system path (code, test, docs, or gate) in backticks']
}

/**
 * The bug-fix contract: a reproducible red→green, not a status claim. The
 * reverse patch is what `pnpm backlog:prove-red` applies; the permanent
 * regression names the test that must fail under it.
 */
export function redGreenErrors(root: string, text: string): string[] {
  const errors = []
  const evidence = redGreenEvidence(text)
  if (evidence === null) return ['已落修 needs ## 红绿证据 (先红 / 后绿 / 变异 / diff)']
  for (const [label, value] of [['先红', evidence.firstRed], ['后绿', evidence.green], ['变异', evidence.mutation]]) {
    if (!value) errors.push(`## 红绿证据 needs ${label}`)
    else if (isGenericPlaceholder(value) || /^(not collected|not run|planned|未采集|未跑)/i.test(value)) {
      errors.push(`## 红绿证据 ${label} is a placeholder`)
    }
  }
  if (evidence.mutation && !/backlog:prove-red/i.test(evidence.mutation)) {
    errors.push('## 红绿证据 变异 must name `pnpm backlog:prove-red <card>`')
  }
  if (!evidence.patch) errors.push('## 红绿证据 needs a fenced ```diff reverse patch')
  else if (!/^---\s/m.test(evidence.patch) || !/^\+\+\+\s/m.test(evidence.patch)) {
    errors.push('## 红绿证据 diff needs ---/+++ headers (git diff -R)')
  }

  const regression = permanentRegression(text)
  if (!regression) errors.push('修好判据 needs `- 永久回归: <file> :: <title>`')
  else if (regression.direct) errors.push('永久回归 must name a test, not `direct:`')
  else {
    const target = path.join(root, regression.file)
    if (!fs.existsSync(target)) errors.push(`永久回归 file does not exist: ${regression.file}`)
    else if (!fs.readFileSync(target, 'utf8').includes(regression.title)) {
      errors.push(`永久回归 title not found in ${regression.file}: ${regression.title}`)
    }
  }
  errors.push(...repairEvidenceErrors(root, text))
  return errors
}
