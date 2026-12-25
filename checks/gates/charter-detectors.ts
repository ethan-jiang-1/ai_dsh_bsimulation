/**
 * The rule ↔ enforcer surface, derived instead of hand-maintained.
 *
 * `CHARTER.md` is the repo's rule index: every invariant names an `Owner` and a
 * `Detector`. What it cannot show is the column that matters when a rule fails
 * again — whether the named detector actually exists, or whether the rule is
 * carried by prose alone. A hand-written "rule ↔ enforcer" table would be a
 * second source of truth (R-061), so this module *computes* the column from the
 * charter itself and shares one reader between the `process` gate and the
 * read-only report in `probes/analyze/rule-enforcement.ts`.
 *
 * A detector line must either name at least one reference that resolves (a
 * registered gate, a `package.json` script, a repo path, or a test file under
 * `tests/`) or declare `无（<reason>）` explicitly. Silence is not a detector:
 * an invariant whose enforcement is prose is exactly the state that lets the
 * same rule fail twice without anyone noticing.
 */
import fs from 'node:fs'
import path from 'node:path'
import { exists } from './lib.ts'
import { GATE_LIST } from './index.ts'

export const CHARTER_FILE = 'CHARTER.md'

/** One reference a detector line names, and whether it resolves. */
export interface DetectorRef {
  raw: string
  kind: 'gate' | 'script' | 'path' | 'test' | 'doc' | 'unknown'
  resolved: boolean
}

/** One charter invariant's enforcement state. */
export interface DetectorRow {
  number: string
  title: string
  line: number
  refs: DetectorRef[]
  declaresNone: boolean
  noneReason: string | null
  enforced: boolean
}

/** `无（reason）` / `无(reason)`; the reason must not be empty. */
const NONE_DECLARATION = /无\s*[（(]\s*([^）)]*?)\s*[）)]/

function readCharter(root: string): string | null {
  const file = path.join(root, CHARTER_FILE)
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return null
  }
}

function scriptNames(root: string): Set<string> {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { scripts?: Record<string, string> }
    return new Set(Object.keys(pkg.scripts ?? {}))
  } catch {
    return new Set()
  }
}

function testBasenames(root: string): Set<string> {
  const names = new Set<string>()
  const walk = (dir: string): void => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
        walk(full)
      } else if (/\.(?:spec|e2e|entry|test)\.[cm]?[jt]sx?$/.test(entry.name)) {
        names.add(entry.name)
      }
    }
  }
  walk(path.join(root, 'tests'))
  return names
}

const DOC_EXT_RE = /\.(?:md|markdown)$/i

