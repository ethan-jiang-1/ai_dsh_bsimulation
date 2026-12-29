/**
 * The defect-class ledger: one stable key per recurring mechanism.
 *
 * `family` used to mean "which fix wave this card belonged to" — 42 of the 44
 * distinct values carried a `round<N>-` prefix, so no named family ever spanned
 * two dates and "this same mechanism was already patched" was invisible by
 * construction. A class key is wave-free and mechanism-named; the registry in
 * `probes/analyze/defect-families.json` owns the historical mapping (R-050
 * forbids rewriting frozen archived cards, and names that file as the place to
 * record historical defect families).
 *
 * Two readers share this module so the answer cannot drift: the `openspec` gate
 * (`checks/gates/openspec.ts`) and `backlog:move` (`tools/backlog/move.ts`) both
 * call `classGateErrors`, and `probes/analyze/escape-rate.ts` resolves families
 * through `resolveClass` instead of its own copy.
 */
import fs from 'node:fs'
import path from 'node:path'
import { permanentRegression, section } from './card.ts'
import { globFiles } from '../../checks/gates/lib.ts'
import { parseFrontmatter } from './frontmatter.ts'

export const CLASS_LEDGER_REL = 'probes/analyze/defect-families.json'

/** One class's registry row; every field is optional at the input boundary. */
export interface ClassDef {
  label?: string
  owner?: string
  asset?: string
  status?: string
  /** Sealed historical round dates (`YYYY-MM-DD`) preserved across `backlog:gc`. */
  roundDates?: string[]
}

/** `families` (slug -> row) plus `bugs` (BUG id -> slug) from the registry. */
export interface ClassLedger {
  families: Record<string, ClassDef>
  bugs: Record<string, string>
  /** Registry-level problems (an unusable bugs mapping). The gate reports them; the probe reads on. */
  errors?: string[]
}

/** `BUG-0910-ansi-c-nul` -> `BUG-0910` (digits as written); a stem without one reads as null. */
export function bugIdOf(cardId: string): string | null {
  const match = cardId.match(/^(BUG-(\d+))/)
  return match ? (match[1] ?? null) : null
}

/**
 * The padding-insensitive key a ledger lookup uses: `BUG-074` and `BUG-74`
 * both read as `BUG-74`, so a zero-padded card stem and a registry key written
 * without padding still meet.
 */
export function canonicalBugId(value: string | null | undefined): string | null {
  const match = (value ?? '').match(/^BUG-(\d+)/)
  if (!match) return null
  const digits = Number(match[1])
  return Number.isFinite(digits) ? `BUG-${digits}` : null
}

/** Read the class registry; a missing or malformed file reads as an empty ledger. */
export function loadClassLedger(root: string): ClassLedger {
  const file = path.join(root, CLASS_LEDGER_REL)
  if (!fs.existsSync(file)) return { families: {}, bugs: {} }
  let parsed: unknown
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return { families: {}, bugs: {} }
  }
  const record = (parsed ?? {}) as { families?: unknown; bugs?: unknown }
  const rawFamilies = typeof record.families === 'object' && record.families !== null && !Array.isArray(record.families)
    ? record.families as Record<string, unknown>
    : {}
  const families: Record<string, ClassDef> = {}
  const bugs: Record<string, string> = {}
  const errors: string[] = []
  for (const [slug, rawDef] of Object.entries(rawFamilies)) {
    if (typeof rawDef !== 'object' || rawDef === null || Array.isArray(rawDef)) {
      errors.push(`${CLASS_LEDGER_REL}: families["${slug}"] must be an object`)
      continue
    }
    const def = rawDef as Record<string, unknown>
    const badField = (['label', 'owner', 'asset', 'status'] as const)
      .find(key => def[key] !== undefined && typeof def[key] !== 'string')
    if (badField) {
      errors.push(`${CLASS_LEDGER_REL}: families["${slug}"].${badField} must be a string`)
      continue
    }
    const rawDates = def.roundDates
    if (rawDates !== undefined) {
      if (!Array.isArray(rawDates) || rawDates.some(item => typeof item !== 'string' || !ISO_DATE_RE.test(item))) {
        errors.push(
          `${CLASS_LEDGER_REL}: families["${slug}"].roundDates must be an array of YYYY-MM-DD dates`,
        )
        continue
      }
    }
    families[slug] = def
  }
  if (typeof record.bugs === 'object' && record.bugs !== null) {
    for (const [key, value] of Object.entries(record.bugs as Record<string, unknown>)) {
      const id = canonicalBugId(key)
      if (!id || typeof value !== 'string' || !value.trim()) continue
      const slug = value.trim()
      // A mapping that is not a usable class key must not fall through to
      // frontmatter: that would silently resurrect the wave-scoped value the
      // registry exists to replace. Reported as data, not a throw: the probe is
      // a `show` surface and the gate must turn it into a red line, not a crash.
      if (classSlugProblem(slug) !== null) {
        errors.push(
          `${CLASS_LEDGER_REL}: bugs["${key}"] = "${slug}" is not a usable class key `
          + '(wave-scoped, dated, ticked, or not kebab-case); fix the mapping',
        )
        continue
      }
      bugs[id] = slug
    }
  }
  return errors.length > 0 ? { families, bugs, errors } : { families, bugs }
}

