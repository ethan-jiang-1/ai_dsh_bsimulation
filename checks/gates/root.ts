import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { errorMessage, exists, git } from './lib.ts'

/**
 * A repo-relative file a package.json script spells out. The leading class
 * keeps `--config vitest.config.ts` and quoted arguments matched while ignoring
 * relative imports and flags; the extension class keeps prose and bare command
 * names out.
 */
const SCRIPT_ROOTS = 'checks|tools|probes|tests|docs|packages|vendor|openspec|snapshots|_dist'
const SCRIPT_EXTENSIONS = 'ts|tsx|mts|cts|mjs|cjs|js|json|jsonc|yml|yaml|sh|md'
const SCRIPT_PATH_RE = new RegExp(
  `(?:^|[\\s"'=:(])((?:\\./)?(?:${SCRIPT_ROOTS})/[A-Za-z0-9_./-]+\\.(?:${SCRIPT_EXTENSIONS}))`,
  'g',
)

/** The doc section the gate parses as the root layout registry. */
const ROOT_LAYOUT_DOC = 'docs/engineering/repo-hygiene.md'
const ROOT_LAYOUT_HEADING = 'Root layout registry'
const ROOT_ENTRY_RE = /^[A-Za-z0-9._-]+\/?$/
const ROOT_DECISION_RE = /^human:(\d{4})-(\d{2})-(\d{2})$/
const ROLE_PLACEHOLDER_RE = /^(?:tbd|todo|pending|n\/a|none|-|—|)$/i

export interface RootLayoutRow {
  readonly entry: string
  readonly role: string
  readonly decision: string
}

export interface RootLayoutParse {
  readonly rows: RootLayoutRow[]
  readonly errors: string[]
}

export interface RootLayoutScan {
  readonly tracked: readonly string[]
  readonly present: readonly string[]
  readonly ignored: readonly string[]
  readonly kinds: Readonly<Record<string, 'file' | 'dir'>>
}

/**
 * Every concrete repo file a `package.json` script names must exist.
 *
 * A command that points at a renamed or deleted file still starts fine and
 * fails only when someone runs it, so a closeout can pass while `pnpm <script>`
 * is broken. This turns that into a gate failure. Globs, `<placeholder>`
 * templates, and `$VARS` are skipped: they are not nameable files.
 * @param root - repository root
 * @param scripts - the parsed `package.json#scripts` value
 * @returns one message per missing path, empty when every token resolves
 */
