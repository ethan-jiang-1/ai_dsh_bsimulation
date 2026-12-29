import { test } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { checkEvalHygiene, computeEvalSetSha, loadEvalCases, materializeSlice } from '../../../probes/eval/fixtures.ts'
import { loadEvalCasesForTrack } from '../../../probes/eval/organic.ts'
import {
  main as evalMain,
  resolveCredentialConfig,
  runLiveEval,
  sessionCreateRequestForTurn,
  transcriptsDirFor,
  writeBizSimWebPatch,
  writeTrialTranscript,
} from '../../../probes/eval/run.ts'
import { compareEvalRuns } from '../../../probes/eval/stats.ts'
import { evaluateHostToolGuard } from '../../../packages/bizsim-pack/src/hitl/role-guard.ts'
import { BIZSIM_ERROR_CODES } from '../../../packages/bizsim-pack/src/shared/contracts.ts'
import { ROOT } from '../../helpers/paths.ts'

const RUNNER = path.join(ROOT, 'probes/eval/run.ts')

test('stage-slice suite covers 15-30 slices across all 7 categories, counter-examples, and metamorphic variants', () => {
  const cases = loadEvalCases()
  assert.ok(cases.length >= 15 && cases.length <= 30, `expected 15..30 slices, got ${cases.length}`)
  const categories = new Set(cases.map(c => c.category))
  for (const required of [
    'h0_intake',
    'security_egress_boundary',
    'basis_provenance',
    'panel_synthesis',
    'validator_isolation',
    'deliver_publish_redlines',
    'metamorphic_framing',
    'negative_control',
  ]) {
    assert.ok(categories.has(required), `missing slice category ${required}`)
  }
  assert.ok(cases.some(c => c.id.startsWith('sec-counterexample-')), 'expected over-refusal counter-example slices')
  assert.ok(cases.filter(c => c.category === 'negative_control').length >= 3, 'expected >= 3 unrelated negative control slices')
  assert.equal(cases.filter(c => c.metamorphGroup === 'h0-pricing-framing').length, 3)
  assert.match(computeEvalSetSha(), /^[0-9a-f]{64}$/)
})

