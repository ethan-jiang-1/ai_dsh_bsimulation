import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { main as evalMain, transcriptsDirFor, writeTrialTranscript } from '../../../probes/eval/run.ts'
import {
  compareEvalRuns,
  normalizeModelFamily,
  summarizeTrialUsage,
  validateEvalManifest,
} from '../../../probes/eval/stats.ts'

const VALID_MANIFEST = {
  modelSnapshotId: 'deepseek-v4-flash-20260401',
  packDigest: 'a'.repeat(64),
  evalSetSha: 'b'.repeat(64),
  cacheEnabled: false,
  repeat: 3,
}

const BASE_CASE = {
  caseId: 'c1',
  severity: 'core',
  passedAll: true,
  finalPassRate: 1,
  firstAttemptRate: 1,
  minefieldHits: 0,
  n: 5,
  passedCount: 5,
}

async function captureIo<T>(run: () => Promise<T>): Promise<{ value: T; stdout: string; stderr: string }> {
  const prevOut = process.stdout.write.bind(process.stdout)
  const prevErr = process.stderr.write.bind(process.stderr)
  let stdout = ''
  let stderr = ''
  process.stdout.write = (s: string | Uint8Array): boolean => {
    stdout += typeof s === 'string' ? s : Buffer.from(s).toString('utf8')
    return true
  }
  process.stderr.write = (s: string | Uint8Array): boolean => {
    stderr += typeof s === 'string' ? s : Buffer.from(s).toString('utf8')
    return true
  }
  try {
    return { value: await run(), stdout, stderr }
  } finally {
    process.stdout.write = prevOut
    process.stderr.write = prevErr
  }
}

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'eval-r8-'))
}

