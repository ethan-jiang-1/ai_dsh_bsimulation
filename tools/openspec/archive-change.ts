#!/usr/bin/env node
/**
 * Close one change through the repository gate, the OpenSpec archive, the
 * generated archive index, and (optionally) the owning backlog card.
 *
 *   node tools/openspec/archive-change.ts <change-id> [--skip-specs] \
 *     [--issue <card-id>] [--close --review agent|user|skipped \
 *      --reviewer <who> --note <why>] [--reviewed YYYY-MM-DD]
 *
 * `--issue` only links the card; `--close` requires a review record, archives
 * the change, and closes/archives the card in the same closeout. An already
 * archived change still supports `--close` for the card (idempotent). See
 * `openspec/AGENTS.md`.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { flag } from '../lib/cli-flags.ts'
import { formatScalar, localDate, repoRoot, resolveChange } from '../../checks/gates/lib.ts'
import { assertDocMapsGreen } from './map-guard.ts'
import {
  changeFileManifest,
  checkOpenSpec,
  conformsToErrors,
  designRejectedErrors,
  impactReconciliationErrors,
  proposalDeclaredSupersedes,
  resolveChangeModifiedFiles,
  resolveCli,
  skipSpecsRuntimeErrors,
} from '../../checks/gates/openspec.ts'
import { renderArchiveIndex } from './archive-index.ts'
import { checkHygiene } from '../../checks/gates/hygiene.ts'
import { checkRejected } from '../../checks/gates/rejected.ts'
import { checkTerms } from '../../checks/gates/terms.ts'
import { statusAuditErrors } from '../../checks/gates/archive-status.ts'
import { findPrunedChangeCollision, readOpenspecLedgerStrict } from './archive-ledger.ts'
import { errorMessageOf } from '../lib/errors.ts'
import type { Card } from '../backlog/card.ts'
import { cleanWorktree, createWorktree } from '../dev/worktree.ts'
import {
  DOC_MAPS_RECEIPT_KEY,
  computeCloseoutDigests,
  hasCommandReceipt,
  isCacheBypassed,
  recordCommandReceipt,
} from '../dev/closeout-receipt.ts'
import { findCard, linkCard, moveCard } from '../backlog/move.ts'
import { field, isGenericPlaceholder, namedChangesOf, readCard, redGreenEvidence, reviewErrors, section } from '../backlog/card.ts'
import { reviewBindingErrors } from './review-binding.ts'

/** What a gate (or a test stub) reports back. */
export interface GateOutcome {
  ok: boolean
  errors?: readonly string[] | undefined
  warnings?: readonly string[] | undefined
}

/** A clock a test can freeze; `localDate` only reads the three calendar parts. */
export interface DateLike {
  getFullYear(): number
  getMonth(): number
  getDate(): number
}

export interface CloseoutOptions {
  id: string
  skipSpecs?: boolean | undefined
  issue?: string | null | undefined
  close?: boolean | undefined
  review?: string | null | undefined
  reviewed?: string | null | undefined
  reviewer?: string | null | undefined
  note?: string | null | undefined
  date?: string | null | undefined
  now?: Date | DateLike | undefined
  gateFn?: ((root: string, opts?: { skipArchiveIndex?: boolean }) => GateOutcome) | undefined
  structureFn?: ((root: string) => GateOutcome) | undefined
  archiveFn?: ((root: string, id: string, opts?: { skipSpecs?: boolean }) => void) | undefined
  indexFn?: ((root: string) => void) | undefined
  reviewFn?: typeof reviewErrors | undefined
  changedFiles?: string[] | undefined
  carriedNotes?: Readonly<Record<string, string>> | undefined
  isolated?: boolean | undefined
}

export interface CloseoutResult {
  id: string
  issue: string | null
  closed: boolean
  already?: boolean
  settlementNotice?: string | null
  closedCarried?: string[]
  skippedCarried?: string[]
}

/** Name skipped carried cards so a non-empty skip list cannot be read as all closed. */
export function formatSkippedCarriedNotice(ids: readonly string[] | undefined): string | null {
  if (!ids || ids.length === 0) return null
  return `skippedCarried (not closed): ${ids.join(', ')}`
}

