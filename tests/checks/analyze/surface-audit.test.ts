import { test } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { auditModelSurface, formatSurfaceAuditText } from '../../../probes/analyze/surface-audit.mjs'
import { ROOT } from '../../helpers/paths.mjs'

interface SurfaceAuditReport {
  assembledSnapshot: { present: boolean; presets: unknown[] }
  rootAgents: { lines: number } | null
  dshPrimitives: {
    available: boolean
    spillPolicy: { maxInlineTokens: number | null } | null
    toolResultPruner: { thresholdChars: number | null } | null
  }
  hotspots: Array<{ relPath: string; bytes: number }>
  budgetViolations: Array<{ relPath: string }>
  kvCacheRisks: Array<{ kind: string }>
  summary: { status: string; kvCacheRiskCount: number; budgetViolationCount: number }
}

const runAuditModelSurface = auditModelSurface as (rootDir: string) => Promise<SurfaceAuditReport>

const SCRIPT = path.join(ROOT, 'probes/analyze/surface-audit.mjs')

test('auditModelSurface inspects live surface, DSH spill/pruner primitives, and clean root AGENTS budget', async () => {
  const report = await runAuditModelSurface(ROOT)
  assert.equal(report.assembledSnapshot.present, true)
  assert.ok(report.assembledSnapshot.presets.length >= 5)
  assert.ok(report.rootAgents)
  assert.ok(report.rootAgents.lines <= 100, `expected AGENTS.md <= 100 lines, got ${report.rootAgents.lines}`)
  assert.equal(report.dshPrimitives.available, true)
  assert.ok(report.dshPrimitives.spillPolicy)
  assert.ok(report.dshPrimitives.toolResultPruner)
  assert.equal(report.dshPrimitives.spillPolicy.maxInlineTokens, 12500)
  assert.equal(report.dshPrimitives.toolResultPruner.thresholdChars, 8192)
  assert.equal(report.summary.kvCacheRiskCount, 0, `unexpected KV-cache risks: ${JSON.stringify(report.kvCacheRisks)}`)
  assert.equal(report.summary.budgetViolationCount, 0, `unexpected surface budget violations: ${JSON.stringify(report.budgetViolations)}`)
  assert.equal(report.summary.status, 'clean')

  const text = formatSurfaceAuditText(report)
  assert.match(text, /surface-audit:/)
  assert.match(text, /spill-policy/)
  assert.match(text, /tool-result-pruner/)
})

test('auditModelSurface detects >4KB hotspots, unbudgeted surface violations, and KV-Cache prefix invalidation risks', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'surface-audit-risk-'))
  try {
    fs.mkdirSync(path.join(tmp, 'packages/bizsim-pack/presets/lead/skills/sample'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'AGENTS.md'), `${Array.from({ length: 105 }, (_, i) => `line ${i}`).join('\n')}\n`)
    fs.writeFileSync(
      path.join(tmp, 'packages/bizsim-pack/presets/lead/skills/sample/SKILL.md'),
      `# Huge Skill\nUse Date.now() when formatting.\n${'x'.repeat(4500)}\n`,
    )
    const report = await runAuditModelSurface(tmp)
    assert.equal(report.summary.status, 'warn')
    assert.ok(report.hotspots.some(h => h.relPath.endsWith('SKILL.md') && h.bytes > 4096))
    assert.ok(report.budgetViolations.some(v => v.relPath.endsWith('SKILL.md')))
    assert.ok(report.kvCacheRisks.some(r => r.kind === 'volatile-runtime-expression'))
    assert.ok(report.kvCacheRisks.some(r => r.kind === 'root-agents-line-budget'))
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('surface-audit CLI supports --json, --help, leading --, and exits 2 on invalid options', () => {
  const ok = spawnSync(process.execPath, [SCRIPT, '--', '--json'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(ok.status, 0)
  const json = JSON.parse(ok.stdout) as { schema: number }
  assert.equal(json.schema, 1)

  const help = spawnSync(process.execPath, [SCRIPT, '--help'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(help.status, 0)
  assert.match(help.stdout, /Usage:/)

  const bad = spawnSync(process.execPath, [SCRIPT, '--threshold-bytes', 'abc'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(bad.status, 2)
})