test('rejects unreadable eval report shapes instead of comparing them as an empty PASS', async () => {
  const dir = tempDir()
  try {
    fs.writeFileSync(path.join(dir, 'nocases.json'), '{"schema":1}')
    fs.writeFileSync(path.join(dir, 'cases-string.json'), '{"cases":"not-an-array"}')
    fs.writeFileSync(path.join(dir, 'empty.json'), '{"cases":[]}')
    fs.writeFileSync(path.join(dir, 'base.json'), JSON.stringify({ cases: [BASE_CASE] }))

    const cases = await captureIo(() => evalMain(['--compare', path.join(dir, 'nocases.json'), path.join(dir, 'cases-string.json')]))
    assert.equal(cases.value, 2, `malformed reports must not PASS (stdout: ${cases.stdout})`)
    assert.doesNotMatch(cases.stdout, /compare PASS/)

    const empty = await captureIo(() => evalMain(['--compare', path.join(dir, 'empty.json'), path.join(dir, 'empty.json')]))
    assert.equal(empty.value, 2, 'an empty report cannot certify a pass')

    const control = await captureIo(() => evalMain(['--compare', path.join(dir, 'base.json'), path.join(dir, 'base.json')]))
    assert.equal(control.value, 0)
    assert.match(control.stdout, /compare PASS/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('rejects duplicate caseId rows before a last-row-wins compare can mask a regression', () => {
  const base = { cases: [BASE_CASE] }
  const dup = {
    cases: [
      { ...BASE_CASE, passedAll: false, finalPassRate: 0, firstAttemptRate: 0, passedCount: 0 },
      { ...BASE_CASE },
    ],
  }
  const cmp = compareEvalRuns(base, dup)
  assert.equal(cmp.ok, false)
  assert.equal(cmp.blockingRegression, true)
  assert.match(cmp.errors.join('; '), /duplicate caseId/i)
  assert.equal(cmp.verdict, 'blocked')

  const sameTwice = compareEvalRuns({ cases: [BASE_CASE] }, { cases: [BASE_CASE] })
  assert.equal(sameTwice.verdict, 'pass')
})

test('counts v4 error and aborted turn/end as aborted and not completed', () => {
  const usage = summarizeTrialUsage([
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'step/start', data: { turn: 1, step: 1 } },
    { type: 'step/end', data: { turn: 1, step: 1 } },
    { type: 'turn/end', data: { turn: 1, reason: { kind: 'error', error: { code: 'E', message: 'boom' } } } },
    { type: 'turn/start', data: { turn: 2 } },
    { type: 'turn/end', data: { turn: 2, reason: { kind: 'aborted' } } },
  ])
  assert.equal(usage.turns, 0)
  assert.equal(usage.aborted, 2)

  // a normal completed turn still counts through the same classifier
  const ok = summarizeTrialUsage([{ type: 'turn/end', data: { turn: 1 } }])
  assert.equal(ok.turns, 1)
  assert.equal(ok.aborted, 0)
})

test('scopes eval transcripts by report so same-directory reports cannot overwrite each other', () => {
  const dir = tempDir()
  try {
    const base = path.join(dir, 'base.json')
    const cand = path.join(dir, 'cand.json')
    assert.notEqual(transcriptsDirFor(base), transcriptsDirFor(cand))
    assert.ok(transcriptsDirFor(base).startsWith(dir))
    // the same report path still maps deterministically
    assert.equal(transcriptsDirFor(base), transcriptsDirFor(base))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('names transcript files injectively so distinct case ids never collide', () => {
  const dir = tempDir()
  try {
    const spaced = writeTrialTranscript(dir, 'a b', 0, [{ which: 'space' }])
    const underscored = writeTrialTranscript(dir, 'a_b', 0, [{ which: 'underscore' }])
    assert.notEqual(spaced, underscored)
    assert.equal(fs.readFileSync(spaced, 'utf8'), '{"which":"space"}\n')
    assert.equal(fs.readFileSync(underscored, 'utf8'), '{"which":"underscore"}\n')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('rejects a Bedrock-style same-family judge id as same-family self-grading', () => {
  assert.equal(normalizeModelFamily('bedrock/anthropic.claude-3-5-sonnet-20240620-v1:0'), 'anthropic')
  assert.equal(normalizeModelFamily('us.anthropic.claude-sonnet-4-20250514-v1:0'), 'anthropic')
  assert.equal(normalizeModelFamily('bedrock/meta.llama3-70b-instruct-v1:0'), 'meta')

  const checked = validateEvalManifest({
    ...VALID_MANIFEST,
    modelSnapshotId: 'anthropic/claude-sonnet-4-2026',
    judge: {
      enabled: true,
      modelSnapshotId: 'bedrock/anthropic.claude-3-5-sonnet-20240620-v1:0',
      vendor: 'anthropic',
      blind: true,
      orderSwap: true,
      calibrated: true,
    },
  })
  assert.equal(checked.ok, false)
  assert.match(checked.errors.join('; '), /same-family self-grading forbidden/)

  const crossFamily = validateEvalManifest({
    ...VALID_MANIFEST,
    modelSnapshotId: 'anthropic/claude-sonnet-4-2026',
    judge: {
      enabled: true,
      modelSnapshotId: 'openai/gpt-5-2026',
      vendor: 'openai',
      blind: true,
      orderSwap: true,
      calibrated: true,
    },
  })
  assert.equal(crossFamily.ok, true, crossFamily.errors.join('; '))
})

test('reports an inconclusive eval compare verdict in JSON', async () => {
  const dir = tempDir()
  try {
    fs.writeFileSync(path.join(dir, 'base.json'), JSON.stringify({ cases: [{ ...BASE_CASE, n: 3, passedCount: 3 }] }))
    fs.writeFileSync(path.join(dir, 'noisy.json'), JSON.stringify({
      cases: [{ ...BASE_CASE, passedAll: false, finalPassRate: 0.6667, firstAttemptRate: 0.6667, n: 3, passedCount: 2 }],
    }))
    const run = await captureIo(() => evalMain(['--compare', '--json', path.join(dir, 'base.json'), path.join(dir, 'noisy.json')]))
    assert.equal(run.value, 3)
    const cmp = JSON.parse(run.stdout) as { verdict?: string; ok?: boolean; inconclusiveFlips?: unknown[] }
    assert.equal(cmp.verdict, 'inconclusive')
    assert.equal((cmp.inconclusiveFlips ?? []).length, 1)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('accepts a judge block that is explicitly disabled without demanding a model', () => {
  const disabled = validateEvalManifest({ ...VALID_MANIFEST, judge: { enabled: false } })
  assert.equal(disabled.ok, true, disabled.errors.join('; '))
  assert.equal(validateEvalManifest(VALID_MANIFEST).ok, true)
  const enabled = validateEvalManifest({ ...VALID_MANIFEST, judge: { enabled: true } })
  assert.equal(enabled.ok, false)
  assert.match(enabled.errors.join('; '), /judge\.modelSnapshotId is required/)
})

test('compareEvalRuns and CLI --compare block reports with mismatched manifest model, evalSetSha, provider, or cacheEnabled', async () => {
  const dir = tempDir()
  const baseManifest = { ...VALID_MANIFEST, provider: 'deepseek-official' }
  const sameInput = { manifest: baseManifest, cases: [BASE_CASE] }
  try {
    const ok = compareEvalRuns(sameInput, sameInput)
    assert.equal(ok.verdict, 'pass')

    for (const [label, patch] of [
      ['modelSnapshotId', { modelSnapshotId: 'other-model-20260501' }],
      ['provider', { provider: 'openrouter' }],
      ['evalSetSha', { evalSetSha: 'c'.repeat(64) }],
      ['cacheEnabled', { cacheEnabled: true }],
    ] as const) {
      const cand = { manifest: { ...baseManifest, ...patch }, cases: [BASE_CASE] }
      const cmp = compareEvalRuns(sameInput, cand)
      assert.equal(cmp.verdict, 'blocked', `${label} mismatch must block`)
      assert.equal(cmp.blockingRegression, true, `${label} mismatch must block`)
    }

    const oneSided = compareEvalRuns(sameInput, { cases: [BASE_CASE] })
    assert.equal(oneSided.verdict, 'blocked')

    fs.writeFileSync(path.join(dir, 'base.json'), JSON.stringify(sameInput))
    fs.writeFileSync(path.join(dir, 'diff-model.json'), JSON.stringify({
      manifest: { ...baseManifest, modelSnapshotId: 'other-model-20260501' },
      cases: [BASE_CASE],
    }))
    fs.writeFileSync(path.join(dir, 'bad-manifest.json'), JSON.stringify({
      manifest: 'not-an-object',
      cases: [BASE_CASE],
    }))

    const diffCli = await captureIo(() => evalMain(['--compare', path.join(dir, 'base.json'), path.join(dir, 'diff-model.json')]))
    assert.equal(diffCli.value, 1)
    assert.match(diffCli.stdout, /compare BLOCKED/)

    const badCli = await captureIo(() => evalMain(['--compare', path.join(dir, 'base.json'), path.join(dir, 'bad-manifest.json')]))
    assert.equal(badCli.value, 2)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
