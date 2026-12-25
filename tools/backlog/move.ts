#!/usr/bin/env node
/**
 * Move one `_backlog` work item through its five gates.
 *
 *   node tools/backlog/move.ts <card-id> --status <state> [--change <id>]... \
 *     [--review agent|user|skipped --reviewer <who> --note <why>] \
 *     [--reviewed YYYY-MM-DD] [--blocked-by human:<name>] [--archive]
 *
 * Issues: 推敲中 → 待落地 → 已结 (+需要人)
 * Bugs:   调查中 → 修就绪 → 已落修 → 已修 (+不修 +需要人)
 * Research threads: 调研中 → 已定性 (archive stays `git mv` + index)
 *
 * A terminal issue/bug is archived by this command. A review record is required
 * at the terminal gate; its level comes from the change class (see card.ts).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { repoRoot, resolveChange } from '../../checks/gates/lib.ts'
import {
  STATES, TERMINAL, acceptanceIds, landingLines, namedChangesOf, openSpecSeedErrors,
  parseChangeMap, readCard, redGreenErrors, reviewErrors, section,
} from './card.ts'
import { flag, flagValues } from '../lib/cli-flags.ts'
import { errorMessageOf } from '../lib/errors.ts'
import type { Card, Pool } from './card.ts'
import { setFrontmatter } from './frontmatter.ts'
import { classGateErrors } from './defect-class.ts'
import { auditBacklog } from '../../probes/analyze/backlog.ts'

const POOLS: readonly Pool[] = ['issues', 'bugs', 'research']
const REVIEW_KEYS = ['review', 'reviewed', 'reviewer', 'review_note']
const REJECTED_CHECK_SIGNAL = /\bR-\d{3,}\b|openspec\/rejected|openspec:rejected|\brejected[^.\n]{0,40}(?:\bnone\b|无|未命中)/i

/** A card located on disk by stem: its pool, archive state, and file. */
export interface LocatedCard {
  id: string
  pool: Pool
  archived: boolean
  file: string
}

/** The review fields a move may write; every field is optional. */
export interface ReviewInput {
  review?: string | null | undefined
  reviewed?: string | null | undefined
  reviewer?: string | null | undefined
  note?: string | null | undefined
}

/** One resolved change link: a real change, or the retired `direct` marker. */
export interface ResolvedChange {
  id: string
  archived: boolean
  date: string | null
  direct?: boolean
}

export interface MoveOptions {
  id: string
  status?: string | null | undefined
  change?: unknown
  archive?: boolean | undefined
  review?: string | null | undefined
  reviewed?: string | null | undefined
  reviewer?: string | null | undefined
  note?: string | null | undefined
  blockedBy?: string | null | undefined
  date?: string | undefined
}

export interface MoveResult {
  file: string
  pool: Pool
  archived: boolean
  status: string
  changes: string[]
  advisory: string | null
}

/**
 * Non-blocking pre-action advisory: when an issue moves to `待落地` or a bug
 * moves to `修就绪` without noting any rejected-route check, remind the author
 * to consult `pnpm openspec:rejected` before opening a change.
 */
export function rejectedCheckAdvisory(text: string, pool: Pool, status: string): string | null {
  const ready = (pool === 'issues' && status === '待落地') || (pool === 'bugs' && status === '修就绪')
  if (!ready) return null
  const stripped = text.replace(/<!--[\s\S]*?-->/g, '')
  if (REJECTED_CHECK_SIGNAL.test(stripped)) return null
  return 'advisory: no rejected-route check noted on this card; run `pnpm openspec:rejected --domain <domain>` before opening a change'
}

function poolDir(root: string, pool: Pool, archived: boolean): string {
  return path.join(root, '_backlog', archived ? path.join('_archive', pool) : pool)
}

/** Locate a card by stem in the live pools and the typed archive. */
export function findCard(root: string, id: string): LocatedCard | null {
  const stem = id.replaceAll('`', '').trim().replace(/\.md$/, '')
  for (const archived of [false, true]) {
    for (const pool of POOLS) {
      const dir = poolDir(root, pool, archived)
      const file = pool === 'research' ? path.join(dir, stem, 'README.md') : path.join(dir, `${stem}.md`)
      if (fs.existsSync(file)) return { id: stem, pool, archived, file }
    }
  }
  return null
}

