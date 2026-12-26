/**
 * Content-addressed local verification receipts stored in the registered
 * `runtime/cache/closeout-receipts/<codeDigest>.json` slot.
 *
 * Unlike cross-commit stale smoke reuse (forbidden by R-053), receipts here
 * are keyed by exact SHA-256 digests of every input byte:
 * - `codeDigest` covers code, tests, checks, tools, probes, snapshots,
 *   workflows, root configs, gitignored `packages/bizsim-pack/lib/`, the pinned
 *   `vendor/dsh` gitlink stage entry, and `process.version`.
 * - `docsDigest` covers `docs/`, `openspec/`, `_backlog/`, `_dist/`, and root `*.md`.
 * - `proseDigest` covers `docs/`, `openspec/`, `_dist/`, and root `*.md`, excluding `_backlog/`.
 *
 * Commands whose outcome cannot be affected by prose (`test:client:whole`,
 * `test:page`, `test:evidence`, `test:entry`) are stored in `codePassed`.
 * `test:spec`, `test:e2e`, `test:docs`, and `doc-maps` are stored in
 * `fullPassed` keyed by `${proseDigest}::${commandKey}` because those lanes
 * read docs/openspec bytes, not live `_backlog` card bodies.
 * `verify*`, `test`, `test:coverage`, and `test:checks` stay keyed by
 * `${docsDigest}::${commandKey}` so `_backlog` and active `tasks.md` still
 * invalidate them.
 *
 * `CI` truthy or `--no-cache` always bypasses receipts. Static `verify*` and
 * `test:docs` (which omits `spec-trace.spec.ts`) never stamp `doc-maps`; only
 * suites that execute both `doc-structure.spec.ts` and `spec-trace.spec.ts`
 * (`test:spec`, `test`, `test:coverage`) or `assertDocMapsGreen` itself do.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import {
  changedBase,
  changedPaths,
  CI_MATRIX_COMMANDS,
  makePlan,
  packageJsonScriptsOnly,
  printPlanLine,
  runPlan,
  selectCloseoutPlan,
  selectPrePushPlan,
  type PrePushPlan,
} from './lane-router.ts'
import { flag } from '../lib/cli-flags.ts'

export const DOC_MAPS_RECEIPT_KEY = 'doc-maps'

const CODE_FIXED_ROOTS = [
  'packages/bizsim-pack',
  'tests',
  'checks',
  'tools',
  'probes',
  'snapshots',
  '.github',
  'vitest.config.ts',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  '.jscpd.json',
  'vendor/MANIFEST.json',
  '.npmrc',
  '.gitmodules',
  '.gitattributes',
] as const

const DOCS_FIXED_ROOTS = ['docs', 'openspec', '_backlog', '_dist'] as const
const PROSE_FIXED_ROOTS = ['docs', 'openspec', '_dist'] as const

const CODE_ONLY_COMMANDS = new Set([
  'test:client:whole',
  'test:page',
  'test:evidence',
  'test:entry',
])

const DOC_MAPS_PROVIDERS = new Set([
  'test:spec',
  'test',
  'test:coverage',
])

const PROSE_DIGEST_COMMANDS = new Set([
  'test:spec',
  'test:e2e',
  'test:docs',
  DOC_MAPS_RECEIPT_KEY,
])

const VERIFY_SUPERSET_IMPLIES: Readonly<Record<string, readonly string[]>> = {
  'verify --strict-warnings': ['verify', 'verify:fast'],
  verify: ['verify:fast'],
}

export interface CloseoutDigests {
  readonly codeDigest: string
  readonly docsDigest: string
  readonly proseDigest: string
}

export interface CloseoutReceiptFile {
  readonly version: 1
  readonly codeDigest: string
  readonly codePassed: Record<string, string>
  readonly fullPassed: Record<string, string>
}

export interface ReceiptAccessOptions {
  noCache?: boolean | undefined
  env?: NodeJS.ProcessEnv | undefined
  digests?: CloseoutDigests | null | undefined
  storeRoot?: string | undefined
  now?: Date | undefined
}

export function receiptsDir(root: string): string {
  return path.join(root, 'runtime/cache/closeout-receipts')
}

export function commandKeyOf(command: readonly string[]): string {
  return command.join(' ')
}

export function isCodeOnlyCommand(commandKey: string): boolean {
  return CODE_ONLY_COMMANDS.has(commandKey)
}

export function isCacheBypassed(opts?: { noCache?: boolean | undefined; env?: NodeJS.ProcessEnv | undefined }): boolean {
  if (opts?.noCache === true) return true
  const env = opts?.env ?? process.env
  const raw = env.CI
  if (raw === undefined || raw === '') return false
  const lower = raw.toLowerCase()
  return lower !== '0' && lower !== 'false'
}

function listGitPaths(root: string, pathspecs: readonly string[], includeUntracked = true): string[] {
  if (pathspecs.length === 0) return []
  const tracked = execFileSync('git', ['ls-files', '-z', '--', ...pathspecs], {
    cwd: root,
    encoding: 'buffer',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 32 * 1024 * 1024,
  })
  const untracked = includeUntracked
    ? execFileSync('git', ['ls-files', '-z', '--others', '--exclude-standard', '--', ...pathspecs], {
      cwd: root,
      encoding: 'buffer',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 32 * 1024 * 1024,
    })
    : Buffer.from('')
  const items = new Set<string>()
  for (const buf of [tracked, untracked]) {
    const text = buf.toString('utf8')
    for (const rel of text.split('\0')) {
      if (rel) items.add(rel.replaceAll('\\', '/'))
    }
  }
  return [...items]
}

function walkDiskFiles(baseDir: string, relPrefix: string, out: string[]): void {
  if (!fs.existsSync(baseDir)) return
  for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
    const rel = `${relPrefix}/${entry.name}`
    const full = path.join(baseDir, entry.name)
    if (entry.isDirectory()) walkDiskFiles(full, rel, out)
    else out.push(rel)
  }
}

/** Gitignored nested build types read by test:spec; invisible to `vendor status`. */
function listVendorTypeDeclarations(root: string): string[] {
  const base = path.join(root, 'vendor/dsh/packages')
  if (!fs.existsSync(base)) return []
  const out: string[] = []
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (full.replaceAll('\\', '/').includes('/lib/types/') && entry.name.endsWith('.d.ts')) {
        out.push(path.relative(root, full).replaceAll('\\', '/'))
      }
    }
  }
  walk(base)
  return out
}

