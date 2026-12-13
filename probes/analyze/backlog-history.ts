#!/usr/bin/env node
/**
 * Read-only L0/L1/L2 backlog archive lookup probe.
 *
 *   pnpm backlog:history <id> [--pool bugs|issues|research] [--file <rel>] [--list] [--json]
 *
 * Searches hot `_backlog/` + `_backlog/_archive/` first, then resolves pruned
 * cards from `_backlog/_archive/ledger.json` epochs via `git show <parentSha>:<path>`.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { exitOnEpipe } from './cli-io.ts'
import { errorMessage, repoRoot } from '../../checks/gates/lib.ts'
import { defaultCliIo, executeCli, type CliIo } from '../../tools/lib/cli-flags.ts'
import {
  BACKLOG_LEDGER_REL,
  bugNumberInIntervals,
  extractBugNumber,
  readBacklogLedger,
  type BacklogLedgerEpoch,
} from '../../tools/backlog/archive-ledger.ts'

export type BacklogPool = 'bugs' | 'issues' | 'research'

export interface BacklogHistoryOptions {
  pool?: BacklogPool
  file?: string
  list?: boolean
}

export interface BacklogHistoryResult {
  id: string
  pool: BacklogPool
  source: 'hot' | 'git-history'
  path: string
  files?: string[]
  content?: string
  epochId?: string
  parentSha?: string
}

interface ParsedCliArgs {
  id: string | null
  pool: BacklogPool | undefined
  file: string | undefined
  list: boolean
  json: boolean
  help: boolean
}

const VALID_POOLS: readonly BacklogPool[] = ['bugs', 'issues', 'research']

/** Parse CLI arguments for `pnpm backlog:history`. */
export function parseArgs(argv: readonly string[]): ParsedCliArgs {
  const normalized = argv[0] === '--' ? argv.slice(1) : argv
  let id: string | null = null
  let pool: BacklogPool | undefined
  let file: string | undefined
  let list = false
  let json = false
  let help = false

  for (let i = 0; i < normalized.length; i += 1) {
    const arg = normalized[i] ?? ''
    if (arg === '--') continue
    if (arg === '--help' || arg === '-h') help = true
    else if (arg === '--json') json = true
    else if (arg === '--list') list = true
    else if (arg === '--pool') {
      const val = (normalized[i + 1] ?? '') as BacklogPool
      if (!VALID_POOLS.includes(val)) throw new Error(`--pool must be one of ${VALID_POOLS.join('|')}`)
      pool = val
      i += 1
    } else if (arg === '--file') {
      const val = normalized[i + 1]
      if (!val || val.startsWith('--')) throw new Error('missing value for --file')
      file = val
      i += 1
    } else if (arg.startsWith('--')) {
      throw new Error(`unknown argument: ${arg}`)
    } else if (id !== null) {
      throw new Error(`unexpected extra argument: ${arg}`)
    } else {
      id = arg
    }
  }
  return { id, pool, file, list, json, help }
}

function normalizeQuery(rawId: string): {
  stem: string
  bugNum: number | null
  bareBugPrefix: string | null
  poolHint: BacklogPool | undefined
} {
  const slashed = rawId.replaceAll('\\', '/').trim().replace(/\/+$/, '')
  const hintMatch = /(?:^|\/)(?:_backlog\/(?:_archive\/)?)?(bugs|issues|research)\/[^/]+$/i.exec(slashed)
  const poolHint = hintMatch?.[1]?.toLowerCase() as BacklogPool | undefined
  const clean = path.posix.basename(slashed, '.md')
  const bugNum = extractBugNumber(clean)
  const bareMatch = /^BUG-(\d+)$/i.exec(clean)
  return {
    stem: clean,
    bugNum,
    bareBugPrefix: bareMatch && bugNum !== null ? `BUG-${bugNum}` : null,
    poolHint,
  }
}

function listFilesRel(dir: string, base: string, out: string[]): void {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    const rel = path.posix.join(base, entry.name)
    if (entry.isDirectory()) listFilesRel(full, rel, out)
    else if (entry.isFile()) out.push(rel)
  }
}

