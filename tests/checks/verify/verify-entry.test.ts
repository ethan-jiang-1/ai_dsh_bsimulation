import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { runAllGates, type GateEntry } from '../../../checks/gates/index.ts'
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

test('dev-loop gate table aligns with the pre-push router, CI dsh-page checkout depth, and single-command vendor:build', () => {
  const prePush = fs.readFileSync(path.join(ROOT, 'tools/dev/hooks/pre-push'), 'utf8')
  const router = fs.readFileSync(path.join(ROOT, 'tools/dev/pre-push.ts'), 'utf8')
  const devLoop = fs.readFileSync(path.join(ROOT, 'docs/engineering/dev-loop.md'), 'utf8')
  assert.match(prePush, /tools\/dev\/pre-push\.ts/, 'pre-push must invoke the router')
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