function hashFileList(root: string, relPaths: readonly string[], header: string): string {
  const hash = crypto.createHash('sha256')
  hash.update(header)
  const sorted = [...new Set(relPaths)].sort((a, b) => a.localeCompare(b))
  for (const rel of sorted) {
    const full = path.join(root, rel)
    let st: fs.Stats
    try {
      st = fs.lstatSync(full)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code === 'ENOENT') {
        hash.update(`deleted:${rel}\0`)
        continue
      }
      throw error
    }
    if (st.isSymbolicLink()) {
      const target = fs.readlinkSync(full)
      hash.update(`symlink:${rel}\0${target}\0`)
      continue
    }
    if (st.isFile()) {
      const data = fs.readFileSync(full)
      hash.update(`file:${rel}\0${st.mode & 0o7777}\0${data.length}\0`)
      hash.update(data)
      hash.update('\0')
      continue
    }
    hash.update(`other:${rel}\0${st.mode}\0`)
  }
  return hash.digest('hex')
}

function rootEntriesMatching(root: string, predicate: (name: string) => boolean): string[] {
  try {
    return fs.readdirSync(root).filter(predicate)
  } catch {
    return []
  }
}

/**
 * Compute deterministic SHA-256 `codeDigest`, `docsDigest`, and `proseDigest`
 * for `root`. Returns `null` when git inspection or file reading fails so
 * callers fail open to running checks instead of fabricating a cache hit.
 */
export interface ComputeCloseoutDigestsOptions {
  /**
   * Include untracked working-tree files (default true). `false` computes the
   * committed-scope digest used by `--isolated` review binding, so a foreign
   * untracked file cannot expire a review.
   */
  includeUntracked?: boolean | undefined
}