function defaultArchive(root: string, id: string, { skipSpecs = false }: { skipSpecs?: boolean } = {}): void {
  const args = ['archive', id, '--yes']
  if (skipSpecs) args.push('--skip-specs')
  execFileSync(resolveCli(root), args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] })
}

function defaultIndex(root: string): void {
  fs.writeFileSync(path.join(root, 'openspec/changes/archive/INDEX.md'), renderArchiveIndex(root), 'utf8')
}

/** The active change's own closeout must be complete before the rename. */
function assertNoOpenTasks(root: string, id: string): void {
  const file = path.join(root, 'openspec/changes', id, 'tasks.md')
  if (!fs.existsSync(file)) throw new Error(`cannot archive ${id}: missing tasks.md`)
  const open = fs.readFileSync(file, 'utf8').split('\n').filter(line => /^\s*-\s*\[ \]/.test(line))
  if (open.length > 0) throw new Error(`cannot archive ${id}: ${open.length} open task box(es)`)
}

function archivedCard(card: Card | null): boolean {
  return (card?.file ?? '').includes(`${path.sep}_archive${path.sep}`)
}

const TEMPLATE_PLACEHOLDER_RE = /<card-id>|<observed failure>|<test title>|<file>|<reverse patch/i
const NEGATIVE_MUTATION_RE = /\b(pending|failed|todo|tbd|not run|not collected|unverified)\b|未采集|未跑/i

function normalizeCardId(raw: string): string {
  return raw.replaceAll('`', '').trim().replace(/\.md$/i, '')
}

export function isValidProveRedNote(text: string): boolean {
  const cleaned = text.replaceAll('`', '').trim()
  if (!cleaned || isGenericPlaceholder(cleaned) || TEMPLATE_PLACEHOLDER_RE.test(cleaned) || NEGATIVE_MUTATION_RE.test(cleaned)) {
    return false
  }
  return /backlog:prove-red/i.test(cleaned) && /\bRED\b/.test(cleaned) && /\bGREEN\b/.test(cleaned)
}

function extractBugProveRedNote(card: Card): string | null {
  const fmNote = (card.fm?.review_note ?? '').trim()
  if (fmNote && isValidProveRedNote(fmNote)) return fmNote
  const evidence = redGreenEvidence(card.text)
  const mutation = (evidence?.mutation ?? '').trim()
  if (mutation && isValidProveRedNote(mutation)) {
    return mutation.replaceAll('`', '').trim()
  }
  return null
}

function cardBelongsToChange(root: string, card: Card, changeId: string): boolean {
  if (card.pool === 'research') return false
  const raw = card.pool === 'bugs'
    ? (card.fm?.fix ?? card.header.fix ?? '')
    : (card.map?.carriedBy ?? '')
  const by = raw.replaceAll('`', '').trim()
  if (!by || /^(none|direct)$/i.test(by)) return false
  return by === changeId || resolveChange(root, by)?.id === changeId
}

/** Discover deduplicated carried issue and bug cards owned by a change (excluding the primary issue). */
export function carriedCards(root: string, changeId: string, primaryIssue: string | null = null): Card[] {
  const normalizedPrimary = primaryIssue ? normalizeCardId(primaryIssue) : null
  const seen = new Set<string>()
  const out: Card[] = []
  const add = (card: Card | null, requireOwnership = true): void => {
    if (!card || card.pool === 'research') return
    const id = card.id
    if (normalizedPrimary && normalizeCardId(id) === normalizedPrimary) return
    if (requireOwnership && !cardBelongsToChange(root, card, changeId)) return
    if (seen.has(id)) return
    seen.add(id)
    out.push(card)
  }

  for (const subdir of ['_backlog/issues', '_backlog/bugs'] as const) {
    const dir = path.join(root, subdir)
    if (!fs.existsSync(dir)) continue
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.md') || name === 'README.md') continue
      add(readCard(root, name.replace(/\.md$/, '')), true)
    }
  }

  const change = resolveChange(root, changeId)
  const proposalCandidates = [
    path.join(root, 'openspec/changes', changeId, 'proposal.md'),
    ...(change?.path ? [path.join(change.path, 'proposal.md')] : []),
  ]
  for (const proposalFile of proposalCandidates) {
    if (!fs.existsSync(proposalFile)) continue
    const decomp = section(fs.readFileSync(proposalFile, 'utf8'), 'Decomposition') ?? ''
    const rawCarried = field(decomp, 'carried_issues') ?? ''
    if (rawCarried && !/^none\b/i.test(rawCarried.trim())) {
      for (const token of rawCarried.split(/[,，\s]+/)) {
        const cleaned = normalizeCardId(token)
        if (!cleaned || /^none$/i.test(cleaned)) continue
        // Require explicit ownership (`map.carriedBy` / `fm.fix`) so a typo or stale
        // token in `carried_issues` can never close another change's card.
        add(readCard(root, cleaned), true)
      }
    }
    break
  }
  return out
}