export function scriptPathProblems(root: string, scripts: unknown): string[] {
  if (!scripts || typeof scripts !== 'object' || Array.isArray(scripts)) {
    return ['package.json#scripts is missing or is not an object']
  }
  const problems: string[] = []
  for (const [name, raw] of Object.entries(scripts).sort(([a], [b]) => a.localeCompare(b))) {
    for (const match of String(raw).matchAll(SCRIPT_PATH_RE)) {
      const rel = (match[1] ?? '').replace(/^\.\//, '')
      if (rel === '' || /[*<>${}]/.test(rel)) continue
      if (!exists(path.join(root, rel))) {
        problems.push(`package.json script "${name}" names a missing path: ${rel}`)
      }
    }
  }
  return problems
}

/** The lines under the registry heading, or null when the section is absent. */
function rootLayoutSection(text: string): string[] | null {
  const lines = text.split('\n')
  const start = lines.findIndex(line => new RegExp(`^##\\s+${ROOT_LAYOUT_HEADING}\\s*$`).test(line))
  if (start < 0) return null
  const end = lines.findIndex((line, index) => index > start && /^##\s+/.test(line))
  return lines.slice(start + 1, end < 0 ? lines.length : end)
}

/** Markdown table lines, ignoring fenced examples. */
function registryTable(lines: readonly string[]): string[] {
  const table: string[] = []
  let fenced = false
  for (const raw of lines) {
    const line = raw.trim()
    if (/^(?:`{3,}|~{3,})/.test(line)) {
      fenced = !fenced
      continue
    }
    if (!fenced && line.startsWith('|')) table.push(line)
  }
  return table
}

function tableCells(line: string): string[] {
  return line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
}

/** A real calendar date behind `human:<YYYY-MM-DD>`; the shape alone admits 2026-13-45. */
function isHumanDecision(value: string): boolean {
  const match = ROOT_DECISION_RE.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/**
 * Parse the root layout registry table from repo-hygiene. Fails closed: a
 * missing section, a missing/empty table, and a malformed row are all errors.
 * @param text - `docs/engineering/repo-hygiene.md`
 * @returns the registered rows and every shape error found
 */
export function parseRootLayout(text: string): RootLayoutParse {
  const section = rootLayoutSection(text)
  if (section === null) {
    return { rows: [], errors: [`${ROOT_LAYOUT_DOC} is missing the "## ${ROOT_LAYOUT_HEADING}" section`] }
  }
  const table = registryTable(section)
  if (table.length < 2) {
    return { rows: [], errors: ['the root layout registry has no table; a missing registry proves nothing'] }
  }
  if (tableCells(table[0] ?? '').join('|') !== 'Entry|Role|Decision') {
    return { rows: [], errors: ['the root layout registry header must be `| Entry | Role | Decision |`'] }
  }
  const errors: string[] = []
  const delimiter = tableCells(table[1] ?? '')
  if (delimiter.length !== 3 || !delimiter.every(cell => /^:?-{3,}:?$/.test(cell))) {
    errors.push('the root layout registry delimiter row is malformed')
  }
  const rows: RootLayoutRow[] = []
  const seen = new Set<string>()
  for (const line of table.slice(2)) {
    const cells = tableCells(line)
    if (cells.length !== 3) {
      errors.push(`root layout registry row has ${cells.length} column(s), expected 3: ${line}`)
      continue
    }
    const entry = (cells[0] ?? '').replaceAll('`', '').trim()
    const role = (cells[1] ?? '').replaceAll('`', '').trim()
    const decision = (cells[2] ?? '').replaceAll('`', '').trim()
    if (!ROOT_ENTRY_RE.test(entry)) {
      errors.push(`root layout registry has an invalid entry "${entry}"; use the bare top-level name, with a trailing slash for a directory`)
      continue
    }
    if (seen.has(entry)) {
      errors.push(`root layout registry repeats ${entry}`)
      continue
    }
    seen.add(entry)
    if (ROLE_PLACEHOLDER_RE.test(role)) errors.push(`root layout entry ${entry} needs a real Role`)
    if (!isHumanDecision(decision)) {
      errors.push(`root layout entry ${entry} needs Decision human:<YYYY-MM-DD>; only a human authorizes a root entry, so stop and ask instead of dating it yourself`)
    }
    rows.push({ entry, role, decision })
  }
  if (rows.length === 0) errors.push('the root layout registry has no rows; an empty registry proves nothing')
  return { rows, errors }
}

/**
 * Compare the registry with the tracked root and the working tree.
 *
 * The root is frozen: a tracked entry without a row, a row git does not track, a
 * non-ignored untracked entry, and a wrong kind (file vs directory) are errors.
 * @param rows - parsed registry rows
 * @param scan - tracked/present/ignored top-level names and their disk kinds
 * @returns one message per divergence
 */
export function rootLayoutViolations(rows: readonly RootLayoutRow[], scan: RootLayoutScan): string[] {
  const errors: string[] = []
  const registered = new Map(rows.map(row => [row.entry.replace(/\/$/, ''), row.entry]))
  const tracked = new Set(scan.tracked)
  for (const name of [...tracked].sort()) {
    if (registered.has(name)) continue
    errors.push(
      `unregistered root entry ${name}: the tracked root layout is frozen. Stop and ask a human before adding it; `
      + `only after a human approves, add a row with Decision human:<YYYY-MM-DD> to the "## ${ROOT_LAYOUT_HEADING}" table in ${ROOT_LAYOUT_DOC}`,
    )
  }
  for (const [name, entry] of [...registered].sort()) {
    if (tracked.has(name)) continue
    errors.push(`root layout registry names ${entry}, which git does not track; remove the row or restore the entry`)
  }
  const ignored = new Set(scan.ignored)
  for (const name of [...scan.present].sort()) {
    if (tracked.has(name) || ignored.has(name)) continue
    errors.push(
      `untracked root entry ${name}: root content is either tracked and registered or local and ignored; `
      + 'ask a human before registering it, remove it, or add it to .gitignore',
    )
  }
  for (const row of rows) {
    const name = row.entry.replace(/\/$/, '')
    const kind = scan.kinds[name]
    if (kind === undefined) {
      errors.push(`root layout entry ${row.entry} is registered but does not exist on disk`)
    } else if ((kind === 'dir') !== row.entry.endsWith('/')) {
      errors.push(
        kind === 'dir'
          ? `root layout entry ${row.entry} is a directory; write it with a trailing slash`
          : `root layout entry ${row.entry} is a file; write it without a trailing slash`,
      )
    }
  }
  return errors
}

/** True when `git check-ignore` reports the top-level entry as local-only. */
function ignoredByGit(root: string, name: string): boolean {
  try {
    execFileSync('git', ['check-ignore', '--quiet', '--', name], { cwd: root, stdio: ['ignore', 'ignore', 'ignore'] })
    return true
  } catch {
    // `check-ignore` exits 1 for "not ignored"; any other failure is treated as
    // not ignored so the entry is reported instead of silently passing.
    return false
  }
}

function firstSegments(files: readonly string[]): string[] {
  const names = new Set<string>()
  for (const file of files) {
    const name = file.split('/')[0] ?? ''
    if (name !== '') names.add(name)
  }
  return [...names].sort()
}

/**
 * Read what git says about the root: tracked, present, ignored, and each
 * present entry's kind. Throws when git cannot answer, so the caller fails.
 * @param root - repository root
 * @returns the scan the registry comparison needs
 */
export function scanRootLayout(root: string): RootLayoutScan {
  const tracked = firstSegments(git(root, ['-c', 'core.quotePath=false', 'ls-files']).split('\n').filter(Boolean))
  const present = fs.readdirSync(root).filter(name => name !== '.git')
  const kinds: Record<string, 'file' | 'dir'> = {}
  for (const name of present) kinds[name] = fs.statSync(path.join(root, name)).isDirectory() ? 'dir' : 'file'
  const trackedSet = new Set(tracked)
  const ignored = present.filter(name => !trackedSet.has(name) && ignoredByGit(root, name))
  return { tracked, present, ignored, kinds }
}

/**
 * The root gate: required files, no revived notes/plans layer, resolvable
 * package scripts, and the frozen root layout registry.
 * @param root - repository root
 * @returns errors plus the non-fatal skips (a root without `.git`)
 */
export function checkRoot(root: string): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  const files = [
    'AGENTS.md',
    'README.md',
    'CONTEXT-MAP.md',
    'package.json',
    'pnpm-workspace.yaml',
    'tsconfig.json',
    '.gitignore',
    'tools/dev/env.sh',
    'checks/verify/verify.ts',
  ]
  for (const rel of files) if (!exists(path.join(root, rel))) errors.push(`missing ${rel}`)
  if (exists(path.join(root, 'notes'))) errors.push('notes/ exists (R-047)')
  if (exists(path.join(root, '_backlog/plans'))) errors.push('_backlog/plans/ exists (R-047)')

  const pkgFile = path.join(root, 'package.json')
  if (exists(pkgFile)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8')) as { scripts?: unknown }
      errors.push(...scriptPathProblems(root, pkg.scripts))
    } catch {
      errors.push('package.json is not valid JSON')
    }
  }

  const registryFile = path.join(root, ROOT_LAYOUT_DOC)
  if (!exists(registryFile)) {
    errors.push(`missing ${ROOT_LAYOUT_DOC} (the root layout registry)`)
    return { ok: false, errors, warnings }
  }
  const parsed = parseRootLayout(fs.readFileSync(registryFile, 'utf8'))
  errors.push(...parsed.errors)
  if (parsed.errors.length === 0) {
    if (!exists(path.join(root, '.git'))) {
      warnings.push('no .git; the tracked root layout was not compared')
      return { ok: errors.length === 0, errors, warnings }
    }
    try {
      errors.push(...rootLayoutViolations(parsed.rows, scanRootLayout(root)))
    } catch (error) {
      errors.push(`cannot read the tracked root layout: ${errorMessage(error)}`)
    }
  }
  return { ok: errors.length === 0, errors, warnings }
}