function changeIds(value: unknown): string[] {
  if (!value) return []
  const raw = Array.isArray(value) ? value : [value]
  return raw
    .flatMap(item => String(item).split(','))
    .map(item => item.replaceAll('`', '').trim())
    .filter(Boolean)
}

function resolveChanges(root: string, value: unknown): ResolvedChange[] {
  return changeIds(value).map((id) => {
    if (id === 'direct') return { id: 'direct', archived: false, date: null, direct: true }
    const change = resolveChange(root, id)
    if (!change) throw new Error(`change not found: ${id}`)
    return change
  })
}

function assertChangeAllowed(root: string, card: LocatedCard, changes: ResolvedChange[], archive: boolean): void {
  if (card.pool === 'research') return
  if (card.pool === 'bugs') {
    if (changes.filter(change => !change.direct).length > 1) {
      throw new Error('a bug names one fix change')
    }
    return
  }
  const map = parseChangeMap(fs.readFileSync(card.file, 'utf8'))
  if (!map) throw new Error(`${card.id} has no Change map`)
  if (map.count === 'pending') {
    throw new Error(`cannot ${archive ? 'archive' : 'link'} ${card.id}: Change map is pending`)
  }
  for (const change of changes) {
    const owned = map.changes.some(id => id === change.id || resolveChange(root, id)?.id === change.id)
      || (map.carriedBy && (map.carriedBy.replaceAll('`', '').trim() === change.id
        || resolveChange(root, map.carriedBy)?.id === change.id))
    if (!owned) throw new Error(`change not in ${card.id}'s Change map: ${change.id}`)
  }
  if (archive) {
    const needed = [...map.changes, ...(map.carriedBy ? [map.carriedBy] : [])]
    for (const id of needed) {
      if (!resolveChange(root, id)) throw new Error(`cannot archive ${card.id}: change not found: ${id}`)
    }
  }
}

function isChangeBullet(line: string): boolean {
  return /^[-*]\s*change:/.test(line.trim())
}

function changeIdOf(line: string): string {
  const match = line.trim().match(/^[-*]\s*change:\s*(?:`([^`]+)`|([^\s(]+))/)
  return (match?.[1] ?? match?.[2] ?? '').trim()
}

function linkFor(change: ResolvedChange, date: string): string {
  const status = change.archived ? `archived ${change.date ?? date}` : 'proposed'
  return `- change: \`${change.id}\` (${status})`
}

/**
 * Replace the bullet for each change id, append when absent, and preserve every
 * unrelated line. This is intentionally identity-based: a card can have three
 * changes and closing the third must not overwrite the first.
 */
export function setChangeLink(text: string, changes: ResolvedChange[], date: string): string {
  const links = changes.map(change => linkFor(change, date))
  const lines = text.split('\n')
  const start = lines.findIndex(line => /^##\s+落地关联\s*$/.test(line.trim()))
  if (start < 0) {
    return `${text.replace(/\s+$/, '')}\n\n## 落地关联\n\n${links.join('\n')}\n`
  }
  let end = lines.length
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i] ?? '')) {
      end = i
      break
    }
  }
  const body = lines.slice(start + 1, end)
  const used = new Set<number>()
  for (const [index, link] of links.entries()) {
    const change = changes[index]
    if (!change) continue
    const existing = body.findIndex((line, i) => !used.has(i) && changeIdOf(line) === change.id)
    if (existing >= 0) {
      body[existing] = link
      used.add(existing)
      continue
    }
    const none = body.findIndex((line, i) => !used.has(i) && /^[-*]\s*change:\s*none\b/i.test(line.trim()))
    if (none >= 0) {
      body[none] = link
      used.add(none)
      continue
    }
    let insertAt = -1
    for (let i = body.length - 1; i >= 0; i -= 1) {
      if (isChangeBullet(body[i] ?? '')) {
        insertAt = i
        break
      }
    }
    if (insertAt < 0) {
      insertAt = body.findIndex(line => line.trim() !== '')
      if (insertAt < 0) insertAt = body.length
    } else {
      insertAt += 1
    }
    body.splice(insertAt, 0, link)
    used.add(insertAt)
  }
  return [...lines.slice(0, start + 1), ...body, ...lines.slice(end)].join('\n')
}

