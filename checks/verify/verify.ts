#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runAllGates, runAllGatesConcurrently, repoRoot, type RunAllGatesResult } from '../gates/index.ts'
import { pruneReports } from '../gates/lib.ts'
import { activeMutantRun, mutantLockMessage } from '../mutants/lock.ts'
import { assertSupportedNode } from '../../tools/dev/require-node.ts'

/**
 * Subprocess-heavy or slow gates skipped by `--commit` (`pnpm verify:commit`)
 * so local `pre-commit` completes in under a second after `lint:staged`;
 * full gates run at `pre-push` (`pnpm verify --strict-warnings`) and in CI.
 */
export const COMMIT_SKIP_GATES: readonly string[] = [
  'pack',
  'pack-artifact',
  'pack-install',
  'hygiene',
  'host-boundary',
  'static-shapes',
  'node-next-types',
  'export-jsdoc',
  'complexity',
  'dup',
  'lint',
  'verify-no-unknown-casts',
  'docs-links',
  'surface',
  'document-only',
  'release',
  'openspec',
]

export interface VerifyGateResultLike {
  name?: string | undefined
  ok?: boolean | undefined
  errors?: string[] | undefined
  warnings?: string[] | undefined
  crashed?: boolean | undefined
}

export interface VerifyResultLike {
  ok: boolean
  errors?: string[] | undefined
  warnings?: string[] | undefined
  skipped?: string[] | undefined
  results?: VerifyGateResultLike[] | undefined
}

export interface VerifyOutcome {
  ok: boolean
  strictWarnings: boolean
  warningFailure: boolean
  warningsCount: number
}

export function evaluateVerifyOutcome(
  result: VerifyResultLike,
  { argv = [], env = process.env }: { argv?: readonly string[]; env?: NodeJS.ProcessEnv } = {},
): VerifyOutcome {
  const strictWarnings = argv.includes('--strict-warnings') || env.VERIFY_STRICT_WARNINGS === '1'
  const warningsCount = result.warnings?.length ?? 0
  const warningFailure = strictWarnings && warningsCount > 0
  return {
    ok: result.ok && !warningFailure,
    strictWarnings,
    warningFailure,
    warningsCount,
  }
}

export function formatVerifySummary(result: VerifyResultLike, outcome: VerifyOutcome, reportRel: string): string {
  const skippedList = result.skipped ?? []
  const skipped = skippedList.length > 0 ? `; skipped ${skippedList.join(', ')}` : ''
  const gateResults = result.results ?? []
  const crashed = gateResults
    .filter(gate => gate.crashed)
    .map(gate => gate.name ?? 'unknown')
  if (outcome.ok) {
    const warns = outcome.warningsCount > 0 ? `, ${outcome.warningsCount} warning(s)` : ''
    return `verify: PASS (${gateResults.length} gates${warns}${skipped}); report ${reportRel}`
  }
  const parts = [`${result.errors?.length ?? 0} error(s)`]
  if (outcome.warningFailure) parts.push(`${outcome.warningsCount} strict warning(s)`)
  if (crashed.length > 0) parts.push(`crashed gates: ${crashed.join(', ')}`)
  return `verify: FAIL (${parts.join('; ')}); report ${reportRel}`
}

function main(): void {
  assertSupportedNode()
  const startedAt = new Date()
  const root = repoRoot()
  const mutation = activeMutantRun(root)
  if (mutation) {
    process.stderr.write(`verify: ${mutantLockMessage(mutation)}\n`)
    process.exitCode = 2
    return
  }
  const argv = process.argv.slice(2)
  const commitMode = argv.includes('--commit')
  const noWrite = argv.includes('--no-write')
  const strictRelease = argv.includes('--strict-release') || process.env.VERIFY_STRICT_RELEASE === '1'
  const skip = commitMode
    ? [...COMMIT_SKIP_GATES]
    : argv.includes('--skip-pack')
      ? ['pack-artifact', 'pack-install']
      : []
  const sequential = argv.includes('--sequential')
  const finish = (result: RunAllGatesResult): void => {
    const outcome = evaluateVerifyOutcome(result, { argv, env: process.env })

    for (const gate of result.results) {
      const status = gate.ok ? 'PASS' : 'FAIL'
      process.stdout.write(`${status} ${gate.name}\n`)
      for (const error of gate.errors) process.stdout.write(`  - ${error}\n`)
      for (const warning of gate.warnings ?? []) process.stdout.write(`  ! ${warning}\n`)
    }
    if (result.skipped.length > 0) {
      process.stdout.write(`SKIP ${result.skipped.join(', ')} (${commitMode ? 'commit' : 'fast'} local gate)\n`)
    }

    if (noWrite) {
      process.stdout.write(`\n${formatVerifySummary(result, outcome, '(no-write)')}\n`)
      process.exitCode = outcome.ok ? 0 : 1
      return
    }

    // A failed verify must leave a durable row, not only terminal scrollback. The
    // report is local (runtime/ is gitignored) and survives a later rerun.
    const reports = path.join(root, 'runtime/reports/verify')
    fs.mkdirSync(reports, { recursive: true })
    const stamp = startedAt.toISOString().replace(/[:.]/g, '-')
    const crashed = result.results.filter(gate => gate.crashed).map(gate => gate.name)
    // Wall clock plus the per-gate sum: the pair is the cost ledger. The file name
    // keeps the same stamp shape, but `startedAt` is now when the run began.
    const finishedAt = new Date()
    const gatesMs = result.results.reduce((sum, gate) => sum + gate.durationMs, 0)
    const report = {
      ok: outcome.ok,
      command: 'pnpm verify',
      argv,
      strictWarnings: outcome.strictWarnings,
      warningFailure: outcome.warningFailure,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      durationMs: finishedAt.getTime() - startedAt.getTime(),
      gatesMs,
      crashedGates: crashed,
      skipped: result.skipped,
      errors: result.errors,
      warnings: result.warnings,
      gates: result.results,
    }
    const reportFile = path.join(reports, `${stamp}.json`)
    fs.writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`)
    fs.writeFileSync(path.join(reports, 'latest.json'), `${JSON.stringify({ ...report, reportFile }, null, 2)}\n`)
    pruneReports(reports)

    process.stdout.write(`\n${formatVerifySummary(result, outcome, path.relative(root, reportFile))}\n`)
    process.exitCode = outcome.ok ? 0 : 1
  }

  if (sequential) {
    finish(runAllGates(root, null, { skip, strictRelease }))
    return
  }
  runAllGatesConcurrently(root, null, { skip, fast: skip.includes('pack-artifact'), strictRelease, noWrite })
    .then(finish, (error: unknown) => {
      process.stderr.write(`verify: ${error instanceof Error ? error.message : String(error)}\n`)
      process.exitCode = 2
    })
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
