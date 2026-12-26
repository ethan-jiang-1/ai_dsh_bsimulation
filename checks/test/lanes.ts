import fs from 'node:fs'
import path from 'node:path'
import { stripSourceComments } from '../gates/lib.ts'

export interface LaneSpec {
  id: 'checks' | 'spec' | 'e2e' | 'entry'
  describe: string
  owner?: string
  suffix: string
  suffixes: string[]
  required: boolean
  emptyOk?: boolean
  emptyOwner?: string
}

export type VitestProject = 'whole-client' | 'client' | 'node'

/**
 * The test lane grammar: one file belongs to exactly one lane, and the suffix
 * names the evidence.
 *
 * The `.mjs` entries are discovery-only aliases: the retired node:test fork
 * left historical cards naming `.spec.mjs` suites, so the walker still sees one
 * if it ever reappears and `checks/test/run.ts` rejects it as a hard error.
 * The authored suffix is always `.ts`/`.tsx`.
 */
export const LANES: readonly LaneSpec[] = [
  {
    id: 'checks',
    describe: 'the repository policy tests (gates, tools, probes)',
    owner: 'tests/checks/',
    suffix: '.test.ts',
    suffixes: ['.test.mjs', '.test.ts', '.test.tsx'],
    required: true,
  },
  {
    id: 'spec',
    suffix: '.spec.ts',
    suffixes: ['.spec.mjs', '.spec.ts', '.spec.tsx'],
    describe: 'in-process; no child process',
    required: true,
  },
  {
    id: 'e2e',
    suffix: '.e2e.ts',
    suffixes: ['.e2e.mjs', '.e2e.ts', '.e2e.tsx'],
    describe: 'spawns the product',
    required: true,
  },
  {
    id: 'entry',
    suffix: '.entry.ts',
    suffixes: ['.entry.mjs', '.entry.ts', '.entry.tsx'],
    describe: 'real browser, host, or tarball',
    required: true,
    emptyOk: true,
    emptyOwner: 'client-entry-lane',
  },
]

export const PRELOAD = 'checks/test/preload.ts'
export const JUNIT = 'checks/report/junit.ts'

/** Every suffix the walker collects; the grammar above is the authority. */
export const SUFFIXES = LANES
  .flatMap(lane => lane.suffixes)
  .filter(Boolean)
  .sort((a, b) => b.length - a.length)