function hasText(text: string, name: string): boolean {
  const body = section(text, name)
  if (!body) return false
  return body.split('\n').some((line) => {
    const value = line.trim().replace(/^[-*]\s*/, '')
    return Boolean(value) && !/^(pending|tbd|n\/a|待定|未定)\b/i.test(value) && !/^<!--/.test(value)
  })
}

function legacyToFrontmatter(card: Card, text: string): string {
  if (card.hasFrontmatter) return text
  const updates: Record<string, unknown> = { status: card.header.status, opened: card.header.created }
  if (card.pool === 'issues') updates.type = card.header.type
  if (card.pool === 'bugs') {
    updates.severity = card.header.severity
    updates.fix = card.header.fix ?? 'none'
  }
  return setFrontmatter(text, updates)
}

function reviewFields(card: Card, options: ReviewInput, date: string): Record<string, string | null | undefined> {
  const current = card.fm ?? {}
  const fields: Record<string, string | null | undefined> = { ...current }
  if (options.review) {
    fields.review = options.review
    fields.reviewed = options.reviewed ?? date
    fields.reviewer = options.reviewer ?? null
    fields.review_note = options.note ?? null
  }
  return fields
}

function guardReadyIssue(text: string, card: Card): void {
  const map = parseChangeMap(text)
  if (!map) throw new Error(`${card.id}: 待落地 needs a ## Change map`)
  if (map.count === 'pending') throw new Error(`${card.id}: decide the Change map before 待落地`)
  if (!hasText(text, '问题与期望结果')) throw new Error(`${card.id}: 待落地 needs ## 问题与期望结果`)
  if (!hasText(text, '验收标准')) throw new Error(`${card.id}: 待落地 needs ## 验收标准`)
  if (!hasText(text, '方案与取舍')) throw new Error(`${card.id}: 待落地 needs ## 方案与取舍`)
  const seedErrors = openSpecSeedErrors(text)
  if (seedErrors.length > 0) throw new Error(`${card.id}: ${seedErrors.join('; ')}`)
  const opened = (card.fm?.opened ?? '').trim()
  if (opened >= '2026-11-14' && Number(map.count) >= 1 && acceptanceIds(text).length === 0) {
    throw new Error(`${card.id}: 待落地 requires numbered AC1..ACn items in ## 验收标准`)
  }
  if (map.count === '0' && !map.carriedBy && !/^(direct|none)\s*:/i.test(map.whyThisMany ?? '')) {
    throw new Error(`${card.id}: a 0-change map needs why_this_many starting with direct: or none:`)
  }
}

const FAMILY_SLUG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

function bugGroupingMode(text: string): string | null {
  const body = section(text, '修复编组')
  if (!body) return null
  const cleaned = body.replace(/<!--[\s\S]*?-->/g, '')
  const match = /^\s*[-*]\s*编组\s*[:：]\s*`?([a-zA-Z]+)`?/m.exec(cleaned)
  return match ? (match[1] ?? '').toLowerCase() : null
}

/**
 * The class + recurrence gate. `classGateErrors` is the single reader both this
 * command and the `openspec` gate call, so a card cannot pass one and fail the
 * other; the cluster-only `family` shape check below stays as the narrower
 * legacy guard.
 */
function guardBugClass(root: string, text: string, card: Card, targetStatus: string): void {
  const errors = classGateErrors(root, {
    id: card.id,
    text,
    fm: card.fm ?? {},
    status: targetStatus,
  })
  if (errors.length > 0) throw new Error(`${card.id}: ${errors.join('; ')}`)
}

function guardBugReady(text: string, card: Card): void {
  const label = card.id
  if (!hasText(text, '根因')) throw new Error(`${label}: 修就绪 needs ## 根因`)
  if (!hasText(text, '修好判据')) throw new Error(`${label}: 修就绪 needs ## 修好判据`)
  if (bugGroupingMode(text) === 'cluster') {
    const family = (card.fm?.family ?? '').replaceAll('`', '').trim()
    if (!family || family === 'none' || !FAMILY_SLUG.test(family)) {
      throw new Error(
        `${label}: 修就绪 with 编组: cluster requires frontmatter family as a non-none lowercase kebab-case slug (got ${family || 'missing'})`,
      )
    }
  }
}

