import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { makeFakeDsh } from '../helpers/fake-dsh.ts'
import { bsim, ROOT, BP } from '../helpers/run.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'

/** One `doctor --data` inventory row this suite reads. */
interface DoctorDataRow {
  id: string
  path: string
  owner: string
  delete: string
}

interface DoctorDataReport {
  data: DoctorDataRow[]
}

/** One stored profile record; the setup writer owns the real shape. */
interface StoredProfile {
  workspace: { path: string }
  casesRoot?: unknown
}

interface SetupRegistryView {
  schema?: number
  profiles: Record<string, StoredProfile>
}

function doctorData(stdout: string): DoctorDataReport {
  return JSON.parse(stdout) as DoctorDataReport
}

const PACK = path.join(ROOT, 'packages/bizsim-pack')

function temp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-data-'))
  const workspace = path.join(root, 'project')
  fs.mkdirSync(workspace, { recursive: true })
  return {
    root,
    dsh: makeFakeDsh(root, PACK),
    home: path.join(root, 'home'),
    workspace,
    runs: path.join(workspace, 'runs'),
  }
}

function setup(dsh: string, home: string, workspace: string, extra: string[] = []) {
  const index = extra.indexOf('--profile')
  const profile = index >= 0 ? (extra[index + 1] ?? 'bizsim') : 'bizsim'
  const env = { ...process.env, DSH_HOME: home }
  spawnSync(process.execPath, [dsh, '--profile', profile, '--from-default-profile', 'web', '--dump-config'], { env })
  spawnSync(process.execPath, [dsh, 'plugin', '--profile', profile, 'add', `file:${PACK}`], { env })
  return bsim(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh, ...extra])
}

function registry(home: string): SetupRegistryView {
  return JSON.parse(fs.readFileSync(path.join(home, 'bizsim/setup.json'), 'utf8')) as SetupRegistryView
}

test('doctor --data prints the deployment inventory and its deletion note', () => {
  const { dsh, home, workspace } = temp()
  assert.equal(setup(dsh, home, workspace).status, 0)
  const result = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port', '--data', '--json'])
  assert.equal(result.status, 0, result.stderr)
  const payload = doctorData(result.stdout)
  assert.ok(Array.isArray(payload.data))
  const ids = payload.data.map(row => row.id)
  for (const id of ['home', 'credentials', 'setup-record', 'workspace', 'run-set', 'sessions', 'profile', 'pack']) {
    assert.ok(ids.includes(id), `missing ${id}`)
  }
  const credentialsRow = payload.data.find(row => row.id === 'credentials')
  assert.ok(credentialsRow, 'doctor --data must report the credentials row')
  assert.equal(path.basename(credentialsRow.path), '.credentials.yaml')
  assert.match(credentialsRow.delete, /never deletes/)
  const workspaceRow = payload.data.find(row => row.id === 'workspace')
  assert.ok(workspaceRow, 'doctor --data must report the workspace row')
  assert.equal(workspaceRow.path, fs.realpathSync.native(workspace))
  assert.match(workspaceRow.owner, /your project/)
  const runSet = payload.data.find(row => row.id === 'run-set')
  assert.ok(runSet, 'doctor --data must report the run-set row')
  assert.equal(runSet.path, path.join(fs.realpathSync.native(workspace), 'runs'))
  assert.match(runSet.delete, /never deletes a run/)
  assert.equal(ids.includes('cases-root'), false, 'the legacy cases-root row is gone')
  const human = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port', '--data'])
  assert.equal(human.status, 0, human.stderr)
  assert.match(human.stdout, /^data:/m)
  assert.match(human.stdout, /delete: /)
})