function matchHotCard(
  root: string,
  query: ReturnType<typeof normalizeQuery>,
  opts: BacklogHistoryOptions,
  effectivePool: BacklogPool | undefined,
): BacklogHistoryResult | null {
  for (const baseRel of ['_backlog', '_backlog/_archive']) {
    for (const pool of ['bugs', 'issues'] as const) {
      if (effectivePool && effectivePool !== pool) continue
      const dir = path.join(root, baseRel, pool)
      if (!fs.existsSync(dir)) continue
      for (const name of fs.readdirSync(dir).sort()) {
        if (!name.endsWith('.md') || name === 'README.md') continue
        const stem = name.slice(0, -3)
        const num = pool === 'bugs' ? extractBugNumber(stem) : null
        const matched = stem === query.stem
          || (pool === 'bugs' && query.bareBugPrefix !== null && query.bugNum !== null && num === query.bugNum)
        if (!matched) continue
        const relPath = `${baseRel}/${pool}/${name}`
        if (opts.list) {
          return { id: stem, pool, source: 'hot', path: relPath, files: [relPath] }
        }
        return {
          id: stem,
          pool,
          source: 'hot',
          path: relPath,
          content: fs.readFileSync(path.join(dir, name), 'utf8'),
        }
      }
    }

    if (effectivePool && effectivePool !== 'research') continue
    const resDir = path.join(root, baseRel, 'research', query.stem)
    if (fs.existsSync(resDir) && fs.statSync(resDir).isDirectory()) {
      const files: string[] = []
      listFilesRel(resDir, '', files)
      files.sort()
      const targetRel = opts.file ?? 'README.md'
      const absTarget = path.resolve(resDir, targetRel)
      if (absTarget !== resDir && !absTarget.startsWith(`${resDir}${path.sep}`)) {
        throw new Error(`--file escapes research thread directory: ${targetRel}`)
      }
      if (opts.list) {
        return {
          id: query.stem,
          pool: 'research',
          source: 'hot',
          path: `${baseRel}/research/${query.stem}`,
          files,
        }
      }
      if (!fs.existsSync(absTarget) || !fs.statSync(absTarget).isFile()) {
        throw new Error(`missing file ${targetRel} in ${baseRel}/research/${query.stem}`)
      }
      return {
        id: query.stem,
        pool: 'research',
        source: 'hot',
        path: `${baseRel}/research/${query.stem}/${targetRel.replaceAll('\\', '/')}`,
        files,
        content: fs.readFileSync(absTarget, 'utf8'),
      }
    }
  }
  return null
}

