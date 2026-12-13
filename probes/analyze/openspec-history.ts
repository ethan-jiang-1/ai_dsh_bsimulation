#!/usr/bin/env node
/**
 * Read-only L0/L1/L2 OpenSpec change archive lookup probe.
 *
 *   pnpm openspec:history <id> [--file <rel>] [--list] [--json]
 *
 * Searches active `openspec/changes/` and hot `openspec/changes/archive/` first,
 * then resolves sealed changes from `openspec/changes/archive/ledger.json`
 * via `git show <parentSha>:<path>`.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { exitOnEpipe } from './cli-io.ts'
import { errorMessage, repoRoot } from '../../checks/gates/lib.ts'
import { defaultCliIo, executeCli, type CliIo } from '../../tools/lib/cli-flags.ts'
import {
  OPENSPEC_ARCHIVE_REL,
  OPENSPEC_LEDGER_REL,
  lookupPrunedChange,
  readOpenspecLedger,
  type OpenspecLedgerEpoch,
} from '../../tools/openspec/archive-ledger.ts'

/** Options for `resolveOpenspecHistory`. */
export interface OpenspecHistoryOptions {
  file?: string | undefined
  list?: boolean | undefined
}

/** Lookup result returned by `resolveOpenspecHistory`. */
export interface OpenspecHistoryResult {
  id: string
  changeDir: string
  source: 'active' | 'hot' | 'git-history'
  path: string
  files?: string[]
  content?: string
  epochId?: string
  parentSha?: string
}

interface ParsedHistoryCli {
  id: string | null
  file: string | undefined
  list: boolean
  json: boolean
  help: boolean
}

const USAGE = `Usage: pnpm openspec:history <change-id> [--file <rel>] [--list] [--json]
  --file <rel>  Read a specific file inside the change directory (default: proposal.md)
  --list        List tracked/on-disk files inside the change directory
  --json        Emit machine-readable JSON output
  -h, --help    Show this help`

/** Parse CLI arguments for `pnpm openspec:history`. */
export function parseArgs(argv: readonly string[]): ParsedHistoryCli {
  const args = argv[0] === '--' ? argv.slice(1) : argv
  let id: string | null = null
  let file: string | undefined
  let list = false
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
      case '--json':
        json = true
        break
      case '--list':
        list = true
        break
      case '--file': {
        const nextVal = args[++i]
        if (!nextVal || nextVal.startsWith('--')) throw new Error('missing value for --file')
        file = nextVal
        break
      }
      default:
        if (arg.startsWith('--')) throw new Error(`unknown argument: ${arg}`)
        if (id !== null) throw new Error(`unexpected extra argument: ${arg}`)
        id = arg
    }
  }
  return { id, file, list, json, help }
}

function safeChangeRelFile(rawFile: string | undefined): string {
  const raw = rawFile ?? 'proposal.md'
  if (raw.includes('\0')) throw new Error(`--file escapes change directory: ${raw}`)
  const target = raw.replaceAll('\\', '/').trim()
  if (!target || target.startsWith('/') || /^[A-Za-z]:/.test(target)) {
    throw new Error(`--file escapes change directory: ${rawFile ?? ''}`)
  }
  const normalized = path.posix.normalize(target)
  if (normalized === '.' || normalized === '..' || normalized.startsWith('../')) {
    throw new Error(`--file escapes change directory: ${rawFile ?? ''}`)
  }
  return normalized
}

function collectDiskFiles(dir: string, base: string, out: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    const rel = base ? path.posix.join(base, entry.name) : entry.name
    if (entry.isDirectory()) collectDiskFiles(full, rel, out)
    else if (entry.isFile()) out.push(rel)
  }
}

function readLocalChange(
  changeAbs: string,
  changeRel: string,
  changeDir: string,
  source: 'active' | 'hot',
  cleanId: string,
  targetRel: string,
  listOnly: boolean,
): OpenspecHistoryResult {
  const files: string[] = []
  collectDiskFiles(changeAbs, '', files)
  files.sort()
  if (listOnly) {
    return { id: cleanId, changeDir, source, path: changeRel, files }
  }
  const absTarget = path.resolve(changeAbs, targetRel)
  const relCheck = path.relative(path.resolve(changeAbs), absTarget)
  if (!relCheck || relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
    throw new Error(`--file escapes change directory: ${targetRel}`)
  }
  if (!fs.existsSync(absTarget) || !fs.statSync(absTarget).isFile()) {
    throw new Error(`missing file ${targetRel} in ${changeRel}`)
  }
  return {
    id: cleanId,
    changeDir,
    source,
    path: `${changeRel}/${targetRel}`,
    content: fs.readFileSync(absTarget, 'utf8'),
  }
}

function readGitShow(root: string, sha: string, repoRel: string): string {
  try {
    return execFileSync('git', ['show', `${sha}:${repoRel}`], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 8 * 1024 * 1024,
    })
  } catch (error) {
    const detail = errorMessage(error)
    throw new Error(`cannot read ${repoRel} at ${sha} (missing file or shallow clone lacks epoch commit): ${detail}`)
  }
}