function guardBugLanded(text: string, card: Card, provided: ResolvedChange[], root: string): void {
  const named = (card.fm?.fix ?? '').replaceAll('`', '').trim()
  const fix = provided.find(change => !change.direct)?.id || named
  if (provided.some(change => change.direct) || /^direct$/i.test(fix)) {
    throw new Error(`${card.id}: fix: direct is retired; land a fix change (one change may carry related bugs)`)
  }
  if (!fix || fix === 'none') {
    throw new Error(`${card.id}: 已落修 needs a fix change; run openspec:new first`)
  }
  if (!resolveChange(root, fix)) throw new Error(`${card.id}: fix change not found: ${fix}`)
  const errors = redGreenErrors(root, text)
  if (errors.length > 0) throw new Error(`${card.id}: ${errors.join('; ')}`)
}

function guardBugFixed(text: string, card: Card, provided: ResolvedChange[], root: string): void {
  // A direct fix is a fix pointer choice, not an evidence exemption.
  guardBugLanded(text, card, provided, root)
}

function transitions(pool: Pool): Record<string, string[]> {
  if (pool === 'issues') {
    return {
      推敲中: ['待落地', '需要人', '已结'],
      待落地: ['需要人', '已结'],
      需要人: ['推敲中', '待落地', '已结'],
      已结: [],
    }
  }
  if (pool === 'bugs') {
    return {
      调查中: ['修就绪', '需要人', '不修'],
      修就绪: ['已落修', '需要人', '不修'],
      已落修: ['已修', '需要人', '不修'],
      需要人: ['调查中', '修就绪', '已落修', '已修', '不修'],
      已修: [],
      不修: [],
    }
  }
  return { 调研中: ['已定性'], 已定性: [] }
}

/**
 * Apply one transition. Returns { file, pool, archived, status, changes } or
 * throws with an actionable message.
 */
