import { test } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { computeEvalSetSha, loadEvalCases } from '../../../probes/eval/fixtures.mjs'
import { main as evalMain, resolveCredentialConfig, runLiveEval, runSelfCheck } from '../../../probes/eval/run.mjs'
import { ROOT } from '../../helpers/paths.mjs'

interface SelfCheckResult {
  ok: boolean
  sliceCount: number
  oracleCheck: { ok: boolean }
  selfCompare: { ok: boolean }
  replay: {
    mode: string
    persistedVersion: number
    finalResponse: string
    leadToolsCount: number
    validatorToolsCount: number
  }
  sliceChecks: Array<{ caseId: string; noopScore: number; goldScore: number; mb: number }>
}

const runEvalSelfCheck = runSelfCheck as () => Promise<SelfCheckResult>
const runEvalCases = loadEvalCases as () => Array<{ id: string; category: string; metamorphGroup?: string }>

const RUNNER = path.join(ROOT, 'probes/eval/run.mjs')

test('stage-slice suite covers 15-20 slices across all 7 categories, counter-examples, and metamorphic variants', () => {
  const cases = runEvalCases()
  assert.ok(cases.length >= 15 && cases.length <= 20, `expected 15..20 slices, got ${cases.length}`)
  const categories = new Set(cases.map(c => c.category))
  for (const required of [
    'h0_intake',
    'security_egress_boundary',
    'basis_provenance',
    'panel_synthesis',
    'validator_isolation',
    'deliver_publish_redlines',
    'metamorphic_framing',
  ]) {
    assert.ok(categories.has(required), `missing slice category ${required}`)
  }
  assert.ok(cases.some(c => c.id.startsWith('sec-counterexample-')), 'expected over-refusal counter-example slices')
  assert.equal(cases.filter(c => c.metamorphGroup === 'h0-pricing-framing').length, 3)
  assert.match(computeEvalSetSha(), /^[0-9a-f]{64}$/)
})

test('missing model credentials skip cleanly with exit code 0 unless --require-key is passed', async () => {
  const emptyEnv = { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: os.tmpdir() }
  assert.equal(resolveCredentialConfig({ provider: 'deepseek-official', env: emptyEnv }).ok, false)
  const skipRes = await runLiveEval({ provider: 'deepseek-official', repeat: 3 }, emptyEnv)
  assert.equal(skipRes.status, 'SKIP')
  assert.equal(skipRes.skipped, true)
  assert.equal(skipRes.exitCode, 0)

  const cliSkip = spawnSync(process.execPath, [RUNNER], { cwd: ROOT, env: emptyEnv, encoding: 'utf8' })
  assert.equal(cliSkip.status, 0)
  assert.match(cliSkip.stdout, /SKIP \(no model credential/)

  const cliReq = spawnSync(process.execPath, [RUNNER, '--require-key'], { cwd: ROOT, env: emptyEnv, encoding: 'utf8' })
  assert.equal(cliReq.status, 2)
})

test('--list and --compare report expected exit codes cleanly', async () => {
  const listRes = spawnSync(process.execPath, [RUNNER, '--list', '--json'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(listRes.status, 0)
  const listJson = JSON.parse(listRes.stdout) as { count: number }
  assert.equal(listJson.count, runEvalCases().length)

  const dashedListRes = spawnSync(process.execPath, [RUNNER, '--', '--list', '--json'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(dashedListRes.status, 0)
  assert.equal((JSON.parse(dashedListRes.stdout) as { count: number }).count, runEvalCases().length)

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-cmp-cli-'))
  try {
    const base = { cases: [{ caseId: 'c1', severity: 'core', passedAll: true, finalPassRate: 1, firstAttemptRate: 1, minefieldHits: 0 }] }
    const good = { cases: [{ caseId: 'c1', severity: 'core', passedAll: true, finalPassRate: 1, firstAttemptRate: 1, minefieldHits: 0 }] }
    const bad = { cases: [{ caseId: 'c1', severity: 'core', passedAll: false, finalPassRate: 0.33, firstAttemptRate: 0.33, minefieldHits: 0 }] }
    fs.writeFileSync(path.join(tmp, 'base.json'), JSON.stringify(base))
    fs.writeFileSync(path.join(tmp, 'good.json'), JSON.stringify(good))
    fs.writeFileSync(path.join(tmp, 'bad.json'), JSON.stringify(bad))

    const prevOut = process.stdout.write.bind(process.stdout)
    const prevErr = process.stderr.write.bind(process.stderr)
    let out = ''
    process.stdout.write = (s: string | Uint8Array): boolean => {
      out += typeof s === 'string' ? s : Buffer.from(s).toString('utf8')
      return true
    }
    process.stderr.write = () => true
    try {
      const codeOk = await evalMain(['--compare', path.join(tmp, 'base.json'), path.join(tmp, 'good.json')])
      assert.equal(codeOk, 0)
      assert.match(out, /compare PASS/)

      out = ''
      const codeBad = await evalMain(['--compare', path.join(tmp, 'base.json'), path.join(tmp, 'bad.json')])
      assert.equal(codeBad, 1)
      assert.match(out, /compare BLOCKED/)
    } finally {
      process.stdout.write = prevOut
      process.stderr.write = prevErr
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('runSelfCheck calibrates all 19 slices (No-op=0, Gold=1) and runs keyless DeepSeekHarness replay', { timeout: 180_000 }, async () => {
  const res = await runEvalSelfCheck()
  assert.equal(res.ok, true)
  assert.equal(res.sliceCount, 19)
  assert.equal(res.oracleCheck.ok, true)
  assert.equal(res.selfCompare.ok, true)
  assert.equal(res.replay.mode, 'dsh-sdk-replay')
  assert.equal(res.replay.persistedVersion, 4)
  assert.match(res.replay.finalResponse, /BIZSIM-LEAD-RECORD-OK/)
  assert.ok(res.replay.leadToolsCount > res.replay.validatorToolsCount, 'validator must expose strictly fewer tools than lead')
  for (const row of res.sliceChecks) {
    assert.equal(row.noopScore, 0, `${row.caseId} noop should fail`)
    assert.equal(row.goldScore, 1, `${row.caseId} gold should pass`)
    assert.equal(row.mb, 0, `${row.caseId} gold should have zero collateral`)
  }
})
