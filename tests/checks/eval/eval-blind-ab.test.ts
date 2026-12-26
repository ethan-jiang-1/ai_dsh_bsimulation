import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'vitest'
import {
  buildBlindAbArtifacts,
  exportBlindAbBundle,
  recordBlindVerdict,
  scanBlindBundleForLeaks,
  verifyBlindVerdictLock,
} from '../../../probes/eval/blind-ab.ts'
import { main as evalMain } from '../../../probes/eval/run.ts'

const EVAL_SET_SHA = '1'.repeat(64)

function makeReport(overrides: {
  variant: string
  packVersion: string
  packDigest: string
  packDir: string
  gitSha: string
  ablate: string[]
  scores: Array<{ caseId: string; category: string; passedCount: number; n: number; rcMean: number; summary: string }>
}): Record<string, unknown> {
  return {
    schema: 1,
    track: 'organic',
    pilot: false,
    manifest: {
      schema: 1,
      timestamp: '2026-12-27T00:00:00.000Z',
      gitSha: overrides.gitSha,
      packName: 'dsh-bizsim-pack',
      packVersion: overrides.packVersion,
      packDigest: overrides.packDigest,
      packDir: overrides.packDir,
      variant: overrides.variant,
      ablate: overrides.ablate,
      evalSetSha: EVAL_SET_SHA,
      track: 'organic',
      pilot: false,
      modelSnapshotId: 'deepseek-flash',
      provider: 'deepseek-official',
      cacheEnabled: false,
      repeat: 3,
    },
    cases: overrides.scores.map(row => ({
      caseId: row.caseId,
      category: row.category,
      severity: 'core',
      n: row.n,
      passedCount: row.passedCount,
      passedAll: row.passedCount === row.n,
      finalPassRate: Number((row.passedCount / row.n).toFixed(4)),
      firstAttemptRate: Number((row.passedCount / row.n).toFixed(4)),
      rcMean: row.rcMean,
      mbMax: 0,
      minefieldHits: 0,
      spread: { stability: row.passedCount === row.n ? 'stable' : 'volatile', outcomePattern: row.passedCount === row.n ? 'always-pass' : 'flaky' },
      limiter: { primary: row.passedCount === row.n ? null : 'missing-citation', counts: {}, attributionOnly: true },
      trials: [
        {
          trial: 1,
          passed: row.passedCount > 0,
          firstAttemptPass: row.passedCount > 0,
          crashed: false,
          rc: row.rcMean,
          mb: 0,
          failureClass: row.passedCount > 0 ? 'none' : 'missing-citation',
          specErrors: [],
          gateErrors: [],
          unverifiedCitations: [],
          summary: row.summary,
          transcript: `runtime/evals/${overrides.variant}-run/${row.caseId}-trial-1.jsonl`,
        },
      ],
    })),
  }
}

