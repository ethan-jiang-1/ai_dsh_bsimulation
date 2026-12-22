#!/usr/bin/env node
/**
 * Coherent, isolated git worktrees under `runtime/tmp/wt-<name>`.
 *
 *   tsx tools/dev/worktree.ts create <name> [--ref HEAD] [--branch <branch>] [--json]
 *   tsx tools/dev/worktree.ts list [--json]
 *   tsx tools/dev/worktree.ts clean [<name> | --stale | --all] [--json]
 *
 * Attaches a real detached `vendor/dsh` submodule worktree at the pinned commit
 * in `vendor/MANIFEST.json`, clones ignored `lib`/`dist`/`bin` directories with
 * copy-on-write (`COPYFILE_FICLONE`) so TypeScript sees a single canonical
 * `vendor/dsh` path (zero dual-realpath `TS2345` errors) and `.gitignore`'s
 * trailing-slash rules stay satisfied, and mirrors `node_modules` with relative
 * `@deepseek-ai/*` and `dsh-bizsim-pack` workspace links.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { repoRoot } from '../../checks/gates/lib.ts'
import { errorMessageOf } from '../lib/errors.ts'
import { flag } from '../lib/cli-flags.ts'
import { assertSupportedNode } from './require-node.ts'

export const WORKTREE_PREFIX = 'wt-'
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const DIR_SYMLINK_TYPE: fs.symlink.Type = process.platform === 'win32' ? 'junction' : 'dir'
const COPY_CLONE_FLAG: number = fs.constants.COPYFILE_FICLONE

export interface WorktreeInfo {
  readonly name: string
  readonly path: string
  readonly ref: string
  readonly branch: string | null
  readonly vendorAttached: boolean
  readonly durationMs: number
}

export interface WorktreeEntry {
  readonly path: string
  readonly head: string | null
  readonly branch: string | null
  readonly managed: boolean
  readonly name: string | null
  readonly exists: boolean
}

export interface CreateWorktreeOptions {
  readonly ref?: string | undefined
  readonly branch?: string | undefined
  readonly linkVendor?: boolean | undefined
  readonly copyPackLib?: boolean | undefined
}

function gitRun(cwd: string, args: readonly string[]): string {
  return execFileSync('git', [...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

function gitTry(cwd: string, args: readonly string[]): boolean {
  const res = spawnSync('git', [...args], { cwd, stdio: 'ignore' })
  return res.status === 0
}

function safeName(raw: string): string {
  const clean = raw.startsWith(WORKTREE_PREFIX) ? raw.slice(WORKTREE_PREFIX.length) : raw
  if (!NAME_RE.test(clean) || clean.includes('..')) {
    throw new Error(`invalid worktree name "${raw}" (use letters, digits, ., _, -; max 64 chars)`)
  }
  return clean
}

export function worktreePath(root: string, name: string): string {
  return path.join(root, 'runtime', 'tmp', `${WORKTREE_PREFIX}${safeName(name)}`)
}

function symlinkIfAbsent(target: string, linkPath: string, type: fs.symlink.Type = 'dir'): void {
  try {
    fs.lstatSync(linkPath)
    return
  } catch {
    // Path absent; proceed to link.
  }
  fs.mkdirSync(path.dirname(linkPath), { recursive: true })
  fs.symlinkSync(target, linkPath, type)
}

function copyFileClone(src: string, dst: string): void {
  if (COPY_CLONE_FLAG !== 0) {
    try {
      fs.copyFileSync(src, dst, COPY_CLONE_FLAG)
      return
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOSYS' && code !== 'EXDEV' && code !== 'ENOTSUP' && code !== 'EOPNOTSUPP' && code !== 'EINVAL') {
        throw error
      }
    }
  }
  fs.copyFileSync(src, dst)
}

/** Recursively clone a directory tree (real directories + CoW files + verbatim symlinks). */
function cloneDirTree(srcDir: string, dstDir: string): void {
  fs.mkdirSync(dstDir, { recursive: true })
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name)
    const dst = path.join(dstDir, entry.name)
    try {
      fs.lstatSync(dst)
      continue
    } catch {
      // Destination does not exist yet.
    }
    if (entry.isSymbolicLink()) {
      const target = fs.readlinkSync(src)
      fs.symlinkSync(target, dst, fs.existsSync(src) && fs.statSync(src).isDirectory() ? DIR_SYMLINK_TYPE : 'file')
    } else if (entry.isDirectory()) {
      cloneDirTree(src, dst)
    } else if (entry.isFile()) {
      copyFileClone(src, dst)
    }
  }
}