function listGitTree(root: string, sha: string, dirRel: string): string[] {
  try {
    const out = execFileSync('git', ['ls-tree', '-r', '--name-only', sha, '--', dirRel], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
    if (!out) return []
    const prefix = `${dirRel}/`
    return out.split('\n')
      .map(line => (line.startsWith(prefix) ? line.slice(prefix.length) : line))
      .filter(Boolean)
      .sort()
  } catch (error) {
    throw new Error(`cannot list ${dirRel} at ${sha} (shallow clone or missing commit): ${errorMessage(error)}`)
  }
}

function findEpoch(epochs: readonly OpenspecLedgerEpoch[], epochId: string): OpenspecLedgerEpoch | null {
  return epochs.find(ep => ep.id === epochId) ?? null
}

function cleanChangeQuery(rawId: string): string {
  if (rawId.includes('\0')) throw new Error(`invalid change id: ${rawId}`)
  const slashed = rawId.replaceAll('\\', '/').trim().replace(/\/+$/, '')
  if (!slashed) throw new Error('missing change id')
  if (slashed === '.' || slashed === '..' || /^[A-Za-z]:/.test(slashed) || slashed.split('/').some(seg => seg === '..')) {
    throw new Error(`invalid change id: ${rawId}`)
  }
  const clean = path.posix.basename(slashed).replace(/`+/g, '')
  if (!clean || clean === '.' || clean === '..' || clean.includes('/') || clean.includes('\\')) {
    throw new Error(`invalid change id: ${rawId}`)
  }
  return clean
}

function isContainedNonSymlinkDir(parentDir: string, childDir: string): boolean {
  const resolvedParent = path.resolve(parentDir)
  const resolvedChild = path.resolve(childDir)
  if (path.dirname(resolvedChild) !== resolvedParent) return false
  try {
    const stat = fs.lstatSync(resolvedChild)
    return !stat.isSymbolicLink() && stat.isDirectory()
  } catch {
    return false
  }
}

/** Resolve an active, hot-archived, or Git-sealed OpenSpec change by full name or un-dated stem. */
export function resolveOpenspecHistory(
  root: string,
  rawId: string,
  opts: OpenspecHistoryOptions = {},
): OpenspecHistoryResult {
  const cleanId = cleanChangeQuery(rawId)
  const targetRel = safeChangeRelFile(opts.file)
  const listOnly = Boolean(opts.list)

  const changesRoot = path.join(root, 'openspec/changes')
  if (cleanId !== 'archive') {
    const activeRel = `openspec/changes/${cleanId}`
    const activeAbs = path.join(changesRoot, cleanId)
    if (isContainedNonSymlinkDir(changesRoot, activeAbs)) {
      return readLocalChange(activeAbs, activeRel, cleanId, 'active', cleanId, targetRel, listOnly)
    }
  }

  const archiveAbs = path.join(root, OPENSPEC_ARCHIVE_REL)
  if (fs.existsSync(archiveAbs) && !fs.lstatSync(archiveAbs).isSymbolicLink()) {
    const hotDirs = fs.readdirSync(archiveAbs, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
      .map(entry => entry.name)
      .sort()
    const hotMatch = hotDirs.find(name => name === cleanId)
      ?? hotDirs.find(name => /^\d{4}-\d{2}-\d{2}-/.test(name) && name.slice(11) === cleanId)
    if (hotMatch) {
      const hotRel = `${OPENSPEC_ARCHIVE_REL}/${hotMatch}`
      const hotAbs = path.join(archiveAbs, hotMatch)
      if (isContainedNonSymlinkDir(archiveAbs, hotAbs)) {
        return readLocalChange(hotAbs, hotRel, hotMatch, 'hot', cleanId, targetRel, listOnly)
      }
    }
  }

  const ledger = readOpenspecLedger(root)
  const sealed = lookupPrunedChange(ledger, cleanId)
  if (!sealed || !ledger) {
    throw new Error(`change not found: ${cleanId} (not in active changes, hot archive, or ${OPENSPEC_LEDGER_REL})`)
  }
  const epoch = findEpoch(ledger.epochs, sealed.record.epoch)
  if (!epoch) {
    throw new Error(`ledger epoch ${sealed.record.epoch} missing for ${sealed.name}`)
  }

  const sealedRel = `${OPENSPEC_ARCHIVE_REL}/${sealed.name}`
  if (listOnly) {
    const files = listGitTree(root, epoch.parentSha, sealedRel)
    return {
      id: cleanId,
      changeDir: sealed.name,
      source: 'git-history',
      path: sealedRel,
      files,
      epochId: epoch.id,
      parentSha: epoch.parentSha,
    }
  }

  const fileRel = `${sealedRel}/${targetRel}`
  return {
    id: cleanId,
    changeDir: sealed.name,
    source: 'git-history',
    path: fileRel,
    content: readGitShow(root, epoch.parentSha, fileRel),
    epochId: epoch.id,
    parentSha: epoch.parentSha,
  }
}

/** CLI runner for `pnpm openspec:history`; returns `0` on hit, `1` when missing/unreadable, `2` on invalid args. */
export function runCli(argv: readonly string[], io: CliIo = defaultCliIo(), root: string = repoRoot()): number {
  return executeCli(
    'openspec:history',
    USAGE,
    argv,
    io,
    (args) => {
      const parsed = parseArgs(args)
      if (!parsed.help && !parsed.id) throw new Error('missing <change-id>')
      return parsed
    },
    (opts) => {
      const res = resolveOpenspecHistory(root, opts.id ?? '', { file: opts.file, list: opts.list })
      if (opts.json) {
        io.stdout.write(`${JSON.stringify(res, null, 2)}\n`)
        return 0
      }
      if (res.files) {
        io.stdout.write(`${res.files.join('\n')}${res.files.length > 0 ? '\n' : ''}`)
        return 0
      }
      const body = res.content ?? ''
      io.stdout.write(body.endsWith('\n') ? body : `${body}\n`)
      return 0
    },
    errorMessage,
  )
}

process.stdout.on('error', exitOnEpipe)

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) process.exitCode = runCli(process.argv.slice(2))
