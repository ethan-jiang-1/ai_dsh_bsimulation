import { describe, test } from 'vitest'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { ROOT } from '../../helpers/paths.ts'
import type { EvalSelfCheckReport } from '../../../probes/eval/run.ts'

const RUNNER = path.join(ROOT, 'probes/eval/run.ts')

function runEvalAsync(
  args: readonly string[],
  options: { timeoutMs: number; env?: NodeJS.ProcessEnv },
): Promise<{ status: number | null; stdout: string; stderr: string; error?: Error }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [RUNNER, ...args], {
      cwd: ROOT,
      env: options.env ?? process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill('SIGTERM')
      resolve({ status: null, stdout, stderr, error: new Error(`eval timed out after ${options.timeoutMs}ms`) })
    }, options.timeoutMs)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => { stdout += chunk })
    child.stderr.on('data', (chunk: string) => { stderr += chunk })
    child.on('error', (error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ status: null, stdout, stderr, error })
    })
    child.on('close', (status) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ status, stdout, stderr })
    })
  })
}

// The keyless self-check is the only eval entry that needs no credentials, so a
// silent hang there costs an explorer a whole session with no verdict. Two runs
// on 2026-12-01 produced no output at all; the budget flag turns that into a
// loud failure. This test judges the two properties a caller depends on: the
// process always terminates inside its budget, and it always says which of the
// two outcomes happened.
describe.concurrent('eval self-check', () => {
  test('self-check reaches a verdict inside its budget', { timeout: 120_000 }, async () => {
    const budgetMs = 8000
    const started = Date.now()
    const res = await runEvalAsync(['--self-check', '--self-check-timeout', String(budgetMs)], {
      timeoutMs: budgetMs + 60000,
    })
    const elapsed = Date.now() - started
    const output = `${res.stdout}${res.stderr}`

    assert.equal(res.error, undefined, `the run must terminate on its own: ${res.error?.message ?? ''}`)
    assert.ok(elapsed < budgetMs + 60000, `the run must not outlive its budget (elapsed ${elapsed}ms)`)
    const passed = /self-check PASS: \d+ slices/.test(output)
    const timedOut = /self-check exceeded \d+ms; the run is stuck \(no verdict\)/.test(output)
    assert.ok(
      passed || timedOut,
      `the run must report PASS or a stuck verdict, got: ${output.slice(0, 400) || '(no output)'}`,
    )
    // A stuck run is a failure even though it is now visible; only PASS exits 0.
    assert.equal(res.status === 0, passed, `exit code must track the verdict (status ${res.status}, passed ${passed})`)
  })

  test('self-check still lists cases without a model or credentials', { timeout: 150_000 }, async () => {
    const res = await runEvalAsync(['--list'], { timeoutMs: 120000 })
    assert.equal(res.status, 0, res.stderr)
    assert.match(res.stdout, /^evalSetSha: [0-9a-f]{12}/m)
    assert.match(res.stdout, /^slices: \d+$/m)
  })

  // The contract is isolation, not the watchdog: the keyless self-check must not read
  // the caller's session store. A sealed store proves that behaviourally — every read
  // of it throws EACCES — so an unisolated run cannot reach a verdict at all, while the
  // isolated run never opens it. Cost alone cannot tell the two apart: after the
  // head-read in `readSubagentMeta`, one lookup over 300 x 1 MB valid logs costs ~163 ms
  // (measured 2026-12-01), which no practical time bound separates.
  test('an unreadable ambient DSH_HOME does not change the verdict', { timeout: 180_000 }, async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-poison-home-'))
    const store = path.join(home, 'sessions')
    const sessionId = ['session', '00000000', '0000', '4000', '8000', '000000000000'].join('-')
    const group = path.join(store, '--poison--', sessionId)
    try {
      fs.mkdirSync(group, { recursive: true })
      const header = { type: 'session', version: 4, id: sessionId, cwd: '/tmp/poison' }
      fs.writeFileSync(path.join(group, 'session.v4.jsonl.zstd'), zlib.zstdCompressSync(Buffer.from(`${JSON.stringify(header)}\n`)))
      fs.chmodSync(store, 0o000)
      const started = Date.now()
      const res = await runEvalAsync(['--self-check', '--self-check-timeout', '120000', '--json'], {
        timeoutMs: 160000,
        env: { ...process.env, DSH_HOME: home },
      })
      const elapsed = Date.now() - started
      const output = `${res.stdout}${res.stderr}`
      assert.equal(res.status, 0, `the ambient store must be invisible to the run: ${output.slice(-400)}`)
      assert.ok(elapsed < 150000, `the self-check must stay inside its budget (elapsed ${elapsed}ms)`)

      const report = JSON.parse(res.stdout) as EvalSelfCheckReport
      assert.equal(report.ok, true)
      assert.equal(report.sliceCount, 26)
      assert.equal(report.hygieneCheck.ok, true)
      assert.equal(report.oracleCheck.ok, true)
      assert.equal(report.selfCompare.ok, true)
      assert.equal(report.replay.mode, 'dsh-web-replay')
      assert.equal(report.replay.persistedVersion, 4)
      assert.match(report.replay.finalResponse, /BIZSIM-LEAD-RECORD-OK/)
      assert.ok(report.replay.leadToolsCount > report.replay.validatorToolsCount, 'validator must expose strictly fewer tools than lead')
      for (const row of report.sliceChecks) {
        assert.equal(row.noopScore, 0, `${row.caseId} noop should fail`)
        assert.equal(row.goldScore, 1, `${row.caseId} gold should pass`)
        assert.equal(row.mb, 0, `${row.caseId} gold should have zero collateral`)
      }
    } finally {
      try {
        fs.chmodSync(store, 0o700)
      } catch {
        // the tree may already be gone on a failed run
      }
      fs.rmSync(home, { recursive: true, force: true })
    }
  })
})
