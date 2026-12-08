/**
 * Audit `openspec/changes/archive/STATUS.md`, the hand-written reading map of
 * the archive. Consumed by the `openspec` gate and `tools/openspec/archive-change.mjs`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { discoverSpecFiles, repoRoot, splitLedgerRow } from './lib.ts'
import { loadRejectedCorpus } from './rejected.ts'

const STATUS_REL = 'openspec/changes/archive/STATUS.md'
const ARCHIVE_REL = 'openspec/changes/archive'

function section(text: string, name: string): string[] {
  const lines = text.split('\n')
  const start = lines.findIndex(line => new RegExp(`^##\\s+${name}\\b`, 'i').test(line.trim()))
  if (start < 0) return []
  const body: string[] = []
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    if (/^##\s+/.test(line)) break
    body.push(line)
  }
  return body
}

function tableRows(lines: readonly string[]): string[][] {
  return lines
    .filter(line => /^\|/.test(line) && !/^\|\s*-+/.test(line))
    .map(line => splitLedgerRow(line))
    .filter(cells => cells.length >= 2 && !/^(Era|Change|Status)$/i.test(cells[0] ?? ''))
}

function firstCode(text: string): string | null {
  return /`([^`]+)`/.exec(text)?.[1] ?? null
}

function changeDirs(root: string): string[] {
  const dir = path.join(root, ARCHIVE_REL)
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter(name => fs.statSync(path.join(dir, name)).isDirectory())
    .sort()
}

function specDelta(dir: string): boolean {
  return discoverSpecFiles(path.join(dir, 'specs')).length > 0
}

function rejectedIds(root: string): Set<string> {
  return new Set(loadRejectedCorpus(root).all.map(item => item.id))
}

/** Return the STATUS.md consistency errors for `root`; empty means consistent. */
export function statusAuditErrors(root: string = repoRoot()): string[] {
  const statusFile = path.join(root, STATUS_REL)
  if (!fs.existsSync(statusFile)) return [`missing ${STATUS_REL}`]

  const errors: string[] = []
  const text = fs.readFileSync(statusFile, 'utf8')
  const dirs = changeDirs(root)
  const dirSet = new Set(dirs)

  for (const match of text.matchAll(/`(\d{4}-\d{2}-\d{2}-[^`]+)`/g)) {
    const name = match[1] ?? ''
    if (name && !dirSet.has(name)) errors.push(`STATUS.md names a missing change: ${name}`)
  }

  const banners = new Map<string, string>()
  for (const name of dirs) {
    const proposal = path.join(root, ARCHIVE_REL, name, 'proposal.md')
    if (!fs.existsSync(proposal)) continue
    const body = fs.readFileSync(proposal, 'utf8')
    const match = /^> \*\*Archive status:\s*([^*]+)\*\*/m.exec(body)
    if (match?.[1]) banners.set(name, match[1].trim())
  }

  const rows = tableRows(section(text, 'Superseded or amended'))
    .map(cells => ({ name: firstCode(cells[0] ?? ''), successor: cells[2] ?? '' }))
    .filter((row): row is { name: string; successor: string } => Boolean(row.name))
  const rowNames = new Set(rows.map(row => row.name))

  for (const row of rows) {
    if (!banners.has(row.name)) errors.push(`superseded row has no proposal banner: ${row.name}`)
  }
  for (const name of banners.keys()) {
    if (!rowNames.has(name)) errors.push(`proposal banner has no superseded/amended row: ${name}`)
  }

  const processOnly = section(text, 'Process-only archive')
    .filter(line => /^-\s+`/.test(line))
    .map(line => firstCode(line))
    .filter((item): item is string => Boolean(item))
  const noSpec = dirs.filter(name => !specDelta(path.join(root, ARCHIVE_REL, name)))
  for (const name of processOnly) {
    if (!dirSet.has(name)) continue
    if (!noSpec.includes(name)) errors.push(`process-only change has a spec delta: ${name}`)
  }
  for (const name of noSpec) {
    if (!processOnly.includes(name)) errors.push(`no-spec change is not in the process-only list: ${name}`)
  }

  const rejected = rejectedIds(root)
  for (const row of rows) {
    for (const match of row.successor.matchAll(/\bR-\d{3,}\b/g)) {
      if (!rejected.has(match[0])) errors.push(`superseded row names a missing rejected id: ${match[0]} (${row.name})`)
    }
    for (const match of row.successor.matchAll(/\bD\d+\b/g)) {
      errors.push(`superseded row cites retired ledger id ${match[0]} (${row.name}); cite a current spec, change, or R-NNN`)
    }
  }

  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const rawLink = (match[1] ?? '').trim()
    if (/^(https?:|mailto:|#)/.test(rawLink)) continue
    const target = rawLink.replace(/[#?].*$/, '')
    if (!target) continue
    const resolved = path.resolve(path.dirname(statusFile), decodeURIComponent(target))
    if (!fs.existsSync(resolved)) errors.push(`STATUS.md has a broken link: ${match[1] ?? ''}`)
  }

  return errors
}
