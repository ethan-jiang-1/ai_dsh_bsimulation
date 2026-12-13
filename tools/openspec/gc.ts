#!/usr/bin/env node
/**
 * Deterministic fail-closed garbage collector for `openspec/changes/archive/`.
 *
 *   pnpm openspec:gc [--dry-run | --apply] [--keep 50] [--release-tag <tag>]
 *                    [--now YYYY-MM-DD] [--json]
 *
 * Keeps the newest `keep` change directories on disk (`--keep 50` default),
 * seals older metadata, tombstones, and redirect hits into `ledger.json`
 * anchored to `HEAD` (`parentSha`), removes sealed dirs via `git rm -r`,
 * and regenerates `INDEX.md`. Defaults to `--dry-run`.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { statusAuditErrors } from '../../checks/gates/archive-status.ts'
import { carrierFiles, forEachMarkdownLink } from '../../checks/gates/docs-links.ts'
import { errorMessage, localDate, repoRoot, resolveChange } from '../../checks/gates/lib.ts'
import { removedRequirementErrors } from '../../checks/gates/openspec.ts'
import { extractRedirectHits, readRedirectOlds } from '../../checks/gates/surface.ts'
import { auditArchive } from '../../probes/analyze/archive.ts'
import { extractChangeDirFacts, namedChangesOf, readCard } from '../backlog/card.ts'
import { defaultCliIo, executeCli, type CliIo } from '../lib/cli-flags.ts'
import { renderArchiveIndex } from './archive-index.ts'
import {
  OPENSPEC_ARCHIVE_REL,
  OPENSPEC_DEFAULT_KEEP,
  createEmptyOpenspecLedger,
  extractRetiredRequirementsFromChange,
  openspecArchiveLedgerErrors,
  readOpenspecLedger,
  writeOpenspecLedger,
  type OpenspecArchiveLedger,
  type OpenspecLedgerEpoch,
} from './archive-ledger.ts'

/** Options controlling `runOpenspecGc`. */
export interface OpenspecGcOptions {
  apply?: boolean | undefined
  keep?: number | undefined
  releaseTag?: string | undefined
  now?: string | undefined
}

/** One blocked candidate reported by fail-closed GC reference/pre-flight guards. */
export interface BlockedCandidate {
  dir: string
  reason: string
}

/** Structured report returned by `runOpenspecGc`. */
export interface OpenspecGcResult {
  mode: 'dry-run' | 'apply'
  now: string
  keep: number
  totalDirs: number
  keptDirs: number
  epochId?: string
  parentSha?: string
  candidates: string[]
  pruned: string[]
  blocked: BlockedCandidate[]
}

interface ParsedGcCli {
  apply: boolean
  keep: number
  releaseTag: string | undefined
  now: string
  json: boolean
  help: boolean
}

const USAGE = `Usage: pnpm openspec:gc [options]
  --dry-run            Preview candidates without touching files (default)
  --apply              Seal ledger.json, run git rm -r, and regenerate INDEX.md
  --keep <N>           Retain newest N change directories (default ${OPENSPEC_DEFAULT_KEEP})
  --release-tag <tag>  Optional release tag metadata stored on the sealed epoch
  --now YYYY-MM-DD     Override calendar date (default local today)
  --json               Print machine-readable JSON output
  -h, --help           Show this help`

