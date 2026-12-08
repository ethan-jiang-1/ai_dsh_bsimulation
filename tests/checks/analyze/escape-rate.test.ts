import { test } from 'vitest'
import assert from 'node:assert/strict'
import {
  analyzeBugEscapes,
  formatEscapeReport,
  runCli,
} from '../../../probes/analyze/escape-rate.mjs'
import { ROOT, tempRoot, write } from '../../helpers/paths.mjs'

interface EscapeFamilyItem {
  family: string
  count: number
  openCount: number
  owner?: string
  asset?: string
}

const runEscapeCli = runCli as (
  argv?: string[],
  io?: { stdout: { write: (chunk: string) => void }; stderr: { write: (chunk: string) => void } },
) => number

test('analyzeBugEscapes computes denominator, severity, barrier, regression lanes, and windowing', () => {
  const root = tempRoot()
  write(root, '_backlog/_archive/bugs/BUG-001-legacy.md', [
    '# BUG-001: legacy UI issue',
    '',
    '> 严重级别: P2 | 发现: 2026-10-23 | 状态: 已修',
    '> 修复: 2026-10-23-ui',
    '',
    '## 症状',
    'button stays disabled',
  ].join('\n'))

  write(root, '_backlog/_archive/bugs/BUG-001b-legacy-recent.md', [
    '# BUG-001b: legacy recent UI issue',
    '',
    '> 严重级别: P2 | 发现: 2026-11-26 | 状态: 已修',
    '> 修复: 2026-11-26-ui',
    '',
    '## 症状',
    'recent legacy bug',
  ].join('\n'))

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
  ].join('\n'))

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
  ].join('\n'))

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
  ].join('\n'))

  write(root, '_backlog/_archive/bugs/BUG-005-multi.md', [
    '---',
    'status: 已修',
    'opened: 2026-11-29',
    'severity: P2',
    'fix: fix-multi',
    '---',
    '',
    '# BUG-005: multi-lane regression',
    '',
    '## 本该红的检查',
    'client ui mount missed wholeClient',
    '',
    '## 修好判据',
    '- 永久回归: tests/contracts/cockpit-client.spec.ts :: basic',
    '',
    '## 修复关联',
    '- 回归测试: `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/dsh-whole-client.vitest.ts`',
  ].join('\n'))

  const report = analyzeBugEscapes(root, { days: 10, now: '2026-11-29' })
  assert.equal(report.all.total, 6)
  assert.equal(report.all.archived, 5)
  assert.equal(report.all.live, 1)
  assert.equal(report.all.p0p1, 3)
  assert.equal(report.all.bySeverity.P0, 1)
  assert.equal(report.all.bySeverity.P1, 2)
  assert.equal(report.all.bySeverity.P2, 3)
  assert.equal(report.all.attribution.withShouldRed, 4)
  assert.equal(report.all.attribution.withPermanentRegression, 4)
  assert.equal(report.all.lanes.spec, 1)
  assert.equal(report.all.lanes.e2e, 1)
  assert.equal(report.all.lanes.wholeClient, 2)
  assert.equal(report.all.lanes.untagged, 2)
  const barriers = report.all.barriers as Record<string, number>
  assert.equal(barriers['containment-and-fs'], 1)
  assert.equal(barriers['cli-and-e2e'], 1)
  assert.equal(barriers['client-and-host-ui'], 2)
  assert.equal(barriers.unattributed, 2)
  assert.equal(report.recent.total, 5, 'recent legacy 发现: 2026-11-26 is included while 2026-10-23 is excluded')

  const text = formatEscapeReport(report)
  assert.match(text, /All History/)
  assert.match(text, /Recent 10 Days/)
  assert.match(text, /regression lanes: spec=1 e2e=1 .* wholeClient=2 .* other=0 untagged=2/)
})

test('analyzeBugEscapes scans the live repository bug archive cleanly', () => {
  const report = analyzeBugEscapes(ROOT, { days: 30, now: '2026-11-29' })
  assert.ok(report.all.total >= 311, `expected >= 311 bugs, got ${report.all.total}`)
  assert.ok(report.all.attribution.withShouldRed > 0)
  assert.ok(report.all.attribution.withPermanentRegression > 0)
  assert.ok(report.all.lanes.spec > 0)
  assert.ok(report.all.lanes.e2e > 0)
})