test('setup rejects the removed --data flag and records a workspace', () => {
  const { root, dsh, home, workspace } = temp()
  const legacy = path.join(root, 'cases')
  const rejected = bsim(['setup', '--home', home, '--data', legacy, '--dsh', dsh])
  assert.equal(rejected.status, 2)
  assert.match(rejected.stderr, /--data was removed in 0\.3\.0/)
  assert.equal(fs.existsSync(path.join(home, 'bizsim/setup.json')), false)
  assert.equal(fs.existsSync(legacy), false)

  const record = setup(dsh, home, workspace)
  assert.equal(record.status, 0, record.stderr)
  const stored = registry(home).profiles.bizsim
  assert.ok(stored, 'setup must record the bizsim profile')
  assert.equal(stored.workspace.path, fs.realpathSync(workspace))
  assert.equal(stored.casesRoot, undefined, 'setup never records a case root')
})

test('doctor passes a workspace and fails when none is given', () => {
  const { dsh, home, workspace } = temp()
  fs.mkdirSync(home, { recursive: true })
  const missing = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port'])
  assert.equal(missing.status, 1)
  assert.match(missing.stdout, /FAIL workspace/)
  assert.match(missing.stdout, /no workspace; pass --workspace/)
  assert.equal(setup(dsh, home, workspace).status, 0)
  const result = bsim(['doctor', '--home', home, '--dsh', dsh, '--workspace', workspace, '--no-port'])
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.match(result.stdout, /PASS workspace/)
  assert.match(result.stdout, /PASS run-set/)
  const fromRecord = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port'])
  assert.equal(fromRecord.status, 0, fromRecord.stdout + fromRecord.stderr)
  assert.match(fromRecord.stdout, /PASS workspace/)
})

test('doctor fails when the workspace is inside the DSH home', () => {
  const { dsh, home, workspace } = temp()
  assert.equal(setup(dsh, home, workspace).status, 0)
  const inside = path.join(home, 'project')
  fs.mkdirSync(inside, { recursive: true })
  const result = bsim(['doctor', '--home', home, '--dsh', dsh, '--workspace', inside, '--no-port'])
  assert.equal(result.status, 1, result.stdout + result.stderr)
  assert.match(result.stdout, /FAIL workspace-in-home/)
  const rejected = bsim(['setup', '--home', home, '--workspace', inside, '--dsh', dsh])
  assert.equal(rejected.status, 2)
  assert.match(rejected.stderr, /inside the DSH home/)
})

test('clean is quiet when there is nothing to remove and supports --json', () => {
  const { dsh, home, workspace } = temp()
  assert.equal(setup(dsh, home, workspace).status, 0)
  fs.rmSync(path.join(home, 'bizsim/setup.json'))
  const none = bsim(['clean', '--home', home, '--yes', '--json'])
  assert.equal(none.status, 0, none.stderr)
  assert.deepEqual((JSON.parse(none.stdout) as { removed: string[] }).removed, [])
  const missingProfile = bsim(['clean', '--home', home, '--profile', 'nope', '--yes'])
  assert.equal(missingProfile.status, 0, missingProfile.stderr)
  assert.match(missingProfile.stdout, /no setup record for profile nope/)
})

test('clean removes only deployment metadata and needs --yes', () => {
  const { dsh, home, workspace, runs } = temp()
  assert.equal(setup(dsh, home, workspace).status, 0)
  const caseDir = path.join(runs, 'case-keep')
  fs.mkdirSync(caseDir, { recursive: true })
  fs.writeFileSync(path.join(caseDir, 'state.json'), '{}')
  const session = path.join(home, 'sessions', '--group--', 'session-keep-0001')
  fs.mkdirSync(session, { recursive: true })
  fs.writeFileSync(path.join(session, 'session.v4.jsonl'), '{}\n')

  const no = bsim(['clean', '--home', home])
  assert.equal(no.status, 2)
  assert.match(no.stderr, /--yes/)
  assert.equal(fs.existsSync(path.join(home, 'bizsim/setup.json')), true)

  const yes = bsim(['clean', '--home', home, '--yes'])
  assert.equal(yes.status, 0, yes.stderr)
  assert.equal(fs.existsSync(path.join(home, 'bizsim/setup.json')), false)
  assert.equal(fs.existsSync(path.join(caseDir, 'state.json')), true)
  assert.equal(fs.existsSync(path.join(session, 'session.v4.jsonl')), true)
})

