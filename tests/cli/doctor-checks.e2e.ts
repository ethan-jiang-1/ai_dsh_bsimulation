import { test } from 'vitest'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { tempDir } from '../helpers/paths.ts'
import { CLI, BP, bsim } from '../helpers/run.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'

/** One doctor JSON check row this suite reads. */
interface DoctorCheck {
  id: string
  ok: boolean
  level?: string
  detail: string
}

interface DoctorReport {
  ok?: boolean
  checks: DoctorCheck[]
}

function doctorReport(stdout: string): DoctorReport {
  return JSON.parse(stdout) as DoctorReport
}

function tmp() {
  return tempDir('bsim-doctor-')
}

function homeWithRecord() {
  const root = tmp()
  const home = path.join(root, 'home')
  const workspace = path.join(root, 'project')
  fs.mkdirSync(workspace, { recursive: true })
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true })
  const digest = crypto.createHash('sha256').update(home).digest('hex')
  const record = {
    schema: 2,
    profiles: {
      bizsim: {
        home,
        profile: 'bizsim',
        installSpec: 'dsh-bizsim-pack@0.5.6',
        port: 3132,
        workspace: { path: workspace },
        profileMode: 'shared',
        workspaceConfined: false,
        pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest },
      },
    },
  }
  fs.writeFileSync(path.join(home, 'bizsim', 'setup.json'), `${JSON.stringify(record)}\n`)
  return { root, home, workspace }
}

test('doctor checks .credentials.yaml owner-only permissions and no longer claims mode or confinement', () => {
  const { root, home, workspace } = homeWithRecord()
  const credFile = path.join(home, '.credentials.yaml')
  const secret = 'sk-secret-must-never-appear-in-doctor'

  // 1. Absent .credentials.yaml -> PASS credentials, and neither mode nor confinement is claimed
  const absentRes = bsim(['doctor', '--workspace', workspace, '--no-port', '--json'], { DSH_HOME: home })
  const absentPayload = doctorReport(absentRes.stdout)
  const absentById = new Map(absentPayload.checks.map(check => [check.id, check]))
  assert.equal(absentById.has('mode'), false, 'doctor must no longer emit retired mode check')
  assert.equal(absentById.has('confinement'), false, 'doctor must no longer claim workspace confinement')
  assert.equal(absentById.get('credentials')?.ok, true, 'absent .credentials.yaml must pass')

  // 2. Symlinked .credentials.yaml -> FAIL credentials without reading or leaking target
  const outsideSecret = path.join(root, 'outside-secret.yaml')
  fs.writeFileSync(outsideSecret, `version: 1\nrefs:\n  DEEPSEEK_API_KEY: ${secret}\n`, { mode: 0o600 })
  fs.symlinkSync(outsideSecret, credFile)
  const symlinkRes = bsim(['doctor', '--workspace', workspace, '--no-port', '--json'], { DSH_HOME: home })
  const symlinkById = new Map(doctorReport(symlinkRes.stdout).checks.map(check => [check.id, check]))
  assert.equal(symlinkById.get('credentials')?.ok, false, 'symlinked .credentials.yaml must fail')
  assert.match(symlinkById.get('credentials')?.detail ?? '', /symlink|regular file/i)
  assert.equal(symlinkRes.stdout.includes(secret), false)
  fs.unlinkSync(credFile)

  // 3. Over-permissive 0644 .credentials.yaml on POSIX -> FAIL credentials naming chmod 600
  fs.writeFileSync(credFile, `version: 1\nrefs:\n  DEEPSEEK_API_KEY: ${secret}\n`, { mode: 0o644 })
  fs.chmodSync(credFile, 0o644)
  if (process.platform !== 'win32') {
    const worldRes = bsim(['doctor', '--workspace', workspace, '--no-port', '--json'], { DSH_HOME: home })
    const worldById = new Map(doctorReport(worldRes.stdout).checks.map(check => [check.id, check]))
    assert.equal(worldById.get('credentials')?.ok, false, '0644 .credentials.yaml must fail on POSIX')
    assert.match(worldById.get('credentials')?.detail ?? '', /chmod 600/)
    assert.equal(worldRes.stdout.includes(secret), false)
  }

  // 4. Owner-only 0600 .credentials.yaml -> PASS credentials without reading secret contents
  fs.chmodSync(credFile, 0o600)
  const ownerRes = bsim(['doctor', '--workspace', workspace, '--no-port', '--json'], { DSH_HOME: home })
  const ownerById = new Map(doctorReport(ownerRes.stdout).checks.map(check => [check.id, check]))
  assert.equal(ownerById.get('credentials')?.ok, true, '0600 .credentials.yaml must pass')
  if (process.platform !== 'win32') {
    assert.match(ownerById.get('credentials')?.detail ?? '', /0o600/)
  }
  assert.equal(ownerRes.stdout.includes(secret), false)
})