/**
 * Mirror a `node_modules` directory as a real directory: copy relative
 * `@deepseek-ai/*` and `dsh-bizsim-pack` links verbatim so they resolve inside
 * the worktree, and symlink third-party entries back to `srcNm`.
 */
function mirrorNodeModules(srcNm: string, dstNm: string): void {
  if (!fs.existsSync(srcNm)) return
  fs.mkdirSync(dstNm, { recursive: true })
  for (const entry of fs.readdirSync(srcNm, { withFileTypes: true })) {
    const src = path.join(srcNm, entry.name)
    const dst = path.join(dstNm, entry.name)
    if (entry.name === '@deepseek-ai' && entry.isDirectory()) {
      fs.mkdirSync(dst, { recursive: true })
      for (const pkg of fs.readdirSync(src, { withFileTypes: true })) {
        const ps = path.join(src, pkg.name)
        const pd = path.join(dst, pkg.name)
        try {
          fs.lstatSync(pd)
          continue
        } catch {
          // Proceed to link.
        }
        if (pkg.isSymbolicLink()) {
          fs.symlinkSync(fs.readlinkSync(ps), pd, DIR_SYMLINK_TYPE)
        } else {
          symlinkIfAbsent(ps, pd, pkg.isDirectory() ? DIR_SYMLINK_TYPE : 'file')
        }
      }
      continue
    }
    if (entry.name === 'dsh-bizsim-pack' && entry.isSymbolicLink()) {
      symlinkIfAbsent(fs.readlinkSync(src), dst, DIR_SYMLINK_TYPE)
      continue
    }
    const isDirEntry = entry.isDirectory()
      || (entry.isSymbolicLink() && fs.existsSync(src) && fs.statSync(src).isDirectory())
    symlinkIfAbsent(src, dst, isDirEntry ? DIR_SYMLINK_TYPE : 'file')
  }
}

function mirrorVendorIgnored(srcVendor: string, dstVendor: string, depth = 0): void {
  if (depth > 5 || !fs.existsSync(srcVendor) || !fs.existsSync(dstVendor)) return
  for (const entry of fs.readdirSync(srcVendor, { withFileTypes: true })) {
    if (entry.name === '.git' || !entry.isDirectory()) continue
    const src = path.join(srcVendor, entry.name)
    const dst = path.join(dstVendor, entry.name)
    if (entry.name === 'node_modules') {
      mirrorNodeModules(src, dst)
      continue
    }
    const isNativeBin = entry.name === 'bin' && src.replaceAll('\\', '/').includes('/native/system/packages/')
    if (entry.name === 'lib' || entry.name === 'dist' || isNativeBin) {
      cloneDirTree(src, dst)
      continue
    }
    if (fs.existsSync(dst)) mirrorVendorIgnored(src, dst, depth + 1)
  }
}

function pinnedVendorCommit(root: string): string | null {
  const manifestPath = path.join(root, 'vendor', 'MANIFEST.json')
  if (fs.existsSync(manifestPath)) {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { commit?: unknown }
    if (typeof parsed.commit === 'string' && /^[0-9a-f]{40}$/.test(parsed.commit)) return parsed.commit
  }
  try {
    const stage = gitRun(root, ['ls-files', '--stage', '--', 'vendor/dsh'])
    return /^160000 ([0-9a-f]{40}) 0\tvendor\/dsh$/m.exec(stage)?.[1] ?? null
  } catch {
    return null
  }
}

function attachVendorWorktree(root: string, wtDir: string): boolean {
  const srcVendor = path.join(root, 'vendor', 'dsh')
  if (!fs.existsSync(path.join(srcVendor, 'packages')) || !fs.existsSync(path.join(srcVendor, '.git'))) {
    return false
  }
  const commit = pinnedVendorCommit(root)
  if (!commit) return false
  const dstVendor = path.join(wtDir, 'vendor', 'dsh')
  fs.rmSync(dstVendor, { recursive: true, force: true })
  fs.mkdirSync(path.dirname(dstVendor), { recursive: true })
  gitRun(srcVendor, ['worktree', 'add', '--detach', '--quiet', dstVendor, commit])
  mirrorVendorIgnored(srcVendor, dstVendor)
  return true
}