const GIT_RM_CHUNK = 40
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function containsToken(text: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^A-Za-z0-9-])${escaped}([^A-Za-z0-9-]|$)`).test(text)
}

/** Parse CLI flags for `pnpm openspec:gc`. */
export function parseGcArgs(argv: readonly string[]): ParsedGcCli {
  const args = argv[0] === '--' ? argv.slice(1) : argv
  let apply = false
  let keep = OPENSPEC_DEFAULT_KEEP
  let releaseTag: string | undefined
  let now = localDate()
  let json = false
  let help = false

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    switch (arg) {
      case '--':
        continue
      case '-h':
      case '--help':
        help = true
        break
      case '--dry-run':
        apply = false
        break
      case '--apply':
        apply = true
        break
      case '--json':
        json = true
        break
      case '--keep': {
        const parsed = Number(args[++i])
        if (!Number.isInteger(parsed) || parsed < 1) throw new Error('--keep must be a positive integer')
        keep = parsed
        break
      }
      case '--release-tag': {
        const nextTag = args[++i]
        if (!nextTag || nextTag.startsWith('--')) throw new Error('missing value for --release-tag')
        releaseTag = nextTag.trim()
        break
      }
      case '--now': {
        const nextNow = args[++i] ?? ''
        if (!isValidIsoDate(nextNow)) throw new Error('--now must be a valid YYYY-MM-DD')
        now = nextNow
        break
      }
      default:
        throw new Error(`unknown argument: ${arg}`)
    }
  }
  return { apply, keep, releaseTag, now, json, help }
}

function listArchiveChangeDirs(root: string): string[] {
  const archiveDir = path.join(root, OPENSPEC_ARCHIVE_REL)
  if (!fs.existsSync(archiveDir)) return []
  return fs.readdirSync(archiveDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
    .map(entry => entry.name)
    .sort()
}

function collectFilesInDir(dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) collectFilesInDir(full, out)
    else if (entry.isFile()) out.push(full)
  }
}

function scanActiveReferences(root: string, candidateSet: ReadonlySet<string>): BlockedCandidate[] {
  const blocked = new Map<string, string>()
  const addBlock = (dir: string, reason: string): void => {
    if (!blocked.has(dir)) blocked.set(dir, reason)
  }

  // Guard 1a: active _backlog/{issues,bugs} cards
  for (const pool of ['issues', 'bugs'] as const) {
    const poolDir = path.join(root, '_backlog', pool)
    if (!fs.existsSync(poolDir)) continue
    for (const name of fs.readdirSync(poolDir)) {
      if (!name.endsWith('.md') || name === 'README.md') continue
      const cardId = name.replace(/\.md$/, '')
      const relCard = `_backlog/${pool}/${name}`
      const card = readCard(root, cardId)
      if (!card) continue
      const refs = new Set<string>(namedChangesOf(card))
      if (card.header.fix && !/^(none|direct)$/i.test(card.header.fix)) refs.add(card.header.fix)
      for (const ref of refs) {
        const resolved = resolveChange(root, ref)
        if (resolved && candidateSet.has(resolved.name)) {
          addBlock(resolved.name, `referenced by active card ${relCard}`)
        }
      }
      for (const cand of candidateSet) {
        if (containsToken(card.text, cand)) addBlock(cand, `referenced by active card ${relCard}`)
      }
    }
  }

  // Guard 1b: active openspec/changes/<active>/
  const changesDir = path.join(root, 'openspec/changes')
  if (fs.existsSync(changesDir)) {
    for (const entry of fs.readdirSync(changesDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === 'archive' || entry.name.startsWith('.')) continue
      const files: string[] = []
      collectFilesInDir(path.join(changesDir, entry.name), files)
      for (const file of files) {
        const rel = path.relative(root, file).replaceAll('\\', '/')
        const text = fs.readFileSync(file, 'utf8')
        for (const cand of candidateSet) {
          if (containsToken(text, cand)) addBlock(cand, `referenced by active change ${rel}`)
        }
      }
    }
  }

  // Guard 2: live Markdown links (including top-level archive docs except generated INDEX.md) or inline paths into archive/<dir>
  const archiveAbs = path.resolve(root, OPENSPEC_ARCHIVE_REL)
  for (const file of carrierFiles(root)) {
    const rel = path.relative(root, file).replaceAll('\\', '/')
    if (rel === `${OPENSPEC_ARCHIVE_REL}/INDEX.md` || rel.startsWith('_backlog/_archive/')) continue
    if (rel.startsWith(`${OPENSPEC_ARCHIVE_REL}/`) && rel.slice(`${OPENSPEC_ARCHIVE_REL}/`.length).includes('/')) continue
    const text = fs.readFileSync(file, 'utf8')
    forEachMarkdownLink(text, (rawTarget) => {
      if (!rawTarget) return
      const resolved = path.resolve(path.dirname(file), rawTarget)
      const relToArchive = path.relative(archiveAbs, resolved).replaceAll('\\', '/')
      if (!relToArchive || relToArchive.startsWith('..')) return
      const dirName = relToArchive.split('/')[0] ?? ''
      if (candidateSet.has(dirName)) addBlock(dirName, `referenced by live Markdown link in ${rel}`)
    }, false)
    for (const match of text.matchAll(/`(?:openspec\/)?changes\/archive\/([^/`\s]+)/g)) {
      const dirName = match[1] ?? ''
      if (candidateSet.has(dirName)) addBlock(dirName, `referenced by live inline path in ${rel}`)
    }
  }

  return [...blocked.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([dir, reason]) => ({ dir, reason }))
}

function preflightErrors(root: string): string[] {
  const errors: string[] = [...openspecArchiveLedgerErrors(root)]
  for (const item of auditArchive(root)) {
    for (const err of item.errors) errors.push(`auditArchive(${item.name}): ${err}`)
  }
  for (const err of statusAuditErrors(root)) errors.push(`archive status: ${err}`)
  for (const err of removedRequirementErrors(root)) errors.push(err)
  return errors
}

function verifyCandidatesCommittedClean(root: string, candidates: readonly string[]): void {
  if (!fs.existsSync(path.join(root, '.git'))) {
    throw new Error('openspec:gc --apply requires a git repository')
  }
  for (const dir of candidates) {
    const rel = `${OPENSPEC_ARCHIVE_REL}/${dir}`
    const tracked = execFileSync('git', ['ls-files', '--', rel], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
    if (!tracked) {
      throw new Error(`refusing openspec:gc --apply on uncommitted directory: ${rel}`)
    }
    const dirty = execFileSync('git', ['status', '--porcelain', '-uall', '--', rel], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
    if (dirty) {
      throw new Error(`refusing openspec:gc --apply on dirty archive directory ${rel}: ${dirty}`)
    }
  }
}

function nextEpochId(existing: readonly OpenspecLedgerEpoch[], now: string): string {
  let seq = 1
  const used = new Set(existing.map(ep => ep.id))
  while (used.has(`${now}-${String(seq).padStart(2, '0')}`)) seq += 1
  return `${now}-${String(seq).padStart(2, '0')}`
}

function appendSealedEpoch(
  root: string,
  ledger: OpenspecArchiveLedger,
  candidates: readonly string[],
  parentSha: string,
  now: string,
  releaseTag?: string,
): OpenspecArchiveLedger {
  const epochId = nextEpochId(ledger.epochs, now)
  const redirectOlds = readRedirectOlds(root)
  const coveredSet = new Set(ledger.coveredRedirects)
  const retiredMap = new Map<string, { removed: Set<string>; renamedFrom: Set<string> }>()
  for (const [cap, reqs] of Object.entries(ledger.retiredRequirements)) {
    retiredMap.set(cap, {
      removed: new Set(reqs.removed),
      renamedFrom: new Set(reqs.renamedFrom),
    })
  }
  const prunedChanges = { ...ledger.prunedChanges }
  const dates: string[] = []

  for (const dirName of candidates) {
    const absDir = path.join(root, OPENSPEC_ARCHIVE_REL, dirName)
    const facts = extractChangeDirFacts(root, absDir)
    prunedChanges[dirName] = {
      epoch: epochId,
      class: facts.class,
      skipSpecs: facts.skipSpecs,
      hasDelta: facts.hasDelta,
      guarded: facts.independentReviewRequired,
    }
    const dateMatch = /^(\d{4}-\d{2}-\d{2})-/.exec(dirName)
    dates.push(dateMatch?.[1] ?? now)

    const extracted = extractRetiredRequirementsFromChange(absDir)
    for (const [cap, tombstones] of Object.entries(extracted)) {
      let bucket = retiredMap.get(cap)
      if (!bucket) {
        bucket = { removed: new Set(), renamedFrom: new Set() }
        retiredMap.set(cap, bucket)
      }
      for (const req of tombstones.removed) bucket.removed.add(req)
      for (const req of tombstones.renamedFrom) bucket.renamedFrom.add(req)
    }

    const mdFiles: string[] = []
    collectFilesInDir(absDir, mdFiles)
    for (const mdFile of mdFiles) {
      if (!mdFile.endsWith('.md')) continue
      for (const hit of extractRedirectHits(fs.readFileSync(mdFile, 'utf8'), redirectOlds)) {
        coveredSet.add(hit)
      }
    }
  }

  dates.sort()
  const retiredRequirements: OpenspecArchiveLedger['retiredRequirements'] = {}
  for (const cap of [...retiredMap.keys()].sort()) {
    const bucket = retiredMap.get(cap)
    if (!bucket) continue
    retiredRequirements[cap] = {
      removed: [...bucket.removed].sort(),
      renamedFrom: [...bucket.renamedFrom].sort(),
    }
  }

  return {
    schema: ledger.schema,
    epochs: [
      ...ledger.epochs,
      {
        id: epochId,
        date: now,
        parentSha,
        ...(releaseTag ? { releaseTag } : {}),
        fromDate: dates[0] ?? now,
        toDate: dates.at(-1) ?? now,
        count: candidates.length,
      },
    ],
    retiredRequirements,
    coveredRedirects: [...coveredSet].sort(),
    prunedChanges,
  }
}

function removeSealedDirsFromGit(root: string, dirs: readonly string[]): void {
  const relDirs = dirs.map(dir => `${OPENSPEC_ARCHIVE_REL}/${dir}`)
  for (let i = 0; i < relDirs.length; i += GIT_RM_CHUNK) {
    execFileSync('git', ['rm', '-r', '-q', '-f', '--', ...relDirs.slice(i, i + GIT_RM_CHUNK)], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  }
  for (const rel of relDirs) {
    const abs = path.join(root, rel)
    if (fs.existsSync(abs)) fs.rmSync(abs, { recursive: true, force: true })
  }
}

/** Run OpenSpec archive garbage collection in dry-run (default) or fail-closed apply mode. */
export function runOpenspecGc(root: string, opts: OpenspecGcOptions = {}): OpenspecGcResult {
  const apply = Boolean(opts.apply)
  const keep = opts.keep ?? OPENSPEC_DEFAULT_KEEP
  if (!Number.isInteger(keep) || keep < 1) throw new Error('--keep must be a positive integer')
  const now = opts.now ?? localDate()
  if (!isValidIsoDate(now)) throw new Error('--now must be a valid YYYY-MM-DD')

  const shellErrors = openspecArchiveLedgerErrors(root)
  if (shellErrors.length > 0) {
    throw new Error(`openspec:gc aborted by archive integrity check:\n- ${shellErrors.join('\n- ')}`)
  }

  const dirs = listArchiveChangeDirs(root)
  const pruneCount = Math.max(0, dirs.length - keep)
  const candidates = dirs.slice(0, pruneCount)

  if (candidates.length === 0) {
    return {
      mode: apply ? 'apply' : 'dry-run',
      now,
      keep,
      totalDirs: dirs.length,
      keptDirs: dirs.length,
      candidates: [],
      pruned: [],
      blocked: [],
    }
  }

  const blocked = scanActiveReferences(root, new Set(candidates))
  if (!apply) {
    return {
      mode: 'dry-run',
      now,
      keep,
      totalDirs: dirs.length,
      keptDirs: dirs.length - candidates.length,
      candidates,
      pruned: [],
      blocked,
    }
  }

  if (blocked.length > 0) {
    const detail = blocked.map(b => `${b.dir} (${b.reason})`).join('; ')
    throw new Error(`openspec:gc --apply blocked by live references: ${detail}`)
  }

  const preflight = preflightErrors(root)
  if (preflight.length > 0) {
    throw new Error(`openspec:gc --apply aborted by pre-flight gate errors:\n- ${preflight.slice(0, 10).join('\n- ')}`)
  }

  verifyCandidatesCommittedClean(root, candidates)
  const parentSha = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()

  const baseLedger = readOpenspecLedger(root) ?? createEmptyOpenspecLedger()
  const updatedLedger = appendSealedEpoch(root, baseLedger, candidates, parentSha, now, opts.releaseTag)
  writeOpenspecLedger(root, updatedLedger)
  removeSealedDirsFromGit(root, candidates)
  fs.writeFileSync(path.join(root, OPENSPEC_ARCHIVE_REL, 'INDEX.md'), renderArchiveIndex(root), 'utf8')

  const postErrors = [...openspecArchiveLedgerErrors(root), ...statusAuditErrors(root)]
  if (postErrors.length > 0) {
    throw new Error(`openspec:gc post-apply invariant failed: ${postErrors.join('; ')}`)
  }

  const epochId = updatedLedger.epochs.at(-1)?.id
  return {
    mode: 'apply',
    now,
    keep,
    totalDirs: dirs.length,
    keptDirs: dirs.length - candidates.length,
    ...(epochId ? { epochId } : {}),
    parentSha,
    candidates,
    pruned: candidates,
    blocked: [],
  }
}

/** Format human-readable output for `pnpm openspec:gc`. */
export function formatGcResult(res: OpenspecGcResult): string {
  const lines = [
    `openspec:gc (${res.mode}) — now=${res.now}, keep=${res.keep}`,
    `  dirs: total=${res.totalDirs} candidates=${res.candidates.length} pruned=${res.pruned.length} kept=${res.keptDirs}`,
  ]
  if (res.epochId && res.parentSha) {
    lines.push(`  epoch: ${res.epochId} parentSha=${res.parentSha}`)
  }
  for (const item of res.blocked) {
    lines.push(`  blocked: ${item.dir} (${item.reason})`)
  }
  return `${lines.join('\n')}\n`
}

/** CLI runner for `pnpm openspec:gc`; returns exit code (`0` pass, `1` guard/runtime failure, `2` bad args). */
export function runGcCli(argv: readonly string[], io: CliIo = defaultCliIo(), root: string = repoRoot()): number {
  return executeCli(
    'openspec:gc',
    USAGE,
    argv,
    io,
    parseGcArgs,
    (opts) => {
      const result = runOpenspecGc(root, {
        apply: opts.apply,
        keep: opts.keep,
        releaseTag: opts.releaseTag,
        now: opts.now,
      })
      io.stdout.write(opts.json ? `${JSON.stringify(result, null, 2)}\n` : formatGcResult(result))
      return 0
    },
    errorMessage,
  )
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) process.exitCode = runGcCli(process.argv.slice(2))
