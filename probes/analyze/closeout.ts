#!/usr/bin/env node
/**
 * Read-only closeout telemetry and soft-budget probe (`show` surface, R-051).
 *
 *   pnpm probe:closeout [--days <N>] [--json] [--strict]
 *
 * Reads `runtime/reports/closeout/history.jsonl`, the latest full
 * `runtime/reports/verify/*.json` report (`skipped.length === 0`),
 * `runtime/reports/test/junit.xml` (slow `.spec.ts` / `.spec.tsx` suites), and
 * recent git history (pure meta/docs/governance commit ratio). Exits 0 by
 * default; exits 1 ONLY under `--strict` when soft budgets breach (`verify >
 * 25000ms` or any `.spec.ts`/`.spec.tsx` suite `> 15000ms`).
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { exitOnEpipe } from './cli-io.ts'
import { repoRoot } from '../../checks/gates/lib.ts'

export const DEFAULT_DAYS = 14
export const DEFAULT_VERIFY_BUDGET_MS = 25_000
export const DEFAULT_SPEC_BUDGET_MS = 15_000

export interface CloseoutHistoryEntry {
  readonly ts?: string
  readonly changeId?: string
  readonly profile?: string
  readonly durationMs?: number
  readonly receiptHits?: number
  readonly receiptMisses?: number
  readonly commandsRun?: number
  readonly ok?: boolean
}

export interface SlowSpecEntry {
  readonly name: string
  readonly durationMs: number
}

export interface CloseoutTelemetryReport {
  readonly days: number
  readonly history: {
    readonly count: number
    readonly medianMs: number | null
    readonly maxMs: number | null
    readonly receiptHits: number
    readonly receiptMisses: number
    readonly receiptHitRate: number | null
  }
  readonly verify: {
    readonly reportFile: string | null
    readonly durationMs: number | null
    readonly budgetMs: number
    readonly overBudget: boolean
  }
  readonly specs: {
    readonly junitPresent: boolean
    readonly totalSpecs: number
    readonly budgetMs: number
    readonly slowSpecs: SlowSpecEntry[]
    readonly overBudget: boolean
  }
  readonly commits: {
    readonly total: number
    readonly pureMeta: number
    readonly pureMetaRatio: number | null
  }
  readonly budgetBreaches: string[]
  readonly ok: boolean
}

export interface AnalyzeOptions {
  root?: string
  historyPath?: string
  verifyDir?: string
  junitPath?: string
  days?: number
  verifyBudgetMs?: number
  specBudgetMs?: number
  commits?: readonly (readonly string[])[]
}

function medianOf(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[mid] ?? null
  const lo = sorted[mid - 1] ?? 0
  const hi = sorted[mid] ?? 0
  return Math.round((lo + hi) / 2)
}

function isPureMetaPath(rel: string): boolean {
  const norm = rel.trim().replaceAll('\\', '/').replace(/^\.\//, '')
  if (!norm) return false
  if (norm.startsWith('docs/') || norm.startsWith('openspec/') || norm.startsWith('_backlog/')) return true
  if (!norm.includes('/') && norm.endsWith('.md')) return true
  if (norm.endsWith('/README.md') || norm.endsWith('/AGENTS.md')) return true
  return false
}

function readGitCommits(root: string, days: number): readonly (readonly string[])[] {
  try {
    const out = execFileSync(
      'git',
      ['log', `--since=${days} days ago`, '--name-only', '--pretty=format:__COMMIT__'],
      { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024 },
    )
    const commits: string[][] = []
    let current: string[] | null = null
    for (const raw of out.split('\n')) {
      const line = raw.trim()
      if (line === '__COMMIT__') {
        if (current && current.length > 0) commits.push(current)
        current = []
        continue
      }
      if (line && current) current.push(line)
    }
    if (current && current.length > 0) commits.push(current)
    return commits
  } catch {
    return []
  }
}

function readHistory(historyPath: string): CloseoutTelemetryReport['history'] {
  if (!fs.existsSync(historyPath)) {
    return { count: 0, medianMs: null, maxMs: null, receiptHits: 0, receiptMisses: 0, receiptHitRate: null }
  }
  let text: string
  try {
    text = fs.readFileSync(historyPath, 'utf8')
  } catch {
    return { count: 0, medianMs: null, maxMs: null, receiptHits: 0, receiptMisses: 0, receiptHitRate: null }
  }
  const durations: number[] = []
  let receiptHits = 0
  let receiptMisses = 0
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    try {
      const entry = JSON.parse(line) as CloseoutHistoryEntry
      if (typeof entry.durationMs === 'number' && Number.isFinite(entry.durationMs)) {
        durations.push(entry.durationMs)
      }
      if (typeof entry.receiptHits === 'number' && Number.isFinite(entry.receiptHits)) {
        receiptHits += entry.receiptHits
      }
      if (typeof entry.receiptMisses === 'number' && Number.isFinite(entry.receiptMisses)) {
        receiptMisses += entry.receiptMisses
      }
    } catch {
      // Ignore malformed trailing lines in local telemetry logs.
    }
  }
  const totalAttempts = receiptHits + receiptMisses
  return {
    count: durations.length,
    medianMs: medianOf(durations),
    maxMs: durations.length > 0 ? Math.max(...durations) : null,
    receiptHits,
    receiptMisses,
    receiptHitRate: totalAttempts > 0 ? Number((receiptHits / totalAttempts).toFixed(4)) : null,
  }
}

function readLatestFullVerify(verifyDir: string, budgetMs: number): CloseoutTelemetryReport['verify'] {
  let files: string[]
  try {
    files = fs.readdirSync(verifyDir)
      .filter(name => name.endsWith('.json') && name !== 'latest.json')
      .sort()
      .reverse()
  } catch {
    return { reportFile: null, durationMs: null, budgetMs, overBudget: false }
  }
  const candidates = fs.existsSync(path.join(verifyDir, 'latest.json'))
    ? ['latest.json', ...files]
    : files
  for (const name of candidates) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(verifyDir, name), 'utf8')) as {
        durationMs?: unknown
        skipped?: unknown
      }
      if (!Array.isArray(parsed.skipped) || parsed.skipped.length > 0) continue
      if (typeof parsed.durationMs !== 'number' || !Number.isFinite(parsed.durationMs)) continue
      return {
        reportFile: name,
        durationMs: parsed.durationMs,
        budgetMs,
        overBudget: parsed.durationMs > budgetMs,
      }
    } catch {
      // Skip unreadable or partial report file.
    }
  }
  return { reportFile: null, durationMs: null, budgetMs, overBudget: false }
}

function readSlowSpecs(junitPath: string, budgetMs: number): CloseoutTelemetryReport['specs'] {
  let xml: string
  try {
    xml = fs.readFileSync(junitPath, 'utf8')
  } catch {
    return { junitPresent: false, totalSpecs: 0, budgetMs, slowSpecs: [], overBudget: false }
  }
  const suiteRe = /<testsuite\b([^>]*)>/g
  let totalSpecs = 0
  const slowSpecs: SlowSpecEntry[] = []
  let match: RegExpExecArray | null
  while ((match = suiteRe.exec(xml)) !== null) {
    const attrs = match[1] ?? ''
    const nameMatch = /\bname="([^"]+)"/.exec(attrs)
    const timeMatch = /\btime="([^"]+)"/.exec(attrs)
    const name = nameMatch?.[1] ?? ''
    if (!/\.spec\.tsx?$/.test(name)) continue
    totalSpecs += 1
    const seconds = Number(timeMatch?.[1] ?? '0')
    const durationMs = Number.isFinite(seconds) ? Math.round(seconds * 1000) : 0
    if (durationMs > budgetMs) {
      slowSpecs.push({ name, durationMs })
    }
  }
  slowSpecs.sort((a, b) => b.durationMs - a.durationMs)
  return {
    junitPresent: true,
    totalSpecs,
    budgetMs,
    slowSpecs,
    overBudget: slowSpecs.length > 0,
  }
}

export function analyzeCloseoutTelemetry(opts: AnalyzeOptions = {}): CloseoutTelemetryReport {
  const root = opts.root ?? repoRoot()
  const days = opts.days ?? DEFAULT_DAYS
  const verifyBudgetMs = opts.verifyBudgetMs ?? DEFAULT_VERIFY_BUDGET_MS
  const specBudgetMs = opts.specBudgetMs ?? DEFAULT_SPEC_BUDGET_MS
  const historyPath = opts.historyPath ?? path.join(root, 'runtime/reports/closeout/history.jsonl')
  const verifyDir = opts.verifyDir ?? path.join(root, 'runtime/reports/verify')
  const junitPath = opts.junitPath ?? path.join(root, 'runtime/reports/test/junit.xml')

  const history = readHistory(historyPath)
  const verify = readLatestFullVerify(verifyDir, verifyBudgetMs)
  const specs = readSlowSpecs(junitPath, specBudgetMs)
  const commitList = opts.commits ?? readGitCommits(root, days)
  const pureMeta = commitList.filter(files => files.length > 0 && files.every(isPureMetaPath)).length
  const commits = {
    total: commitList.length,
    pureMeta,
    pureMetaRatio: commitList.length > 0 ? Number((pureMeta / commitList.length).toFixed(4)) : null,
  }

  const budgetBreaches: string[] = []
  if (verify.overBudget && verify.durationMs !== null) {
    budgetBreaches.push(`verify duration ${verify.durationMs}ms exceeds soft budget ${verifyBudgetMs}ms (${verify.reportFile ?? 'unknown'})`)
  }
  for (const slow of specs.slowSpecs) {
    budgetBreaches.push(`slow spec ${slow.name} took ${slow.durationMs}ms (soft budget ${specBudgetMs}ms)`)
  }

  return {
    days,
    history,
    verify,
    specs,
    commits,
    budgetBreaches,
    ok: budgetBreaches.length === 0,
  }
}

function formatTextReport(report: CloseoutTelemetryReport): string {
  const lines = [
    `closeout telemetry (last ${report.days} day(s)):`,
    `  history: ${report.history.count} run(s)`
      + (report.history.medianMs !== null ? `, median=${report.history.medianMs}ms, max=${report.history.maxMs}ms` : '')
      + (report.history.receiptHitRate !== null ? `, receiptHitRate=${(report.history.receiptHitRate * 100).toFixed(1)}% (${report.history.receiptHits}/${report.history.receiptHits + report.history.receiptMisses})` : ', receiptHitRate=n/a'),
    `  verify: ${report.verify.durationMs !== null ? `${report.verify.durationMs}ms` : 'no full report'} (soft budget ${report.verify.budgetMs}ms${report.verify.overBudget ? ', OVER' : ''})`,
    `  specs: ${report.specs.junitPresent ? `${report.specs.totalSpecs} suite(s), ${report.specs.slowSpecs.length} over ${report.specs.budgetMs}ms` : 'no junit.xml'}`,
    `  commits: ${report.commits.pureMeta}/${report.commits.total} pure meta/docs`
      + (report.commits.pureMetaRatio !== null ? ` (${(report.commits.pureMetaRatio * 100).toFixed(1)}%)` : ''),
  ]
  if (report.budgetBreaches.length > 0) {
    lines.push('  soft-budget breaches:')
    for (const breach of report.budgetBreaches) lines.push(`    - ${breach}`)
  }
  return `${lines.join('\n')}\n`
}

export function runCli(argv: readonly string[], overrides: AnalyzeOptions = {}): number {
  const json = argv.includes('--json')
  const strict = argv.includes('--strict')
  let days = overrides.days ?? DEFAULT_DAYS
  const daysIdx = argv.indexOf('--days')
  if (daysIdx >= 0) {
    const raw = argv[daysIdx + 1]
    if (!raw || !/^\d+$/.test(raw)) {
      process.stderr.write(`probe:closeout: invalid --days value "${raw ?? ''}"\n`)
      return 2
    }
    const parsed = Number.parseInt(raw, 10)
    if (parsed < 1) {
      process.stderr.write(`probe:closeout: invalid --days value "${raw}"\n`)
      return 2
    }
    days = parsed
  }
  const report = analyzeCloseoutTelemetry({ ...overrides, days })
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  } else {
    process.stdout.write(formatTextReport(report))
  }
  return strict && !report.ok ? 1 : 0
}

function main(): void {
  process.stdout.on('error', exitOnEpipe)
  const code = runCli(process.argv.slice(2))
  if (code !== 0) process.exit(code)
}

const isMain = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