test('clean refuses the global home and an invalid profile', () => {
  const { dsh, home, workspace } = temp()
  assert.equal(setup(dsh, home, workspace).status, 0)
  const global = bsim(['clean', '--home', path.join(os.homedir(), '.dsh'), '--yes'])
  assert.equal(global.status, 2)
  assert.match(global.stderr, /global DSH home/)
  const profile = bsim(['clean', '--home', home, '--profile', '../escape', '--yes'])
  assert.equal(profile.status, 2)
  assert.match(profile.stderr, /invalid profile name/)
})

test('clean refuses a home nested inside the global DSH home', () => {
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-clean-nested-'))
  const nested = path.join(fakeHome, '.dsh', 'nested')
  fs.mkdirSync(nested, { recursive: true })
  const result = bsim(['clean', '--home', nested, '--yes'], {
    HOME: fakeHome,
    DSH_HOME: '',
    BSIM_HOME: '',
  })
  assert.equal(result.status, 2, result.stdout + result.stderr)
  assert.match(result.stderr, /global DSH home/)
})

test('two profiles keep two records and clean --profile removes one', () => {
  const { root, dsh, home, workspace } = temp()
  const workspaceTwo = path.join(root, 'project-two')
  fs.mkdirSync(workspaceTwo, { recursive: true })
  assert.equal(setup(dsh, home, workspace).status, 0)
  assert.equal(setup(dsh, home, workspaceTwo, ['--profile', 'acme']).status, 0)
  const value = registry(home)
  assert.equal(value.schema, 2)
  assert.deepEqual(Object.keys(value.profiles).sort(), ['acme', 'bizsim'])
  assert.equal(value.profiles.bizsim?.workspace.path, fs.realpathSync(workspace))
  assert.equal(value.profiles.acme?.workspace.path, fs.realpathSync(workspaceTwo))
  const doctor = bsim(['doctor', '--home', home, '--profile', 'acme', '--workspace', workspaceTwo, '--dsh', dsh, '--no-port'])
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr)

  const cleaned = bsim(['clean', '--home', home, '--profile', 'bizsim', '--yes'])
  assert.equal(cleaned.status, 0, cleaned.stderr)
  const after = registry(home)
  assert.deepEqual(Object.keys(after.profiles), ['acme'])
  assert.equal(fs.existsSync(path.join(home, 'bizsim/setup.json')), true)
})

