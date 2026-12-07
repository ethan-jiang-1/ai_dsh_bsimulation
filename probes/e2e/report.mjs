import fs from 'node:fs';
import path from 'node:path';

/**
 * DSH 0.2.2 web-boot warning signature (matches `vendor/dsh/apps/web/tests/e2e/watchConsole`).
 * Any browser console warning or error matching this pattern indicates a broken
 * plugin activation, missing Cordis inject, or degraded web boot that must fail loud.
 */
export const BOOT_WARNING_RE = /\bweb boot:\s*warning\b/i;

/** Return true when a browser console line is a DSH web-boot warning. */
export function isBootWarning(text) {
  return BOOT_WARNING_RE.test(String(text ?? ''));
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
} = {}) {
  const lines = [];
  if (error) lines.push(`error: ${String(error)}`);
  for (const step of steps) lines.push(`step: ${String(step)}`);
  for (const item of bootWarnings) lines.push(`boot-warning: ${String(item)}`);
  for (const item of sseWarnings) lines.push(`sse-warning: ${String(item)}`);
  for (const item of exceptions) lines.push(`exception: ${String(item)}`);
  for (const item of consoleErrors) lines.push(`console-error: ${String(item)}`);
  return lines;
}

/** Report timestamps are ISO instants; keep the filename portable. */
function stamp(iso) {
  return String(iso ?? new Date().toISOString()).replace(/[:.]/g, '-');
}

/**
 * Write the latest report at `<out-dir>/report.json` and a dated copy under
 * `<out-dir>/reports/`. The latest file is convenient for a human; the dated
 * copy is durable evidence, because a second probe with another `--out` in the
 * same directory would otherwise overwrite the first run's only report.
 */
export function writeProbeReport(out, report) {
  const text = `${JSON.stringify(report, null, 2)}\n`;
  const dir = path.dirname(out);
  fs.mkdirSync(dir, { recursive: true });
  const latest = path.join(dir, 'report.json');
  fs.writeFileSync(latest, text);
  const archiveDir = path.join(dir, 'reports');
  fs.mkdirSync(archiveDir, { recursive: true });
  const archived = path.join(archiveDir, `${stamp(report.startedAt)}.json`);
  fs.writeFileSync(archived, text);
  return { latest, archived };
}