test('corrupt unreadable or directory setup.json reports structured doctor JSON FAIL and allows list ancestor fallback', () => {
  const { home, workspace } = homeWithRecord()
  const runDir = path.join(workspace, 'runs', 'case-alpha')
  initRun({ runDir, bpPath: BP, runType: 'quick_review' })
  const setupFile = path.join(home, 'bizsim', 'setup.json')
  const modes = [
    {
      label: 'truncated',
      apply: () =>{  fs.writeFileSync(setupFile, '{broken', 'utf8') },
      cleanup: () =>{  fs.rmSync(setupFile, { force: true }) },
    },
    ...(process.platform !== 'win32' && (typeof process.getuid !== 'function' || process.getuid() !== 0) ? [{
      label: 'chmod000',
      apply: () => { fs.writeFileSync(setupFile, '{}', 'utf8'); fs.chmodSync(setupFile, 0o000) },
      cleanup: () => { fs.chmodSync(setupFile, 0o600); fs.rmSync(setupFile, { force: true }) },
    }] : []),
    {
      label: 'directory',
      apply: () => { fs.rmSync(setupFile, { recursive: true, force: true }); fs.mkdirSync(setupFile) },
      cleanup: () =>{  fs.rmSync(setupFile, { recursive: true, force: true }) },
    },
  ]
  for (const variant of modes) {
    variant.apply()
    try {
      const doc = bsim(['doctor', '--no-port', '--json', '--home', home, '--workspace', workspace], { DSH_HOME: home })
      assert.equal(doc.status, 1, `doctor ${variant.label} must exit 1 with structured JSON, got ${doc.status}: ${doc.stderr}`)
      const payload = doctorReport(doc.stdout)
      assert.equal(payload.ok, false)
      const row = payload.checks.find(check => check.id === 'setup-record')
      assert.ok(row && ! row.ok && row.level === 'error', `doctor ${variant.label} must report setup-record error`)
      assert.match(row.detail, /invalid setup\.json/)

      const listed = spawnSync(process.execPath, [CLI, 'list', '--json'], {
        cwd: workspace,
        encoding: 'utf8',
        env: { ...process.env, DSH_HOME: home, BSIM_WORKSPACE: '', BSIM_HOME: '' },
      })
      assert.equal(listed.status, 0, `list from valid workspace under ${variant.label} setup.json must fall back to ancestor: ${listed.stderr}`)
      const rows = JSON.parse(listed.stdout) as { run_id: string }[]
      assert.equal(rows.length, 1)
      assert.equal(rows[0]?.run_id, 'case-alpha')
    } finally {
      variant.cleanup()
    }
  }
})

test('doctor fails run-set writability on read-only workspace and read-only runs directory', {
  skip: process.platform === 'win32' || (typeof process.getuid === 'function' && process.getuid() === 0),
}, () => {
  const { root, home } = homeWithRecord()
  const roWs = path.join(root, 'ro-workspace')
  fs.mkdirSync(roWs, { recursive: true })
  fs.chmodSync(roWs, 0o555)
  try {
    const res1 = bsim(['doctor', '--no-port', '--json', '--home', home, '--workspace', roWs], { DSH_HOME: home })
    const checks1 = new Map(doctorReport(res1.stdout).checks.map(c => [c.id, c]))
    assert.equal(checks1.get('run-set')?.ok, false, 'read-only workspace without runs/ must fail run-set writability')
    assert.match(checks1.get('run-set')?.detail ?? '', /not writable/i)
  } finally {
    fs.chmodSync(roWs, 0o755)
  }

  const rwWs = path.join(root, 'rw-workspace')
  const roRuns = path.join(rwWs, 'runs')
  fs.mkdirSync(roRuns, { recursive: true })
  fs.chmodSync(roRuns, 0o555)
  try {
    const res2 = bsim(['doctor', '--no-port', '--json', '--home', home, '--workspace', rwWs], { DSH_HOME: home })
    const checks2 = new Map(doctorReport(res2.stdout).checks.map(c => [c.id, c]))
    assert.equal(checks2.get('run-set')?.ok, false, 'read-only runs/ directory must fail run-set writability')
    assert.match(checks2.get('run-set')?.detail ?? '', /not writable/i)
  } finally {
    fs.chmodSync(roRuns, 0o755)
  }
})

test('doctor warns with remove-before-add guidance when file: tarball dependency is missing on disk', () => {
  const { root, home, workspace } = homeWithRecord()
  const profileDir = path.join(home, 'profiles', 'bizsim')
  fs.mkdirSync(profileDir, { recursive: true })
  const tgzPath = path.join(root, 'dsh-bizsim-pack-0.5.5.tgz')
  fs.writeFileSync(tgzPath, 'placeholder', 'utf8')
  fs.writeFileSync(path.join(profileDir, 'package.json'), JSON.stringify({
    name: 'bizsim-profile',
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-web-app', 'dsh-bizsim-pack'] } },
    dependencies: { 'dsh-bizsim-pack': `file:${tgzPath}` },
  }), 'utf8')

  const present = bsim(['doctor', '--no-port', '--json', '--home', home, '--workspace', workspace], { DSH_HOME: home })
  const presentMap = new Map(doctorReport(present.stdout).checks.map(c => [c.id, c]))
  assert.equal(presentMap.get('pack-source')?.ok, true, 'existing file: tarball must pass pack-source')

  fs.unlinkSync(tgzPath)
  const missing = bsim(['doctor', '--no-port', '--json', '--home', home, '--workspace', workspace], { DSH_HOME: home })
  const missingMap = new Map(doctorReport(missing.stdout).checks.map(c => [c.id, c]))
  const warn = missingMap.get('pack-source')
  assert.ok(warn && ! warn.ok && warn.level === 'warning', `expected warning pack-source, got ${JSON.stringify(warn)}`)
  assert.match(warn.detail ?? '', /dsh plugin --profile bizsim remove dsh-bizsim-pack/)

  fs.writeFileSync(path.join(profileDir, 'package.json'), JSON.stringify({
    name: 'bizsim-profile',
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-web-app', 'dsh-bizsim-pack'] } },
    dependencies: { 'dsh-bizsim-pack': 'file://[invalid' },
  }), 'utf8')
  const invalidUrl = bsim(['doctor', '--no-port', '--json', '--home', home, '--workspace', workspace], { DSH_HOME: home })
  const invalidPayload = doctorReport(invalidUrl.stdout)
  assert.ok(Array.isArray(invalidPayload.checks))
})