const SPAWN_DOOR = /\b(bsim|initViaCli|advanceViaCli|seedReviewed|bootAndReplay)\s*\(/
const CHILD_PROCESS = /from\s+['"](?:node:)?child_process['"]|import\(\s*['"](?:node:)?child_process['"]\s*\)/
const VITEST_IMPORT = /\bfrom\s+['"]vitest['"]|\bimport\s*\(\s*['"]vitest['"]\s*\)/
const WHOLE_CLIENT_SUITE_RE = /^tests\/contracts\/(?:dsh-whole-client.*|dsh-slot-runtime)\.vitest\.tsx?$/

/** True when `rel` is a Vitest whole-client or slot-runtime integration suite. */
export function isWholeClientSuite(rel: string): boolean {
  const file = rel.split(path.sep).join('/').replace(/^\.\//, '')
  return WHOLE_CLIENT_SUITE_RE.test(file)
}
const CLIENT_PROJECT_IMPORT_RE = new RegExp(
  String.raw`(?:from|import\s*\()\s*['"][^'"]*(?:/src/client/|helpers/client-harness|react-dom|\bjsdom\b|dsh-client-ui)`,
)

/** True when a suite imports Vitest or uses `.tsx` (must execute via Vitest). */
export function isVitestSuite(root: string, rel: string): boolean {
  const file = rel.split(path.sep).join('/').replace(/^\.\//, '')
  if (file.endsWith('.tsx')) return true
  const full = path.join(root, file)
  if (!fs.existsSync(full)) return false
  const raw = fs.readFileSync(full, 'utf8')
  if (!raw.includes('vitest')) return false
  return VITEST_IMPORT.test(stripComments(raw))
}

/** Classify a Vitest suite into its owning Vitest project (`whole-client`, `client`, or `node`). */
export function vitestProjectOf(root: string, rel: string): VitestProject | null {
  const file = rel.split(path.sep).join('/').replace(/^\.\//, '')
  if (WHOLE_CLIENT_SUITE_RE.test(file)) return 'whole-client'
  const isChecksOrE2e = file.startsWith('tests/checks/') || /\.(?:e2e|entry)\.(?:mjs|ts|tsx)$/.test(file)
  if (file.endsWith('.tsx')) return isChecksOrE2e ? 'node' : 'client'
  const full = path.join(root, file)
  if (!fs.existsSync(full)) return null
  const raw = fs.readFileSync(full, 'utf8')
  if (!raw.includes('vitest')) return null
  const body = stripComments(raw)
  if (!VITEST_IMPORT.test(body)) return null
  if (isChecksOrE2e) return 'node'
  return CLIENT_PROJECT_IMPORT_RE.test(body) ? 'client' : 'node'
}

/** Return all repo-relative suite paths in `discover(root)` handled by Vitest (`client` or `node`). */
export function discoverVitestSuites(root: string): string[] {
  const { files } = discover(root)
  return files.map(entry => entry.rel).filter(rel => isVitestSuite(root, rel))
}

/** Partition all discovered Vitest suites across `client` and `node` projects in a single pass. */
export function discoverVitestSuitesByProjects(root: string): { client: string[]; node: string[] } {
  const { files } = discover(root)
  const client: string[] = []
  const node: string[] = []
  for (const entry of files) {
    const project = vitestProjectOf(root, entry.rel)
    if (project === 'client') client.push(entry.rel)
    else if (project === 'node') node.push(entry.rel)
  }
  return { client, node }
}

/** Return all repo-relative suite paths in `discover(root)` handled by one Vitest project. */
export function discoverVitestSuitesByProject(root: string, project: 'client' | 'node'): string[] {
  return discoverVitestSuitesByProjects(root)[project]
}

export function isSuiteFile(name: string): boolean {
  return SUFFIXES.some(suffix => name.endsWith(suffix))
}

/** True when a suite reaches a child process, directly or through a helper. */
export function spawnsProcess(text: string): boolean {
  return SPAWN_DOOR.test(text) || CHILD_PROCESS.test(text)
}

/** Strip comments so a predicate quoted in a comment cannot fail or pass a file. */
export function stripComments(text: string): string {
  return stripSourceComments(text)
}

function laneById(id: string): LaneSpec | null {
  return LANES.find(lane => lane.id === id) ?? null
}

export type AssignLaneResult =
  | { lane: LaneSpec; orphan?: false; ambiguous?: undefined }
  | { lane: null; orphan: true; ambiguous?: undefined }
  | { lane: null; orphan?: false; ambiguous: string[] }

/** Assign one repo-relative POSIX path to a lane. */
export function assignLane(rel: string): AssignLaneResult {
  const file = rel.split(path.sep).join('/')
  const owned = LANES.filter(lane => lane.owner && file.startsWith(lane.owner))
  if (owned.length === 1 && owned[0]) return { lane: owned[0] }
  if (owned.length > 1) return { lane: null, ambiguous: owned.map(lane => lane.id) }

  const matching = LANES
    .flatMap((lane) => {
      if (lane.owner) return []
      return lane.suffixes
        .filter(suffix => file.endsWith(suffix))
        .map(suffix => ({ lane, suffix }))
    })
    .sort((a, b) => b.suffix.length - a.suffix.length)
  if (matching.length === 0) return { lane: null, orphan: true }
  const first = matching[0]
  if (!first) return { lane: null, orphan: true }
  const longest = first.suffix.length
  const winners = matching.filter(item => item.suffix.length === longest).map(item => item.lane)
  if (winners.length > 1) return { lane: null, ambiguous: winners.map(lane => lane.id) }
  const winner = winners[0]
  if (!winner) return { lane: null, orphan: true }
  return { lane: winner }
}

function walkTests(root: string): string[] {
  const out: string[] = []
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (isSuiteFile(entry.name)) out.push(path.relative(root, full).split(path.sep).join('/'))
    }
  }
  const tests = path.join(root, 'tests')
  if (fs.existsSync(tests)) walk(tests)
  return out.sort()
}

export interface DiscoveredSuite {
  rel: string
  lane: LaneSpec['id']
}

export interface DiscoverResult {
  files: DiscoveredSuite[]
  byLane: Map<LaneSpec['id'], string[]>
  orphans: string[]
  ambiguous: Array<{ rel: string; lanes: string[] }>
}

/** Walk `tests/**` and place every suite in its lane. */
export function discover(root: string): DiscoverResult {
  const files: DiscoveredSuite[] = []
  const byLane = new Map<LaneSpec['id'], string[]>(LANES.map(lane => [lane.id, []]))
  const orphans: string[] = []
  const ambiguous: Array<{ rel: string; lanes: string[] }> = []
  for (const rel of walkTests(root)) {
    const placed = assignLane(rel)
    if (placed.orphan) {
      orphans.push(rel)
      continue
    }
    if (placed.ambiguous) {
      ambiguous.push({ rel, lanes: placed.ambiguous })
      continue
    }
    files.push({ rel, lane: placed.lane.id })
    byLane.get(placed.lane.id)?.push(rel)
  }
  return { files, byLane, orphans, ambiguous }
}

/** Return the grammar violation reason for one suite, or null when valid. */
export function misdeclaration(rel: string, text: string): string | null {
  const lane = assignLane(rel).lane
  if (!lane) return null
  if (lane.id === 'checks') {
    if (!lane.suffixes.some(suffix => rel.endsWith(suffix))) {
      return 'a checks suite must end .test.ts or .test.tsx'
    }
  }
  const body = stripComments(text)
  if (lane.id === 'spec') {
    if (CHILD_PROCESS.test(body)) return 'imports child_process'
    const door = body.match(SPAWN_DOOR)
    if (door) return `calls ${door[1]}()`
    return null
  }
  if (lane.id === 'e2e' && !spawnsProcess(body)) return 'does not spawn the product'
  return null
}

/** Scan the live tree; returns `[{rel, reason}]` for every lane violation. */
export function laneViolations(root: string): Array<{ rel: string; reason: string }> {
  const out: Array<{ rel: string; reason: string }> = []
  for (const rel of walkTests(root)) {
    const reason = misdeclaration(rel, fs.readFileSync(path.join(root, rel), 'utf8'))
    if (reason) out.push({ rel, reason })
  }
  return out
}

/** Count skipped cases per file from the JUnit report. */
export function skippedByFile(xml: string): Map<string, number> {
  const out = new Map<string, number>()
  const pattern = /<testcase\b[^>]*classname="([^"]+)"[^>]*?(?:\/>|>([\s\S]*?)<\/testcase>)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(xml))) {
    const body = match[2] ?? ''
    if (/<skipped\b/.test(body)) {
      const file = (match[1] ?? '').replace(/^\.\//, '')
      out.set(file, (out.get(file) ?? 0) + 1)
    }
  }
  return out
}

/** Count total, skipped, and executed leaf testcases from a JUnit XML report. */
export function executedTestSummary(xml: string): { total: number; skipped: number; executed: number } {
  let total = 0
  let skipped = 0
  const pattern = /<testcase\b[^>]*?(?:\/>|>([\s\S]*?)<\/testcase>)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(xml))) {
    total += 1
    if (match[1] && /<skipped\b/.test(match[1])) skipped += 1
  }
  return { total, skipped, executed: Math.max(0, total - skipped) }
}

