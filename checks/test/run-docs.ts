#!/usr/bin/env node
/**
 * Run the docs-contract lane and fail closed on a skipped, pending, or missing
 * test. This is the fast local preflight; CI still runs the full suite.
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { assertSupportedNode } from '../../tools/dev/require-node.ts'
import { DOC_MIN_TESTS, DOC_SUITES } from './docs-suites.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const REPORT = path.join(ROOT, 'runtime/reports/test/docs.json')

/** The subset of Vitest's JSON reporter the lane reads. */
export interface DocsResult {
  readonly numTotalTests?: number | undefined
  readonly numPassedTests?: number | undefined
  readonly numFailedTests?: number | undefined
  readonly numPendingTests?: number | undefined
  readonly numTodoTests?: number | undefined
}

/**
 * Return the problems with a docs-lane result, empty when it executed cleanly.
 * @param result - Vitest JSON reporter shape
 * @param min - executed-test floor
 */
export function docsResultProblems(result: DocsResult, min: number = DOC_MIN_TESTS): string[] {
  const problems: string[] = []
  const total = result.numTotalTests ?? 0
  const passed = result.numPassedTests ?? 0
  const failed = result.numFailedTests ?? 0
  const pending = result.numPendingTests ?? 0
  const todo = result.numTodoTests ?? 0
  if (failed > 0) problems.push(`${failed} failed test(s)`)
  if (pending > 0) problems.push(`${pending} pending/skipped test(s)`)
  if (todo > 0) problems.push(`${todo} todo test(s)`)
  if (total < min) problems.push(`executed ${total} test(s), below the ${min} floor`)
  if (passed !== total) problems.push(`passed ${passed} of ${total} test(s)`)
  return problems
}

function main(): void {
  assertSupportedNode()
  fs.mkdirSync(path.dirname(REPORT), { recursive: true })
  const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  const run = spawnSync(pnpm, [
    'exec', 'vitest', 'run',
    '--config', 'vitest.config.ts',
    '--project', 'node',
    '--reporter=json',
    `--outputFile=${REPORT}`,
    ...DOC_SUITES,
  ], { cwd: ROOT, stdio: 'inherit', env: process.env })
  if (run.status !== 0) {
    process.stderr.write(`test:docs: vitest exited ${String(run.status)}; see ${path.relative(ROOT, REPORT)}\n`)
    process.exit(run.status ?? 1)
  }
  let result: DocsResult
  try {
    result = JSON.parse(fs.readFileSync(REPORT, 'utf8')) as DocsResult
  } catch (error) {
    process.stderr.write(`test:docs: cannot read ${path.relative(ROOT, REPORT)}: ${String(error)}\n`)
    process.exit(1)
  }
  const problems = docsResultProblems(result)
  if (problems.length > 0) {
    process.stderr.write(`test:docs: FAIL\n${problems.map(problem => `  - ${problem}`).join('\n')}\n`)
    process.exit(1)
  }
  process.stdout.write(`test:docs: PASS (${result.numTotalTests ?? 0} executed, 0 skipped)\n`)
}

const isMain = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