export const CLASS_SLUG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
/** A wave token anywhere in the slug: `round3-…`, `…-wave2`, `…-r7`. */
export const WAVE_TOKEN = /(?:^|-)(?:round|wave|sprint|batch|phase|r)\d+(?=-|$)/i
const DATE_TOKEN = /\d{4}-\d{2}-\d{2}/
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TICKET_TOKEN = /bug-\d+/i

/**
 * Why a `family` value is not a usable class key, or null when it is one.
 * `none` is a legal value only where the caller allows an unclassified card.
 */
export function classSlugProblem(value: string | null | undefined, { allowNone = false } = {}): string | null {
  const raw = (value ?? '').replaceAll('`', '').trim()
  if (!raw) return 'missing (write a mechanism-named kebab-case slug, or `none` while 调查中)'
  if (raw.toLowerCase() === 'none') return allowNone ? null : 'is `none`; a ready card must name its defect class'
  if (!CLASS_SLUG.test(raw)) {
    return `"${raw}" is not a lowercase kebab-case slug (letters/digits, single hyphens, leading letter)`
  }
  if (WAVE_TOKEN.test(raw)) {
    return `"${raw}" is wave-scoped; a class key names the mechanism, never the wave (e.g. shell-guard-parsegap, not round6-shell-guard-parsegap)`
  }
  if (DATE_TOKEN.test(raw) || TICKET_TOKEN.test(raw)) {
    return `"${raw}" carries a date or ticket id; a class key names the mechanism`
  }
  return null
}

/**
 * The class a card belongs to. The registry wins over frontmatter so a frozen
 * archived card with a wave-scoped `family` still resolves to its class; a live
 * card must carry a stable slug itself (the gate enforces that).
 */
export function resolveClass(cardId: string, fmFamily: string | null | undefined, ledger: ClassLedger): string {
  const bugId = canonicalBugId(bugIdOf(cardId) ?? cardId)
  const mapped = bugId ? ledger.bugs[bugId] : undefined
  if (typeof mapped === 'string' && mapped.trim() && classSlugProblem(mapped) === null) return mapped.trim()
  const raw = (fmFamily ?? '').replaceAll('`', '').trim()
  if (raw && raw.toLowerCase() !== 'none' && classSlugProblem(raw) === null) return raw
  return 'unmapped'
}

/**
 * Split a class row's asset list (`a + b + c`) into its tokens. A class is
 * often defended by several files; the row has always written them ` + `-joined.
 */
export function classAssetTokens(raw: string | null | undefined): string[] {
  return (raw ?? '')
    .split(/\s\+\s+|\s*[,;]\s*|\n+/)
    .map(token => token.replaceAll('`', '').trim())
    .filter(Boolean)
}

/**
 * Every token in a class row's asset list must resolve to a repo-relative
 * regular file (a token may be a glob when it matches at least one file), or the
 * row is a name without a defense.
 */