function detachVendorWorktree(root: string, wtDir: string): void {
  const srcVendor = path.join(root, 'vendor', 'dsh')
  const dstVendor = path.join(wtDir, 'vendor', 'dsh')
  if (fs.existsSync(path.join(srcVendor, '.git'))) {
    gitTry(srcVendor, ['worktree', 'remove', '--force', dstVendor])
    gitTry(srcVendor, ['worktree', 'prune'])
  }
}

export function createWorktree(
  root: string,
  name: string,
  { ref = 'HEAD', branch, linkVendor = true, copyPackLib = true }: CreateWorktreeOptions = {},
): WorktreeInfo {
  const started = Date.now()
  const cleanName = safeName(name)
  const wtDir = worktreePath(root, cleanName)
  if (fs.existsSync(wtDir)) {
    throw new Error(`worktree already exists at ${path.relative(root, wtDir)}; run \`pnpm wt clean ${cleanName}\` first`)
  }
  fs.mkdirSync(path.dirname(wtDir), { recursive: true })
  const args = branch
    ? ['worktree', 'add', '--quiet', '-b', branch, wtDir, ref]
    : ['worktree', 'add', '--detach', '--quiet', wtDir, ref]
  gitRun(root, args)
  let vendorAttached = false
  try {
    if (linkVendor) vendorAttached = attachVendorWorktree(root, wtDir)
    mirrorNodeModules(path.join(root, 'node_modules'), path.join(wtDir, 'node_modules'))
    mirrorNodeModules(
      path.join(root, 'packages', 'bizsim-pack', 'node_modules'),
      path.join(wtDir, 'packages', 'bizsim-pack', 'node_modules'),
    )
    if (copyPackLib) {
      const srcLib = path.join(root, 'packages', 'bizsim-pack', 'lib')
      if (fs.existsSync(srcLib)) cloneDirTree(srcLib, path.join(wtDir, 'packages', 'bizsim-pack', 'lib'))
    }
  } catch (error) {
    detachVendorWorktree(root, wtDir)
    gitTry(root, ['worktree', 'remove', '--force', wtDir])
    fs.rmSync(wtDir, { recursive: true, force: true })
    gitTry(root, ['worktree', 'prune'])
    throw error
  }
  return {
    name: cleanName,
    path: wtDir,
    ref,
    branch: branch ?? null,
    vendorAttached,
    durationMs: Date.now() - started,
  }
}

export function listWorktrees(root: string): WorktreeEntry[] {
  const raw = gitRun(root, ['worktree', 'list', '--porcelain'])
  const tmpPrefix = `${path.resolve(root, 'runtime', 'tmp')}${path.sep}`
  const entries: WorktreeEntry[] = []
  for (const block of raw.split(/\n\n+/)) {
    const lines = block.trim().split('\n').filter(Boolean)
    if (lines.length === 0) continue
    let wtPath = ''
    let head: string | null = null
    let branch: string | null = null
    for (const line of lines) {
      if (line.startsWith('worktree ')) wtPath = line.slice('worktree '.length).trim()
      else if (line.startsWith('HEAD ')) head = line.slice('HEAD '.length).trim()
      else if (line.startsWith('branch ')) branch = line.slice('branch '.length).trim()
    }
    if (!wtPath) continue
    const resolved = path.resolve(wtPath)
    const base = path.basename(resolved)
    const managed = resolved.startsWith(tmpPrefix) && base.startsWith(WORKTREE_PREFIX)
    entries.push({
      path: resolved,
      head,
      branch,
      managed,
      name: managed ? base.slice(WORKTREE_PREFIX.length) : null,
      exists: fs.existsSync(resolved),
    })
  }
  return entries
}

function removeWorktreePath(root: string, targetPath: string): void {
  detachVendorWorktree(root, targetPath)
  gitTry(root, ['worktree', 'remove', '--force', targetPath])
  fs.rmSync(targetPath, { recursive: true, force: true })
  gitTry(root, ['worktree', 'prune'])
}

