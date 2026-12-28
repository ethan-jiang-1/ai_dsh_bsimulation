#!/usr/bin/env node
/**
 * Read-only multi-role trajectory diagnostic probe (show surface).
 *
 *   DSH_HOME=runtime/harness-home node probes/analyze/trajectory.ts --run <runDir> [--json] [--strict]
 *   node probes/analyze/trajectory.ts --zip <dsh-session-*.zip> [--json] [--strict]
 *
 * Exits 0 by default (observation report); `--strict` exits 1 when smells or
 * projection consistency mismatches are detected. Never writes product state.
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { exitOnEpipe } from './cli-io.ts'
import {
  diagnoseExportZip,
  diagnoseRun,
  formatDiagnosisReport,
} from '../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts'
import { buildProcessDetail } from '../../packages/bizsim-pack/src/cockpit/process.ts'
import { buildStudioDetail } from '../../packages/bizsim-pack/src/cockpit/studio.ts'
export { findBriefAnchoringErrors as findDispatchAnchoringFindings } from '../../packages/bizsim-pack/src/lib/gates/panel.ts'

const USAGE = 'usage: node probes/analyze/trajectory.ts (--run <runDir> | --zip <export.zip>) [--home <dshHome>] [--json] [--strict]\n'
const VALUE_FLAGS = new Set(['--run', '--zip', '--home'])

/** The parsed CLI, before any file is touched. */
export interface TrajectoryCliArgs {
  runDir: string | null
  zipPath: string | null
  home: string | null
  asJson: boolean
  strict: boolean
  help: boolean
  error: string | null
}

/** Where a CLI run writes; a test passes its own sinks. */
export interface CliIo {
  stdout: { write(text: string): unknown }
  stderr: { write(text: string): unknown }
}

export function parseCliArgs(argv: string[]): TrajectoryCliArgs {
  const parsed: TrajectoryCliArgs = { runDir: null, zipPath: null, home: null, asJson: false, strict: false, help: false, error: null }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? ''
    if (arg === '-h' || arg === '--help') {
      parsed.help = true
      continue
    }
    if (arg === '--json') {
      parsed.asJson = true
      continue
    }
    if (arg === '--strict') {
      parsed.strict = true
      continue
    }
    if (VALUE_FLAGS.has(arg)) {
      const value = argv[i + 1]
      if (value === undefined || value.startsWith('--')) {
        parsed.error = `missing value for ${arg}`
        return parsed
      }
      if (arg === '--run') parsed.runDir = value
      else if (arg === '--zip') parsed.zipPath = value
      else parsed.home = value
      i += 1
      continue
    }
    parsed.error = `unknown argument: ${arg}`
    return parsed
  }
  return parsed
}

export function runCli(argv: string[] = process.argv.slice(2), io: CliIo = { stdout: process.stdout, stderr: process.stderr }): number {
  const { runDir, zipPath, home, asJson, strict, help, error } = parseCliArgs(argv)
  if (help) {
    io.stdout.write(USAGE)
    return 0
  }
  if (error) {
    io.stderr.write(`probe:trajectory: ${error}\n${USAGE}`)
    return 2
  }

  if ((!runDir && !zipPath) || (runDir && zipPath)) {
    io.stderr.write(USAGE)
    return 2
  }

  const report = runDir !== null
    ? diagnoseRun(runDir, {
      ...(home ? { home } : {}),
      buildProcess: buildProcessDetail,
      buildStudio: buildStudioDetail,
    })
    : diagnoseExportZip(zipPath ?? '', home ? { home } : {})

  io.stdout.write(asJson ? `${JSON.stringify(report, null, 2)}\n` : formatDiagnosisReport(report))

  if (strict && (report.smells.length > 0 || report.consistency.length > 0)) {
    return 1
  }
  return 0
}

function main(argv: string[] = process.argv.slice(2)): void {
  const code = runCli(argv)
  if (code !== 0) process.exitCode = code
}

process.stdout.on('error', exitOnEpipe)

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