export function classAssetProblems(root: string, raw: string | null | undefined): string[] {
  const tokens = classAssetTokens(raw)
  if (tokens.length === 0) return ['is empty']
  const problems: string[] = []
  for (const token of tokens) {
    if (token.includes('*')) {
      if (path.isAbsolute(token) || token.split(/[\\/]/).includes('..')) {
        problems.push(`"${token}" escapes the repo`)
        continue
      }
      const matches = globFiles(path.join(root, token))
      if (matches.length === 0) {
        problems.push(`"${token}" matches no file`)
        continue
      }
      // A glob can reach outside the repo through a character class such as
      // `[.][.]` (Node's globSync expands it to `..`); check every match, not
      // just the literal spelling of the token.
      for (const match of matches) {
        const relMatch = path.relative(root, match)
        const matchProblem = relMatch === '' || relMatch.startsWith('..') || path.isAbsolute(relMatch)
          ? `"${token}" matches a file outside the repo`
          : assetFileProblem(root, relMatch)
        if (matchProblem) {
          problems.push(matchProblem)
          break
        }
      }
      continue
    }
    const problem = assetFileProblem(root, token)
    if (problem) problems.push(problem)
  }
  return problems
}

/** A repo-relative path that resolves to a regular file inside the repo. */
export function assetFileProblem(root: string, raw: string | null | undefined): string | null {
  const value = (raw ?? '').replaceAll('`', '').trim()
  if (!value) return 'is empty'
  if (path.isAbsolute(value)) return `"${value}" is absolute; name a repo-relative file`
  if (value.split(/[\\/]/).includes('..')) return `"${value}" escapes the repo`
  const full = path.resolve(root, value)
  const rel = path.relative(root, full)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return `"${value}" resolves outside the repo`
  let stat: fs.Stats
  try {
    stat = fs.statSync(full)
  } catch {
    return `"${value}" does not exist`
  }
  if (!stat.isFile()) return `"${value}" is not a regular file`
  // The string path can stay inside the repo while a symlink target leaves it;
  // containment is a property of the resolved target, not of the spelling.
  try {
    const realRoot = fs.realpathSync(root)
    const realRel = path.relative(realRoot, fs.realpathSync(full))
    if (!realRel || realRel.startsWith('..') || path.isAbsolute(realRel)) {
      return `"${value}" resolves outside the repo`
    }
  } catch {
    return `"${value}" does not exist`
  }
  return null
}

function canonicalAssetRel(root: string, raw: string | null | undefined): string | null {
  const value = (raw ?? '').replaceAll('`', '').trim()
  if (!value) return null
  try {
    const realRoot = fs.realpathSync(root)
    const realRel = path.relative(realRoot, fs.realpathSync(path.resolve(root, value)))
    if (!realRel || realRel.startsWith('..') || path.isAbsolute(realRel)) return null
    return realRel.replaceAll('\\', '/')
  } catch {
    return null
  }
}

/** One bug card reduced to what class attribution needs. */
export interface ClassCard {
  id: string
  bugId: string | null
  file: string
  archived: boolean
  opened: string
  status: string
  rawFamily: string
  slug: string
  regressionFile: string | null
}

function normalizeDate(raw: unknown): string {
  const text = typeof raw === 'string' ? raw : ''
  const match = text.match(/\b(\d{4}-\d{2}-\d{2})\b/)
  return match?.[1] ?? ''
}

function readOneCard(file: string, archived: boolean, ledger: ClassLedger): ClassCard | null {
  const text = fs.readFileSync(file, 'utf8')
  const parsed = parseFrontmatter(text) as { data?: Record<string, string | undefined> } | null
  if (!parsed?.data) return null
  const id = path.basename(file, '.md')
  const regression = permanentRegression(text)
  return {
    id,
    bugId: bugIdOf(id),
    file,
    archived,
    opened: normalizeDate(parsed.data.opened),
    status: (parsed.data.status ?? '').trim(),
    rawFamily: (parsed.data.family ?? '').replaceAll('`', '').trim(),
    slug: resolveClass(id, parsed.data.family, ledger),
    regressionFile: regression && !regression.direct ? regression.file : null,
  }
}

/** Every live and archived bug card, ordered by `opened` then id. */
export function readClassCards(root: string, ledger: ClassLedger = loadClassLedger(root)): ClassCard[] {
  const cards: ClassCard[] = []
  for (const [rel, archived] of [['_backlog/bugs', false], ['_backlog/_archive/bugs', true]] as const) {
    const dir = path.join(root, rel)
    if (!fs.existsSync(dir)) continue
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.md') || name === 'README.md') continue
      const card = readOneCard(path.join(dir, name), archived, ledger)
      if (card) cards.push(card)
    }
  }
  return cards.sort((a, b) => a.opened.localeCompare(b.opened) || a.id.localeCompare(b.id))
}

