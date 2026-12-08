import fs from 'node:fs'
import path from 'node:path'
import { formatScalar } from '../../checks/gates/lib.ts'

/**
 * DSH 0.2.2 web-boot warning signature (matches `vendor/dsh/apps/web/tests/e2e/watchConsole`).
 * Any browser console warning or error matching this pattern indicates a broken
 * plugin activation, missing Cordis inject, or degraded web boot that must fail loud.
 */
export const BOOT_WARNING_RE = /\bweb boot:\s*warning\b/i

/** Return true when a browser console line is a DSH web-boot warning. */
export function isBootWarning(text: string): boolean {
  return BOOT_WARNING_RE.test(text)
}

/** One probe run's failure evidence, already reduced to printable lines. */
export interface FailureTimelineInput {
  error?: unknown
  exceptions?: readonly unknown[]
  bootWarnings?: readonly unknown[]
  sseWarnings?: readonly unknown[]
  consoleErrors?: readonly unknown[]
  steps?: readonly unknown[]
}

/**
 * Format a compact structured failure timeline for E2E reports and stderr so a
 * browser failure is diagnosable from one artifact without re-running Chrome.
 */
export function formatFailureTimeline({
  error = null,
  exceptions = [],
  bootWarnings = [],
  sseWarnings = [],
  consoleErrors = [],
  steps = [],
}: FailureTimelineInput = {}): string[] {
  const lines: string[] = []
  if (error) lines.push(`error: ${formatScalar(error)}`)
  for (const step of steps) lines.push(`step: ${formatScalar(step)}`)
  for (const item of bootWarnings) lines.push(`boot-warning: ${formatScalar(item)}`)
  for (const item of sseWarnings) lines.push(`sse-warning: ${formatScalar(item)}`)
  for (const item of exceptions) lines.push(`exception: ${formatScalar(item)}`)
  for (const item of consoleErrors) lines.push(`console-error: ${formatScalar(item)}`)
  return lines
}

/** Report timestamps are ISO instants; keep the filename portable. */
function stamp(value: unknown): string {
  const iso = value === null || value === undefined ? new Date().toISOString() : formatScalar(value)
  return iso.replace(/[:.]/g, '-')
}

/** The report file pair a probe wrote: the latest copy and its dated archive. */
export interface ProbeReportFiles {
  latest: string
  archived: string
}

/**
 * Write the latest report at `<out-dir>/report.json` and a dated copy under
 * `<out-dir>/reports/`. The latest file is convenient for a human; the dated
 * copy is durable evidence, because a second probe with another `--out` in the
 * same directory would otherwise overwrite the first run's only report.
 */
export function writeProbeReport(out: string, report: Record<string, unknown>): ProbeReportFiles {
  const text = `${JSON.stringify(report, null, 2)}\n`
  const dir = path.dirname(out)
  fs.mkdirSync(dir, { recursive: true })
  const latest = path.join(dir, 'report.json')
  fs.writeFileSync(latest, text)
  const archiveDir = path.join(dir, 'reports')
  fs.mkdirSync(archiveDir, { recursive: true })
  const archived = path.join(archiveDir, `${stamp(report.startedAt)}.json`)
  fs.writeFileSync(archived, text)
  return { latest, archived }
}
