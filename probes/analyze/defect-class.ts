#!/usr/bin/env node
/**
 * Read-only defect-class recurrence report over live and archived bug cards.
 *
 *   node probes/analyze/defect-class.ts [--card <card-id>] [--slug <slug>] [--json]
 *
 * `show` surface: it writes nothing and exits 0 unless its arguments are
 * malformed. The class key answers "has this mechanism already been patched?",
 * which the old wave-scoped `family` could not: 42 of its 44 distinct values
 * carried a `round<N>-` prefix, so no named family ever spanned two dates.
 *
 * `--card` is the form a bug card cites: it prints the round ordinal the
 * `## 修复编组` block must declare, so the declared number is read from the
 * ledger instead of believed.
 */
import { runProbeCli } from './cli-io.ts'
import { formatScalar, repoRoot } from '../../checks/gates/lib.ts'
import {
  bugIdOf,
  canonicalBugId,
  loadClassLedger,
  readClassCards,
  roundOrdinal,
  summarizeClasses,
  type ClassCard,
  type ClassSummary,
} from '../../tools/backlog/defect-class.ts'
import { readBacklogEscapeStats, type EscapeBucketCounts } from '../../tools/backlog/archive-ledger.ts'

interface Args {
  json: boolean
  help: boolean
  card: string | null
  slug: string | null
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = { json: false, help: false, card: null, slug: null }
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token === '--json') args.json = true
    else if (token === '--help' || token === '-h') args.help = true
    else if (token === '--card' || token === '--slug') {
      const value = argv[i + 1]
      if (!value || value.startsWith('--')) throw new Error(`missing value for ${token}`)
      if (token === '--card') args.card = value
      else args.slug = value
      i += 1
    } else {
      throw new Error(`unknown argument: ${token}`)
    }
  }
  return args
}

interface ClassRow {
  slug: string
  label: string
  owner: string
  asset: string
  status: string
  registered: boolean
  count: number
  allTimeCount: number
  rounds: number
  dates: string[]
  regressionFiles: string[]
  cardIds: string[]
}

function coldFamilyCounts(root: string): Map<string, number> {
  const stats = readBacklogEscapeStats(root)
  const counts = new Map<string, number>()
  if (!stats) return counts
  const add = (bucket: EscapeBucketCounts): void => {
    for (const [slug, entry] of Object.entries(bucket.byFamily)) {
      counts.set(slug, (counts.get(slug) ?? 0) + (Number.isFinite(entry.count) ? entry.count : 0))
    }
  }
  add(stats.historicalRollup)
  for (const bucket of Object.values(stats.recentDailyBuckets)) add(bucket)
  return counts
}

function toRow(summary: ClassSummary, root: string, cold: ReadonlyMap<string, number>): ClassRow {
  const ledger = loadClassLedger(root)
  const def = ledger.families[summary.slug] ?? {}
  return {
    slug: summary.slug,
    label: def.label ?? summary.slug,
    owner: def.owner ?? '-',
    asset: def.asset ?? (summary.regressionFiles[0] ?? '-'),
    status: def.status ?? 'live',
    registered: summary.registered,
    count: summary.count,
    allTimeCount: summary.count + (cold.get(summary.slug) ?? 0),
    rounds: summary.rounds,
    dates: summary.dates,
    regressionFiles: summary.regressionFiles,
    cardIds: summary.cards.map(card => card.id),
  }
}

function cardReport(root: string, cardId: string): Record<string, unknown> {
  const ledger = loadClassLedger(root)
  const cards = readClassCards(root, ledger)
  // padding-insensitive, like the reader itself: `BUG-0910` and `BUG-910` are one card
  const wanted = canonicalBugId(bugIdOf(cardId) ?? cardId) ?? cardId
  const card = cards.find(item => (item.bugId && canonicalBugId(item.bugId) === wanted) || item.id === cardId || item.id.startsWith(`${cardId}-`))
  if (!card) throw new Error(`card not found: ${cardId}`)
  const summaries = summarizeClasses(root, ledger)
  const summary = summaries.get(card.slug)
  const round = roundOrdinal(summary, card)
  const siblings = (summary?.cards ?? []).filter(item => item.id !== card.id)
  const earlier = siblings.filter(item => item.opened && item.opened <= card.opened)
  return {
    card: card.id,
    bugId: card.bugId,
    opened: card.opened,
    status: card.status,
    declaredFamily: card.rawFamily,
    slug: card.slug,
    registered: Boolean(ledger.families[card.slug]),
    round,
    classCount: summary?.count ?? 1,
    dates: summary?.dates ?? [],
    regressionFiles: summary?.regressionFiles ?? [],
    earlierSiblings: earlier.map((item: ClassCard) => ({ id: item.id, opened: item.opened })),
    laterSiblings: siblings.filter(item => item.opened > card.opened).map(item => ({ id: item.id, opened: item.opened })),
    verdict: card.slug === 'unmapped'
      ? 'unmapped: the card names no registered class'
      : round >= 3
        ? `round ${round}: a third local patch is refused; escalate to a class-level asset`
        : round === 2
          ? `round ${round}: name an escalation or a local-patch reason in ## 修复编组`
          : `round ${round}: first round of this class`,
  }
}

