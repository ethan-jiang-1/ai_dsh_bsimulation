import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { analyzeCloseoutTelemetry, runCli } from '../../../probes/analyze/closeout.ts'
import { ROOT } from '../../helpers/paths.ts'

function write(root: string, rel: string, body: string): void {
  const full = path.join(root, rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, body, 'utf8')
}

test('analyzeCloseoutTelemetry handles empty artifacts cleanly', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-probe-closeout-empty-'))
  try {
    const report = analyzeCloseoutTelemetry({
      root: tmp,
      commits: [],
    })
    assert.equal(report.ok, true)
    assert.equal(report.history.count, 0)
    assert.equal(report.history.receiptHitRate, null)
    assert.equal(report.verify.durationMs, null)
    assert.equal(report.specs.junitPresent, false)
    assert.deepEqual(report.budgetBreaches, [])
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('analyzeCloseoutTelemetry reports healthy telemetry within soft budgets', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-probe-closeout-ok-'))
  try {
    write(tmp, 'runtime/reports/closeout/history.jsonl', [
      JSON.stringify({ durationMs: 12000, receiptHits: 2, receiptMisses: 1 }),
      '{malformed trailing line',
      JSON.stringify({ durationMs: 20000, receiptHits: 3, receiptMisses: 0 }),
      JSON.stringify({ durationMs: 10000, receiptHits: 1, receiptMisses: 1 }),
    ].join('\n'))
    // latest.json is skipped-pack fast run so analyzer skips it and picks full report.
    write(tmp, 'runtime/reports/verify/latest.json', JSON.stringify({ durationMs: 99000, skipped: ['pack-install'] }))
    write(tmp, 'runtime/reports/verify/2026-12-22T01-00-00-000Z.json', JSON.stringify({ durationMs: 19500, skipped: [] }))
    write(tmp, 'runtime/reports/test/junit.xml', [
      '<testsuites>',
      '  <testsuite name="tests/contracts/fast.spec.ts" time="1.25"></testsuite>',
      '  <testsuite name="tests/cli/slow.e2e.ts" time="42.0"></testsuite>',
      '</testsuites>',
    ].join('\n'))
    const report = analyzeCloseoutTelemetry({
      root: tmp,
      commits: [
        ['docs/guide.md', 'openspec/AGENTS.md'],
        ['packages/bizsim-pack/src/app.ts'],
      ],
    })
    assert.equal(report.ok, true)
    assert.equal(report.history.count, 3)
    assert.equal(report.history.medianMs, 12000)
    assert.equal(report.history.maxMs, 20000)
    assert.equal(report.history.receiptHitRate, 0.75)
    assert.equal(report.verify.durationMs, 19500)
    assert.equal(report.verify.overBudget, false)
    assert.equal(report.specs.totalSpecs, 1)
    assert.deepEqual(report.specs.slowSpecs, [])
    assert.equal(report.commits.pureMeta, 1)
    assert.equal(report.commits.pureMetaRatio, 0.5)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('known-bad over-budget fixture breaches soft budgets (verify > 25s and slow .spec.ts > 15s)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-probe-closeout-bad-'))
  try {
    write(tmp, 'runtime/reports/verify/latest.json', JSON.stringify({ durationMs: 32500, skipped: [] }))
    write(tmp, 'runtime/reports/test/junit.xml', [
      '<testsuites>',
      '  <testsuite name="tests/contracts/bloated.spec.ts" time="18.4"></testsuite>',
      '  <testsuite name="tests/contracts/ok.spec.ts" time="2.0"></testsuite>',
      '</testsuites>',
    ].join('\n'))
    const report = analyzeCloseoutTelemetry({ root: tmp, commits: [] })
    assert.equal(report.ok, false)
    assert.equal(report.verify.overBudget, true)
    assert.equal(report.specs.overBudget, true)
    assert.equal(report.specs.slowSpecs.length, 1)
    assert.equal(report.specs.slowSpecs[0]?.name, 'tests/contracts/bloated.spec.ts')
    assert.match(report.budgetBreaches.join('\n'), /32500ms.*25000ms/)
    assert.match(report.budgetBreaches.join('\n'), /bloated\.spec\.ts.*18400ms/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('unreadable/directory report paths degrade cleanly without throwing', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-probe-closeout-unreadable-'))
  try {
    fs.mkdirSync(path.join(tmp, 'runtime/reports/closeout/history.jsonl'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'runtime/reports/test/junit.xml'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'runtime/reports/verify'), 'not-a-directory', 'utf8')
    const report = analyzeCloseoutTelemetry({ root: tmp, commits: [] })
    assert.equal(report.ok, true)
    assert.equal(report.history.count, 0)
    assert.equal(report.verify.durationMs, null)
    assert.equal(report.specs.junitPresent, false)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('probe:closeout CLI validates --days strictly and enforces exit 0 default vs exit 1 --strict on over-budget fixture', () => {
  for (const invalid of ['0', '14abc', '3.5']) {
    const bad = spawnSync(process.execPath, [path.join(ROOT, 'probes/analyze/closeout.ts'), '--days', invalid], {
      cwd: ROOT,
      encoding: 'utf8',
    })
    assert.equal(bad.status, 2, `expected exit 2 for --days ${invalid}`)
    assert.match(bad.stderr, /invalid --days/)
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-probe-closeout-cli-'))
  const prevWrite = process.stdout.write.bind(process.stdout)
  process.stdout.write = () => true
  try {
    write(tmp, 'runtime/reports/verify/latest.json', JSON.stringify({ durationMs: 32500, skipped: [] }))
    assert.equal(runCli(['--json'], { root: tmp, commits: [] }), 0, 'default mode must exit 0 even when over budget')
    assert.equal(runCli(['--strict', '--json'], { root: tmp, commits: [] }), 1, '--strict must exit 1 when over budget')
  } finally {
    process.stdout.write = prevWrite
    fs.rmSync(tmp, { recursive: true, force: true })
  }

  const ok = spawnSync(process.execPath, [path.join(ROOT, 'probes/analyze/closeout.ts'), '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
  })
  assert.equal(ok.status, 0, ok.stderr)
  const parsed = JSON.parse(ok.stdout) as { verify: { budgetMs: number }; specs: { budgetMs: number } }
  assert.equal(parsed.verify.budgetMs, 25000)
  assert.equal(parsed.specs.budgetMs, 15000)
})
