import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeBugEscapes,
  formatEscapeReport,
  runCli,
} from '../../../probes/analyze/escape-rate.mjs';
import { ROOT, tempRoot, write } from '../../helpers/paths.mjs';

test('analyzeBugEscapes computes denominator, severity, barrier, regression lanes, and windowing', () => {
  const root = tempRoot();
  write(root, '_backlog/_archive/bugs/BUG-001-legacy.md', [
    '# BUG-001: legacy UI issue',
    '',
    '> 严重级别: P2 | 发现: 2026-10-23 | 状态: 已修',
    '> 修复: 2026-10-23-ui',
    '',
    '## 症状',
    'button stays disabled',
  ].join('\n'));

  write(root, '_backlog/_archive/bugs/BUG-001b-legacy-recent.md', [
    '# BUG-001b: legacy recent UI issue',
    '',
    '> 严重级别: P2 | 发现: 2026-11-26 | 状态: 已修',
    '> 修复: 2026-11-26-ui',
    '',
    '## 症状',
    'recent legacy bug',
  ].join('\n'));

  write(root, '_backlog/_archive/bugs/BUG-002-symlink.md', [
    '---',
    'status: 已修',
    'opened: 2026-11-20',
    'severity: P1',
    'fix: fix-symlink',
    '---',
    '',
    '# BUG-002: symlink escape',
    '',
    '## 本该红的检查',
    'containment symlink check was missing in paths.mjs',
    '',
    '## 修好判据',
    '- 永久回归: tests/lib/run/paths.spec.mjs :: rejects symlink escape',
    '',
    '## 红绿证据',
    '- 变异: `pnpm backlog:prove-red BUG-002-symlink`',
  ].join('\n'));

  write(root, '_backlog/_archive/bugs/BUG-003-cli.md', [
    '---',
    'status: 已修',
    'opened: 2026-11-25',
    'severity: P0',
    'fix: fix-cli',
    '---',
    '',
    '# BUG-003: cli fail',
    '',
    '## 本该红的检查',
    'cli e2e test missed empty target',
    '',
    '## 修好判据',
    '- 永久回归: tests/cli/export.e2e.mjs :: rejects empty target',
  ].join('\n'));

  write(root, '_backlog/bugs/BUG-004-live.md', [
    '---',
    'status: 修就绪',
    'opened: 2026-11-29',
    'severity: P1',
    'fix: none',
    '---',
    '',
    '# BUG-004: live cordis inject',
    '',
    '## 本该红的检查',
    'whole-client Cordis inject guard caught it',
    '',
    '## 修好判据',
    '- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: mounts cleanly',
  ].join('\n'));

  const report = analyzeBugEscapes(root, { days: 10, now: '2026-11-29' });
  assert.equal(report.all.total, 5);
  assert.equal(report.all.archived, 4);
  assert.equal(report.all.live, 1);
  assert.equal(report.all.p0p1, 3);
  assert.equal(report.all.bySeverity.P0, 1);
  assert.equal(report.all.bySeverity.P1, 2);
  assert.equal(report.all.bySeverity.P2, 2);
  assert.equal(report.all.attribution.withShouldRed, 3);
  assert.equal(report.all.attribution.withPermanentRegression, 3);
  assert.equal(report.all.lanes.spec, 1);
  assert.equal(report.all.lanes.e2e, 1);
  assert.equal(report.all.lanes.wholeClient, 1);
  assert.equal(report.all.lanes.untagged, 2);
  assert.equal(report.all.barriers['containment-and-fs'], 1);
  assert.equal(report.all.barriers['cli-and-e2e'], 1);
  assert.equal(report.all.barriers['client-and-host-ui'], 1);
  assert.equal(report.all.barriers.unattributed, 2);
  assert.equal(report.recent.total, 4, 'recent legacy 发现: 2026-11-26 is included while 2026-10-23 is excluded');

  const text = formatEscapeReport(report);
  assert.match(text, /All History/);
  assert.match(text, /Recent 10 Days/);
  assert.match(text, /regression lanes: spec=1 e2e=1 .* other=0 untagged=2/);
});

test('analyzeBugEscapes scans the live repository bug archive cleanly', () => {
  const report = analyzeBugEscapes(ROOT, { days: 30, now: '2026-11-29' });
  assert.ok(report.all.total >= 311, `expected >= 311 bugs, got ${report.all.total}`);
  assert.ok(report.all.attribution.withShouldRed > 0);
  assert.ok(report.all.attribution.withPermanentRegression > 0);
  assert.ok(report.all.lanes.spec > 0);
  assert.ok(report.all.lanes.e2e > 0);
});

test('escape-rate CLI exits 0 on text/--json/--help and exits 2 on bad flags', () => {
  const run = (argv) => {
    let stdout = '';
    let stderr = '';
    const status = runCli(argv, {
      stdout: { write: (c) => { stdout += c; } },
      stderr: { write: (c) => { stderr += c; } },
    });
    return { status, stdout, stderr };
  };

  const json = run(['--', '--json', '--days', '7', '--now', '2026-11-29']);
  assert.equal(json.status, 0);
  const parsed = JSON.parse(json.stdout);
  assert.equal(parsed.schema, 'bizsim-escape-rate/1');
  assert.equal(parsed.windowDays, 7);

  const help = run(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /escape-rate\.mjs/);

  const badDays = run(['--days', '0']);
  assert.equal(badDays.status, 2);
  assert.match(badDays.stderr, /--days must be a positive integer/);

  const badNow = run(['--now', '2026-02-31']);
  assert.equal(badNow.status, 2);
  assert.match(badNow.stderr, /valid YYYY-MM-DD/);

  const unknown = run(['--bogus']);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /unknown argument: --bogus/);
});
