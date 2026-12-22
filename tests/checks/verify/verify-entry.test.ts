import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { runAllGates, type GateEntry } from '../../../checks/gates/index.ts'
import { selectCloseoutPlan } from '../../../tools/dev/lane-router.ts'
import { ROOT } from '../../helpers/run.ts'

test('a crashing gate is reported, not thrown past the report writer', () => {
  const gates: readonly GateEntry[] = [
    ['broken', () => { throw new Error('boom') }],
    ['fine', () => ({ ok: true, errors: [], warnings: ['note'] })],
  ]
  const result = runAllGates(ROOT, gates)
  assert.equal(result.ok, false, 'a crashed gate makes the run red')
  const broken = result.results.find(gate => gate.name === 'broken')
  assert.ok(broken)
  assert.equal(broken.crashed, true)
  assert.match(broken.errors[0] ?? '', /gate crashed: boom/)
  assert.equal(typeof broken.durationMs, 'number')
  const fine = result.results.find(gate => gate.name === 'fine')
  assert.ok(fine)
  assert.equal(fine.ok, true)
  assert.deepEqual(result.warnings, ['fine: note'])
})

test('gate errors are prefixed with the gate name and ok mirrors them', () => {
  const gates: readonly GateEntry[] = [
    ['a', () => ({ ok: false, errors: ['first'], warnings: [] })],
    ['b', () => ({ ok: true, errors: [], warnings: [] })],
  ]
  const result = runAllGates(ROOT, gates)
  assert.equal(result.ok, false)
  assert.deepEqual(result.errors, ['a: first'])
  assert.equal(result.results.length, 2)
})

test('the verify entry writes a report that names crashes and its own finish time', () => {
  const source = fs.readFileSync(path.join(ROOT, 'checks/verify/verify.ts'), 'utf8')
  assert.match(source, /crashedGates/, 'the report names crashed gates')
  assert.match(source, /finishedAt/, 'the report stamps when it finished')
  assert.match(source, /commit,/, 'the report names the commit it ran against')
  assert.match(source, /dirty,/, 'the report records whether the pack tree was dirty')
  assert.match(source, /runtime\/reports\/verify/, 'the report lands in a durable local path')
  const index = fs.readFileSync(path.join(ROOT, 'checks/gates/index.ts'), 'utf8')
  assert.match(index, /gate crashed/, 'the aggregator converts a throw into a result')
})

test('verify --strict-warnings turns warnings into failure and summary surfaces warning count', async () => {
  const { evaluateVerifyOutcome, formatVerifySummary } = await import('../../../checks/verify/verify.ts')
  assert.equal(typeof evaluateVerifyOutcome, 'function')
  assert.equal(typeof formatVerifySummary, 'function')

  const warned = {
    ok: true,
    results: [{ name: 'hygiene', ok: true }, { name: 'terms', ok: true }],
    errors: [],
    warnings: ['hygiene: synthetic warning'],
    skipped: [],
  }
  const relaxed = evaluateVerifyOutcome(warned, { argv: [], env: {} })
  assert.equal(relaxed.ok, true)
  assert.match(formatVerifySummary(warned, relaxed, 'runtime/reports/verify/r.json'), /1 warning\(s\)/)

  const strictFlag = evaluateVerifyOutcome(warned, { argv: ['--strict-warnings'], env: {} })
  assert.equal(strictFlag.ok, false)
  assert.equal(strictFlag.warningFailure, true)
  assert.match(formatVerifySummary(warned, strictFlag, 'runtime/reports/verify/r.json'), /strict warning/)

  const strictEnv = evaluateVerifyOutcome(warned, { argv: [], env: { VERIFY_STRICT_WARNINGS: '1' } })
  assert.equal(strictEnv.ok, false)
})