function defaultStructureCheck(root: string): GateOutcome {
  const checks: Array<readonly [string, GateOutcome]> = [
    ['hygiene', checkHygiene(root)],
    ['terms', checkTerms(root)],
    ['rejected', checkRejected(root)],
  ]
  const errors: string[] = []
  for (const [name, out] of checks) {
    if (!out.ok) {
      for (const err of out.errors ?? []) errors.push(`${name}: ${err}`)
    }
  }
  return { ok: errors.length === 0, errors }
}

export function closeout(root: string, {
  id,
  skipSpecs = false,
  issue = null,
  close = false,
  review = null,
  reviewed = null,
  reviewer = null,
  note = null,
  date = null,
  now = new Date(),
  gateFn = checkOpenSpec,
  structureFn,
  archiveFn = defaultArchive,
  indexFn = defaultIndex,
  reviewFn = reviewErrors,
  changedFiles,
  carriedNotes,
  isolated = false,
}: CloseoutOptions): CloseoutResult {
  if (!id) throw new Error('missing change id')
  if (close && !issue) throw new Error('--close needs --issue <card-id>')
  const located = issue ? findCard(root, issue) : null
  if (issue && !located) throw new Error(`card not found: ${issue}`)
  const card = issue ? readCard(root, issue) : null
  const change = resolveChange(root, id)
  if (close && archivedCard(card)) {
    if (!change) throw new Error(`cannot close ${issue}: change not found: ${id}`)
    const named = namedChangesOf(card)
    if (named.length > 0 && !named.includes(change.id)) {
      throw new Error(`cannot close ${issue}: ${id} is not the change named by the card (${named.join(', ')})`)
    }
    return { id, issue, closed: false, already: true }
  }
  if (archivedCard(card)) {
    throw new Error(`cannot link ${issue}: card is archived; archived cards are history and are never rewritten`)
  }

  const activeChange = Boolean(change && !change.archived)
  const today = date ?? (now instanceof Date
    ? localDate(now)
    : localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate())))

  if (close) {
    if (!card) throw new Error(`cannot close without a card: ${issue}`)
    const expected = card.pool === 'bugs' ? '已落修' : '待落地'
    if (card.header.status !== expected) {
      throw new Error(`${issue} is ${card.header.status ?? 'missing'}; expected ${expected} before --close`)
    }
    if (!review) throw new Error('--close needs --review agent|user|skipped')
    const fields: Record<string, string | undefined> = {
      review,
      reviewed: reviewed ?? today,
      reviewer: reviewer ?? undefined,
      review_note: note ?? undefined,
    }
    const errors = reviewFn(root, card, fields)
    if (errors.length > 0) throw new Error(`review for ${issue}: ${errors.join('; ')}`)
    const named = namedChangesOf(card)
    const missing = named.filter(changeId => !resolveChange(root, changeId))
    if (missing.length > 0) throw new Error(`cannot close ${issue}: change not found: ${missing.join(', ')}`)
    const activeOther = named.filter((changeId) => {
      const found = resolveChange(root, changeId)
      return found && !found.archived && found.id !== change?.id
    })
    if (activeOther.length > 0) {
      throw new Error(`cannot close ${issue}: archive the other changes first: ${activeOther.join(', ')}`)
    }
  }

  // When archiving an active change, `indexFn(root)` regenerates INDEX.md
  // immediately after `archiveFn`. Skipping only the pre-archive staleness
  // check avoids a Catch-22 when the author just updated `openspec/rejected/`
  // (e.g. moving an entry to `## Superseded` before archiving).
  if (activeChange) {
    const bindingErrors = reviewBindingErrors(root, id, { isolated })
    if (bindingErrors.length > 0) throw new Error(`cannot archive ${id}: ${bindingErrors.join('; ')}`)
  }
  const gate = activeChange && gateFn === checkOpenSpec
    ? checkOpenSpec(root, { skipArchiveIndex: true })
    : gateFn(root)
  if (!gate.ok) throw new Error(`repository gate failed: ${(gate.errors ?? []).join('; ')}`)

  const runStructure = structureFn === undefined ? (gateFn === checkOpenSpec ? defaultStructureCheck : null) : structureFn
  if (runStructure) {
    const structure = runStructure(root)
    if (!structure.ok) throw new Error(`repository structure failed: ${(structure.errors ?? []).join('; ')}`)
  }

  let settlementNotice = null
  if (activeChange) {
    const sealedCollision = findPrunedChangeCollision(readOpenspecLedgerStrict(root), id, today)
    if (sealedCollision) {
      throw new Error(`cannot archive ${id}: collides with sealed archive entry ${sealedCollision}`)
    }
    assertNoOpenTasks(root, id)
    const activeDir = path.join(root, 'openspec/changes', id)
    const tasksText = fs.readFileSync(path.join(activeDir, 'tasks.md'), 'utf8')
    const proposalFile = path.join(activeDir, 'proposal.md')
    const proposalText = fs.existsSync(proposalFile) ? fs.readFileSync(proposalFile, 'utf8') : ''
    const metaFile = path.join(activeDir, '.openspec.yaml')
    const metaText = fs.existsSync(metaFile) ? fs.readFileSync(metaFile, 'utf8') : ''
    const diffFiles = changedFiles !== undefined ? changedFiles : resolveChangeModifiedFiles(root, activeDir)
    const conformsErrors = conformsToErrors(root, metaText, tasksText, { applied: true, changedFiles: diffFiles ?? [] })
    if (conformsErrors.length > 0) throw new Error(`cannot archive ${id}: ${conformsErrors.join('; ')}`)
    if (skipSpecs || /^skip_specs:\s*true/m.test(metaText)) {
      const skipErrors = skipSpecsRuntimeErrors(proposalText, tasksText, diffFiles ?? [], { root, metadata: metaText })
      if (skipErrors.length > 0) throw new Error(`cannot archive ${id}: ${skipErrors.join('; ')}`)
    }
    const manifest = changeFileManifest(tasksText, diffFiles)
    if (manifest.errors.length > 0) throw new Error(`cannot archive ${id}: ${manifest.errors.join('; ')}`)
    const impactErrors = impactReconciliationErrors(tasksText, manifest.files ?? diffFiles, { force: true, root })
    if (impactErrors.length > 0) throw new Error(`cannot archive ${id}: ${impactErrors.join('; ')}`)
    const designFile = path.join(activeDir, 'design.md')
    const designText = fs.existsSync(designFile) ? fs.readFileSync(designFile, 'utf8') : ''
    const revision = Number(/^x-schema-rev:\s*(\d+)/m.exec(metaText)?.[1] ?? 1)
    const stripHtml = (value: unknown): string => formatScalar(value).replace(/<!--[\s\S]*?-->/g, '')
    const focus = stripHtml(section(proposalText, 'Change Focus') ?? '')
    const routing = stripHtml(section(proposalText, 'Routing') ?? '')
    const seam = field(focus, 'seam')
    const changeClass = field(routing, 'class')
    const rejectedErrors = designRejectedErrors(root, designText, {
      changeId: id,
      revision,
      seam,
      changeClass,
      skipSpecs: skipSpecs || /^skip_specs:\s*true/m.test(metaText),
      enforcingArchive: true,
      proposalSupersededIds: proposalDeclaredSupersedes(proposalText),
    })
    if (rejectedErrors.length > 0) throw new Error(`cannot archive ${id}: ${rejectedErrors.join('; ')}`)
    if ((diffFiles ?? []).some(file => file.startsWith('packages/bizsim-pack/'))) {
      settlementNotice = 'pack changed: run `pnpm verify:closeout` (`pnpm verify --strict-warnings && pnpm test:spec && pnpm test:e2e`, plus UI checks when applicable; CI owns `pnpm test:mutants`; `pnpm test:coverage` is opt-in manual / `release:preflight` default, disabled in CI per R-053; `pnpm export-dist` and `pnpm test:mutants --record-baseline` settle at release)'
    }
    archiveFn(root, id, { skipSpecs })
    indexFn(root)
    const statusFile = path.join(root, 'openspec/changes/archive/STATUS.md')
    if (fs.existsSync(statusFile)) {
      const gaps = statusAuditErrors(root)
      if (gaps.length > 0) {
        process.stderr.write(`archive status: update openspec/changes/archive/STATUS.md — ${gaps.join('; ')}\n`)
      }
    }
  }

  const closedCarried: string[] = []
  const skippedCarried: string[] = []
  if (issue) {
    if (close) {
      const status = card?.pool === 'bugs' ? '已修' : '已结'
      moveCard(root, {
        id: issue,
        status,
        change: id,
        archive: true,
        review,
        reviewed: reviewed ?? today,
        reviewer,
        note,
        date: today,
      })
      for (const carried of carriedCards(root, id, issue)) {
        if (archivedCard(carried)) continue
        const carriedId = path.basename(carried.file).replace(/\.md$/, '')
        if (carried.pool === 'bugs') {
          if (carried.header.status !== '已落修') {
            skippedCarried.push(carriedId)
            process.stderr.write(`carried bug ${carriedId} not closed: status is ${carried.header.status ?? 'missing'}, expected 已落修\n`)
            continue
          }
          // R-050: never inherit the primary card's generic note for a carried bug card.
          const explicitNote = (carriedNotes?.[carriedId] ?? '').trim()
          const perCardNote = explicitNote ? (isValidProveRedNote(explicitNote) ? explicitNote : null) : extractBugProveRedNote(carried)
          if (!perCardNote) {
            skippedCarried.push(carriedId)
            process.stderr.write(`carried bug ${carriedId} not closed: missing valid per-card backlog:prove-red RED/GREEN evidence (R-050)\n`)
            continue
          }
          try {
            moveCard(root, {
              id: carriedId,
              status: '已修',
              change: id,
              archive: true,
              review,
              reviewed: reviewed ?? today,
              reviewer,
              note: perCardNote,
              date: today,
            })
            closedCarried.push(carriedId)
          } catch (error) {
            skippedCarried.push(carriedId)
            process.stderr.write(`carried bug ${carriedId} not closed: ${errorMessageOf(error)}\n`)
          }
          continue
        }
        try {
          moveCard(root, {
            id: carriedId,
            status: '已结',
            change: id,
            archive: true,
            review,
            reviewed: reviewed ?? today,
            reviewer,
            note,
            date: today,
          })
          closedCarried.push(carriedId)
        } catch (error) {
          skippedCarried.push(carriedId)
          process.stderr.write(`carried card ${carriedId} not closed: ${errorMessageOf(error)}\n`)
        }
      }
    } else {
      linkCard(root, { id: issue, change: id, date: today })
    }
  }
  return { id, issue, closed: close, settlementNotice, closedCarried, skippedCarried }
}

