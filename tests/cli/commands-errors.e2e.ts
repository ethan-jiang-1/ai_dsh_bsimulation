import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { bsim, CLI, freshRun, initViaCli } from '../helpers/run.ts'

/** One doctor JSON check row this suite reads. */
interface DoctorCheck {
  id: string
  ok: boolean
  level?: string
  detail: string
}

interface DoctorReport {
  checks: DoctorCheck[]
}

function doctorReport(stdout: string): DoctorReport {
  return JSON.parse(stdout) as DoctorReport
}

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-command-e2e-'))
}

test('doctor flags a removed BSIM_CASES and a workspace inside the home', () => {
  const home = tempDir()
  const workspace = path.join(home, 'sessions/cases')
  fs.mkdirSync(workspace, { recursive: true })
  const record = {
    home,
    profile: 'bizsim',
    workspace: { path: workspace },
    workspaceDocuments: path.join(home, 'workspace-documents'),
    binDir: path.join(home, 'profiles/bizsim/node_modules/.bin'),
    installSpec: 'file:/tmp/pack',
    port: 3132,
    pack: { name: 'dsh-bizsim-pack', version: '0.1.6', digest: 'a'.repeat(64) },
  }
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true })
  fs.writeFileSync(path.join(home, 'bizsim/setup.json'), JSON.stringify({ schema: 2, profiles: { bizsim: record } }, null, 2))
  const result = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--no-port', '--json'], {
    BSIM_CASES: path.join(home, 'other-cases'),
    BSIM_WORKSPACE: '',
  })
  const payload = doctorReport(result.stdout)
  const byId = new Map(payload.checks.map(check => [check.id, check]))
  const casesCheck = byId.get('BSIM_CASES')
  assert.ok(casesCheck, 'doctor must report the BSIM_CASES check')
  assert.equal(casesCheck.ok, false)
  assert.match(casesCheck.detail, /BSIM_CASES was removed in 0\.3\.0/)
  const workspaceCheck = byId.get('workspace-in-home')
  assert.ok(workspaceCheck, 'doctor must report the workspace-in-home check')
  assert.equal(workspaceCheck.ok, false)
  assert.equal(workspaceCheck.level, 'warning')
  assert.match(workspaceCheck.detail, /inside the DSH home/)
})

test('a boolean flag does not consume the next positional', () => {
  const source = freshRun()
  const ws = path.join(path.dirname(path.dirname(source)), 'other-workspace')
  fs.mkdirSync(ws, { recursive: true })
  const result = bsim(['adopt', '--move', source, '--workspace', ws], { DSH_HOME: '', BSIM_WORKSPACE: '' })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(fs.existsSync(source), false, '--move applied to the source positional after the flag')
  assert.ok(fs.existsSync(path.join(ws, 'runs', 'case-run', 'state.json')))
})

test('direct entry rejects valueless export --out without creating a true file', () => {
  const runDir = freshRun()
  const scratchCwd = tempDir()
  const exp = spawnSync(process.execPath, [CLI, 'export', runDir, '--out'], {
    cwd: scratchCwd,
    encoding: 'utf8',
    env: { ...process.env, DSH_HOME: '' },
  })
  assert.equal(exp.status, 2)
  assert.match(exp.stderr, /missing --out/)
  assert.equal(fs.existsSync(path.join(scratchCwd, 'true')), false)
})

test('direct entry refuses destructive clean without target and leaves ambient DSH_HOME intact', () => {
  const ambientHome = tempDir()
  fs.mkdirSync(path.join(ambientHome, 'bizsim'), { recursive: true })
  const setupFile = path.join(ambientHome, 'bizsim/setup.json')
  fs.writeFileSync(setupFile, '{"schema":2,"profiles":{"bizsim":{}}}\n')
  const ambientWs = tempDir()
  const env = { DSH_HOME: ambientHome, BSIM_HOME: ambientHome, BSIM_WORKSPACE: ambientWs }

  assert.equal(bsim(['clean', '--yes'], env).status, 2)
  assert.equal(fs.readFileSync(setupFile, 'utf8'), '{"schema":2,"profiles":{"bizsim":{}}}\n')
})

test('status names an unreadable compass artifact instead of throwing EISDIR', () => {
  const runDir = initViaCli('quick_review', { seed: true })
  const ledger = path.join(runDir, 'decisions/DECISIONS.md')
  fs.rmSync(ledger, { force: true })
  fs.mkdirSync(ledger)
  const result = bsim(['status', runDir])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /decisions\/DECISIONS\.md is a directory, not a regular file/)
  assert.doesNotMatch(result.stderr, /EISDIR/)
})
