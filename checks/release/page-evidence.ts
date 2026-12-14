#!/usr/bin/env node
/**
 * Page-evidence verdict: the machine-readable record a real DSH page probe
 * leaves behind, and the freshness/shape rules a release act requires.
 *
 * The probe (`probes/e2e/dsh-page.ts`) writes `runtime/reports/e2e/page-evidence.json`;
 * `pnpm handoff` and `pnpm release:preflight` read it through this module. This is
 * a release-act verdict, not a `GATE_LIST` gate: the evidence lives under the
 * gitignored `runtime/`, so a clean clone must stay green without it.
 *
 *   tsx checks/release/page-evidence.ts [--check] [--evidence <path>] [--max-age-days N] [--json]
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { git, repoRoot } from '../gates/lib.ts'
import { readJsonOrNull } from '../../tools/lib/json.ts'

/** The only evidence schema this module reads. */
export const PAGE_EVIDENCE_VERSION = 2
/** A real commit id; the record binds a page observation to the source it ran. */
const COMMIT = /^[0-9a-f]{40}$/
/** Repository-relative location the probe writes and the release act reads. */
export const PAGE_EVIDENCE_PATH = 'runtime/reports/e2e/page-evidence.json'
/** A page observation older than this is not evidence for today's UI. */
export const PAGE_EVIDENCE_MAX_AGE_DAYS = 14
/** Clock skew tolerated before a timestamp counts as "from the future". */
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export interface PageEvidenceOptions {
  /** Pinned host tag (`vendor/MANIFEST.json`); when set, the record must match it. */
  readonly baseline?: string | null | undefined
  /** Current source commit; when set, the record must have been collected at it. */
  readonly commit?: string | null | undefined
  /** Clock used for freshness; defaults to now. */
  readonly now?: number | undefined
  readonly maxAgeDays?: number | undefined
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null

/** The host baseline a record names, or null when it names none. */
export function evidenceBaselineOf(record: unknown): string | null {
  const host = asRecord(asRecord(record)?.host)
  return typeof host?.baseline === 'string' && host.baseline.trim() !== '' ? host.baseline : null
}

/** The collection time a record names, or null when it is missing/malformed. */
export function evidenceCollectedAtOf(record: unknown): string | null {
  const finishedAt = asRecord(record)?.finishedAt
  if (typeof finishedAt !== 'string' || !Number.isFinite(Date.parse(finishedAt))) return null
  return finishedAt
}

/** The source commit a record names, or null when it is missing/malformed. */
export function evidenceCommitOf(record: unknown): string | null {
  const commit = asRecord(asRecord(record)?.source)?.commit
  return typeof commit === 'string' && COMMIT.test(commit) ? commit : null
}

/**
 * Judge one page-evidence record against the current tree.
 * @param record - parsed JSON (null/undefined when the file is absent)
 * @param options - pinned baseline, clock, and freshness window
 * @returns one message per problem; an empty array means the record is usable
 */
export function pageEvidenceProblems(record: unknown, options: PageEvidenceOptions = {}): string[] {
  const parsed = asRecord(record)
  if (!parsed) return ['page evidence is missing or not a JSON object; run `pnpm test:page:dsh` to collect it']
  const problems: string[] = []
  if (parsed.version !== PAGE_EVIDENCE_VERSION) {
    problems.push(`page evidence version ${String(parsed.version)} != ${PAGE_EVIDENCE_VERSION}; regenerate it with \`pnpm test:page:dsh\``)
  }
  if (parsed.mode !== 'dsh-page') {
    problems.push(`page evidence mode ${JSON.stringify(parsed.mode)} is not "dsh-page"; regenerate it with \`pnpm test:page:dsh\``)
  }
  if (parsed.ok !== true) {
    problems.push('page evidence records a failed run; rerun `pnpm test:page:dsh`')
  }
  problems.push(...checkProblems(parsed.checks))
  problems.push(...freshnessProblems(parsed.finishedAt, options))
  problems.push(...baselineProblems(parsed.host, options.baseline))
  problems.push(...sourceProblems(parsed, options))
  return problems
}

function sourceProblems(value: unknown, options: PageEvidenceOptions): string[] {
  const source = asRecord(asRecord(value)?.source)
  if (!source) {
    return ['page evidence names no source commit; regenerate it with `pnpm test:page:dsh`']
  }
  const problems: string[] = []
  const commit = source.commit
  if (typeof commit !== 'string' || !COMMIT.test(commit)) {
    problems.push('page evidence source.commit is not a 40-character git commit; regenerate it with `pnpm test:page:dsh`')
  } else if (options.commit && commit !== options.commit) {
    problems.push(`page evidence was collected at commit ${commit} but HEAD is ${options.commit}; rerun \`pnpm test:page:dsh\``)
  }
  if (source.packDirty === true) {
    problems.push('page evidence was collected with uncommitted packages/bizsim-pack changes; commit or stash and rerun `pnpm test:page:dsh`')
  } else if (typeof source.packDirty !== 'boolean') {
    problems.push('page evidence does not record whether packages/bizsim-pack was dirty; regenerate it with `pnpm test:page:dsh`')
  }
  return problems
}

function checkProblems(value: unknown): string[] {
  const checks = asRecord(value)
  if (!checks || Object.keys(checks).length === 0) {
    return ['page evidence has no checks; a record without assertions proves nothing']
  }
  const failed = Object.entries(checks).filter(([, passed]) => passed !== true).map(([name]) => name)
  return failed.length === 0
    ? []
    : [`page evidence check(s) failed: ${failed.join(', ')}; rerun \`pnpm test:page:dsh\``]
}

function freshnessProblems(finishedAt: unknown, options: PageEvidenceOptions): string[] {
  if (typeof finishedAt !== 'string' || !Number.isFinite(Date.parse(finishedAt))) {
    return [`page evidence finishedAt is not an ISO timestamp: ${JSON.stringify(finishedAt)}`]
  }
  const collected = Date.parse(finishedAt)
  const now = options.now ?? Date.now()
  if (collected > now + FUTURE_TOLERANCE_MS) {
    return [`page evidence finishedAt is in the future (${finishedAt}); the collection clock is wrong`]
  }
  const maxAgeDays = options.maxAgeDays ?? PAGE_EVIDENCE_MAX_AGE_DAYS
  const ageMs = now - collected
  if (ageMs > maxAgeDays * DAY_MS) {
    const ageDays = Math.ceil(ageMs / DAY_MS)
    return [`page evidence is ${String(ageDays)} days old (max ${String(maxAgeDays)}); rerun \`pnpm test:page:dsh\``]
  }
  return []
}

/** The CLI version a pinned baseline names (`dsh-v0.2.2-rc.5` -> `0.2.2-rc.5`). */
export function pinnedVersionOf(baseline: string): string {
  return baseline.replace(/^dsh-v/, '')
}

/** Accept the spellings `dsh --version` wrappers emit for the same release. */
export function normalizeDshVersion(value: string): string {
  return value.trim().replace(/^dsh\s+/i, '').replace(/^v(?=\d)/, '')
}

function baselineProblems(host: unknown, baseline: string | null | undefined): string[] {
  // A release act must fail closed: without the pin there is nothing to compare
  // the observation against, and deleting vendor/MANIFEST.json would otherwise
  // turn every recorded page run into "evidence".
  if (typeof baseline !== 'string' || baseline.trim() === '') {
    return ['page evidence cannot be checked without a pinned host baseline; vendor/MANIFEST.json is missing or unreadable']
  }
  const problems: string[] = []
  const collected = evidenceBaselineOf({ host })
  if (!collected) problems.push('page evidence names no host baseline; regenerate it with `pnpm test:page:dsh`')
  else if (collected !== baseline) {
    problems.push(`page evidence was collected against ${collected} but vendor/MANIFEST.json pins ${baseline}; rerun \`pnpm test:page:dsh\``)
  }
  // The record must name the host that actually ran, not a copy of the pin:
  // otherwise a probe against a stock dsh can claim the pinned baseline.
  const observed = asRecord(host)?.version
  if (typeof observed !== 'string' || observed.trim() === '') {
    problems.push('page evidence names no observed host version; regenerate it with `pnpm test:page:dsh`')
  } else if (normalizeDshVersion(observed) !== normalizeDshVersion(pinnedVersionOf(baseline))) {
    problems.push(`page evidence was collected on dsh ${observed} but ${baseline} pins ${pinnedVersionOf(baseline)}; rerun \`pnpm test:page:dsh\``)
  }
  return problems
}

/** Read and parse one evidence file; missing or malformed JSON returns null. */
export function readPageEvidence(file: string): unknown {
  return readJsonOrNull(file, (value: unknown) => value)
}

/** The pinned host tag a caller should pass as `baseline`. */
export function pinnedBaseline(root: string): string | null {
  const manifest = readJsonOrNull(path.join(root, 'vendor/MANIFEST.json'), (value: unknown) => asRecord(value))
  const tag = manifest?.tag
  return typeof tag === 'string' && tag.trim() !== '' ? tag : null
}

function flag(name: string): string | null {
  const index = process.argv.indexOf(name)
  return index >= 0 ? (process.argv[index + 1] ?? null) : null
}

function main(): void {
  const root = repoRoot()
  const evidencePath = flag('--evidence') ?? PAGE_EVIDENCE_PATH
  const maxAge = Number(flag('--max-age-days') ?? PAGE_EVIDENCE_MAX_AGE_DAYS)
  const baseline = pinnedBaseline(root)
  let head: string | null = null
  try {
    head = git(root, ['rev-parse', 'HEAD'])
  } catch {
    head = null
  }
  const file = path.isAbsolute(evidencePath) ? evidencePath : path.join(root, evidencePath)
  const record = readPageEvidence(file)
  const problems = pageEvidenceProblems(record, {
    baseline,
    commit: head,
    maxAgeDays: Number.isFinite(maxAge) ? maxAge : PAGE_EVIDENCE_MAX_AGE_DAYS,
  })
  if (process.argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify({
      ok: problems.length === 0,
      path: path.relative(root, file),
      collectedAt: evidenceCollectedAtOf(record),
      sourceCommit: evidenceCommitOf(record),
      baseline,
      problems,
    }, null, 2)}\n`)
  } else if (problems.length === 0) {
    process.stdout.write(`page-evidence: PASS (${evidenceCollectedAtOf(record)}, baseline ${baseline ?? '(none)'}, source ${evidenceCommitOf(record)?.slice(0, 12) ?? '(none)'}, ${path.relative(root, file)})\n`)
  } else {
    process.stdout.write(`page-evidence: FAIL (${path.relative(root, file)})\n`)
    for (const problem of problems) process.stdout.write(`  - ${problem}\n`)
  }
  if (problems.length > 0) process.exitCode = 1
}

const isMain = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