function formatRows(rows: readonly ClassRow[]): string {
  const cap = (values: readonly string[], limit: number): string => {
    if (values.length <= limit) return values.join(', ')
    return `${values.slice(0, limit).join(', ')} … +${values.length - limit} more`
  }
  const lines: string[] = []
  lines.push(`defect classes: ${rows.length}`)
  const unmapped = rows.find(row => row.slug === 'unmapped')
  if (unmapped) {
    lines.push(`unmapped bucket (not a class): ${unmapped.count} card(s) on ${unmapped.dates.join('/') || '-'}`)
  }
  for (const row of rows.filter(item => item.slug !== 'unmapped')) {
    lines.push(
      `- ${row.slug}: cards=${row.count} rounds=${row.rounds} dates=${row.dates.join('/') || '-'} `
      + `allTime=${row.allTimeCount} status=${row.status} owner=${row.owner} asset=${row.asset}`,
    )
    lines.push(`  cards: ${cap(row.cardIds, 8)}`)
    if (row.regressionFiles.length > 0) lines.push(`  regression files: ${cap(row.regressionFiles, 5)}`)
  }
  const recurring = rows
    .filter(row => row.slug !== 'unmapped' && row.rounds >= 2)
    .sort((a, b) => b.rounds - a.rounds || b.count - a.count)
  lines.push(`recurring classes (>= 2 dates): ${recurring.length}`)
  for (const row of recurring) {
    lines.push(`- ${row.slug}: ${row.rounds} rounds on ${row.dates.join(' / ')} (${row.count} cards)`)
  }
  return lines.join('\n')
}

function formatCard(report: Record<string, unknown>): string {
  const cap = (values: readonly string[], limit: number): string => {
    if (values.length <= limit) return values.join(', ')
    return `${values.slice(0, limit).join(', ')} … +${values.length - limit} more`
  }
  const lines = [
    `card: ${formatScalar(report.card)} (${formatScalar(report.opened)}, ${formatScalar(report.status)})`,
    `class: ${formatScalar(report.slug)} (registered=${formatScalar(report.registered)})`,
    `round: ${formatScalar(report.round)} of ${formatScalar(report.classCount)} card(s); dates=${(report.dates as string[]).join('/') || '-'}`,
    `verdict: ${formatScalar(report.verdict)}`,
  ]
  const earlier = report.earlierSiblings as Array<{ id: string; opened: string }>
  const later = report.laterSiblings as Array<{ id: string; opened: string }>
  if (earlier.length > 0) lines.push(`earlier in class: ${cap(earlier.map(item => `${item.id} (${item.opened})`), 8)}`)
  if (later.length > 0) lines.push(`later in class: ${cap(later.map(item => `${item.id} (${item.opened})`), 8)}`)
  const files = report.regressionFiles as string[]
  if (files.length > 0) lines.push(`regression files: ${cap(files, 5)}`)
  return lines.join('\n')
}

function main(argv: readonly string[]): number {
  const args = parseArgs(argv)
  if (args.help) {
    process.stdout.write('usage: defect-class [--card <card-id>] [--slug <slug>] [--json]\n')
    return 0
  }
  const root = repoRoot()
  const cold = coldFamilyCounts(root)
  if (args.card) {
    const report = cardReport(root, args.card)
    process.stdout.write(args.json ? `${JSON.stringify(report, null, 2)}\n` : `${formatCard(report)}\n`)
    return 0
  }
  const summaries = summarizeClasses(root)
  const ledger = loadClassLedger(root)
  let rows = [...summaries.values()].map(summary => toRow(summary, root, cold))
  // a registered class with no card yet is still inspectable
  for (const [slug, def] of Object.entries(ledger.families)) {
    if (summaries.has(slug)) continue
    rows.push({
      slug,
      label: def.label ?? slug,
      owner: def.owner ?? '-',
      asset: def.asset ?? '-',
      status: def.status ?? 'live',
      registered: true,
      count: 0,
      allTimeCount: cold.get(slug) ?? 0,
      rounds: 0,
      dates: [],
      regressionFiles: [],
      cardIds: [],
    })
  }
  if (args.slug) {
    rows = rows.filter(row => row.slug === args.slug)
    if (rows.length === 0) throw new Error(`class not found: ${args.slug}`)
  }
  rows.sort((a, b) => b.rounds - a.rounds || b.count - a.count || a.slug.localeCompare(b.slug))
  if (args.json) {
    process.stdout.write(`${JSON.stringify({ classes: rows }, null, 2)}\n`)
    return 0
  }
  process.stdout.write(`${formatRows(rows)}\n`)
  return 0
}

runProbeCli('defect-class', main, import.meta.url)
