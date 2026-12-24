#!/usr/bin/env node
/**
 * Generate one bug card's reverse patch from its fix change's git diff.
 *
 *   node tools/backlog/reverse-patch.ts <card-id> [--path <file>]... [--base <rev>] [--json] [--write]
 *
 * The card's `fix:` names the change. The change's opening commit (the first add
 * of its `.openspec.yaml`) gives the base; the reverse diff runs to the change's
 * end (HEAD for an active change, the archive-add commit for an archived one),
 * restricted to the change's Delivery Record `影响面` paths minus `tests/` (or
 * the repeatable `--path` filters). Before printing, the patch is written to a temp
 * file and checked with `git apply --check` against the current tree, so the
 * text can be embedded in `## 红绿证据` without hand-cutting hunks.
 * `--write` replaces that live card fence in place. Archived cards stay frozen.
 * `prove-red` still reads the static fence.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { repoRoot, resolveChange } from '../../checks/gates/lib.ts'
import { errorMessageOf } from '../lib/errors.ts'
import { extractDeclaredPaths, field, permanentRegression, readCard, section } from './card.ts'

export interface ReversePatchResult {
  card: string
  change: string
  base: string
  end: string
  files: string[]
  patch: string
}

function git(root: string, args: readonly string[]): string {
  return execFileSync('git', ['-c', 'core.quotePath=false', ...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

export function reversePatchForCard(
  root: string,
  id: string,
  { paths = [], base }: { paths?: readonly string[]; base?: string } = {},
): ReversePatchResult {
  const card = readCard(root, id)
  if (!card) throw new Error(`card not found: ${id}`)
  if (card.pool !== 'bugs') throw new Error(`${id} is not a bug card`)
  const change = (card.fm?.fix ?? '').replaceAll('`', '').trim()
  if (!change || change === 'none' || change === 'direct') {
    throw new Error(`${id}: fix must name a change (got ${change || 'missing'})`)
  }
  const location = resolveChange(root, change)
  if (!location) throw new Error(`${id}: fix change not found: ${change}`)
  const archivedMeta = path.relative(root, path.join(location.path, '.openspec.yaml')).replaceAll('\\', '/')
  const archiveBasename = path.basename(location.path)
  // Archive renames may add a date prefix to a date-less change id; try the
  // basename as-is and the stripped id for the pre-archive path.
  const openMetas = location.archived
    ? [
      `openspec/changes/${archiveBasename}/.openspec.yaml`,
      `openspec/changes/${archiveBasename.replace(/^\d{4}-\d{2}-\d{2}-/, '')}/.openspec.yaml`,
    ]
    : [archivedMeta]
  const firstAdd = (rel: string): string => (git(root, ['log', '--diff-filter=A', '--reverse', '--format=%H', '--', rel]).trim().split('\n')[0] ?? '').trim()
  let endRef = 'HEAD'
  let openSha = ''
  for (const candidate of openMetas) {
    openSha = firstAdd(candidate)
    if (openSha) break
  }
  if (location.archived) {
    endRef = (git(root, ['log', '--diff-filter=A', '--format=%H', '-n', '1', '--', archivedMeta]).trim() || 'HEAD').trim()
    // A change created and archived in the same commit has no open-only add:
    // its first touch is the archive commit itself.
    if (!openSha) openSha = endRef === 'HEAD' ? '' : endRef
  }
  if (!openSha) throw new Error(`${id}: cannot find the commit that opened ${change}`)
  const baseRev = base ?? `${openSha}^`

  let files = [...paths]
  if (files.length === 0) {
    const tasksFile = path.join(location.path, 'tasks.md')
    const tasks = fs.existsSync(tasksFile) ? fs.readFileSync(tasksFile, 'utf8') : ''
    files = extractDeclaredPaths(field(section(tasks, 'Delivery Record') ?? '', '影响面') ?? '')
    // The reverse patch is the fix only: the permanent regression and other
    // test hunks stay out of the default patch (pass --path to include one).
    const regression = permanentRegression(card.text)
    files = files.filter(file => !file.startsWith('tests/') && !(regression && !regression.direct && file === regression.file))
  }
  if (files.length === 0) throw new Error(`${id}: no paths; pass --path <file> or fill Delivery Record.影响面`)

  const patch = git(root, ['diff', '-R', '--no-color', '--no-ext-diff', `${baseRev}..${endRef}`, '--', ...files])
  if (patch.trim() === '') throw new Error(`${id}: the reverse diff for ${change} is empty (${baseRev}..${endRef})`)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-reverse-patch-'))
  const patchFile = path.join(tmp, 'reverse.patch')
  fs.writeFileSync(patchFile, patch.endsWith('\n') ? patch : `${patch}\n`)
  try {
    git(root, ['apply', '--check', patchFile])
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
  return { card: id, change, base: baseRev, end: endRef, files, patch }
}

const RED_GREEN_FENCE = /(^|\n)(`{3,})diff[ \t]*\r?\n([\s\S]*?)\r?\n\2[ \t]*(?:\r?\n|$)/

function replaceRedGreenFence(text: string, patch: string): string {
  const body = section(text, '红绿证据')
  if (body === null) throw new Error('missing ## 红绿证据')
  if (!RED_GREEN_FENCE.test(body)) throw new Error('## 红绿证据 needs a fenced ```diff reverse patch')
  const patchBody = patch.replace(/\n+$/, '')
  const nextBody = body.replace(RED_GREEN_FENCE, (_match, lead: string, ticks: string) => `${lead}${ticks}diff\n${patchBody}\n${ticks}\n`)
  const lines = text.split('\n')
  const start = lines.findIndex(line => /^##\s+红绿证据\s*$/i.test(line.trim()))
  const following: string[] = []
  let afterSection = false
  for (const line of lines.slice(start + 1)) {
    if (!afterSection && /^##\s+/.test(line)) afterSection = true
    if (afterSection) following.push(line)
  }
  const next = [...lines.slice(0, start + 1), ...nextBody.split('\n'), ...following].join('\n')
  return text.endsWith('\n') && !next.endsWith('\n') ? `${next}\n` : next
}

/** Refresh a live card's static reverse-patch fence. Archived cards stay frozen. */
export function writeReversePatchToCard(
  root: string,
  id: string,
  opts: { paths?: readonly string[]; base?: string } = {},
): ReversePatchResult {
  const card = readCard(root, id)
  if (!card) throw new Error(`card not found: ${id}`)
  const rel = path.relative(root, card.file).replaceAll('\\', '/')
  if (rel.startsWith('_backlog/_archive/')) {
    throw new Error(`${id}: archived cards stay frozen; reverse-patch --write refuses archived cards`)
  }
  const result = reversePatchForCard(root, id, opts)
  const next = replaceRedGreenFence(card.text, result.patch)
  fs.writeFileSync(card.file, next.endsWith('\n') ? next : `${next}\n`, 'utf8')
  return result
}