export function cleanWorktree(root: string, name: string): boolean {
  const target = worktreePath(root, name)
  const listed = listWorktrees(root).some(entry => entry.path === path.resolve(target))
  if (!listed && !fs.existsSync(target)) return false
  removeWorktreePath(root, target)
  return true
}

export function isLiveMutantPool(dirPath: string): boolean {
  const candidates = [path.basename(dirPath), path.basename(path.dirname(dirPath))]
  const match = candidates
    .map(segment => /^mutants-pool-(\d+)-/.exec(segment))
    .find(hit => hit !== null)
  if (!match?.[1]) return false
  const pid = Number(match[1])
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

export function cleanWorktrees(root: string, { stale = false, all = false }: { stale?: boolean; all?: boolean } = {}): string[] {
  const rootResolved = path.resolve(root)
  const tmpPrefix = `${path.resolve(root, 'runtime', 'tmp')}${path.sep}`
  const removed: string[] = []
  for (const entry of listWorktrees(root)) {
    if (entry.path === rootResolved) continue
    const inTmp = entry.path.startsWith(tmpPrefix)
    const shouldRemove = (all && entry.managed)
      || (stale && inTmp && (!entry.exists || (!entry.managed && !isLiveMutantPool(entry.path))))
    if (shouldRemove) {
      removeWorktreePath(root, entry.path)
      removed.push(entry.path)
    }
  }
  const srcVendor = path.join(root, 'vendor', 'dsh')
  if (fs.existsSync(path.join(srcVendor, '.git'))) gitTry(srcVendor, ['worktree', 'prune'])
  gitTry(root, ['worktree', 'prune'])
  return removed
}

function main(): void {
  assertSupportedNode()
  const [command, ...rest] = process.argv.slice(2)
  const json = rest.includes('--json')
  const root = repoRoot()
  try {
    if (command === 'create') {
      const name = rest.find(arg => !arg.startsWith('-'))
      if (!name) throw new Error('usage: pnpm wt create <name> [--ref HEAD] [--branch <branch>] [--json]')
      const info = createWorktree(root, name, {
        ref: flag(rest, '--ref') ?? 'HEAD',
        branch: flag(rest, '--branch') ?? undefined,
      })
      if (json) process.stdout.write(`${JSON.stringify(info, null, 2)}\n`)
      else process.stdout.write(`wt: created ${info.name} at ${path.relative(root, info.path)} (${info.durationMs}ms, vendor=${info.vendorAttached ? 'attached' : 'skipped'})\n`)
      return
    }
    if (command === 'list') {
      const entries = listWorktrees(root)
      if (json) process.stdout.write(`${JSON.stringify(entries, null, 2)}\n`)
      else {
        for (const entry of entries) {
          const label = entry.managed ? `managed:${entry.name}` : (entry.path === path.resolve(root) ? 'main' : 'other')
          process.stdout.write(`${label.padEnd(24)} ${entry.head?.slice(0, 8) ?? '-'}  ${entry.path}${entry.exists ? '' : ' (missing)'}\n`)
        }
      }
      return
    }
    if (command === 'clean') {
      const all = rest.includes('--all')
      const stale = rest.includes('--stale')
      if (all || stale) {
        const removed = cleanWorktrees(root, { all, stale })
        if (json) process.stdout.write(`${JSON.stringify({ removed }, null, 2)}\n`)
        else process.stdout.write(`wt: cleaned ${removed.length} worktree(s)\n`)
        return
      }
      const name = rest.find(arg => !arg.startsWith('-'))
      if (!name) throw new Error('usage: pnpm wt clean <name> | --stale | --all [--json]')
      const removed = cleanWorktree(root, name)
      if (json) process.stdout.write(`${JSON.stringify({ name, removed }, null, 2)}\n`)
      else process.stdout.write(removed ? `wt: cleaned ${name}\n` : `wt: not found: ${name}\n`)
      return
    }
    throw new Error('usage: pnpm wt create|list|clean ...')
  } catch (error) {
    process.stderr.write(`wt: ${errorMessageOf(error)}\n`)
    process.exitCode = 2
  }
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
