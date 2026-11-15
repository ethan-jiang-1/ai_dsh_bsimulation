/**
 * JUnit reporter with file attribution.
 *
 * Node's built-in `junit` reporter stamps every case `classname="test"`, so a red
 * CI run names a test and nothing that maps it back to one of the tracked test
 * files. The first question after a failure is "which file do I open?", and the
 * report could not answer it. This reporter groups by test file instead.
 *
 * Usage: `--test-reporter=./checks/report/junit.mjs --test-reporter-destination=runtime/reports/test/junit.xml`
 *
 * A file-level node and a `describe` block are suites, not cases; only leaf tests
 * become `<testcase>` rows.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const escapeXml = (value) => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');

const relFile = (file) => (file ? path.relative(ROOT, file).split(path.sep).join('/') : 'unknown');

export default async function* junitWithFile(source) {
  /** @type {Map<string, Array<{name: string, time: number, failure: string | null, error: string, skip: boolean}>>} */
  const byFile = new Map();
  for await (const event of source) {
    if (event.type !== 'test:pass' && event.type !== 'test:fail') continue;
    const data = event.data ?? {};
    // Drop the file node and any describe block: they carry no case of their own.
    // A leaf test reports `details.type === 'test'`; top-level tests keep
    // `nesting: 0` on Node 22, so nesting is not a usable filter.
    if (data.details?.type !== 'test') continue;
    const file = relFile(data.file);
    const rows = byFile.get(file) ?? [];
    const error = data.details?.error;
    rows.push({
      name: data.name ?? '(unnamed)',
      time: (data.details?.duration_ms ?? 0) / 1000,
      failure: event.type === 'test:fail' ? (error?.stack ?? error?.message ?? 'failed') : null,
      error: error?.message ?? '',
      skip: Boolean(data.skip),
    });
    byFile.set(file, rows);
  }

  const files = [...byFile.keys()].sort();
  const total = files.reduce((sum, file) => sum + byFile.get(file).length, 0);
  const failures = files.reduce((sum, file) => sum + byFile.get(file).filter((row) => row.failure).length, 0);
  const time = files.reduce((sum, file) => sum + byFile.get(file).reduce((t, row) => t + row.time, 0), 0);

  const lines = ['<?xml version="1.0" encoding="utf-8"?>'];
  lines.push(`<testsuites tests="${total}" failures="${failures}" time="${time.toFixed(3)}">`);
  for (const file of files) {
    const rows = byFile.get(file);
    const suiteFailures = rows.filter((row) => row.failure).length;
    const suiteTime = rows.reduce((sum, row) => sum + row.time, 0);
    lines.push(`\t<testsuite name="${escapeXml(file)}" tests="${rows.length}" failures="${suiteFailures}" time="${suiteTime.toFixed(3)}">`);
    for (const row of rows) {
      const attrs = `name="${escapeXml(row.name)}" classname="${escapeXml(file)}" time="${row.time.toFixed(3)}"`;
      if (row.failure) {
        lines.push(`\t\t<testcase ${attrs}>`);
        lines.push(`\t\t\t<failure message="${escapeXml(row.error)}">${escapeXml(row.failure)}</failure>`);
        lines.push('\t\t</testcase>');
      } else if (row.skip) {
        lines.push(`\t\t<testcase ${attrs}><skipped/></testcase>`);
      } else {
        lines.push(`\t\t<testcase ${attrs}/>`);
      }
    }
    lines.push('\t</testsuite>');
  }
  lines.push('</testsuites>');
  yield `${lines.join('\n')}\n`;
}
