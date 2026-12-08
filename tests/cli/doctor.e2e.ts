import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { bsim } from '../helpers/run.ts'

/** One doctor JSON check row this suite reads. */
interface DoctorCheck {
  id: string
  ok: boolean
  level?: string
  detail: string
}

interface DoctorReport {
  port?: number | null
  checks: DoctorCheck[]
}

function doctorReport(stdout: string): DoctorReport {
  return JSON.parse(stdout) as DoctorReport
}

function brokenRunSet() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-doctor-'))
  const home = path.join(base, 'home')
  const workspace = path.join(base, 'project')
  fs.mkdirSync(home)
  fs.mkdirSync(workspace)
  fs.writeFileSync(path.join(workspace, 'runs'), 'not a directory\n', 'utf8')
  return { home, workspace }
}

test('doctor --json reports the port it checked', () => {
  const { home, workspace } = brokenRunSet()
  const checked = doctorReport(bsim([
    'doctor', '--home', home, '--profile', 'bizsim', '--workspace', workspace,
    '--port', '59999', '--json',
  ], { DSH_HOME: '' }).stdout)
  assert.equal(checked.port, 59999)
  const port = checked.checks.find(check => check.id === 'port')
  assert.ok(port, 'doctor must report the port check')
  assert.match(port.detail, /59999/)

  const skipped = doctorReport(bsim([
    'doctor', '--home', home, '--profile', 'bizsim', '--workspace', workspace,
    '--no-port', '--json',
  ], { DSH_HOME: '' }).stdout)
  assert.equal(skipped.port, null, '--no-port must report no checked port, not the setup default')
  assert.equal(skipped.checks.find(check => check.id === 'port')?.detail, 'skipped by --no-port')
})

test('a runs file is FAIL run-set, not PASS', () => {
  const { home, workspace } = brokenRunSet()
  const payload = doctorReport(bsim([
    'doctor', '--home', home, '--profile', 'bizsim', '--workspace', workspace,
    '--no-port', '--json',
  ], { DSH_HOME: '' }).stdout)
  const runSet = payload.checks.find(check => check.id === 'run-set')
  assert.ok(runSet, 'doctor must report the run-set check')
  assert.equal(runSet.ok, false, 'a runs file was reported as a usable run set')
  assert.match(runSet.detail, /file|runs/)
})