export function moveCard(root: string, {
  id,
  status,
  change = null,
  archive = false,
  review = null,
  reviewed = null,
  reviewer = null,
  note = null,
  blockedBy = null,
  date = new Date().toISOString().slice(0, 10),
}: MoveOptions): MoveResult {
  const card = findCard(root, id)
  if (!card) throw new Error(`card not found: ${id}`)
  let text = fs.readFileSync(card.file, 'utf8')
  const current = readCard(root, card.id)
  if (!current) throw new Error(`card not readable: ${id}`)
  const pool = card.pool

  if (pool === 'research') {
    if (!status) throw new Error('missing --status; one of 调研中|已定性')
    if (!STATES.research.includes(status)) {
      throw new Error(`research status "${status}" is not one of ${STATES.research.join('|')}`)
    }
    if (archive) throw new Error('research archives with `git mv` + the archive index; this command only moves status')
    const allowed = transitions('research')[current.header.status ?? ''] ?? []
    if (current.header.status && !allowed.includes(status)) {
      throw new Error(`research ${card.id}: ${current.header.status} → ${status} is not a legal transition`)
    }
    if (status === '已定性') {
      const conclusion = text.match(/^>\s*结论[:：]\s*(.*)$/m)?.[1]?.trim() ?? ''
      if (!conclusion || conclusion === '—') throw new Error(`${card.id}: 已定性 needs a > 结论： line`)
      const fields = reviewFields(current, { review, reviewed, reviewer, note }, date)
      const errors = reviewErrors(root, current, fields)
      if (errors.length > 0) throw new Error(`${card.id}: ${errors.join('; ')}`)
      text = setFrontmatter(text, { status }, [])
      text = setFrontmatter(text, {
        review: fields.review,
        reviewed: fields.reviewed,
        reviewer: fields.reviewer ?? '',
        review_note: fields.review_note ?? '',
      }, REVIEW_KEYS.filter(key => !(key in fields)))
    } else {
      text = setFrontmatter(text, { status }, REVIEW_KEYS)
    }
    fs.writeFileSync(card.file, text, 'utf8')
    return { file: card.file, pool, archived: false, status, changes: [], advisory: null }
  }

  if (!status) throw new Error(`missing --status; one of ${STATES[pool].join('|')}`)
  if (!STATES[pool].includes(status)) {
    throw new Error(`${pool} status "${status}" is not one of ${STATES[pool].join('|')}`)
  }
  const terminal = TERMINAL[pool].includes(status)
  if (terminal) archive = true
  if (archive && !terminal) throw new Error(`${card.id}: only a terminal state archives`)
  const currentStatus = current.header.status ?? ''
  if (currentStatus === status) {
    if (!(terminal && archive)) throw new Error(`${card.id} is already ${status}`)
  } else {
    const allowed = transitions(pool)[currentStatus] ?? []
    if (current.header.status && !allowed.includes(status)) {
      throw new Error(`${card.id}: ${current.header.status} → ${status} is not a legal transition`)
    }
  }
  if (current.header.status === '需要人' && status !== '需要人' && !note) {
    throw new Error(`${card.id}: leaving 需要人 needs --note with the user's answer`)
  }

  const provided = resolveChanges(root, change)
  const named = namedChangesOf(current)
  let changes = provided
  if (terminal) {
    changes = named.map((id) => {
      if (id === 'direct') return { id: 'direct', archived: false, date: null, direct: true }
      const resolved = resolveChange(root, id)
      if (!resolved) throw new Error(`cannot close ${card.id}: change not found: ${id}`)
      if (!resolved.archived) throw new Error(`cannot close ${card.id}: change not archived: ${id}`)
      return resolved
    })
    if (changes.length === 0) changes = []
  }
  assertChangeAllowed(root, card, changes, terminal)

  if (status === '待落地') guardReadyIssue(text, current)
  if (status === '修就绪') {
    guardBugReady(text, current)
    guardBugClass(root, text, current, status)
  }
  if (status === '已落修') {
    guardBugLanded(text, current, provided, root)
    guardBugClass(root, text, current, status)
  }
  if (status === '已修') {
    guardBugFixed(text, current, provided, root)
    guardBugClass(root, text, current, status)
  }
  if (status === '不修') {
    if (!note && !(current.fm?.review_note ?? '').trim()) {
      throw new Error(`${card.id}: 不修 needs --note with the reason`)
    }
  }

  text = legacyToFrontmatter(current, text)
  const updates: Record<string, unknown> = { status }
  const removals = []
  if (status === '需要人') {
    const human = blockedBy ?? current.fm?.blocked_by ?? null
    if (!human) throw new Error(`${card.id}: 需要人 needs --blocked-by human:<name>`)
    updates.blocked_by = human
  } else {
    removals.push('blocked_by')
  }

  if (terminal) {
    const fields = reviewFields(current, { review, reviewed, reviewer, note }, date)
    const errors = reviewErrors(root, { ...current, fm: fields }, fields)
    if (errors.length > 0) throw new Error(`${card.id}: ${errors.join('; ')}`)
    if (pool === 'bugs' && status === '已修') {
      const note = (fields.review_note ?? '').trim()
      if (!/backlog:prove-red/i.test(note) || !/\bRED\b/.test(note) || !/\bGREEN\b/.test(note)) {
        throw new Error(`${card.id}: 已修 needs review_note with the backlog:prove-red RED/GREEN result`)
      }
    }
    for (const key of REVIEW_KEYS) {
      if (fields[key]) updates[key] = fields[key]
      else removals.push(key)
    }
    if (status === '不修') updates.review_note = note ?? fields.review_note ?? ''
  } else {
    removals.push(...REVIEW_KEYS)
  }

  text = setFrontmatter(text, updates, removals)
  if (changes.length > 0) {
    if (pool === 'bugs') {
      const direct = changes.find(item => item.direct)
      text = setFrontmatter(text, { fix: direct ? 'direct' : changes[0]?.id }, [])
    } else {
      text = setChangeLink(text, changes, date)
      if (changes.length === 0) {
        const map = parseChangeMap(text)
        if (map?.count === '0' && landingLines(text).length === 0) {
          const reason = map.whyThisMany ?? 'none: no OpenSpec change'
          text = `${text.replace(/\s+$/, '')}\n\n## 落地关联\n\n- change: none (${reason})\n`
        }
      }
    }
  }
  if (terminal && pool === 'issues' && changes.length === 0) {
    const map = parseChangeMap(text)
    if (map?.count === '0' && landingLines(text).length === 0) {
      const reason = map.whyThisMany ?? ''
      if (!reason) throw new Error(`${card.id}: 0-change close needs a reason`)
      text = `${text.replace(/\s+$/, '')}\n\n## 落地关联\n\n- change: none (${reason})\n`
    }
  }

  let file = card.file
  let archived = card.archived
  if (archive && !card.archived) {
    const target = path.join(poolDir(root, pool, true), `${card.id}.md`)
    if (fs.existsSync(target)) throw new Error(`archive target already exists: ${path.relative(root, target)}`)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(card.file, text, 'utf8')
    fs.renameSync(card.file, target)
    file = target
    archived = true
  } else {
    fs.writeFileSync(card.file, text, 'utf8')
  }

  const advisory = rejectedCheckAdvisory(text, pool, status)

  return {
    file,
    pool,
    archived,
    status,
    changes: changes.map(item => item.id),
    advisory,
  }
}