/** Build a bounded worktree name (`<= 64` chars) conforming to `tools/dev/worktree.ts` `NAME_RE`. */
export function isolatedWorktreeName(id: string, pid: number = process.pid): string {
  const sanitized = id.replace(/[^a-z0-9_-]/gi, '-')
  const suffix = `-${pid}`
  const prefix = 'archive-'
  const maxSlug = 64 - prefix.length - suffix.length
  if (sanitized.length <= maxSlug) return `${prefix}${sanitized}${suffix}`
  const hash = crypto.createHash('sha256').update(id).digest('hex').slice(0, 8)
  const head = sanitized.slice(0, Math.max(1, maxSlug - hash.length - 1)).replace(/-+$/, '')
  return `${prefix}${head}-${hash}${suffix}`
}

/** Run `assertDocMapsGreen` unless a valid byte-digest `doc-maps` receipt exists. */
export function runDocMapsGuardWithReceipt(
  storeRoot: string,
  guardRoot: string,
  noCache: boolean,
): boolean {
  const bypassed = isCacheBypassed({ noCache })
  const docMapsDigests = bypassed ? null : computeCloseoutDigests(guardRoot)
  if (bypassed || !hasCommandReceipt(guardRoot, DOC_MAPS_RECEIPT_KEY, { digests: docMapsDigests, storeRoot })) {
    assertDocMapsGreen({ root: guardRoot })
    if (!bypassed) recordCommandReceipt(guardRoot, DOC_MAPS_RECEIPT_KEY, { digests: docMapsDigests, storeRoot })
    return false
  }
  process.stdout.write(`openspec:archive: receipt hit: ${DOC_MAPS_RECEIPT_KEY}\n`)
  return true
}