function runGit(root: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

function assertCommitPresent(root: string, parentSha: string): void {
  try {
    runGit(root, ['cat-file', '-e', `${parentSha}^{commit}`])
  } catch {
    throw new Error(
      `commit ${parentSha} is unavailable locally (shallow clone? run: git fetch --unshallow or git fetch origin ${parentSha})`,
    )
  }
}

function findEpochForQuery(
  epochs: readonly BacklogLedgerEpoch[],
  query: ReturnType<typeof normalizeQuery>,
  effectivePool: BacklogPool | undefined,
): { epoch: BacklogLedgerEpoch; pool: BacklogPool } | null {
  for (let i = epochs.length - 1; i >= 0; i -= 1) {
    const epoch = epochs[i]
    if (!epoch) continue
    if ((!effectivePool || effectivePool === 'bugs')
      && query.bugNum !== null && bugNumberInIntervals(query.bugNum, epoch.bugs)) {
      return { epoch, pool: 'bugs' }
    }
    if ((!effectivePool || effectivePool === 'bugs') && epoch.legacyBugs?.includes(query.stem)) {
      return { epoch, pool: 'bugs' }
    }
    if ((!effectivePool || effectivePool === 'issues') && epoch.issues.includes(query.stem)) {
      return { epoch, pool: 'issues' }
    }
    if ((!effectivePool || effectivePool === 'research') && epoch.research.includes(query.stem)) {
      return { epoch, pool: 'research' }
    }
  }
  return null
}

/** Resolve a live, hot-archived, or pruned backlog card/research thread from L0 or L1/L2 git history. */
export function resolveBacklogHistory(
  root: string = repoRoot(),
  rawId: string,
  opts: BacklogHistoryOptions = {},
): BacklogHistoryResult {
  const trimmed = rawId.trim()
  if (!trimmed) throw new Error('missing card id')
  const query = normalizeQuery(trimmed)
  const effectivePool = opts.pool ?? query.poolHint ?? (opts.file !== undefined ? 'research' : undefined)

  const hot = matchHotCard(root, query, opts, effectivePool)
  if (hot) return hot

  const ledger = readBacklogLedger(root)
  if (!ledger) {
    throw new Error(`card or thread not found in active/hot archive, and ${BACKLOG_LEDGER_REL} does not exist: ${trimmed}`)
  }

  const hit = findEpochForQuery(ledger.epochs, query, effectivePool)
  if (!hit) {
    throw new Error(`id not found in hot backlog or ${BACKLOG_LEDGER_REL}: ${trimmed}`)
  }

  const { epoch, pool } = hit
  assertCommitPresent(root, epoch.parentSha)

  if (pool === 'bugs') {
    const files = runGit(root, ['ls-tree', '-r', '--name-only', epoch.parentSha, '--', '_backlog/_archive/bugs'])
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean)
    const matchedFile = files.find((rel) => {
      const stem = path.posix.basename(rel, '.md')
      if (stem === query.stem) return true
      return query.bareBugPrefix !== null && query.bugNum !== null && extractBugNumber(stem) === query.bugNum
    })
    if (!matchedFile) {
      throw new Error(`${trimmed} not found in commit ${epoch.parentSha} under _backlog/_archive/bugs`)
    }
    const id = path.posix.basename(matchedFile, '.md')
    if (opts.list) {
      return { id, pool, source: 'git-history', path: matchedFile, files: [matchedFile], epochId: epoch.id, parentSha: epoch.parentSha }
    }
    return {
      id,
      pool,
      source: 'git-history',
      path: matchedFile,
      content: runGit(root, ['show', `${epoch.parentSha}:${matchedFile}`]),
      epochId: epoch.id,
      parentSha: epoch.parentSha,
    }
  }

  if (pool === 'issues') {
    const relPath = `_backlog/_archive/issues/${query.stem}.md`
    const listed = runGit(root, ['ls-tree', '--name-only', epoch.parentSha, '--', relPath]).trim()
    if (!listed) {
      throw new Error(`${relPath} not found in commit ${epoch.parentSha}`)
    }
    if (opts.list) {
      return { id: query.stem, pool, source: 'git-history', path: relPath, files: [relPath], epochId: epoch.id, parentSha: epoch.parentSha }
    }
    return {
      id: query.stem,
      pool,
      source: 'git-history',
      path: relPath,
      content: runGit(root, ['show', `${epoch.parentSha}:${relPath}`]),
      epochId: epoch.id,
      parentSha: epoch.parentSha,
    }
  }

  const dirPrefix = `_backlog/_archive/research/${query.stem}/`
  const treePaths = runGit(root, ['ls-tree', '-r', '--name-only', epoch.parentSha, '--', dirPrefix])
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean)
    .sort()
  if (treePaths.length === 0) {
    throw new Error(`${dirPrefix} not found in commit ${epoch.parentSha}`)
  }
  const relFiles = treePaths.map(p => p.slice(dirPrefix.length))
  if (opts.list) {
    return {
      id: query.stem,
      pool: 'research',
      source: 'git-history',
      path: dirPrefix.slice(0, -1),
      files: relFiles,
      epochId: epoch.id,
      parentSha: epoch.parentSha,
    }
  }
  const targetRel = (opts.file ?? 'README.md').replaceAll('\\', '/').replace(/^\.\//, '')
  const normalizedTarget = path.posix.normalize(targetRel)
  if (normalizedTarget === '..' || normalizedTarget.startsWith('../') || path.posix.isAbsolute(normalizedTarget)) {
    throw new Error(`--file escapes research thread directory: ${opts.file ?? ''}`)
  }
  const fullGitPath = `${dirPrefix}${normalizedTarget}`
  if (!treePaths.includes(fullGitPath)) {
    throw new Error(`missing file ${normalizedTarget} in ${dirPrefix} at commit ${epoch.parentSha}`)
  }
  return {
    id: query.stem,
    pool: 'research',
    source: 'git-history',
    path: fullGitPath,
    files: relFiles,
    content: runGit(root, ['show', `${epoch.parentSha}:${fullGitPath}`]),
    epochId: epoch.id,
    parentSha: epoch.parentSha,
  }
}

export function runCli(
  argv: string[] = process.argv.slice(2),
  io: CliIo = defaultCliIo(),
  root: string = repoRoot(),
): number {
  return executeCli(
    'backlog:history',
    'usage: pnpm backlog:history <id> [--pool bugs|issues|research] [--file <rel>] [--list] [--json]',
    argv,
    io,
    (args) => {
      const opts = parseArgs(args)
      if (!opts.help && !opts.id) throw new Error('missing <id> argument')
      return opts
    },
    (opts) => {
      const result = resolveBacklogHistory(root, opts.id ?? '', {
        ...(opts.pool !== undefined ? { pool: opts.pool } : {}),
        ...(opts.file !== undefined ? { file: opts.file } : {}),
        list: opts.list,
      })
      if (opts.json) {
        io.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
        return 0
      }
      if (opts.list) {
        const suffix = result.parentSha ? ` @ ${result.parentSha.slice(0, 7)}` : ''
        io.stdout.write(`# ${result.id} (${result.source}: ${result.path}${suffix})\n`)
        for (const file of result.files ?? []) io.stdout.write(`${file}\n`)
        return 0
      }
      io.stdout.write(result.content ?? '')
      if (result.content && !result.content.endsWith('\n')) io.stdout.write('\n')
      return 0
    },
    errorMessage,
  )
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  process.stdout.on('error', exitOnEpipe)
  process.exit(runCli())
}