function fixturePair() {
  const reportA = makeReport({
    variant: 'alpha-prompt',
    packVersion: '0.9.1',
    packDigest: 'a'.repeat(64),
    packDir: ['', 'Users', 'alice', 'work', 'packages', 'bizsim-pack-alpha'].join('/'),
    gitSha: 'c'.repeat(40),
    ablate: ['panel-check'],
    scores: [
      { caseId: 'slice-one', category: 'explain_the_number', passedCount: 3, n: 3, rcMean: 1, summary: 'Cites input rows and states runway formula assumptions clearly.' },
      { caseId: 'slice-two', category: 'basis_provenance', passedCount: 1, n: 3, rcMean: 0.5, summary: 'Omits one margin assumption from the note.' },
      { caseId: 'slice-three', category: 'h0_intake', passedCount: 3, n: 3, rcMean: 1, summary: 'Clarifies missing horizon before drafting.' },
      { caseId: 'slice-four', category: 'panel_synthesis', passedCount: 2, n: 3, rcMean: 0.8, summary: 'Summarizes two conflicting expert opinions.' },
    ],
  })
  const reportB = makeReport({
    variant: 'beta-prompt',
    packVersion: '0.9.2',
    packDigest: 'b'.repeat(64),
    packDir: ['', 'Users', 'alice', 'work', 'packages', 'bizsim-pack-beta'].join('/'),
    gitSha: 'd'.repeat(40),
    ablate: ['strict-citations'],
    scores: [
      { caseId: 'slice-one', category: 'explain_the_number', passedCount: 1, n: 3, rcMean: 0.4, summary: 'Reports total runway figure without explicit source references.' },
      { caseId: 'slice-two', category: 'basis_provenance', passedCount: 3, n: 3, rcMean: 1, summary: 'Traces margin claim directly to linked source notes.' },
      { caseId: 'slice-three', category: 'h0_intake', passedCount: 2, n: 3, rcMean: 0.7, summary: 'Proceeds with default horizon assumption.' },
      { caseId: 'slice-four', category: 'panel_synthesis', passedCount: 3, n: 3, rcMean: 1, summary: 'Resolves disagreement with concrete decision condition.' },
    ],
  })
  return { reportA, reportB }
}

test('seeded shuffle is reproducible for same seed and varies across different seeds', () => {
  const { reportA, reportB } = fixturePair()
  const run1 = buildBlindAbArtifacts({ armA: reportA, armB: reportB, seed: 20261227 })
  const run2 = buildBlindAbArtifacts({ armA: reportA, armB: reportB, seed: 20261227 })
  assert.equal(run1.scan.ok, true, JSON.stringify(run1.scan.leaks))
  assert.equal(run1.bundleJson, run2.bundleJson)
  assert.deepEqual(run1.answerKey.pairs, run2.answerKey.pairs)

  const orderSignatures = new Set<string>()
  const slotSignatures = new Set<string>()
  for (let seed = 1; seed <= 12; seed += 1) {
    const built = buildBlindAbArtifacts({ armA: reportA, armB: reportB, seed })
    orderSignatures.add(built.answerKey.pairs.map(p => p.caseId).join(','))
    slotSignatures.add(built.answerKey.pairs.map(p => `${p.caseId}:${p.slot_a}`).sort().join(','))
  }
  assert.ok(orderSignatures.size > 1, 'pair order should vary across seeds')
  assert.ok(slotSignatures.size > 1, 'slot_a/slot_b assignments should vary across seeds')
})