export function computeCloseoutDigests(
  root: string,
  options: ComputeCloseoutDigestsOptions = {},
): CloseoutDigests | null {
  try {
    const includeUntracked = options.includeUntracked !== false
    const dynamicConfigs = rootEntriesMatching(
      root,
      name => /^tsconfig.*\.json$/.test(name) || /^\.oxlintrc.*\.json$/.test(name),
    )
    const codeSpecs = [...CODE_FIXED_ROOTS, ...dynamicConfigs]
    const codeFiles = listGitPaths(root, codeSpecs, includeUntracked)
    walkDiskFiles(path.join(root, 'packages/bizsim-pack/lib'), 'packages/bizsim-pack/lib', codeFiles)

    const vendorStage = execFileSync('git', ['ls-files', '--stage', '--', 'vendor/dsh'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
    const vendorStatus = execFileSync('git', ['status', '--porcelain', '--', 'vendor/dsh'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()

    const codeHeader = `schema:1\0node:${process.version}\0vendor:${vendorStage}\0vendor-status:${vendorStatus}\0`

    const rootMdOnDisk = rootEntriesMatching(root, name => name.endsWith('.md'))
    const rootMdGit = listGitPaths(root, ['*.md'], includeUntracked).filter(rel => !rel.includes('/'))
    const docsFiles = [
      ...listGitPaths(root, DOCS_FIXED_ROOTS, includeUntracked),
      ...(includeUntracked ? rootMdOnDisk : []),
      ...rootMdGit,
    ]
    const proseFiles = [
      ...listGitPaths(root, PROSE_FIXED_ROOTS, includeUntracked),
      ...(includeUntracked ? rootMdOnDisk : []),
      ...rootMdGit,
    ]
    const trackedAll = listGitPaths(root, ['.'], includeUntracked)
    const classified = new Set([...codeFiles, ...docsFiles])
    const unclassified = trackedAll.filter(rel => !classified.has(rel))
    const vendorTypes = listVendorTypeDeclarations(root)
    codeFiles.push(...unclassified, ...vendorTypes)
    docsFiles.push(...unclassified, ...vendorTypes)
    proseFiles.push(...unclassified, ...vendorTypes)
    const codeDigest = hashFileList(root, codeFiles, codeHeader)
    const docsDigest = hashFileList(root, docsFiles, 'docs-schema:1\0')
    const proseDigest = hashFileList(root, proseFiles, 'prose-schema:1\0')

    return { codeDigest, docsDigest, proseDigest }
  } catch {
    return null
  }
}

function isStringRecord(value: unknown): value is Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  return Object.values(value).every(v => typeof v === 'string')
}

function fullPassedDigest(commandKey: string, digests: CloseoutDigests): string {
  return PROSE_DIGEST_COMMANDS.has(commandKey) ? digests.proseDigest : digests.docsDigest
}

export function readReceipt(storeRoot: string, codeDigest: string): CloseoutReceiptFile | null {
  const file = path.join(receiptsDir(storeRoot), `${codeDigest}.json`)
  if (!fs.existsSync(file)) return null
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<CloseoutReceiptFile>
    if (
      parsed.version !== 1
      || parsed.codeDigest !== codeDigest
      || !isStringRecord(parsed.codePassed)
      || !isStringRecord(parsed.fullPassed)
    ) {
      return null
    }
    return {
      version: 1,
      codeDigest,
      codePassed: { ...parsed.codePassed },
      fullPassed: { ...parsed.fullPassed },
    }
  } catch {
    return null
  }
}

/**
 * Commands a content-addressed receipt proves for `codeDigest`, regardless of
 * the docs/prose digest component. Closeout-lane evidence is about the exact
 * code that ran: the closeout record itself edits `tasks.md` (a docs input)
 * after the lane passed, so a strict docs-digest hit would always miss there.
 */
export function receiptCommandKeys(root: string, codeDigest: string): string[] {
  const receipt = readReceipt(root, codeDigest)
  if (!receipt) return []
  const keys = new Set<string>()
  for (const key of Object.keys(receipt.codePassed)) keys.add(key)
  for (const key of Object.keys(receipt.fullPassed)) {
    const at = key.indexOf('::')
    keys.add(at >= 0 ? key.slice(at + 2) : key)
  }
  return [...keys].sort()
}

function writeReceiptAtomic(storeRoot: string, receipt: CloseoutReceiptFile): void {
  const dir = receiptsDir(storeRoot)
  fs.mkdirSync(dir, { recursive: true })
  const target = path.join(dir, `${receipt.codeDigest}.json`)
  const tmp = path.join(dir, `${receipt.codeDigest}.${process.pid}.${Date.now()}.tmp`)
  try {
    fs.writeFileSync(tmp, `${JSON.stringify(receipt, null, 2)}\n`, 'utf8')
    fs.renameSync(tmp, target)
  } finally {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp)
    } catch {
      // Best-effort temp cleanup.
    }
  }
}