test('escape-rate CLI exits 0 on text/--json/--help and exits 2 on bad flags', () => {
  const run = (argv: string[]) => {
    let stdout = ''
    let stderr = ''
    const status = runEscapeCli(argv, {
      stdout: { write: (c) => { stdout += c } },
      stderr: { write: (c) => { stderr += c } },
    })
    return { status, stdout, stderr }
  }

  const json = run(['--', '--json', '--days', '7', '--now', '2026-11-29'])
  assert.equal(json.status, 0)
  const parsed = JSON.parse(json.stdout) as { schema: string; windowDays: number }
  assert.equal(parsed.schema, 'bizsim-escape-rate/1')
  assert.equal(parsed.windowDays, 7)

  const help = run(['--help'])
  assert.equal(help.status, 0)
  assert.match(help.stdout, /escape-rate\.mjs/)

  const badDays = run(['--days', '0'])
  assert.equal(badDays.status, 2)
  assert.match(badDays.stderr, /--days must be a positive integer/)

  const badNow = run(['--now', '2026-02-31'])
  assert.equal(badNow.status, 2)
  assert.match(badNow.stderr, /valid YYYY-MM-DD/)

  const unknown = run(['--bogus'])
  assert.equal(unknown.status, 2)
  assert.match(unknown.stderr, /unknown argument: --bogus/)
})

test('escape-rate --families aggregates frontmatter family, static ledger mapping, and unmapped cards', () => {
  const root = tempRoot()
  write(root, 'probes/analyze/defect-families.json', JSON.stringify({
    schema: 1,
    families: {
      'projection-writer-sync': {
        label: 'F1',
        owner: 'projection.mjs',
        asset: 'consistency-oracle.spec.mjs',
        status: 'seeded',
      },
    },
    bugs: {
      'BUG-337': 'projection-writer-sync',
    },
  }))
  write(root, '_backlog/_archive/bugs/BUG-337-superseded.md', [
    '---',
    'status: 已修',
    'opened: 2026-12-02',
    'severity: P1',
    'fix: fix-337',
    '---',
    '',
    '# BUG-337: superseded hitl',
  ].join('\n'))
  write(root, '_backlog/bugs/BUG-900-live-family.md', [
    '---',
    'status: 修就绪',
    'opened: 2026-12-03',
    'severity: P1',
    'fix: none',
    'family: bounded-session-scan',
    '---',
    '',
    '# BUG-900: live family bug',
  ].join('\n'))
  write(root, '_backlog/bugs/BUG-901-unmapped.md', [
    '---',
    'status: 调查中',
    'opened: 2026-12-03',
    'severity: P2',
    'fix: none',
    'family: none',
    '---',
    '',
    '# BUG-901: unmapped bug',
  ].join('\n'))

  const report = analyzeBugEscapes(root, { days: 7, now: '2026-12-03' })
  assert.equal(report.all.families.mapped, 2)
  assert.equal(report.all.families.unmapped, 1)
  const byFamily = report.all.families.byFamily as EscapeFamilyItem[]
  assert.deepEqual(
    byFamily.map(f => [f.family, f.count, f.openCount]),
    [
      ['bounded-session-scan', 1, 1],
      ['projection-writer-sync', 1, 0],
    ],
  )
  const f1 = byFamily.find(f => f.family === 'projection-writer-sync')
  assert.ok(f1)
  assert.equal(f1.owner, 'projection.mjs')
  assert.equal(f1.asset, 'consistency-oracle.spec.mjs')

  const text = formatEscapeReport(report, { showFamilies: true })
  assert.match(text, /- defect families: mapped=2 unmapped=1/)
  assert.match(text, /projection-writer-sync: count=1 open=0 status=seeded owner=projection\.mjs/)

  const liveReport = analyzeBugEscapes(ROOT, { days: 30, now: '2026-12-03' })
  assert.ok(liveReport.all.families.mapped >= 88, `expected >= 88 mapped R1/R2 bugs, got ${liveReport.all.families.mapped}`)

  let stdout = ''
  const status = runEscapeCli(['--families', '--now', '2026-12-03'], { stdout: { write: (c) => { stdout += c } }, stderr: { write() {} } })
  assert.equal(status, 0)
  assert.match(stdout, /- defect families:/)
})