test('a schema-1 record for another profile is reported, not used', () => {
  const { dsh, home, workspace } = temp()
  assert.equal(setup(dsh, home, workspace).status, 0)
  const file = path.join(home, 'bizsim/setup.json')
  const value = registry(home)
  fs.writeFileSync(file, `${JSON.stringify({ schema: 1, ...value.profiles.bizsim }, null, 2)}\n`)
  const doctor = bsim(['doctor', '--home', home, '--profile', 'acme', '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.match(doctor.stdout, /WARN setup-record/)
})

test('list names an unreadable setup record and works with an explicit workspace', () => {
  const { dsh, home, workspace, runs } = temp()
  assert.equal(setup(dsh, home, workspace).status, 0)
  initRun({ runDir: path.join(runs, 'case-listed'), bpPath: BP, runType: 'quick_review' })
  fs.writeFileSync(path.join(home, 'bizsim/setup.json'), '{ not json\n')
  const listed = bsim(['list'], { DSH_HOME: home, BSIM_WORKSPACE: '', BSIM_CASES: '' })
  assert.equal(listed.status, 2)
  assert.match(listed.stderr, /invalid setup\.json/)
  const explicit = bsim(['list', '--workspace', workspace], { DSH_HOME: home, BSIM_WORKSPACE: '', BSIM_CASES: '' })
  assert.equal(explicit.status, 0, explicit.stderr)
  assert.match(explicit.stdout, /case-listed/)
})

test('the CLI reads and upgrades a schema-1 setup record on the next setup', () => {
  const { dsh, home, workspace } = temp()
  assert.equal(setup(dsh, home, workspace).status, 0)
  const file = path.join(home, 'bizsim/setup.json')
  const value = registry(home)
  const legacy = { schema: 1, ...value.profiles.bizsim }
  fs.writeFileSync(file, `${JSON.stringify(legacy, null, 2)}\n`)
  const doctor = bsim(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr)
  assert.equal(setup(dsh, home, workspace).status, 0)
  assert.equal(registry(home).schema, 2)
  assert.equal(registry(home).profiles.bizsim?.workspace.path, fs.realpathSync(workspace))
})

test('list falls back to the setup record and refuses an ambiguous multi-profile home', () => {
  const { root, dsh, home, workspace, runs } = temp()
  assert.equal(setup(dsh, home, workspace).status, 0)
  const runDir = path.join(runs, 'case-listed')
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    initRun({ runDir, bpPath: BP, runType: 'quick_review' })
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
  const listed = bsim(['list'], { DSH_HOME: home, BSIM_WORKSPACE: '', BSIM_CASES: '' })
  assert.equal(listed.status, 0, listed.stderr)
  assert.match(listed.stdout, /case-listed/)

  const workspaceTwo = path.join(root, 'project-two')
  fs.mkdirSync(workspaceTwo, { recursive: true })
  assert.equal(setup(dsh, home, workspaceTwo, ['--profile', 'acme']).status, 0)
  const ambiguous = bsim(['list'], { DSH_HOME: home, BSIM_WORKSPACE: '', BSIM_CASES: '' })
  assert.equal(ambiguous.status, 2)
  assert.match(ambiguous.stderr, /multiple setup records.*acme, bizsim/)
})

test('init and index refuse DSH-owned roots', () => {
  const { dsh, home, workspace } = temp()
  assert.equal(setup(dsh, home, workspace).status, 0)
  const sessionWorkspace = path.join(home, 'sessions', 'case-x')
  fs.mkdirSync(sessionWorkspace, { recursive: true })
  const init = bsim(['init', '--workspace', sessionWorkspace, '--bp', BP, '--type', 'quick_review'], { DSH_HOME: home })
  assert.equal(init.status, 2, init.stdout)
  assert.match(init.stderr, /inside the DSH home/)
  assert.equal(fs.existsSync(path.join(sessionWorkspace, 'runs')), false)

  const homeInit = bsim(['init', '--workspace', home, '--bp', BP, '--type', 'quick_review'], { DSH_HOME: home })
  assert.equal(homeInit.status, 2)
  assert.match(homeInit.stderr, /inside the DSH home/)

  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true })
  const index = bsim(['index', '--workspace', path.join(home, 'bizsim')], { DSH_HOME: home })
  assert.equal(index.status, 2)
  assert.match(index.stderr, /deployment metadata/)
})

function homePaths(dir: string): Set<string> {
  const out = new Set<string>()
  const visit = (abs: string, rel: string): void => {
    if (!fs.existsSync(abs)) return
    for (const name of fs.readdirSync(abs)) {
      const childRel = rel ? `${rel}/${name}` : name
      out.add(childRel)
      if (fs.lstatSync(path.join(abs, name)).isDirectory()) visit(path.join(abs, name), childRel)
    }
  }
  visit(dir, '')
  return out
}

test('setup writes only inside its declared home roots', () => {
  const { dsh, home, workspace } = temp()
  const before = homePaths(home)
  const result = setup(dsh, home, workspace)
  assert.equal(result.status, 0, result.stderr)
  const added = [...homePaths(home)].filter(rel => !before.has(rel))
  assert.ok(added.length > 0, 'setup created nothing')
  for (const rel of added) {
    assert.match(
      rel,
      /^(profiles|bizsim|workspace-documents)(\/|$)/,
      `setup wrote outside its declared roots: ${rel}`,
    )
  }
})

