import fs from 'node:fs';
import path from 'node:path';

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
