#!/usr/bin/env node
/**
 * Mechanical research-thread archive (`operate` surface):
 *
 *   pnpm research:archive <slug> [--dry-run] [--date YYYY-MM-DD]
 *
 * It performs the documented `git mv` procedure only: move the title directory
 * `_backlog/research/<slug>` to `_backlog/_archive/research/<slug>` unchanged,
 * fill the `> 归档：` banner, update both indexes, and repair relative links in
 * the moved thread. It does not decide whether the research is finished.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { localDate, repoRoot } from '../../checks/gates/lib.ts'
import { errorMessageOf } from '../lib/errors.ts'

const LIVE_SHELF = '_backlog/research'
const ARCHIVE_SHELF = '_backlog/_archive/research'
const INDEX = 'README.md'
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const NEW_SECTION = '新归档'

function isCalendarDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false
  const stamp = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(stamp.getTime()) && stamp.toISOString().slice(0, 10) === value
}

export interface ArchiveResearchOptions {
  /** `YYYY-MM-DD`; defaults to today's local date. */
  date?: string | null | undefined
  dryRun?: boolean | undefined
}

export interface ArchiveResearchResult {
  slug: string
  from: string
  to: string
  moved: boolean
  alreadyArchived: boolean
  dryRun: boolean
  changed: string[]
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function threadLinkPattern(slug: string): RegExp {
  return new RegExp(`\\]\\(${escapeRegExp(slug)}/(?:README\\.md)?\\)`)
}

function listThreads(root: string, shelfRel: string): string[] {
  const dir = path.join(root, shelfRel)
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
    .map(entry => entry.name)
    .sort()
}

/** Accept the full `<date>-<slug>` directory name, or a unique suffix such as `<slug>`. */
export function resolveResearchThread(root: string, input: string): string {
  const clean = input.trim().replace(/\/+$/, '').replaceAll('\\', '/')
  if (!clean || clean.includes('/') || clean === '.' || clean === '..' || clean.startsWith('.')) {
    throw new Error(`invalid research slug: ${JSON.stringify(input)} (pass the thread directory name, e.g. 2026-12-27-topic)`)
  }
  const live = listThreads(root, LIVE_SHELF)
  const archived = listThreads(root, ARCHIVE_SHELF)
  if (live.includes(clean) || archived.includes(clean)) return clean
  const matches = [...new Set([
    ...live.filter(name => name.endsWith(`-${clean}`)),
    ...archived.filter(name => name.endsWith(`-${clean}`)),
  ])]
  if (matches.length === 0) {
    throw new Error(`research thread not found: ${clean} (looked in ${LIVE_SHELF} and ${ARCHIVE_SHELF})`)
  }
  if (matches.length > 1) {
    throw new Error(`research slug ${JSON.stringify(clean)} is ambiguous: ${matches.join(', ')}; pass the full directory name`)
  }
  return matches[0] ?? clean
}

function lineValue(text: string, label: string): string | null {
  return new RegExp(`^>\\s*${label}\\s*(.*)$`, 'm').exec(text)?.[1]?.trim() ?? null
}

function withArchiveDate(text: string, date: string): string {
  const match = /^(>\s*归档：\s*)(.*)$/m.exec(text)
  if (match) {
    const current = (match[2] ?? '').trim()
    if (DATE_RE.test(current)) return text
    return text.replace(/^>\s*归档：.*$/m, `> 归档：${date}`)
  }
  const lines = text.split('\n')
  let last = -1
  for (let i = 0; i < lines.length; i += 1) {
    if (/^>\s*(问题|消费者|产出的卡|结论)：/.test(lines[i] ?? '')) last = i
  }
  if (last < 0) return text
  lines.splice(last + 1, 0, `> 归档：${date}`)
  return lines.join('\n')
}

function titleNameOf(titlePage: string, slug: string): string {
  const h1 = /^#\s+(.+)$/m.exec(titlePage)?.[1]?.trim() ?? ''
  if (h1 === '') return slug
  const colon = h1.search(/[：:]/)
  const name = colon >= 0 ? h1.slice(colon + 1).trim() : h1
  return name === '' ? slug : name
}

function splitRow(line: string): string[] {
  return line.split('|').slice(1, -1).map(cell => cell.trim())
}

function materialCount(threadDir: string): number {
  return fs.readdirSync(threadDir).filter(name => name.endsWith('.md') && name !== INDEX).length
}

/** Remove the live index row that names `slug` (or the README variant). */
function withoutLiveRow(text: string, slug: string): string {
  const pattern = threadLinkPattern(slug)
  return text
    .split('\n')
    .filter(line => !(line.trim().startsWith('|') && pattern.test(line)))
    .join('\n')
}

function headingRows(lines: readonly string[], headingIndex: number): number {
  let rows = 0
  let separator = false
  for (let i = headingIndex + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    if (/^##\s+/.test(line)) break
    if (!line.trim().startsWith('|')) continue
    if (/^\|(?:\s*:?-{3,}:?\s*\|)+\s*$/.test(line.trim())) {
      separator = true
      continue
    }
    if (separator) rows += 1
  }
  return rows
}

function setHeadingCount(lines: string[], headingIndex: number): void {
  const rows = headingRows(lines, headingIndex)
  const heading = lines[headingIndex] ?? ''
  lines[headingIndex] = /（\d+）|\(\d+\)/.test(heading)
    ? heading.replace(/（\d+）|\(\d+\)/, `（${rows}）`)
    : `${heading.replace(/\s+$/, '')}（${rows}）`
}

/** Add the archive-index row once; returns the updated text and whether it changed. */
function withArchiveRow(text: string, slug: string, row: string): { text: string; changed: boolean } {
  if (threadLinkPattern(slug).test(text)) return { text, changed: false }
  const lines = text.split('\n')
  const headingIndex = lines.findIndex(line => new RegExp(`^##\\s+${NEW_SECTION}(?:（\\d+）|\\(\\d+\\))?\\s*$`).test(line))
  if (headingIndex >= 0) {
    let separator = -1
    for (let i = headingIndex + 1; i < lines.length; i += 1) {
      if (/^##\s+/.test(lines[i] ?? '')) break
      if (/^\|(?:\s*:?-{3,}:?\s*\|)+\s*$/.test((lines[i] ?? '').trim())) {
        separator = i
        break
      }
    }
    if (separator < 0) {
      // A heading without a table: rebuild the whole minimal section.
      const replacement = [
        `## ${NEW_SECTION}（1）`,
        '',
        '| 题名 | 问题 | 材料 | 历史消费者 | 归档 |',
        '|---|---|---|---|---|',
        row,
      ]
      lines.splice(headingIndex, 1, ...replacement)
    } else {
      lines.splice(separator + 1, 0, row)
      setHeadingCount(lines, headingIndex)
    }
    return { text: lines.join('\n'), changed: true }
  }

  let insertAt = lines.findIndex(line => /^##\s+/.test(line) && !/^##\s+(怎么读|迁移规则|维护|冷史摘要)\s*$/.test(line))
  if (insertAt < 0) insertAt = lines.findIndex(line => /^##\s+冷史摘要\s*$/.test(line))
  if (insertAt < 0) insertAt = lines.findIndex(line => /^##\s+维护\s*$/.test(line))
  if (insertAt < 0) insertAt = lines.length
  const block = [
    `## ${NEW_SECTION}（1）`,
    '',
    '| 题名 | 问题 | 材料 | 历史消费者 | 归档 |',
    '|---|---|---|---|---|',
    row,
    '',
  ]
  lines.splice(insertAt, 0, ...block)
  return { text: lines.join('\n'), changed: true }
}

/** Rewrite relative Markdown links that resolved against the live directory to keep resolving after the move. */
function rewriteRelativeLinks(markdown: string, oldDir: string, newDir: string, root: string): string {
  return markdown.replace(/\]\(([^)\s]+)\)/g, (full, rawTarget: string) => {
    const target = rawTarget.trim()
    if (target === '' || /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(target)) return full
    const hash = target.indexOf('#')
    const pathPart = hash >= 0 ? target.slice(0, hash) : target
    const suffix = hash >= 0 ? target.slice(hash) : ''
    if (pathPart === '') return full
    const absolute = path.resolve(oldDir, pathPart)
    const insideThread = path.relative(oldDir, absolute)
    if (insideThread === '' || (!insideThread.startsWith('..') && !path.isAbsolute(insideThread))) return full
    const relativeToRoot = path.relative(root, absolute)
    if (relativeToRoot.startsWith('..') || path.isAbsolute(relativeToRoot)) return full
    if (!fs.existsSync(absolute)) return full
    const next = path.relative(newDir, absolute).replaceAll('\\', '/')
    if (next === '' || next === pathPart) return full
    return `](${next}${suffix})`
  })
}

function listMarkdownFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listMarkdownFiles(full))
    else if (entry.name.endsWith('.md')) out.push(full)
  }
  return out
}

function relativePath(root: string, absolute: string): string {
  return path.relative(root, absolute).split(path.sep).join('/')
}

/**
 * Archive one research thread without making any research judgement.
 * @param root repository root
 * @param input thread directory name (or a unique `<slug>` suffix)
 * @param options optional pinned date and dry-run
 */
export function archiveResearch(
  root: string,
  input: string,
  options: ArchiveResearchOptions = {},
): ArchiveResearchResult {
  const slug = resolveResearchThread(root, input)
  const liveDir = path.join(root, LIVE_SHELF, slug)
  const archiveDir = path.join(root, ARCHIVE_SHELF, slug)
  const liveExists = fs.existsSync(liveDir) && fs.statSync(liveDir).isDirectory()
  const archiveExists = fs.existsSync(archiveDir) && fs.statSync(archiveDir).isDirectory()
  if (liveExists && archiveExists) {
    throw new Error(`research thread exists in both ${LIVE_SHELF} and ${ARCHIVE_SHELF}: ${slug}; resolve by hand before archiving`)
  }
  if (!liveExists && !archiveExists) throw new Error(`research thread not found: ${slug}`)

  const date = options.date ?? localDate()
  if (!isCalendarDate(date)) throw new Error(`--date must be a real YYYY-MM-DD date, got ${JSON.stringify(date)}`)
  const dryRun = options.dryRun === true
  const liveIndexFile = path.join(root, LIVE_SHELF, INDEX)
  const archiveIndexFile = path.join(root, ARCHIVE_SHELF, INDEX)
  if (!fs.existsSync(liveIndexFile) || !fs.existsSync(archiveIndexFile)) {
    throw new Error(`research shelf index is missing (${LIVE_SHELF}/${INDEX} or ${ARCHIVE_SHELF}/${INDEX})`)
  }

  const changed: string[] = []
  const writes: Array<{ file: string; text: string }> = []
  const fromRel = relativePath(root, liveDir)
  const toRel = relativePath(root, archiveDir)

  if (archiveExists) {
    // Idempotent re-run: repair only what is missing (banner, index rows).
    const titleFile = path.join(archiveDir, INDEX)
    const title = fs.existsSync(titleFile) ? fs.readFileSync(titleFile, 'utf8') : ''
    const nextTitle = withArchiveDate(title, date)
    if (nextTitle !== title) writes.push({ file: titleFile, text: nextTitle })
    const liveIndex = fs.readFileSync(liveIndexFile, 'utf8')
    const nextLive = withoutLiveRow(liveIndex, slug)
    if (nextLive !== liveIndex) writes.push({ file: liveIndexFile, text: nextLive })
    const archiveIndex = fs.readFileSync(archiveIndexFile, 'utf8')
    const currentArchive = withArchiveRow(archiveIndex, slug, '')
    // It already carries the row iff threadLinkPattern matched; otherwise the
    // caller needs the real row from the live index before it is removed.
    if (currentArchive.changed) {
      const liveRow = liveIndex.split('\n').find(line => line.trim().startsWith('|') && threadLinkPattern(slug).test(line)) ?? ''
      const cells = splitRow(liveRow)
      const row = archivedRow(slug, title, cells[1] ?? '', cells[2] ?? '', cells[3] ?? '', date)
      const nextArchive = withArchiveRow(archiveIndex, slug, row).text
      if (nextArchive !== archiveIndex) writes.push({ file: archiveIndexFile, text: nextArchive })
    }
    for (const entry of writes) changed.push(relativePath(root, entry.file))
    if (!dryRun) for (const entry of writes) fs.writeFileSync(entry.file, entry.text, 'utf8')
    return { slug, from: fromRel, to: toRel, moved: false, alreadyArchived: true, dryRun, changed }
  }

  const titleFile = path.join(liveDir, INDEX)
  const title = fs.existsSync(titleFile) ? fs.readFileSync(titleFile, 'utf8') : ''
  const liveIndex = fs.readFileSync(liveIndexFile, 'utf8')
  const liveRow = liveIndex.split('\n').find(line => line.trim().startsWith('|') && threadLinkPattern(slug).test(line)) ?? null
  const cells = liveRow === null ? [] : splitRow(liveRow)
  const materials = cells[3] ?? `${materialCount(liveDir)} 份`
  const consumers = cells[2] ?? lineValue(title, '消费者：') ?? '—'
  const question = cells[1] ?? lineValue(title, '问题：') ?? titleNameOf(title, slug)
  const row = archivedRow(slug, title, question, consumers, materials, date)

  for (const file of listMarkdownFiles(liveDir)) {
    const raw = fs.readFileSync(file, 'utf8')
    const rewritten = rewriteRelativeLinks(raw, liveDir, archiveDir, root)
    const next = file === titleFile ? withArchiveDate(rewritten, date) : rewritten
    if (next !== raw) writes.push({ file, text: next })
  }
  if (!fs.existsSync(titleFile)) {
    writes.push({ file: titleFile, text: `# ${slug}\n\n> 归档：${date}\n` })
  }

  const nextLive = withoutLiveRow(liveIndex, slug)
  if (nextLive !== liveIndex) writes.push({ file: liveIndexFile, text: nextLive })
  const archiveIndex = fs.readFileSync(archiveIndexFile, 'utf8')
  if (!threadLinkPattern(slug).test(archiveIndex)) {
    writes.push({ file: archiveIndexFile, text: withArchiveRow(archiveIndex, slug, row).text })
  }

  if (dryRun) {
    for (const entry of writes) changed.push(relativePath(root, entry.file))
    changed.push(`${fromRel} -> ${toRel}`)
    return { slug, from: fromRel, to: toRel, moved: false, alreadyArchived: false, dryRun, changed }
  }
  // Move first: if git mv refuses (untracked files, dirty index), no file has
  // been edited yet and the live thread stays exactly as it was.
  try {
    execFileSync('git', ['mv', '--', fromRel, toRel], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (error) {
    throw new Error(`git mv ${fromRel} -> ${toRel} failed: ${errorMessageOf(error).trim()}`)
  }
  for (const entry of writes) {
    const target = entry.file.startsWith(`${liveDir}${path.sep}`)
      ? path.join(archiveDir, path.relative(liveDir, entry.file))
      : entry.file
    fs.writeFileSync(target, entry.text, 'utf8')
    changed.push(relativePath(root, target))
  }
  changed.push(`${fromRel} -> ${toRel}`)
  return { slug, from: fromRel, to: toRel, moved: true, alreadyArchived: false, dryRun, changed }
}

function archivedRow(
  slug: string,
  titlePage: string,
  question: string,
  consumers: string,
  materials: string,
  date: string,
): string {
  const name = titleNameOf(titlePage, slug)
  return `| [${slug}/](${slug}/README.md) · ${name} | ${question || '—'} | ${materials || '—'} | ${consumers || '—'} | ${date} |`
}

function main(): void {
  const argv = process.argv.slice(2)
  const dryRun = argv.includes('--dry-run')
  const dateIndex = argv.indexOf('--date')
  const date = dateIndex >= 0 ? argv[dateIndex + 1] ?? null : null
  const input = argv.find(arg => !arg.startsWith('-') && arg !== date)
  if (!input) {
    process.stderr.write('usage: pnpm research:archive <slug> [--dry-run] [--date YYYY-MM-DD]\n')
    process.exit(2)
  }
  try {
    const result = archiveResearch(repoRoot(), input, { date, dryRun })
    const state = result.dryRun ? 'dry-run' : (result.alreadyArchived ? 'already archived' : 'archived')
    process.stdout.write(`research:archive: ${result.slug} (${state}; ${result.changed.length} change(s))\n`)
    for (const changed of result.changed) process.stdout.write(`  ${changed}\n`)
    if (result.dryRun) process.stdout.write('  (no files were written)\n')
  } catch (error) {
    process.stderr.write(`research:archive: ${errorMessageOf(error).trim()}\n`)
    process.exit(1)
  }
}

const isMain = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