/** One class: its cards, the dates it recurred on, and the assets defending it. */
export interface ClassSummary {
  slug: string
  registered: boolean
  cards: ClassCard[]
  count: number
  /** Distinct round dates sealed in the class ledger (survive `backlog:gc`). */
  sealedDates: string[]
  dates: string[]
  rounds: number
  regressionFiles: string[]
}

function sealedDatesOf(def: ClassDef | undefined): string[] {
  if (!def || !Array.isArray(def.roundDates)) return []
  return [...new Set(def.roundDates.filter((d): d is string => typeof d === 'string' && ISO_DATE_RE.test(d)))].sort()
}

/** Group cards by class, preserving historical `roundDates` sealed before `backlog:gc`. */
export function summarizeClasses(root: string, ledger: ClassLedger = loadClassLedger(root)): Map<string, ClassSummary> {
  const map = new Map<string, ClassSummary>()
  for (const [slug, def] of Object.entries(ledger.families)) {
    const sealed = sealedDatesOf(def)
    if (sealed.length === 0) continue
    map.set(slug, {
      slug,
      registered: slug !== 'unmapped',
      cards: [],
      count: 0,
      sealedDates: [...sealed],
      dates: [...sealed],
      rounds: sealed.length,
      regressionFiles: [],
    })
  }
  for (const card of readClassCards(root, ledger)) {
    let summary = map.get(card.slug)
    if (!summary) {
      const registeredDef = Object.hasOwn(ledger.families, card.slug) ? ledger.families[card.slug] : undefined
      const sealed = card.slug !== 'unmapped' ? sealedDatesOf(registeredDef) : []
      summary = {
        slug: card.slug,
        registered: card.slug !== 'unmapped' && registeredDef !== undefined,
        cards: [],
        count: 0,
        sealedDates: [...sealed],
        dates: [...sealed],
        rounds: sealed.length,
        regressionFiles: [],
      }
      map.set(card.slug, summary)
    }
    summary.cards.push(card)
    summary.count += 1
    if (card.opened && !summary.dates.includes(card.opened)) summary.dates.push(card.opened)
    if (card.regressionFile && !summary.regressionFiles.includes(card.regressionFile)) {
      summary.regressionFiles.push(card.regressionFile)
    }
  }
  for (const summary of map.values()) {
    summary.dates.sort()
    summary.rounds = summary.dates.length
  }
  return map
}

/**
 * Persist pruned bug cards' round dates into `probes/analyze/defect-families.json`
 * so `backlog:gc` never resets a recurring class back to round 1.
 */
export function recordSealedRoundDates(
  root: string,
  additions: ReadonlyMap<string, ReadonlySet<string>>,
): boolean {
  if (additions.size === 0) return false
  const file = path.join(root, CLASS_LEDGER_REL)
  if (!fs.existsSync(file)) return false
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as {
    families?: Record<string, ClassDef>
    [key: string]: unknown
  } | null
  if (!raw || typeof raw !== 'object' || !raw.families || typeof raw.families !== 'object') return false
  let changed = false
  for (const [slug, dates] of additions.entries()) {
    const def = Object.hasOwn(raw.families, slug) ? raw.families[slug] : undefined
    if (!def) continue
    const existing = sealedDatesOf(def)
    const merged = new Set(existing)
    for (const date of dates) {
      if (ISO_DATE_RE.test(date)) merged.add(date)
    }
    const next = [...merged].sort()
    if (next.length !== existing.length || next.some((d, i) => d !== existing[i])) {
      def.roundDates = next
      changed = true
    }
  }
  if (!changed) return false
  fs.writeFileSync(file, `${JSON.stringify(raw, null, 2)}\n`, 'utf8')
  return true
}

/**
 * Which round of its class a card is: the number of distinct dates in the class
 * up to and including the card's own date (unioning sealed ledger `roundDates`
 * that survived `backlog:gc`). A wave that opens ten cards in one day is one
 * round, not ten recurrences.
 *
 * A **live** card always counts every sealed and archived date of its class,
 * whatever its own `opened` says: `opened` is author-written, so counting only
 * the dates up to it would let a third round be reset to a first one by editing
 * one frontmatter line. A live card counts every date of its class whatever
 * its own `opened` says: restricting live siblings to dates <= own let a
 * round-3 card backdate itself to round 2 (or round 1 when all prior rounds
 * were still live).
 */