function classifyRef(root: string, raw: string, gates: Set<string>, scripts: Set<string>, tests: Set<string>): DetectorRef {
  const value = raw.trim().replace(/^pnpm\s+(?:run\s+)?/, '').replace(/^pnpm\s+/, '')
  const base = value.split(/\s+/)[0] ?? ''
  if (gates.has(value)) return { raw, kind: 'gate', resolved: true }
  if (scripts.has(base) && (value === base || value.startsWith(`${base} `))) return { raw, kind: 'script', resolved: true }
  if (tests.has(value)) return { raw, kind: 'test', resolved: true }
  const rel = value.replace(/^\.\//, '')
  if (rel && !rel.includes(' ') && exists(path.join(root, rel))) {
    if (DOC_EXT_RE.test(rel)) return { raw, kind: 'doc', resolved: false }
    return { raw, kind: 'path', resolved: true }
  }
  return { raw, kind: 'unknown', resolved: false }
}

/** The backticked tokens and Markdown link targets a detector line names. */
function extractRefs(line: string): string[] {
  const refs = new Set<string>()
  for (const match of line.matchAll(/`([^`]+)`/g)) {
    const token = (match[1] ?? '').trim()
    if (token) refs.add(token)
  }
  for (const match of line.matchAll(/\]\(([^)\s]+)\)/g)) {
    const token = (match[1] ?? '').split('#')[0]?.trim() ?? ''
    if (token) refs.add(token)
  }
  return [...refs]
}

/** Every charter invariant with its detector state. */
export function charterDetectorRows(root: string): DetectorRow[] {
  const text = readCharter(root)
  if (text === null) return []
  const gates = new Set(GATE_LIST.map(([name]) => name))
  const scripts = scriptNames(root)
  const tests = testBasenames(root)
  const lines = text.split('\n')
  const rows: DetectorRow[] = []
  let current: DetectorRow | null = null
  const close = (): void => {
    if (!current) return
    current.enforced = current.refs.some(ref => ref.resolved)
    rows.push(current)
    current = null
  }
  for (const [index, line] of lines.entries()) {
    // Numbered invariants may be written at any heading level; each one is its own row.
    const heading = line.match(/^#{2,6}\s+(\d+)\.\s+(.*)$/)
    if (heading) {
      close()
      current = {
        number: heading[1] ?? '',
        title: (heading[2] ?? '').trim(),
        line: index + 1,
        refs: [],
        declaresNone: false,
        noneReason: null,
        enforced: false,
      }
      continue
    }
    if (/^#{1,6}\s+/.test(line)) {
      close()
      continue
    }
    if (!current) continue
    if (!/^\s*-\s+\*\*[^*]*Detector[^*]*:\*\*/.test(line)) continue
    const none = line.match(NONE_DECLARATION)
    if (none) {
      // An explicit `无` wins: the reason is prose, not a detector reference.
      current.refs = []
      current.declaresNone = true
      current.noneReason = (none[1] ?? '').trim()
      continue
    }
    const combinedOwner = /\*\*[^*]*Owner\s*\/\s*Detector[^*]*:\*\*/.test(line)
    const refs = extractRefs(line).map(raw => classifyRef(root, raw, gates, scripts, tests))
    current.refs.push(...(combinedOwner ? refs.filter(ref => ref.kind !== 'doc') : refs))
  }
  close()
  return rows.sort((a, b) => Number(a.number) - Number(b.number))
}

/**
 * The gate: every invariant names a detector that resolves, or declares `无`
 * with a reason. A missing detector line, a reference that resolves to nothing,
 * and an empty `无（）` are all red.
 */
export function charterDetectorProblems(root: string): string[] {
  const rows = charterDetectorRows(root)
  if (rows.length === 0) return [`${CHARTER_FILE}: no numbered invariant found; the rule index must stay readable`]
  const errors: string[] = []
  for (const row of rows) {
    const label = `${CHARTER_FILE} §${row.number} (${row.title})`
    if (row.refs.length === 0 && !row.declaresNone) {
      errors.push(
        `${label}: no **Detector:** line names anything that resolves; name the gate, script, or test that goes red, or declare \`无（<reason>）\``,
      )
      continue
    }
    const docRefs = row.refs.filter(ref => ref.kind === 'doc')
    if (docRefs.length > 0) {
      errors.push(
        `${label}: detector reference(s) ${docRefs.map(ref => `\`${ref.raw}\``).join(', ')} point at Markdown docs, `
        + 'not executable detectors; move doc pointers to **Owner:** and name a gate, test, or script (or declare `无（<reason>）`)',
      )
    }
    const unresolved = row.refs.filter(ref => !ref.resolved && ref.kind !== 'doc')
    if (unresolved.length > 0) {
      errors.push(
        `${label}: detector reference(s) ${unresolved.map(ref => `\`${ref.raw}\``).join(', ')} resolve to nothing `
        + '(not a registered gate, a package.json script, a repo path, or a tests/ file); fix the name or drop it',
      )
    }
    if (!row.enforced && row.declaresNone && !row.noneReason) {
      errors.push(`${label}: declares \`无（）\` without a reason; say why no detector exists yet`)
    }
    if (!row.enforced && !row.declaresNone) {
      errors.push(
        `${label}: no detector reference resolves and the line does not declare \`无（<reason>）\`; `
        + 'a rule whose enforcement is prose fails silently',
      )
    }
  }
  return errors
}
