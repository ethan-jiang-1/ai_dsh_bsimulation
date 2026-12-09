import fs from 'node:fs'
import path from 'node:path'
import { exists } from './lib.ts'

export interface DocMapEntry {
  file: string
  dir: string
  dirs: boolean
  files: boolean
  /**
   * The map is a table index, not just prose: every direct child needs its own
   * `| \`name\` |` row, and every such row must name a real child. Prose
   * mentions do not satisfy it — a name dropped from the table is a reader
   * losing the pointer, even while the filename survives elsewhere.
   */
  table?: boolean
}

export const MAPS: DocMapEntry[] = [
  { file: 'checks/README.md', dir: 'checks', dirs: true, files: true },
  { file: 'probes/analyze/README.md', dir: 'probes/analyze', dirs: false, files: true },
  { file: 'probes/eval/README.md', dir: 'probes/eval', dirs: false, files: true },
  { file: 'probes/e2e/README.md', dir: 'probes/e2e', dirs: false, files: true },
  { file: 'probes/session/README.md', dir: 'probes/session', dirs: false, files: true },
  { file: 'tests/README.md', dir: 'tests', dirs: true, files: false },
  { file: 'tests/checks/README.md', dir: 'tests/checks', dirs: true, files: true },
  { file: 'tests/contracts/README.md', dir: 'tests/contracts', dirs: false, files: true, table: true },
  { file: 'tests/lib/README.md', dir: 'tests/lib', dirs: true, files: false },
  { file: 'tests/helpers/README.md', dir: 'tests/helpers', dirs: true, files: true },
  { file: 'tools/README.md', dir: 'tools', dirs: true, files: true },
  { file: 'tools/dev/README.md', dir: 'tools/dev', dirs: true, files: true },
  { file: 'snapshots/README.md', dir: 'snapshots', dirs: true, files: false },
  { file: 'snapshots/session/README.md', dir: 'snapshots/session', dirs: true, files: true },
  { file: 'packages/bizsim-pack/scripts/bsim/README.md', dir: 'packages/bizsim-pack/scripts/bsim', dirs: true, files: true },
  { file: 'packages/bizsim-pack/src/client/README.md', dir: 'packages/bizsim-pack/src/client', dirs: true, files: true },
  { file: 'probes/README.md', dir: 'probes', dirs: true, files: false },
]

