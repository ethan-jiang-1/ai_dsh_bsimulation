#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { baselineFrom, checkCoverage, parseLcov, type CoverageBaseline } from '../quality/coverage-gate.ts'
import { clientModules, productFiles } from '../gates/product-files.ts'
import { repoRoot } from '../gates/lib.ts'

/**
 * The per-file coverage gate. One baseline, two scopes:
 *
 *   tsx checks/verify/coverage.ts                 # host files, lcov.info
 *   tsx checks/verify/coverage.ts --client        # client modules, lcov-client.info
 *   tsx checks/verify/coverage.ts --update        # record host floors (never lower)
 *   tsx checks/verify/coverage.ts --client --update
 */
const root = repoRoot()
const argv = process.argv.slice(2)
const client = argv.includes('--client')

function flag(name: string, fallback: string): string {
  const index = argv.indexOf(name)
  const value = index >= 0 ? argv[index + 1] : undefined
  return value && value.length > 0 ? value : fallback
}

function defaultLcov(rootDir: string, isClient: boolean): string {
  const combined = path.join(rootDir, 'runtime', 'reports', 'test', 'lcov.info')
  if (!isClient) return combined
  const legacyClient = path.join(rootDir, 'runtime', 'reports', 'test', 'lcov-client.info')
  if (fs.existsSync(legacyClient)) {
    if (!fs.existsSync(combined)) return legacyClient
    if (fs.statSync(legacyClient).mtimeMs >= fs.statSync(combined).mtimeMs) return legacyClient
  }
  return combined
}

const lcovFile = path.resolve(root, flag('--lcov', defaultLcov(root, client)))
const baselineFile = path.resolve(root, flag('--baseline', path.join('checks', 'quality', 'coverage-baseline.json')))
const scope = client ? 'client' : 'files'
const files = client ? clientModules(root) : productFiles(root)
const label = client ? 'client' : 'host'

if (files.length === 0) {
  process.stderr.write(`coverage: no ${label} files to measure\n`)
  process.exit(1)
}

if (argv.includes('--update')) {
  const previous: CoverageBaseline = fs.existsSync(baselineFile)
    ? (JSON.parse(fs.readFileSync(baselineFile, 'utf8')) as CoverageBaseline)
    : {}
  if (!fs.existsSync(lcovFile)) {
    process.stderr.write(`coverage: missing lcov report: ${lcovFile}\n`)
    process.exit(1)
  }
  const records = parseLcov(fs.readFileSync(lcovFile, 'utf8'))
  const missing = files.filter(file => !previous.exempt?.[file] && !records.some(record => record.file === file))
  if (missing.length > 0) {
    process.stderr.write(
      `coverage: refusing --update from a partial lcov report: ${missing.length} product file(s) have no coverage record (e.g. ${missing[0]})\n`,
    )
    process.exit(1)
  }
  const baseline = baselineFrom(records, previous, { scope, productFiles: files })
  fs.writeFileSync(baselineFile, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8')
  const count = Object.keys(scope === 'client' ? (baseline.client?.files ?? {}) : (baseline.files ?? {})).length
  process.stdout.write(`coverage: ${label} baseline updated with ${count} file(s)\n`)
  process.exit(0)
}

const result = checkCoverage({ lcovFile, baselineFile, productFiles: files, scope })
for (const error of result.errors) process.stderr.write(`${error}\n`)
process.stdout.write(result.ok
  ? `coverage: PASS (${label}, ${result.files ?? 0} file(s))\n`
  : `coverage: FAIL (${label}, ${result.errors.length} error(s))\n`)
process.exitCode = result.ok ? 0 : 1
