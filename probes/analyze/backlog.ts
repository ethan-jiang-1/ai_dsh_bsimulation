#!/usr/bin/env node
/**
 * Read-only intake report: what is live in `_backlog`, what a trigger would
 * re-open, which OpenSpec changes are in flight, and what the next action is.
 *
 *   node probes/analyze/backlog.ts [--json]
 *
 * This is a report, not a gate: `pnpm openspec:check` owns the shape rules.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { exitOnEpipe } from './cli-io.ts'
import { repoRoot, resolveChange } from '../../checks/gates/lib.ts'
import { readCard, type ChangeMap } from '../../tools/backlog/card.ts'
import { BACKLOG_CAPACITY_ADVISORY_FILES, BACKLOG_CAPACITY_WARN_BUGS, backlogArchiveCapacityStats } from '../../tools/backlog/archive-ledger.ts'
import { parseFrontmatter } from '../../tools/backlog/frontmatter.ts'

/** One live card row the report prints; `next` is derived, not stored. */
interface TriggerRow {
  id: string
  deferred: string
  trigger: string
  reopen: string
}

interface ResearchRow {
  thread: string
  status: string | null
  question: string
  candidates: string[]
  next: string
}

interface BacklogReport {
  cards: CardRow[]
  triggers: TriggerRow[]
  changes: string[]
  research: ResearchRow[]
}

interface CardRow {
  pool: string
  id: string
  status: string | null
  severity: string | null
  fix: string | null
  review: string | null
  blockedBy: string | null
  changeCount: string | null
  changes: string | null
  carriedBy: string | null
  pending: boolean
  whyThisMany: string | null
  planned: string[]
  next: string
}

function issueNext(card: CardRow, root: string, map: ChangeMap | null): string {
  if (card.status === '需要人') return `blocked on ${card.blockedBy ?? 'a human'}`
  if (card.status === '推敲中') return 'next: research, then 待落地 (or a 0-change close if deferred/rejected)'
  if (card.status !== '待落地') return ''
  if (!map) return 'next: write ## Change map'
  if (map.count === 'pending') return 'next: decide the Change map'
  const named = [...map.changes, ...(map.carriedBy ? [map.carriedBy.replaceAll('`', '').trim()] : [])]
    .filter(Boolean)
  if (named.length === 0) return 'next: direct edit, then 已结 with --review'
  const facts = named.map(id => ({ id, change: resolveChange(root, id) }))
  const missing = facts.filter(fact => !fact.change).map(fact => fact.id)
  if (missing.length > 0) return `next: pnpm openspec:new ${missing[0] ?? ''} --issue ${card.id}`
  const active = facts.filter(fact => fact.change !== null && !fact.change.archived).map(fact => fact.id)
  if (active.length > 0) return `next: apply/verify ${active.join(', ')}`
  if (!card.review) return 'next: review, then close with --close --review'
  return 'next: close (all changes archived)'
}

function bugNext(card: CardRow): string {
  if (card.status === '需要人') return `blocked on ${card.blockedBy ?? 'a human'}`
  if (card.status === '调查中') return 'next: root cause + fix, then 修就绪'
  if (card.status === '修就绪') return 'next: openspec:new <change> --issue <bug> [--carried <bug>]..., then 已落修'
  if (card.status === '已落修') return card.review ? 'next: close as 已修' : 'next: review + criteria, then 已修'
  return ''
}