/**
 * Write the change link for a card without changing its status. Used by
 * `openspec:new` at creation and by the archive wrapper after `openspec archive`
 * has dated the directory.
 */
export function linkCard(
  root: string,
  { id, change, date = new Date().toISOString().slice(0, 10) }: { id: string; change: unknown; date?: string },
): { file: string; pool: Pool | null; changes: string[] } {
  const card = findCard(root, id)
  if (!card) throw new Error(`card not found: ${id}`)
  if (card.archived) throw new Error(`cannot link archived card: ${id}`)
  const changes = resolveChanges(root, change)
  if (changes.length === 0) throw new Error('missing --change')
  assertChangeAllowed(root, card, changes, false)
  let text = fs.readFileSync(card.file, 'utf8')
  const current = readCard(root, card.id)
  if (!current) throw new Error(`card not readable: ${id}`)
  text = legacyToFrontmatter(current, text)
  if (card.pool === 'bugs') {
    const direct = changes.find(item => item.direct)
    text = setFrontmatter(text, { fix: direct ? 'direct' : changes[0]?.id }, [])
  } else if (card.pool === 'issues') {
    text = setChangeLink(text, changes, date)
  }
  fs.writeFileSync(card.file, text, 'utf8')
  return { file: card.file, pool: card.pool, changes: changes.map(item => item.id) }
}

function main(): void {
  const [id, ...rest] = process.argv.slice(2)
  if (!id || id.startsWith('-')) {
    console.error('usage: node tools/backlog/move.ts <card-id> --status <state> [--change <id>]... [--review agent|user|skipped --reviewer <who> --note <why>] [--blocked-by <who>] [--archive]')
    process.exit(2)
  }
  try {
    const root = process.env.BSIM_REPO_ROOT ? path.resolve(process.env.BSIM_REPO_ROOT) : repoRoot()
    const result = moveCard(root, {
      id,
      status: flag(rest, '--status'),
      change: flagValues(rest, '--change'),
      archive: rest.includes('--archive'),
      review: flag(rest, '--review'),
      reviewed: flag(rest, '--reviewed'),
      reviewer: flag(rest, '--reviewer'),
      note: flag(rest, '--note'),
      blockedBy: flag(rest, '--blocked-by'),
    })
    const links = result.changes.length > 0 ? ` changes=${result.changes.join(',')}` : ''
    process.stdout.write(`${path.relative(root, result.file)}  pool=${result.pool}${result.archived ? ' archived' : ''}${result.status ? ` status=${result.status}` : ''}${links}\n`)
    if (result.advisory) process.stderr.write(`${result.advisory}\n`)
    const { triggers } = auditBacklog(root)
    if (result.archived && triggers.length > 0) {
      process.stdout.write(`active triggers to re-read before closing: ${triggers.map(trigger => trigger.id).join(', ')}\n`)
    }
  } catch (error) {
    process.stderr.write(`backlog:move: ${errorMessageOf(error)}\n`)
    process.exitCode = 2
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