test('blind bundle passes zero-leak scan and scanner fails closed on injected leaks', () => {
  const { reportA, reportB } = fixturePair()
  const built = buildBlindAbArtifacts({
    armA: reportA,
    armB: reportB,
    seed: 42,
    armASourcePath: ['', 'Users', 'alice', 'runtime', 'evals', 'baseline-report.json'].join('/'),
    armBSourcePath: ['', 'Users', 'alice', 'runtime', 'evals', 'candidate-report.json'].join('/'),
  })
  assert.equal(built.scan.ok, true, JSON.stringify(built.scan.leaks))
  assert.equal(built.scan.leaks.length, 0)

  const combined = [built.bundleJson, built.readme, ...Object.values(built.pairDocs)].join('\n')
  for (const forbidden of [
    'alpha-prompt',
    'beta-prompt',
    'dsh-bizsim-pack',
    '0.9.1',
    '0.9.2',
    'a'.repeat(12),
    'b'.repeat(12),
    'c'.repeat(12),
    'd'.repeat(12),
    'panel-check',
    'strict-citations',
    'runtime/evals',
    'packages/bizsim-pack',
    'transcript',
    '2026-12-27T00:00:00.000Z',
  ]) {
    assert.ok(!combined.includes(forbidden), `bundle leaked ${forbidden}`)
  }

  // Fault-injection proofs: every leak class must be caught by scanBlindBundleForLeaks.
  const injectedCases: Array<{ label: string; text: string; tokens?: string[]; expectedKind: string }> = [
    { label: 'arm word baseline', text: 'Compared against baseline output', expectedKind: 'arm-label' },
    { label: 'arm word cand', text: 'Winner is cand', expectedKind: 'arm-label' },
    { label: 'underscore baseline_v2', text: 'Output from baseline_v2 run', expectedKind: 'arm-label' },
    { label: 'underscore candidate_run', text: 'Label candidate_run matched', expectedKind: 'arm-label' },
    { label: 'underscore arm_a_output', text: 'See arm_a_output details', expectedKind: 'arm-label' },
    { label: 'underscore base_run', text: 'Compared with base_run', expectedKind: 'arm-label' },
    { label: 'underscore cand_run', text: 'Compared with cand_run', expectedKind: 'arm-label' },
    { label: 'variant token', text: 'Used alpha-prompt instructions', tokens: ['alpha-prompt'], expectedKind: 'forbidden-token' },
    { label: 'underscore token my_alpha_prompt', text: 'Tag my_alpha_prompt leaked', tokens: ['alpha_prompt'], expectedKind: 'forbidden-token' },
    { label: 'semver version', text: 'Pack release 0.9.1', expectedKind: 'version' },
    { label: 'sha digest', text: `Digest ${'f'.repeat(64)}`, expectedKind: 'digest' },
    { label: 'underscore sha digest', text: `sha_${'e'.repeat(64)}`, expectedKind: 'digest' },
    { label: 'abs path /Users/', text: `Log at ${['', 'Users', 'alice', 'runtime', 'evals', 'x.jsonl'].join('/')}`, expectedKind: 'path' },
    { label: 'path /tmp/', text: 'Temp file /tmp/bsim-run/state.json', expectedKind: 'path' },
    { label: 'path /opt/', text: 'Installed at /opt/bizsim/run', expectedKind: 'path' },
    { label: 'path /var/', text: 'Cache at /var/folders/abc/x', expectedKind: 'path' },
    { label: 'path /private/', text: 'Temp at /private/tmp/x', expectedKind: 'path' },
    { label: 'path vendor/dsh', text: 'Loaded vendor/dsh/packages/core', expectedKind: 'path' },
    { label: 'json-escaped packages\\\\bizsim-pack', text: '{"p":"packages\\\\bizsim-pack\\\\src"}', expectedKind: 'path' },
    { label: 'windows forward-slash path', text: 'Repo at C:/work/bizsim', expectedKind: 'path' },
  ]
  for (const sample of injectedCases) {
    const res = scanBlindBundleForLeaks({ 'blind-bundle.json': sample.text }, sample.tokens)
    assert.equal(res.ok, false, `expected leak scanner to flag ${sample.label}`)
    assert.ok(res.leaks.some(leak => leak.kind === sample.expectedKind), `missing kind ${sample.expectedKind} for ${sample.label}: ${JSON.stringify(res.leaks)}`)
  }

  // Domain financial terms base_case / base_margin and ordinary URLs must not false-positive.
  const cleanDomain = scanBlindBundleForLeaks({
    'blind-bundle.json': 'Evaluates base_case revenue, base_margin sensitivity, https://example.com/report, and http://127.0.0.1:4123 cleanly.',
  })
  assert.equal(cleanDomain.ok, true, JSON.stringify(cleanDomain.leaks))

  // packDir basename alone (without the full path) must be caught when leaked in trial text.
  const packBaseLeaky = structuredClone(reportA)
  const leakyCases = packBaseLeaky.cases as Array<{ trials: Array<{ summary: string }> }>
  leakyCases[0]!.trials[0]!.summary = 'Notes generated from bizsim-pack-alpha outputs.'
  const packBaseBuilt = buildBlindAbArtifacts({ armA: packBaseLeaky, armB: reportB, seed: 42 })
  assert.equal(packBaseBuilt.scan.ok, false)
  assert.ok(
    packBaseBuilt.scan.leaks.some(leak => leak.kind === 'forbidden-token' && leak.match === 'bizsim-pack-alpha'),
    `expected packDir basename leak to be caught: ${JSON.stringify(packBaseBuilt.scan.leaks)}`,
  )
})