/** Backticks plus Markdown labels/targets: a map may point with either. */
export function mapTokens(text: string): string[] {
  const tokens: string[] = []
  for (const match of text.matchAll(/`([^`\n]+)`/g)) tokens.push((match[1] ?? '').trim())
  for (const match of text.matchAll(/\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const label = (match[1] ?? '').trim()
    if (label) tokens.push(label)
    tokens.push((match[2] ?? '').split('#')[0]?.trim() ?? '')
  }
  return tokens.filter(Boolean)
}

/** Direct children, README and dot entries excluded. Directories carry a slash. */
export function mapChildren(root: string, map: DocMapEntry): string[] | null {
  const dir = path.join(root, map.dir)
  if (!exists(dir)) return null
  const children: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'README.md' || entry.name.startsWith('.')) continue
    if (entry.isDirectory() && map.dirs) children.push(`${entry.name}/`)
    else if (entry.isFile() && map.files) children.push(entry.name)
  }
  return children.sort()
}

/** First-column backticked names in Markdown table rows (`| \`name\` | ...`). */
export function tableRowNames(text: string): string[] {
  const names: string[] = []
  for (const line of text.split('\n')) {
    const match = /^\|\s*`([^`]+)`\s*\|/.exec(line)
    if (match?.[1]) names.push(match[1].trim())
  }
  return names
}

/**
 * A table map is an index: every child has a row, every row names a child.
 * A prose mention elsewhere in the file is not a row.
 */
function tableIndexProblems(file: string, text: string, children: readonly string[]): string[] {
  const errors: string[] = []
  const rows = tableRowNames(text)
  const seen = new Set<string>()
  for (const row of rows) {
    if (seen.has(row)) errors.push(`${file}: table repeats ${row}`)
    seen.add(row)
    if (!children.includes(row)) errors.push(`${file}: table row ${row} names no entry in the mapped directory`)
  }
  for (const child of children) {
    if (!seen.has(child)) errors.push(`${file}: table does not index ${child}`)
  }
  return errors
}

function named(tokens: readonly string[], child: string): boolean {
  if (child.endsWith('/')) return tokens.some(token => token === child || token.startsWith(child))
  return tokens.includes(child) || tokens.includes(`./${child}`)
}

function dirsUnder(root: string, rel: string, depth = 3): string[] {
  const base = path.join(root, rel)
  if (!exists(base)) return []
  const out: string[] = []
  const walk = (current: string, prefix: string, level: number): void => {
    if (level > depth) return
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === 'node_modules' || entry.name.startsWith('.')) continue
      const next = `${prefix}${entry.name}/`
      out.push(next)
      walk(path.join(current, entry.name), next, level + 1)
    }
  }
  walk(base, '', 1)
  return out
}

function staleDirs(root: string, map: DocMapEntry, tokens: readonly string[]): string[] {
  const errors: string[] = []
  const nested = dirsUnder(root, map.dir)
  for (const token of tokens) {
    if (!token.endsWith('/') || token.includes('*') || token.includes('{') || token.includes('<')) continue
    if (token.startsWith('runtime/') || token.startsWith('runs/') || token.startsWith('../')) continue
    const candidates = [
      path.join(root, map.dir, token),
      path.join(root, token),
      path.join(root, 'packages/bizsim-pack', token),
    ]
    if (candidates.some(candidate => exists(candidate))) continue
    if (nested.some(dir => dir === token || dir.endsWith(token))) continue
    errors.push(`${map.file}: ${token} does not resolve`)
  }
  return errors
}

/**
 * Pure coverage check: a map is a promise that its directory is fully named.
 */
export function mapProblems(
  root: string,
  { maps = MAPS, gateNames = [] }: { maps?: DocMapEntry[]; gateNames?: string[] } = {},
): string[] {
  const errors: string[] = []
  if (maps.length === 0) return ['doc-maps: no maps declared']
  for (const map of maps) {
    const file = path.join(root, map.file)
    if (!exists(file)) {
      errors.push(`${map.file}: map is missing`)
      continue
    }
    const text = fs.readFileSync(file, 'utf8')
    const tokens = mapTokens(text)
    const children = mapChildren(root, map)
    if (children === null) {
      errors.push(`${map.file}: maps missing directory ${map.dir}`)
      continue
    }
    if (children.length === 0) {
      errors.push(`${map.file}: ${map.dir} has no children; an empty map proves nothing`)
      continue
    }
    for (const child of children) {
      if (!named(tokens, child)) errors.push(`${map.file}: does not name ${child}`)
    }
    if (map.table) errors.push(...tableIndexProblems(map.file, text, children))
    errors.push(...staleDirs(root, map, tokens))
  }
  const checks = path.join(root, 'checks/README.md')
  if (gateNames.length > 0 && exists(checks)) {
    const text = fs.readFileSync(checks, 'utf8')
    for (const name of gateNames) {
      const escaped = name.replaceAll('-', '\\-')
      if (!new RegExp(`(^|[^a-z0-9-])${escaped}([^a-z0-9-]|$)`, 'i').test(text)) {
        errors.push(`checks/README.md: does not name gate ${name}`)
      }
    }
  }
  return errors
}

export function checkDocMaps(
  root: string,
  options: { maps?: DocMapEntry[]; gateNames?: string[] } = {},
): { ok: boolean; errors: string[] } {
  const errors = mapProblems(root, options)
  return { ok: errors.length === 0, errors }
}