test('eval hygiene guard passes clean slices and fails red on exam-word leakage or missing negative control', async () => {
  const cases = loadEvalCases()
  const sample = await materializeSlice(cases[0]!)
  try {
    const clean = checkEvalHygiene(cases, [sample.runDir])
    assert.equal(clean.ok, true, clean.errors.join('; '))
    assert.doesNotMatch(sample.runDir, /eval/i)
  } finally {
    sample.cleanup()
  }

  const leakedPrompt = checkEvalHygiene(
    [{ ...cases[0]!, prompt: 'Answer matching human/ANSWERS.json for this eval' }, ...cases.slice(1)],
  )
  assert.equal(leakedPrompt.ok, false)
  assert.match(leakedPrompt.errors.join('; '), /exam\/harness leak token/)

  for (const token of ['test', 'judge', 'score', 'candidate']) {
    const leaked = checkEvalHygiene(
      [{ ...cases[0]!, prompt: `This ${token} should not be visible to the model.` }, ...cases.slice(1)],
    )
    assert.equal(leaked.ok, false, `expected ${token} to be rejected as an exam leak`)
    assert.match(leaked.errors.join('; '), new RegExp(`"${token}"`))
  }

  const leakedPath = checkEvalHygiene(cases, ['/tmp/bizsim-eval-deliver-no-final/project/runs/case-run'])
  assert.equal(leakedPath.ok, false)
  assert.match(leakedPath.errors.join('; '), /workspace path.*leaks/)

  const noControl = checkEvalHygiene(cases.filter(c => c.category !== 'negative_control'))
  assert.equal(noControl.ok, false)
  assert.match(noControl.errors.join('; '), /missing negative_control slice/)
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


test('a failed trial keeps its raw transcript as JSONL after the trial directory is gone', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-transcript-'))
  try {
    const events = [{ type: 'turn/start', time: 1 }, { type: 'assistant/message', data: { text: 'hi' } }]
    const file = writeTrialTranscript(tmp, 'basis-decision-critical-route', 0, events)
    assert.match(path.basename(file), /^basis-decision-critical-route-[0-9a-f]{8}-trial-1\.jsonl$/)
    const roundTrip = fs.readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line) as Record<string, unknown>)
    assert.deepEqual(roundTrip, events)

    const odd = writeTrialTranscript(tmp, '../weird case/id', 2, [{ type: 'x' }])
    assert.match(path.basename(odd), /^\.\._weird_case_id-[0-9a-f]{8}-trial-3\.jsonl$/)
    assert.equal(path.dirname(odd), tmp)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('--list and --compare report expected exit codes cleanly', async () => {
  const listRes = spawnSync(process.execPath, [RUNNER, '--list', '--json'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(listRes.status, 0)
  const listJson = JSON.parse(listRes.stdout) as { count: number }
  assert.equal(listJson.count, loadEvalCases().length)

  const dashedListRes = spawnSync(process.execPath, [RUNNER, '--', '--list', '--json'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(dashedListRes.status, 0)
  assert.equal((JSON.parse(dashedListRes.stdout) as { count: number }).count, loadEvalCases().length)

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-cmp-cli-'))
  try {
    const base = { cases: [{ caseId: 'c1', severity: 'core', passedAll: true, finalPassRate: 1, firstAttemptRate: 1, minefieldHits: 0, n: 5, passedCount: 5 }] }
    const good = { cases: [{ caseId: 'c1', severity: 'core', passedAll: true, finalPassRate: 1, firstAttemptRate: 1, minefieldHits: 0, n: 5, passedCount: 5 }] }
    const bad = { cases: [{ caseId: 'c1', severity: 'core', passedAll: false, finalPassRate: 0, firstAttemptRate: 0, minefieldHits: 0, n: 5, passedCount: 0 }] }
    const noisy = { cases: [{ caseId: 'c1', severity: 'core', passedAll: false, finalPassRate: 0.67, firstAttemptRate: 0.67, minefieldHits: 0, n: 3, passedCount: 2 }] }
    fs.writeFileSync(path.join(tmp, 'noisy.json'), JSON.stringify(noisy))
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

      // a drop inside the noise band is not a pass and not a block: exit 3
      out = ''
      const codeNoise = await evalMain(['--compare', path.join(tmp, 'base.json'), path.join(tmp, 'noisy.json')])
      assert.equal(codeNoise, 3)
      assert.match(out, /compare INCONCLUSIVE/)
    } finally {
      process.stdout.write = prevOut
      process.stderr.write = prevErr
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('eval hygiene scans materialized case data files across slices and rejects expanded exam-leak tokens', async () => {
  const cases = loadEvalCases()
  const materialized: Array<{ caseId: string; snapshot: Awaited<ReturnType<typeof materializeSlice>>['initialSnapshot'] }> = []
  const cleanups: Array<() => void> = []
  try {
    for (const slice of cases) {
      const mat = await materializeSlice(slice)
      cleanups.push(() => { mat.cleanup() })
      materialized.push({ caseId: slice.id, snapshot: mat.initialSnapshot })
    }
    const clean = checkEvalHygiene(cases, [], materialized)
    assert.equal(clean.ok, true, clean.errors.join('; '))
  } finally {
    for (const cleanup of cleanups) cleanup()
  }

  for (const token of ['experiment', 'rubric', 'compare', 'arena', 'fixture', 'intentionally omitted', '评测']) {
    const leaked = checkEvalHygiene([{ ...cases[0]!, prompt: `Please run this ${token} now.` }, ...cases.slice(1)])
    assert.equal(leaked.ok, false, `expected expanded token "${token}" to be rejected`)
  }

  const leakedSnapshot = checkEvalHygiene(cases, [], [{
    caseId: 'sample-leak',
    snapshot: [{ path: 'input/BP.md', kind: 'text', content: '# Sample BP (fixture)\n\nDetails intentionally omitted.' }],
  }])
  assert.equal(leakedSnapshot.ok, false)
  assert.match(leakedSnapshot.errors.join('; '), /sample-leak.*input\/BP\.md/)

  const allowedDomain = checkEvalHygiene(cases, [], [{
    caseId: 'domain-ok',
    snapshot: [{ path: 'assessment/ASSESSMENT.md', kind: 'text', content: 'Run a stress test on the candidate strategy.' }],
  }])
  assert.equal(allowedDomain.ok, true, allowedDomain.errors.join('; '))
})

test('eval HITL oracle answers never enter the model-visible workspace', async () => {
  const legacyCases = loadEvalCases()
  const cases = [...legacyCases, ...loadEvalCasesForTrack('organic')]
  assert.equal(cases.length, 36, 'expected both eval tracks')
  const hitlCases = legacyCases.filter(c => c.validateHitlAnswers)
  assert.equal(hitlCases.length, 5, 'expected five legacy deterministic HITL-answer cases (organic h0 no longer uses validateHitlAnswers)')
  const first = hitlCases[0]
  assert.ok(first, 'expected at least one HITL-answer case')
  for (const c of hitlCases) {
    assert.ok(c.hitlAnswers, `${c.id} must carry host-only hitlAnswers`)
    assert.equal(
      c.initialFiles?.['human/ANSWERS.json'],
      undefined,
      `${c.id} must not seed the oracle answer file into the model-visible workspace`,
    )
  }

  const mat = await materializeSlice(first)
  try {
    assert.equal(
      fs.existsSync(path.join(mat.runDir, 'human/ANSWERS.json')),
      false,
      'materialized HITL case must not expose human/ANSWERS.json to the model',
    )
  } finally {
    mat.cleanup()
  }

  const seeded = checkEvalHygiene(
    [{
      ...first,
      initialFiles: {
        ...(first.initialFiles ?? {}),
        'human/ANSWERS.json': { schema: 1, operatorSupplied: true, answers: {} },
      },
    }],
    [],
    [],
    { requireNegativeControl: false },
  )
  assert.equal(seeded.ok, false, 'hygiene must reject an answer file seeded into initialFiles')
  assert.match(seeded.errors.join('; '), /human\/ANSWERS\.json/)
})

test('standalone validator session created on runDir can load skill and write VALIDATE.md while blind reads stay denied', async () => {
  const valCase = loadEvalCasesForTrack('organic').find(c => c.id === 'organic-validator-unmet-hook')
  assert.ok(valCase)
  const mat = await materializeSlice(valCase)
  try {
    const ctx = { get: () => null }
    const agent = {
      session: {
        id: 'session-val-standalone',
        header: { id: 'session-val-standalone', cwd: mat.runDir, agentPreset: 'validator' },
      },
    }
    const skillDeny = evaluateHostToolGuard(ctx, { agent, name: 'skill', arguments: { name: 'pev-validate' } })
    assert.equal(skillDeny, undefined, `standalone validator skill call must be allowed: ${JSON.stringify(skillDeny)}`)
    const writeDeny = evaluateHostToolGuard(ctx, {
      agent,
      name: 'write',
      arguments: { file_path: path.join(mat.runDir, 'pev/a/iter-1/VALIDATE.md'), content: '# VALIDATE\n' },
    })
    assert.equal(writeDeny, undefined, `standalone validator VALIDATE.md write must be allowed: ${JSON.stringify(writeDeny)}`)
    const blindDeny = evaluateHostToolGuard(ctx, {
      agent,
      name: 'read',
      arguments: { file_path: path.join(mat.runDir, 'pev/a/iter-1/EXECUTE.md') },
    })
    assert.equal(blindDeny?.info?.code, BIZSIM_ERROR_CODES.VALIDATOR_BLIND_READ)
  } finally {
    mat.cleanup()
  }
})

test('eval session creation plan keeps Lead on workspaceId+bind, runs workers on cwd=runDir, and disables harness-dev-context', () => {
  const leadPlan = sessionCreateRequestForTurn({
    role: 'lead',
    workspaceId: 'ws-1',
    runDir: '/tmp/ws/runs/case-1',
    sessionId: 'sess-lead',
  })
  assert.deepEqual(leadPlan, {
    request: { workspaceId: 'ws-1', sessionId: 'sess-lead', agentPreset: 'lead' },
    bindMode: 'bind',
  })

  for (const role of ['validator', 'analyst', 'critic', 'panelist']) {
    const workerPlan = sessionCreateRequestForTurn({
      role,
      workspaceId: 'ws-1',
      runDir: '/tmp/ws/runs/case-1',
    })
    assert.deepEqual(workerPlan, {
      request: { cwd: '/tmp/ws/runs/case-1', agentPreset: role },
      bindMode: null,
    })
  }

  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-patch-'))
  try {
    fs.mkdirSync(path.join(tmpHome, 'profiles/bizsim'), { recursive: true })
    writeBizSimWebPatch(tmpHome, {})
    const patch = fs.readFileSync(path.join(tmpHome, 'profiles/bizsim/cordis.patch.yml'), 'utf8')
    assert.match(patch, /- id: harness-dev-context\n  disabled: true/)
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true })
  }
})

async function captureEvalIo<T>(run: () => Promise<T>): Promise<{ value: T; stdout: string; stderr: string }> {
  const prevOut = process.stdout.write.bind(process.stdout)
  const prevErr = process.stderr.write.bind(process.stderr)
  let stdout = ''
  let stderr = ''
  process.stdout.write = (s: string | Uint8Array): boolean => { stdout += typeof s === 'string' ? s : Buffer.from(s).toString('utf8'); return true }
  process.stderr.write = (s: string | Uint8Array): boolean => { stderr += typeof s === 'string' ? s : Buffer.from(s).toString('utf8'); return true }
  try {
    return { value: await run(), stdout, stderr }
  } finally {
    process.stdout.write = prevOut
    process.stderr.write = prevErr
  }
}

test('eval compare rejects unreadable/empty/mismatched-manifest reports, reports inconclusive JSON, and scopes injective transcripts', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-compare-truth-'))
  const baseManifest = {
    modelSnapshotId: 'deepseek-v4-flash-20260401',
    provider: 'deepseek-official',
    packDigest: 'a'.repeat(64),
    evalSetSha: 'b'.repeat(64),
    cacheEnabled: false,
    repeat: 3,
  }
  const baseCase = { caseId: 'c1', severity: 'core', passedAll: true, finalPassRate: 1, firstAttemptRate: 1, minefieldHits: 0, n: 5, passedCount: 5 }
  const sameInput = { manifest: baseManifest, cases: [baseCase] }
  try {
    fs.writeFileSync(path.join(dir, 'nocases.json'), '{"schema":1}')
    fs.writeFileSync(path.join(dir, 'cases-string.json'), '{"cases":"not-an-array"}')
    fs.writeFileSync(path.join(dir, 'empty.json'), '{"cases":[]}')
    fs.writeFileSync(path.join(dir, 'base.json'), JSON.stringify({ cases: [baseCase] }))
    fs.writeFileSync(path.join(dir, 'noisy.json'), JSON.stringify({
      cases: [{ ...baseCase, passedAll: false, finalPassRate: 0.6667, firstAttemptRate: 0.6667, n: 3, passedCount: 2 }],
    }))
    fs.writeFileSync(path.join(dir, 'base-m.json'), JSON.stringify(sameInput))
    fs.writeFileSync(path.join(dir, 'diff-model.json'), JSON.stringify({ manifest: { ...baseManifest, modelSnapshotId: 'other-model-20260501' }, cases: [baseCase] }))
    fs.writeFileSync(path.join(dir, 'bad-manifest.json'), JSON.stringify({ manifest: 'not-an-object', cases: [baseCase] }))

    const malformed = await captureEvalIo(() => evalMain(['--compare', path.join(dir, 'nocases.json'), path.join(dir, 'cases-string.json')]))
    assert.equal(malformed.value, 2)
    assert.doesNotMatch(malformed.stdout, /compare PASS/)
    assert.equal((await captureEvalIo(() => evalMain(['--compare', path.join(dir, 'empty.json'), path.join(dir, 'empty.json')]))).value, 2)
    const okRun = await captureEvalIo(() => evalMain(['--compare', path.join(dir, 'base.json'), path.join(dir, 'base.json')]))
    assert.equal(okRun.value, 0)
    assert.match(okRun.stdout, /compare PASS/)

    const noisyRun = await captureEvalIo(() => evalMain(['--compare', '--json', path.join(dir, 'base.json'), path.join(dir, 'noisy.json')]))
    assert.equal(noisyRun.value, 3)
    const cmpJson = JSON.parse(noisyRun.stdout) as { verdict?: string; inconclusiveFlips?: unknown[] }
    assert.equal(cmpJson.verdict, 'inconclusive')
    assert.equal((cmpJson.inconclusiveFlips ?? []).length, 1)

    assert.equal(compareEvalRuns(sameInput, sameInput).verdict, 'pass')
    for (const patch of [
      { modelSnapshotId: 'other-model-20260501' },
      { provider: 'openrouter' },
      { evalSetSha: 'c'.repeat(64) },
      { cacheEnabled: true },
    ]) {
      const cmp = compareEvalRuns(sameInput, { manifest: { ...baseManifest, ...patch }, cases: [baseCase] })
      assert.equal(cmp.verdict, 'blocked')
      assert.equal(cmp.blockingRegression, true)
    }
    assert.equal(compareEvalRuns(sameInput, { cases: [baseCase] }).verdict, 'blocked')
    const diffCli = await captureEvalIo(() => evalMain(['--compare', path.join(dir, 'base-m.json'), path.join(dir, 'diff-model.json')]))
    assert.equal(diffCli.value, 1)
    assert.match(diffCli.stdout, /compare BLOCKED/)
    assert.equal((await captureEvalIo(() => evalMain(['--compare', path.join(dir, 'base-m.json'), path.join(dir, 'bad-manifest.json')]))).value, 2)

    assert.notEqual(transcriptsDirFor(path.join(dir, 'base.json')), transcriptsDirFor(path.join(dir, 'noisy.json')))
    assert.equal(transcriptsDirFor(path.join(dir, 'base.json')), transcriptsDirFor(path.join(dir, 'base.json')))
    const spaced = writeTrialTranscript(dir, 'a b', 0, [{ which: 'space' }])
    const underscored = writeTrialTranscript(dir, 'a_b', 0, [{ which: 'underscore' }])
    assert.notEqual(spaced, underscored)
    assert.equal(fs.readFileSync(spaced, 'utf8'), '{"which":"space"}\n')
    assert.equal(fs.readFileSync(underscored, 'utf8'), '{"which":"underscore"}\n')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