export function auditBacklog(root: string = repoRoot()): BacklogReport {
  const cards: CardRow[] = []
  for (const pool of ['issues', 'bugs']) {
    const dir = path.join(root, '_backlog', pool)
    if (!fs.existsSync(dir)) continue
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.md') || name === 'README.md') continue
      const id = name.replace(/\.md$/, '')
      const data = readCard(root, id)
      if (!data) continue
      const { header, map } = data
      const planned = map
        ? [...map.changes, ...(map.carriedBy ? [map.carriedBy] : [])].filter(change => !resolveChange(root, change))
        : []
      const row = {
        pool,
        id,
        status: header.status,
        severity: header.severity,
        fix: header.fix,
        review: data.fm?.review ?? null,
        blockedBy: data.fm?.blocked_by ?? null,
        changeCount: map?.count ?? null,
        changes: map ? map.changes.join(', ') : null,
        carriedBy: map?.carriedBy ?? null,
        pending: map?.count === 'pending',
        whyThisMany: map?.whyThisMany ?? null,
        planned,
      }
      const next = pool === 'issues' ? issueNext({ ...row, next: '' }, root, map) : bugNext({ ...row, next: '' })
      cards.push({ ...row, next })
    }
  }

  const triggers: TriggerRow[] = []
  const triggerFile = path.join(root, 'openspec/triggers.md')
  if (fs.existsSync(triggerFile)) {
    for (const line of fs.readFileSync(triggerFile, 'utf8').split('\n')) {
      if (!line.trim().startsWith('|')) continue
      const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
      if (cells.length < 5 || cells[0] === 'id' || /^[-:]+$/.test(cells[0] ?? '')) continue
      if (!/active/i.test(cells[4] ?? '')) continue
      triggers.push({
        id: cells[0] ?? '', deferred: cells[1] ?? '', trigger: cells[2] ?? '', reopen: cells[3] ?? '',
      })
    }
  }

  const changesDir = path.join(root, 'openspec/changes')
  const changes: string[] = fs.existsSync(changesDir)
    ? fs.readdirSync(changesDir).filter(name => name !== 'archive' && !name.startsWith('.') && fs.statSync(path.join(changesDir, name)).isDirectory())
    : []

  // Research is one directory per thread; `README.md` is the title page. Report
  // a thread even when it has no candidates, so a live thread never reads as absent.
  const researchDir = path.join(root, '_backlog/research')
  const research = fs.existsSync(researchDir)
    ? fs.readdirSync(researchDir, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => {
        const threadDir = path.join(researchDir, entry.name)
        const titleFile = path.join(threadDir, 'README.md')
        const title = fs.existsSync(titleFile) ? fs.readFileSync(titleFile, 'utf8') : ''
        const fm = parseFrontmatter(title)?.data ?? {}
        const question = title.match(/^>\s*问题[:：]\s*(.*)$/m)?.[1]?.trim() ?? ''
        const candidatesDir = path.join(threadDir, 'candidates')
        const candidates = fs.existsSync(candidatesDir)
          ? fs.readdirSync(candidatesDir).filter(name => name.endsWith('.md')).map(name => name.replace(/\.md$/, ''))
          : []
        return {
          thread: entry.name,
          status: fm.status ?? null,
          question,
          candidates,
          next: fm.status === '已定性'
            ? 'next: archive when the last consumer leaves (git mv + index row)'
            : 'next: research, then 已定性',
        }
      })
    : []

  return { cards, triggers, changes, research }
}

function main(): void {
  const report = auditBacklog()
  if (process.argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
    return
  }

  process.stdout.write('Live cards\n')
  if (report.cards.length === 0) process.stdout.write('  (none)\n')
  for (const card of report.cards) {
    const state = card.pool === 'bugs' ? `${card.severity ?? '?'} ${card.status ?? '?'}` : card.status ?? '?'
    const review = card.review ? ` review=${card.review}` : ''
    const map = card.pool === 'bugs'
      ? `fix: ${card.fix ?? 'none'}`
      : card.pending
        ? `pending: ${card.whyThisMany ?? 'no reason'}`
        : card.carriedBy
          ? `carried by ${card.carriedBy}`
          : card.changeCount === '0'
            ? '0 changes'
            : `${card.changeCount ?? '?'} change(s): ${card.changes || 'none'}`
    const warn = /^\d+$/.test(card.changeCount ?? '') && Number(card.changeCount) > 3 ? ' [warn: >3 changes]' : ''
    process.stdout.write(`  ${card.pool.padEnd(6)} ${card.id.padEnd(46)} ${state.padEnd(24)}${review.padEnd(16)} ${map}${warn}\n`)
    if (card.next) process.stdout.write(`         ${card.next}\n`)
  }

  process.stdout.write('\nActive triggers\n')
  if (report.triggers.length === 0) process.stdout.write('  (none)\n')
  for (const trigger of report.triggers) {
    process.stdout.write(`  ${trigger.id}  ${trigger.deferred}\n      when: ${trigger.trigger}\n      then: ${trigger.reopen}\n`)
  }

  process.stdout.write('\nActive changes\n')
  process.stdout.write(report.changes.length === 0 ? '  (none)\n' : `  ${report.changes.join('\n  ')}\n`)

  process.stdout.write('\nResearch threads\n')
  if (report.research.length === 0) process.stdout.write('  (none)\n')
  for (const thread of report.research) {
    process.stdout.write(`  ${thread.thread}  ${thread.status ?? '?'}  candidates: ${thread.candidates.length}\n`)
    if (thread.question) process.stdout.write(`      ${thread.question}\n`)
    if (thread.candidates.length > 0) {
      for (const candidate of thread.candidates) process.stdout.write(`    - ${candidate}\n`)
    }
    process.stdout.write(`      ${thread.next}\n`)
  }
  const cap = backlogArchiveCapacityStats(repoRoot())
  if (cap.totalFiles > BACKLOG_CAPACITY_ADVISORY_FILES || cap.bugs > BACKLOG_CAPACITY_WARN_BUGS) {
    process.stdout.write(
      `\nArchive capacity: _backlog/_archive holds ${cap.totalFiles} files (${cap.bugs} bugs, ${cap.issues} issues, ${cap.researchThreads} research/${cap.researchFiles} files) — run \`pnpm backlog:gc --dry-run\`\n`,
    )
  }
}

process.stdout.on('error', exitOnEpipe)

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