function main(): void {
  const [id, ...rest] = process.argv.slice(2)
  if (!id || id.startsWith('-')) {
    console.error('usage: node tools/openspec/archive-change.ts <change-id> [--skip-specs] [--isolated] [--no-cache] [--issue <card-id>] [--close --review agent|user|skipped --reviewer <who> --note <why>]')
    process.exit(2)
  }
  const isolated = rest.includes('--isolated')
  const noCache = rest.includes('--no-cache')
  const root = repoRoot()
  let isolatedName: string | null = null
  const prevScope = process.env.BSIM_CHANGE_SCOPE
  try {
    let guardRoot = root
    let changedFiles: string[] | undefined
    if (isolated) {
      isolatedName = isolatedWorktreeName(id, process.pid)
      const wt = createWorktree(root, isolatedName, { ref: 'HEAD' })
      guardRoot = wt.path
      process.env.BSIM_CHANGE_SCOPE = 'committed'
      const activeDir = path.join(root, 'openspec/changes', id)
      if (fs.existsSync(activeDir)) {
        changedFiles = resolveChangeModifiedFiles(root, activeDir, { scope: 'committed' }) ?? undefined
      }
    }
    // A change may add a source module or a requirement; the archive must not
    // rename it while its map row is missing (the tree would be red afterwards,
    // when the author has moved on). Under `--isolated`, the guard runs in a
    // clean worktree and `BSIM_CHANGE_SCOPE=committed` scopes `checkOpenSpec`
    // so foreign untracked/dirty WIP cannot poison the archive.
    runDocMapsGuardWithReceipt(root, guardRoot, noCache)
    const result = closeout(root, {
      id,
      skipSpecs: rest.includes('--skip-specs'),
      issue: flag(rest, '--issue'),
      close: rest.includes('--close'),
      review: flag(rest, '--review'),
      reviewed: flag(rest, '--reviewed'),
      reviewer: flag(rest, '--reviewer'),
      note: flag(rest, '--note'),
      isolated,
      ...(changedFiles !== undefined ? { changedFiles } : {}),
    })
    process.stdout.write(`archived ${result.id}${result.issue ? `; card ${result.issue} ${result.closed ? 'closed' : 'linked'}` : ''}${result.already ? ' (already archived)' : ''}\n`)
    if (result.settlementNotice) process.stdout.write(`note: ${result.settlementNotice}\n`)
    const skippedNotice = formatSkippedCarriedNotice(result.skippedCarried)
    if (skippedNotice) process.stdout.write(`${skippedNotice}\n`)
  } catch (error) {
    process.stderr.write(`openspec:archive: ${errorMessageOf(error)}\n`)
    process.exitCode = 2
  } finally {
    if (isolated) {
      if (prevScope === undefined) delete process.env.BSIM_CHANGE_SCOPE
      else process.env.BSIM_CHANGE_SCOPE = prevScope
    }
    if (isolatedName) {
      try {
        cleanWorktree(root, isolatedName)
      } catch {
        // Best-effort cleanup; stale worktrees can also be pruned via `pnpm wt clean --stale`.
      }
    }
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