export function roundOrdinal(summary: ClassSummary | undefined, card: ClassCard): number {
  if (!summary) return 1
  if (card.archived) {
    return Math.max(1, summary.dates.filter(date => date <= card.opened).length)
  }
  // one union of dates: sealed GC dates + archived card dates + every live date
  const dates = new Set<string>(summary.sealedDates)
  if (card.opened) dates.add(card.opened)
  for (const item of summary.cards) {
    if (!item.opened) continue
    dates.add(item.opened)
  }
  return Math.max(1, dates.size)
}

/** The `- …:` lines a card declares under `## 修复编组`. */
export interface ClassClaim {
  grouping: string | null
  declaredClass: string | null
  round: number | null
  escalation: string | null
  escalationAsset: string | null
  localReason: string | null
  premise: string | null
}

/** The closed set of escalations; `none` is the only local-patch answer. */
export const ESCALATIONS = [
  'none',
  'input-space-matrix',
  'fault-matrix',
  'pbt',
  'differential-oracle',
  'mutant',
  'single-owner',
] as const

const TEST_SUFFIX_RE = /\.(?:spec|e2e|entry|test|vitest)\.(?:ts|tsx|mjs|cjs|js)$/i
const TEST_ASSET_RE = /^tests\/.+\.(?:spec|e2e|entry|test|vitest)\.(?:ts|tsx|mjs|cjs|js)$/i
const OWNER_SOURCE_ASSET_RE = /^(?:packages\/bizsim-pack\/(?:src|scripts)|checks|tools|probes)\/.+\.(?:ts|tsx|mjs|cjs|js)$/i
const MUTANT_RUNNER_ASSET_RE = /^checks\/mutants\/.+\.(?:ts|tsx|mjs|cjs|js)$/i
const ROUND3_ESCALATIONS = ESCALATIONS.filter(item => item !== 'none' && item !== 'input-space-matrix')

export type Escalation = typeof ESCALATIONS[number]

const LOCAL_ONLY = new Set(['none', 'local', '局部', '无'])

export function isLocalEscalation(value: string | null | undefined): boolean {
  const raw = (value ?? '').replaceAll('`', '').trim().toLowerCase()
  return !raw || LOCAL_ONLY.has(raw)
}

/** `field()` with the full-width colon the cards also use. */
function classField(body: string, key: string): string | null {
  const match = body.match(new RegExp(`^[-*][ \\t]*${key}[ \\t]*[:：][ \\t]*(.*)$`, 'm'))
  if (!match) return null
  const rest = body.slice(body.indexOf(match[0]) + match[0].length).split('\n').slice(1)
  let value = (match[1] ?? '').trim()
  for (const line of rest) {
    if (/^\s{2,}\S/.test(line)) value += ` ${line.trim()}`
    else break
  }
  return value.trim()
}

export function readClassClaim(text: string): ClassClaim {
  const body = (section(text, '修复编组') ?? '').replace(/<!--[\s\S]*?-->/g, '')
  const roundRaw = classField(body, '第几轮')
  const round = roundRaw === null ? null : Number(roundRaw.replaceAll('`', '').trim())
  return {
    grouping: classField(body, '编组'),
    declaredClass: classField(body, '类别'),
    round: Number.isInteger(round) && round !== null && round > 0 ? round : null,
    escalation: classField(body, '升格'),
    escalationAsset: classField(body, '升格资产'),
    localReason: classField(body, '局部补丁理由'),
    premise: classField(body, '前提证伪'),
  }
}

/** Statuses whose card must name a class and answer the recurrence questions. */
export const CLASS_REQUIRED_STATES = ['修就绪', '已落修', '已修'] as const

/** The card fields `classGateErrors` reads. */
export interface ClassGateInput {
  id: string
  text: string
  fm: Record<string, string | null | undefined>
  status: string | null
}