test('doctor --data delete hints include --profile <name> for default and custom profiles', () => {
  const { dsh, home, workspace } = temp()
  assert.equal(setup(dsh, home, workspace, ['--profile', 'bizsim']).status, 0)
  const defRes = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--dsh', dsh, '--no-port', '--data', '--json'])
  assert.equal(defRes.status, 0, defRes.stderr)
  const defData = doctorData(defRes.stdout).data
  assert.match(defData.find(r => r.id === 'profile')?.delete ?? '', /dsh plugin --profile bizsim remove dsh-bizsim-pack/)
  assert.match(defData.find(r => r.id === 'pack')?.delete ?? '', /dsh plugin --profile bizsim remove dsh-bizsim-pack/)

  assert.equal(setup(dsh, home, workspace, ['--profile', 'analyst']).status, 0)
  const customRes = bsim(['doctor', '--home', home, '--profile', 'analyst', '--dsh', dsh, '--no-port', '--data', '--json'])
  assert.equal(customRes.status, 0, customRes.stderr)
  const customData = doctorData(customRes.stdout).data
  assert.match(customData.find(r => r.id === 'profile')?.delete ?? '', /dsh plugin --profile analyst remove dsh-bizsim-pack/)
  assert.match(customData.find(r => r.id === 'pack')?.delete ?? '', /dsh plugin --profile analyst remove dsh-bizsim-pack/)
})

test('doctor fails a setup record that still carries casesRoot', () => {
  const { dsh, home, workspace } = temp()
  assert.equal(setup(dsh, home, workspace).status, 0)
  const file = path.join(home, 'bizsim/setup.json')
  const value = registry(home)
  const stored = value.profiles.bizsim
  assert.ok(stored)
  const legacy = { ...stored, casesRoot: path.join(home, 'legacy-cases') }
  delete (legacy as { workspace?: unknown }).workspace
  fs.writeFileSync(file, `${JSON.stringify({ ...value, profiles: { ...value.profiles, bizsim: legacy } }, null, 2)}\n`)

  const doctor = bsim(['doctor', '--home', home, '--dsh', dsh, '--no-port'])
  assert.equal(doctor.status, 1, doctor.stdout + doctor.stderr)
  assert.match(doctor.stdout, /FAIL setup-record/)
  assert.match(doctor.stdout, /casesRoot/)
  assert.match(doctor.stdout, /rerun bsim setup/)
})

test('the doctor --data setup-record delete hint is profile-scoped', () => {
  const { root, dsh, home, workspace } = temp()
  const workspaceTwo = path.join(root, 'project-two')
  fs.mkdirSync(workspaceTwo, { recursive: true })
  assert.equal(setup(dsh, home, workspace).status, 0)
  assert.equal(setup(dsh, home, workspaceTwo, ['--profile', 'analyst']).status, 0)

  const result = bsim(['doctor', '--home', home, '--profile', 'analyst', '--dsh', dsh, '--no-port', '--data', '--json'])
  assert.equal(result.status, 0, result.stderr)
  const row = doctorData(result.stdout).data.find(entry => entry.id === 'setup-record')
  assert.ok(row, 'doctor --data must report the setup-record row')
  assert.match(row.delete, /--profile analyst\b/)

  // Follow the printed hint verbatim: it must remove only the selected profile.
  const hint = row.delete.split(/\s+/)
  assert.equal(hint[0], 'bsim')
  const cleaned = bsim(hint.slice(1), { DSH_HOME: '' })
  assert.equal(cleaned.status, 0, cleaned.stderr)
  assert.deepEqual(Object.keys(registry(home).profiles), ['bizsim'])
})