function main(argv: readonly string[]): void {
  const paths: string[] = []
  let base: string | undefined
  let id: string | undefined
  const write = argv.includes('--write')
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--path' && argv[index + 1]) {
      paths.push(argv[index + 1] as string)
      index += 1
    } else if (argv[index] === '--base' && argv[index + 1]) {
      base = argv[index + 1]
      index += 1
    } else if (!argv[index]?.startsWith('--') && id === undefined) {
      id = argv[index]
    }
  }
  if (!id) {
    process.stderr.write('usage: node tools/backlog/reverse-patch.ts <card-id> [--path <file>]... [--base <rev>] [--json] [--write]\n')
    process.exit(2)
  }
  try {
    const root = repoRoot()
    const opts = {
      paths,
      ...(base === undefined ? {} : { base }),
    }
    const result = write ? writeReversePatchToCard(root, id, opts) : reversePatchForCard(root, id, opts)
    if (argv.includes('--json')) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    } else {
      process.stdout.write(`reverse-patch ${id}: ${result.change} (${result.base}..${result.end})\n`)
      if (write) process.stdout.write(`reverse-patch ${id}: wrote fence\n`)
      process.stdout.write(`\`\`\`\`diff\n${result.patch.replace(/\n$/, '')}\n\`\`\`\`\n`)
    }
  } catch (error) {
    process.stderr.write(`reverse-patch: ${errorMessageOf(error)}\n`)
    process.exitCode = 2
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2))