test('the verify summary names which of the four bottom lines this run exercised', async () => {
  const { evidenceLine } = await import('../../../checks/verify/verify.ts')
  const gate = (name: string, ok = true) => ({ name, ok })
  const full = {
    ok: true,
    results: [
      gate('lint'), gate('static-shapes'), gate('node-next-types'),
      gate('pack-artifact'), gate('pack-install'),
    ],
    errors: [],
    warnings: [],
    skipped: [],
  }
  assert.equal(
    evidenceLine(full),
    'evidence: ①static-type ✅ · ②loader-mount ✅ · ④clean-profile-pack ✅ · '
    + '③page-behavior is not a verify gate: use pnpm test:client:whole + pnpm test:page:dsh',
  )

  // A fast/commit-lane pass must not read as proof of the install or the page.
  const fast = { ...full, skipped: ['pack-artifact', 'pack-install'] }
  const fastLine = evidenceLine(fast)
  assert.match(fastLine, /②loader-mount ➖/)
  assert.match(fastLine, /④clean-profile-pack ➖/)
  assert.match(fastLine, /①static-type ✅/, 'the static line still holds in the fast lane')
  assert.match(fastLine, /③page-behavior is not a verify gate/, 'verify must not report page behavior as a gate pass')
  assert.doesNotMatch(fastLine, /③page-behavior ✅/)

  // A gate that ran and failed is never softened into "skipped".
  const red = { ...full, results: [...full.results.filter(g => g.name !== 'pack-install'), gate('pack-install', false)] }
  assert.match(evidenceLine(red), /②loader-mount ❌/)
  assert.match(evidenceLine(red), /④clean-profile-pack ❌/)

  // A gate that never ran and was not announced as skipped is a hole, not a pass.
  const absent = { ...full, results: full.results.filter(g => g.name !== 'lint') }
  assert.match(evidenceLine(absent), /①static-type ❌/, 'a missing gate must not read as proven')

  // The summary carries the line, so terminal scrollback alone is honest.
  const { formatVerifySummary, evaluateVerifyOutcome } = await import('../../../checks/verify/verify.ts')
  const outcome = evaluateVerifyOutcome(fast, { argv: [], env: {} })
  assert.match(formatVerifySummary(fast, outcome, 'runtime/reports/verify/r.json'), /②loader-mount ➖/)
})

test('the verify evidence lines name only registered gates and page behavior is explicitly off-verify', async () => {
  const { EVIDENCE_LINES, OFF_VERIFY_EVIDENCE } = await import('../../../checks/verify/verify.ts')
  const { GATE_LIST } = await import('../../../checks/gates/index.ts')
  const registered = new Set(GATE_LIST.map(([name]) => name))
  assert.equal(EVIDENCE_LINES.length, 3, 'verify may only claim the three lines its gates observe')
  for (const line of EVIDENCE_LINES) {
    for (const gate of line.gates) {
      assert.ok(
        registered.has(gate),
        `evidence line ${line.id}${line.label} names unregistered gate "${gate}" — a renamed gate must not leave the line claiming proof`,
      )
    }
  }
  assert.equal(OFF_VERIFY_EVIDENCE.label, 'page-behavior')
  assert.ok(OFF_VERIFY_EVIDENCE.routes.includes('pnpm test:client:whole'))
  const doc = fs.readFileSync(path.join(ROOT, 'docs/engineering/evaluation.md'), 'utf8')
  assert.match(doc, /mounts ≠ behaves ≠ installs/, 'evaluation.md owns the four inequalities the lines encode')
  assert.match(doc, /`pnpm verify` does not prove page behavior/i)
})

test('dev-loop gate table aligns with the pre-push router, CI dsh-page checkout depth, and single-command vendor:build', () => {
  const prePush = fs.readFileSync(path.join(ROOT, 'tools/dev/hooks/pre-push'), 'utf8')
  const router = fs.readFileSync(path.join(ROOT, 'tools/dev/lane-router.ts'), 'utf8')
  const prePushEntry = fs.readFileSync(path.join(ROOT, 'tools/dev/pre-push.ts'), 'utf8')
  const devLoop = fs.readFileSync(path.join(ROOT, 'docs/engineering/dev-loop.md'), 'utf8')
  assert.match(prePush, /tools\/dev\/pre-push\.ts/, 'pre-push must invoke the router')
  assert.match(prePushEntry, /lane-router\.ts/, 'pre-push entry must consume lane-router.ts')
  assert.ok(devLoop.includes('pnpm verify --strict-warnings'), 'dev-loop must document the full verify command')
  assert.match(router, /'verify', '--strict-warnings'/, 'router must carry the full verify command')
  for (const cmd of ['test:coverage', 'test:mutants', 'test:client:whole', 'test:page']) {
    assert.ok(router.includes(`'${cmd}'`), `pre-push router should invoke ${cmd}`)
    assert.ok(devLoop.includes(cmd), `docs/engineering/dev-loop.md should document ${cmd}`)
  }
  const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/release-canary.yml'), 'utf8')
  const changesBlock = workflow.slice(workflow.indexOf('  changes:'), workflow.indexOf('  keyless:'))
  assert.match(changesBlock, /fetch-depth:\s*0\b/, 'path router must fetch full history so multi-commit PR diffs against $BASE never fail')
  const vendorBuild = fs.readFileSync(path.join(ROOT, 'tools/dev/vendor-build.sh'), 'utf8')
  assert.match(vendorBuild, /CI=true pnpm --dir "\$VENDOR" install --frozen-lockfile --pm-on-fail=ignore/, 'vendor-build.sh should auto-install missing vendor deps for single-command cold start')
})