/**
 * The class + recurrence gate for one live bug card. Archived cards are frozen
 * (R-050) and never reach this function.
 *
 * 1. `family` is a wave-free kebab-case slug, registered in the class ledger.
 * 2. `## 修复编组` declares `第几轮`, and the declared round matches the ledger
 *    (a wrong belief is a red, not a silent pass).
 * 3. From the second round on, the card must name an escalation; from the third
 *    round on, a local patch is refused, and any escalation must point at an
 *    asset that exists on disk.
 */
export function classGateErrors(root: string, card: ClassGateInput): string[] {
  const errors: string[] = []
  const status = card.status ?? ''
  const required = (CLASS_REQUIRED_STATES as readonly string[]).includes(status)
  const problem = classSlugProblem(card.fm.family, { allowNone: !required })
  if (problem) return [`family ${problem}`]
  if (!required) return errors

  // A card with no usable `opened` is invisible to its own class: the round is a
  // function of dates, so an undated card would silently read as round 1.
  const opened = (card.fm.opened ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opened)) {
    errors.push(`opened "${opened || 'missing'}" must be YYYY-MM-DD; the class round is counted from dates`)
  }

  const ledger = loadClassLedger(root)
  for (const message of ledger.errors ?? []) errors.push(message)
  const declared = (card.fm.family ?? '').replaceAll('`', '').trim()
  const slug = resolveClass(card.id, card.fm.family, ledger)
  if (slug === 'unmapped' || slug === 'unclassified') {
    errors.push(
      'a live card must name a real defect class; `unclassified` is a historical bucket — mint a class row in '
      + `${CLASS_LEDGER_REL} \`families\` (label/owner/asset/status) and name it here`,
    )
    return errors
  }
  if (slug !== 'unmapped' && slug !== declared) {
    errors.push(
      `frontmatter family "${declared}" disagrees with ${CLASS_LEDGER_REL}, which maps this bug to "${slug}"; the registry is the authority — fix the card or the mapping`,
    )
  }
  const def = Object.hasOwn(ledger.families, slug) ? ledger.families[slug] : undefined
  if (!def) {
    errors.push(
      `family "${slug}" is not registered in ${CLASS_LEDGER_REL}; add a \`families["${slug}"]\` row with label/owner/asset/status before this card lands`,
    )
  } else {
    const missing = (['label', 'owner', 'asset', 'status'] as const).filter((key) => {
      const value = (def[key] ?? '').trim()
      return !value || value === '-' || value === slug || value === 'live'
    })
    if (missing.length > 0) {
      errors.push(
        `${CLASS_LEDGER_REL} families["${slug}"] has placeholder ${missing.join('/')}; a class row needs a real label, owner, asset, and status (not \`-\`, the slug itself, or \`live\`)`,
      )
    }
    // Minting a class must not be free: a row whose asset does not exist is a
    // name, not a defense, and it would reset the round count to 1. A class row
    // may list several assets with ` + `; every token must resolve.
    for (const problem of classAssetProblems(root, def.asset)) {
      errors.push(`${CLASS_LEDGER_REL} families["${slug}"].asset ${problem}; a class row must point at real files`)
    }
    // A duplicate label is the same mechanism under a second name, which is how
    // the round count gets reset. One mechanism, one class.
    const label = (def.label ?? '').trim().toLowerCase()
    if (label) {
      const twin = Object.entries(ledger.families).find(
        ([otherSlug, other]) => otherSlug !== slug && (other.label ?? '').trim().toLowerCase() === label,
      )
      if (twin) {
        errors.push(
          `${CLASS_LEDGER_REL} families["${slug}"].label duplicates families["${twin[0]}"].label; `
          + 'one mechanism, one class — use the existing class or merge them',
        )
      }
    }
  }

  const claim = readClassClaim(card.text)
  if (!claim.grouping) errors.push('## 修复编组 needs `- 编组: <solo | cluster>`')
  else if (!['solo', 'cluster'].includes(claim.grouping.replaceAll('`', '').trim().toLowerCase())) {
    errors.push(`## 修复编组 编组 must be solo or cluster (got "${claim.grouping}")`)
  }
  if (!claim.declaredClass) {
    errors.push('## 修复编组 needs `- 类别: <family slug>`; it must equal frontmatter `family`')
  } else if (claim.declaredClass.replaceAll('`', '').trim() !== declared) {
    errors.push(
      `## 修复编组 类别 "${claim.declaredClass.replaceAll('`', '').trim()}" disagrees with frontmatter family "${declared}"`,
    )
  }
  if (claim.round === null) {
    errors.push('## 修复编组 needs `- 第几轮: <n>`; read it with `pnpm probe:defect-class --card <card-id>`')
  }

  const summaries = summarizeClasses(root, ledger)
  const summary = summaries.get(slug)
  const own = summary?.cards.find(item => item.id === card.id)
  const syntheticOwn: ClassCard = own ?? {
    id: card.id,
    bugId: bugIdOf(card.id),
    file: '',
    archived: false,
    opened: /^\d{4}-\d{2}-\d{2}$/.test(opened) ? opened : '',
    status,
    rawFamily: declared,
    slug,
    regressionFile: null,
  }
  const actual = roundOrdinal(summary, syntheticOwn)
  if (claim.round !== null && claim.round !== actual) {
    const ids = (summary?.cards ?? []).map(item => item.id).join(', ')
    errors.push(
      `## 修复编组 declares 第几轮 ${claim.round} but the ledger says ${actual} for class "${slug}" (${summary?.count ?? 0} card(s): ${ids || 'none'}); re-read it with \`pnpm probe:defect-class --card ${card.id}\``,
    )
  }

  if (actual >= 2) {
    if (!claim.premise?.trim()) {
      errors.push(
        `class "${slug}" is in round ${actual}; ## 修复编组 needs \`- 前提证伪: <the observation that falsifies the previous premise>\``,
      )
    }
    const escalation = claim.escalation?.replaceAll('`', '').trim() ?? ''
    if (claim.escalation === null) {
      errors.push(
        `class "${slug}" is in round ${actual}; ## 修复编组 needs \`- 升格: <${ESCALATIONS.join(' | ')}>\``,
      )
    } else if (!(ESCALATIONS as readonly string[]).includes(escalation)) {
      errors.push(
        `## 修复编组 升格 "${claim.escalation}" is not one of ${ESCALATIONS.join(' | ')}`,
      )
    } else if (isLocalEscalation(escalation)) {
      if (actual >= 3) {
        errors.push(
          `class "${slug}" is in round ${actual}: a third local patch is refused; escalate to a class-level asset (${ROUND3_ESCALATIONS.join(' | ')}) or re-cut the boundary, then name it in \`- 升格:\``,
        )
      } else if (!claim.localReason?.trim()) {
        errors.push(
          `class "${slug}" is in round ${actual} and stays a local patch; ## 修复编组 needs \`- 局部补丁理由: <why this round cannot delete the duplicated fact>\``,
        )
      }
    } else if (actual >= 3 && escalation === 'input-space-matrix') {
      errors.push(
        `class "${slug}" is in round ${actual}: \`input-space-matrix\` is capped at round 2; `
        + `round 3+ requires a structural or generative escalation (${ROUND3_ESCALATIONS.join(' | ')})`,
      )
    } else {
      const assetProblem = assetFileProblem(root, claim.escalationAsset)
      const asset = canonicalAssetRel(root, claim.escalationAsset) ?? ''
      if (assetProblem) {
        errors.push(
          `## 修复编组 升格资产 ${assetProblem}; an escalation must point at a repo-relative file that exists `
          + `(for 升格 "${escalation}")`,
        )
      } else if (escalation === 'single-owner') {
        if (!OWNER_SOURCE_ASSET_RE.test(asset) || TEST_SUFFIX_RE.test(asset)) {
          errors.push(
            `## 修复编组 升格资产 "${claim.escalationAsset}" for \`升格: single-owner\` must be a source owner file `
            + 'under packages/bizsim-pack/{src,scripts}/, checks/, tools/, or probes/ (not a test or doc file)',
          )
        }
      } else if (escalation === 'mutant') {
        if (!MUTANT_RUNNER_ASSET_RE.test(asset) && !TEST_ASSET_RE.test(asset)) {
          errors.push(
            `## 修复编组 升格资产 "${claim.escalationAsset}" for \`升格: mutant\` must be a mutant runner or test file`,
          )
        }
      } else if (!TEST_ASSET_RE.test(asset)) {
        errors.push(
          `## 修复编组 升格资产 "${claim.escalationAsset}" must be a test file under tests/ `
          + '(or a source owner file for `升格: single-owner`, or a mutant runner for `升格: mutant`)',
        )
      }
    }
  }
  return errors
}