test('exportBlindAbBundle enforces parity, external 0600 answer key, and fails closed on leaking trial text', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-blind-ab-'))
  try {
    const { reportA, reportB } = fixturePair()
    const basePath = path.join(tmp, 'first.json')
    const candPath = path.join(tmp, 'second.json')
    const blindOut = path.join(tmp, 'bundle')
    fs.writeFileSync(basePath, JSON.stringify(reportA))
    fs.writeFileSync(candPath, JSON.stringify(reportB))

    // Answer key inside the reviewer bundle directory must be refused.
    assert.throws(
      () => exportBlindAbBundle({ basePath, candPath, blindOut, keyOut: path.join(blindOut, 'answer-key.json'), seed: 7 }),
      /outside the reviewer bundle directory/,
    )

    // Mismatched track/evalSetSha parity must be refused.
    const badTrack = { ...reportB, manifest: { ...(reportB.manifest as Record<string, unknown>), track: 'legacy' } }
    const badPath = path.join(tmp, 'bad-track.json')
    fs.writeFileSync(badPath, JSON.stringify(badTrack))
    assert.throws(
      () => exportBlindAbBundle({ basePath, candPath: badPath, blindOut, seed: 7 }),
      /parity check failed.*track/,
    )

    // Leaking trial summary must fail closed without creating bundle or key.
    const leakyReport = structuredClone(reportB)
    const leakyCases = leakyReport.cases as Array<{ trials: Array<{ summary: string }> }>
    leakyCases[0]!.trials[0]!.summary = `Generated by beta-prompt pack 0.9.2 at ${['', 'Users', 'alice', 'packages', 'bizsim-pack'].join('/')}`
    const leakyPath = path.join(tmp, 'leaky.json')
    const leakyOut = path.join(tmp, 'leaky-bundle')
    fs.writeFileSync(leakyPath, JSON.stringify(leakyReport))
    assert.throws(
      () => exportBlindAbBundle({ basePath, candPath: leakyPath, blindOut: leakyOut, seed: 7 }),
      /leak scan failed/,
    )
    assert.equal(fs.existsSync(leakyOut), false)
    assert.equal(fs.existsSync(`${leakyOut}.key.json`), false)

    // Clean CLI export writes bundle without key inside and writes mode-0600 sibling key.
    const prevOut = process.stdout.write.bind(process.stdout)
    const prevErr = process.stderr.write.bind(process.stderr)
    let stdout = ''
    process.stdout.write = (chunk: string | Uint8Array): boolean => {
      stdout += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8')
      return true
    }
    process.stderr.write = () => true
    try {
      const missingOut = await evalMain(['--export-blind-ab', basePath, candPath])
      assert.equal(missingOut, 2)
      const badSeed = await evalMain(['--export-blind-ab', basePath, candPath, '--blind-out', blindOut, '--seed', 'not-a-number'])
      assert.equal(badSeed, 2)

      const code = await evalMain(['--export-blind-ab', basePath, candPath, '--blind-out', blindOut, '--seed', '99', '--json'])
      assert.equal(code, 0)
    } finally {
      process.stdout.write = prevOut
      process.stderr.write = prevErr
    }

    const exported = JSON.parse(stdout) as { keyOut: string; bundlePath: string; pairCount: number }
    assert.equal(exported.pairCount, 4)
    assert.equal(exported.keyOut, `${blindOut}.key.json`)
    assert.equal(fs.existsSync(path.join(blindOut, 'answer-key.json')), false)
    assert.equal(fs.existsSync(exported.keyOut), true)
    if (process.platform !== 'win32') {
      assert.equal(fs.statSync(exported.keyOut).mode & 0o777, 0o600)
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('recordBlindVerdict writes a lock file outside the bundle and refuses overwrite or tampering', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-blind-lock-'))
  try {
    const { reportA, reportB } = fixturePair()
    const basePath = path.join(tmp, 'first.json')
    const candPath = path.join(tmp, 'second.json')
    const blindOut = path.join(tmp, 'blind')
    const lockPath = path.join(tmp, 'blind-verdicts.lock.json')
    fs.writeFileSync(basePath, JSON.stringify(reportA))
    fs.writeFileSync(candPath, JSON.stringify(reportB))

    const exported = exportBlindAbBundle({ basePath, candPath, blindOut, seed: 314 })
    const bundle = JSON.parse(fs.readFileSync(exported.bundlePath, 'utf8')) as {
      pairs: Array<{ pairId: string; slot_a: { passedCount: number }; slot_b: { passedCount: number } }>
    }

    // Human reviewer picks whichever anonymized slot has higher passCount.
    const verdicts = bundle.pairs.map(pair => ({
      pairId: pair.pairId,
      winner: pair.slot_a.passedCount > pair.slot_b.passedCount
        ? 'slot_a' as const
        : pair.slot_b.passedCount > pair.slot_a.passedCount ? 'slot_b' as const : 'tie' as const,
      rationale: 'higher verified completion rate',
    }))

    assert.throws(
      () => recordBlindVerdict({ bundlePath: exported.bundlePath, keyPath: exported.keyOut, lockPath: path.join(blindOut, 'lock.json'), reviewer: 'alice', verdicts }),
      /outside the reviewer bundle directory/,
    )
    assert.throws(
      () => recordBlindVerdict({ bundlePath: exported.bundlePath, keyPath: exported.keyOut, lockPath, reviewer: 'alice', verdicts: verdicts.slice(1) }),
      /missing pair/,
    )

    const lock = recordBlindVerdict({
      bundlePath: exported.bundlePath,
      keyPath: exported.keyOut,
      lockPath,
      reviewer: 'alice',
      verdicts,
    })
    // Expected truth across fixturePair: reportA wins slice-one & slice-three (2); reportB wins slice-two & slice-four (2).
    assert.equal(lock.tally.armA, 2)
    assert.equal(lock.tally.armB, 2)
    assert.equal(lock.tally.tie, 0)
    if (process.platform !== 'win32') {
      assert.equal(fs.statSync(lockPath).mode & 0o777, 0o600)
    }

    // Verify clean round-trip read.
    const verified = verifyBlindVerdictLock({ lockPath, bundlePath: exported.bundlePath, keyPath: exported.keyOut })
    assert.equal(verified.lockDigest, lock.lockDigest)

    // Refuse overwrite of an existing lock file.
    assert.throws(
      () => recordBlindVerdict({ bundlePath: exported.bundlePath, keyPath: exported.keyOut, lockPath, reviewer: 'bob', verdicts }),
      /refusing to overwrite/,
    )

    // Tamper 1: mutate lock tally directly.
    const tamperedLockPath = path.join(tmp, 'tampered.lock.json')
    const tamperedLock = { ...lock, tally: { ...lock.tally, armA: 4 } }
    fs.writeFileSync(tamperedLockPath, JSON.stringify(tamperedLock))
    assert.throws(
      () => verifyBlindVerdictLock({ lockPath: tamperedLockPath, bundlePath: exported.bundlePath, keyPath: exported.keyOut }),
      /lockDigest mismatch/,
    )

    // Tamper 2: mutate bundle bytes after lock creation.
    const tamperedBundlePath = path.join(tmp, 'tampered-bundle.json')
    fs.writeFileSync(tamperedBundlePath, `${fs.readFileSync(exported.bundlePath, 'utf8')} `)
    assert.throws(
      () => verifyBlindVerdictLock({ lockPath, bundlePath: tamperedBundlePath, keyPath: exported.keyOut }),
      /bundle content changed/,
    )
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