test('COMMIT_SKIP_GATES skips slow subprocess gates while keeping fast structural guardrails active', async () => {
  const { COMMIT_SKIP_GATES } = await import('../../../checks/verify/verify.ts')
  for (const slow of ['pack', 'pack-artifact', 'pack-install', 'static-shapes', 'node-next-types', 'lint', 'openspec']) {
    assert.ok(COMMIT_SKIP_GATES.includes(slow), `commit gate must skip ${slow}`)
  }
  for (const fast of ['root', 'terms', 'vendor', 'baseline-guard', 'rejected', 'doc-maps']) {
    assert.ok(!COMMIT_SKIP_GATES.includes(fast), `commit gate must keep fast structural gate ${fast}`)
  }
})

test('performance & hygiene anti-regression guards stay pinned (fast pre-commit, retired ledgers absent, doc budgets)', () => {
  const preCommit = fs.readFileSync(path.join(ROOT, 'tools/dev/hooks/pre-commit'), 'utf8')
  assert.match(preCommit, /lint:staged/, 'pre-commit must run staged Oxlint')
  assert.match(preCommit, /pnpm verify:commit/, 'pre-commit must run sub-2s verify:commit')
  assert.doesNotMatch(preCommit, /pnpm verify:fast\b/, 'pre-commit must not regress to slow verify:fast')

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { scripts?: Record<string, string> }
  assert.ok(pkg.scripts?.['verify:commit'], 'package.json must expose verify:commit')
  assert.ok(pkg.scripts?.['verify:ci'], 'package.json must expose verify:ci')
  const closeout = pkg.scripts?.['verify:closeout'] ?? ''
  assert.match(closeout, /tools\/dev\/verify-closeout\.ts/, 'verify:closeout must delegate to tools/dev/verify-closeout.ts')
  const closeoutSrc = fs.readFileSync(path.join(ROOT, 'tools/dev/verify-closeout.ts'), 'utf8')
  assert.match(closeoutSrc, /runRoutedCli/, 'verify-closeout must delegate through runRoutedCli')
  const laneRouterSrc = fs.readFileSync(path.join(ROOT, 'tools/dev/lane-router.ts'), 'utf8')
  assert.match(laneRouterSrc, /CLOSEOUT_FULL_COMMANDS[\s\S]*?'test:coverage'/, 'verify:closeout --full must include test:coverage')
  const receiptSrc = fs.readFileSync(path.join(ROOT, 'tools/dev/closeout-receipt.ts'), 'utf8')
  const closeoutOrchSrc = fs.readFileSync(path.join(ROOT, 'tools/openspec/closeout.ts'), 'utf8')
  assert.match(receiptSrc, /lane-router\.ts/, 'closeout-receipt CLI helper must consume lane-router.ts')
  assert.match(closeoutOrchSrc, /lane-router\.ts/, 'closeout orchestrator must consume lane-router.ts')
  const toolsPlan = selectCloseoutPlan(['tools/dev/lane-router.ts'])
  assert.equal(toolsPlan.commands.some(cmd => cmd.includes('test:coverage')), false, 'tools-only closeout must never run test:coverage')
  assert.equal(pkg.scripts?.['test:census'], undefined, 'retired test:census script must not be re-introduced')

  for (const retired of [
    'checks/test/suite-census.json',
    'checks/test/census.ts',
    'checks/quality/no-unknown-casts.baseline.json',
    'checks/quality/plugin-entry-exports.baseline.json',
    'checks/quality/client-domain-graph.baseline.json',
    'checks/quality/mjs-legacy-baseline.json',
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, retired)), false, `retired ledger must stay absent: ${retired}`)
  }

  const charterLines = fs.readFileSync(path.join(ROOT, 'CHARTER.md'), 'utf8').trimEnd().split('\n').length
  const agentsLines = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8').trimEnd().split('\n').length
  assert.ok(charterLines <= 135, `CHARTER.md must stay <= 135 lines (got ${charterLines})`)
  assert.ok(agentsLines <= 100, `AGENTS.md must stay <= 100 lines (got ${agentsLines})`)
})

test('the verify report records whole-tree dirty state and keeps the pack-only flag separate', () => {
  const source = fs.readFileSync(path.join(ROOT, 'checks/verify/verify.ts'), 'utf8')
  assert.match(source, /dirty = git\(root, \['status', '--porcelain'\]\)\.length > 0/)
  assert.match(source, /packDirty = git\(root, \['status', '--porcelain', '--', 'packages\/bizsim-pack'\]\)\.length > 0/)
  assert.match(source, /dirty,\n\s+packDirty,/)
})