/** Sum a JUnit report's per-suite times into lane totals (lane id -> seconds). */
export function suiteTimeByLane(xml: string): Map<string, number> {
  const out = new Map<string, number>()
  for (const match of xml.matchAll(/<testsuite\b([^>]*)>/g)) {
    const attrs = match[1] ?? ''
    const name = /\bname="([^"]+)"/.exec(attrs)?.[1]
    const time = Number(/\btime="([0-9.]+)"/.exec(attrs)?.[1] ?? 0)
    if (!name || !Number.isFinite(time)) continue
    const lane = laneOf(name.replace(/^\.\//, ''))
    if (!lane) continue
    out.set(lane, (out.get(lane) ?? 0) + time)
  }
  return out
}

/** Map a JUnit classname (repo-relative path) to its lane id, or null. */
export function laneOf(rel: string): LaneSpec['id'] | null {
  const legacy = rel.replace(/\.(spec|e2e|entry|test)\.mjs$/, '.$1.ts')
  if (legacy !== rel) return laneOf(legacy)
  const placed = assignLane(rel)
  return placed.lane ? placed.lane.id : null
}

/** The suite name without its lane suffix: `a/b.e2e.mjs` -> `a/b`. */
export function suiteName(rel: string): string {
  return rel.replace(/(\.spec|\.e2e|\.entry|\.test)\.(?:mjs|ts|tsx)$/, '')
}

export { laneById }