export function hasCommandReceipt(
  root: string,
  commandKey: string,
  opts: ReceiptAccessOptions = {},
): boolean {
  if (isCacheBypassed(opts)) return false
  const digests = opts.digests === undefined ? computeCloseoutDigests(root) : opts.digests
  if (!digests) return false
  const receipt = readReceipt(opts.storeRoot ?? root, digests.codeDigest)
  if (!receipt) return false
  if (isCodeOnlyCommand(commandKey)) {
    return Boolean(receipt.codePassed[commandKey])
  }
  return Boolean(receipt.fullPassed[`${fullPassedDigest(commandKey, digests)}::${commandKey}`])
}

export function recordCommandReceipt(
  root: string,
  commandKey: string,
  opts: ReceiptAccessOptions = {},
): boolean {
  if (isCacheBypassed(opts)) return false
  const digests = opts.digests === undefined ? computeCloseoutDigests(root) : opts.digests
  if (!digests) return false
  const storeRoot = opts.storeRoot ?? root
  const existing = readReceipt(storeRoot, digests.codeDigest) ?? {
    version: 1 as const,
    codeDigest: digests.codeDigest,
    codePassed: {},
    fullPassed: {},
  }
  const stamp = (opts.now ?? new Date()).toISOString()
  if (isCodeOnlyCommand(commandKey)) {
    existing.codePassed[commandKey] = stamp
  } else {
    existing.fullPassed[`${fullPassedDigest(commandKey, digests)}::${commandKey}`] = stamp
  }
  if (DOC_MAPS_PROVIDERS.has(commandKey)) {
    existing.fullPassed[`${digests.proseDigest}::${DOC_MAPS_RECEIPT_KEY}`] = stamp
  }
  const impliedVerify = VERIFY_SUPERSET_IMPLIES[commandKey]
  if (impliedVerify) {
    for (const implied of impliedVerify) {
      existing.fullPassed[`${digests.docsDigest}::${implied}`] = stamp
    }
  }
  writeReceiptAtomic(storeRoot, existing)
  return true
}

/** Run a routed plan with receipt skipping/recording unless bypassed. */
export function runPlanWithReceipts(
  plan: PrePushPlan,
  { cwd, label, noCache }: { cwd: string; label: string; noCache: boolean },
): number {
  const bypassed = isCacheBypassed({ noCache })
  const digests = bypassed ? null : computeCloseoutDigests(cwd)
  return runPlan(plan, {
    cwd,
    skipCommand: command => !bypassed && hasCommandReceipt(cwd, commandKeyOf(command), { digests }),
    onCommandSkipped: (command) => {
      const tag = digests ? ` (code=${digests.codeDigest.slice(0, 8)} docs=${digests.docsDigest.slice(0, 8)})` : ''
      process.stdout.write(`${label}: receipt hit: ${commandKeyOf(command)}${tag}\n`)
    },
    onCommandPassed: (command) => {
      if (!bypassed) recordCommandReceipt(cwd, commandKeyOf(command), { digests })
    },
  })
}

/** Run either the pre-push or closeout CLI entrypoint through shared routing and receipt logic. */
export function runRoutedCli(
  argv: readonly string[],
  { cwd, label, mode }: { cwd: string; label: string; mode: 'pre-push' | 'closeout' },
): number {
  const print = argv.includes('--print') || argv.includes('--dry-run')
  const forceFull = argv.includes('--full')
  const noCache = argv.includes('--no-cache')
  const baseArg = mode === 'closeout' ? flag(argv, '--base') : null
  const filesArg = mode === 'closeout' ? flag(argv, '--files') : null

  const base = forceFull || filesArg ? null : (baseArg ?? changedBase(cwd))
  const changed = forceFull
    ? null
    : filesArg
      ? filesArg.split(',').map(s => s.trim()).filter(Boolean)
      : changedPaths(cwd, base)
  const scriptsOnly = !filesArg && changed !== null && changed.includes('package.json')
    ? packageJsonScriptsOnly(base, cwd)
    : false

  const plan = mode === 'closeout'
    ? (forceFull
      ? selectCloseoutPlan([], { full: true })
      : changed === null
        ? makePlan(['no git diff answer; fail safe'], false, 'full', [['verify', '--strict-warnings'], ['test']])
        : selectCloseoutPlan(changed, { packageJsonScriptsOnly: scriptsOnly }))
    : (forceFull || changed === null
      ? makePlan([forceFull ? '--full CI matrix requested' : 'no git diff answer; fail safe'], false, 'full', CI_MATRIX_COMMANDS)
      : selectPrePushPlan(changed, { packageJsonScriptsOnly: scriptsOnly }))

  printPlanLine(label, plan, changed?.length ?? 0)
  if (print) return 0
  return runPlanWithReceipts(plan, { cwd, label, noCache })
}
