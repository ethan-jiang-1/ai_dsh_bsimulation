import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { makeFakeDsh } from '../helpers/fake-dsh.ts'
import { bsim, ROOT } from '../helpers/run.ts'

const PACK = path.join(ROOT, 'packages/bizsim-pack')

function temp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-install-'))
  return { root, dsh: makeFakeDsh(root, PACK) }
}

interface ProfileRecord {
  profile?: string
  profileMode?: string
  workspaceConfined?: unknown
  workspaceDocuments?: unknown
  cli?: string
  workspace?: unknown
  [key: string]: unknown
}
interface ProfileDoc extends ProfileRecord {
  schema?: number
  profiles: Record<string, ProfileRecord>
}

function readRecord(home: string, profile = 'bizsim'): ProfileRecord {
  const file = path.join(home, 'bizsim/setup.json')
  const value = JSON.parse(fs.readFileSync(file, 'utf8')) as ProfileDoc
  if (value.schema === 2) return value.profiles[profile] ?? {}
  return value
}

function writeRecord(home: string, record: Record<string, unknown>, profile = 'bizsim') {
  const file = path.join(home, 'bizsim/setup.json')
  const value = JSON.parse(fs.readFileSync(file, 'utf8')) as ProfileDoc
  if (value.schema === 2) value.profiles[profile] = record
  else Object.assign(value, record)
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
}

function workspaceOf(root: string) {
  const workspace = path.join(root, 'project')
  fs.mkdirSync(workspace, { recursive: true })
  return workspace
}

/** Create the profile and install the pack the way a user does, before setup. */
function install(root: string, dsh: string, profile = 'bizsim') {
  const home = path.join(root, 'home')
  const env = { ...process.env, DSH_HOME: home }
  spawnSync(process.execPath, [dsh, '--profile', profile, '--from-default-profile', 'web', '--dump-config'], { env })
  spawnSync(process.execPath, [dsh, 'plugin', '--profile', profile, 'add', `file:${PACK}`], { env })
  return profile
}

function runSetup(root: string, dsh: string, args: string[] = []) {
  const index = args.indexOf('--profile')
  const profile = index >= 0 ? args[index + 1] : 'bizsim'
  install(root, dsh, profile)
  return bsim(['setup', '--home', path.join(root, 'home'), '--workspace', workspaceOf(root), '--dsh', dsh, ...args])
}

test('setup records an installed deployment and leaves the profile patch alone', () => {
  const { root, dsh } = temp()
  const home = path.join(root, 'home')
  const result = runSetup(root, dsh, ['--json'])
  assert.equal(result.status, 0, result.stderr)
  const record = readRecord(home)
  assert.equal(record.profile, 'bizsim')
  assert.equal(record.profileMode, undefined)
  assert.equal(record.workspaceConfined, undefined)
  assert.equal(record.workspaceDocuments, undefined)
  assert.match(record.cli ?? '', /node_modules\/dsh-bizsim-pack\/scripts\/bsim\/cli\.mjs$/)
  const patch = fs.readFileSync(path.join(home, 'profiles/bizsim/cordis.patch.yml'), 'utf8')
  assert.doesNotMatch(patch, /id: workspace-controller|default: lead|preference: zh|ui-trajectory/)
  const doctor = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--workspace', workspaceOf(root), '--dsh', dsh, '--no-port'])
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr)
  assert.match(doctor.stdout, /PASS setup-home/)
  assert.match(doctor.stdout, /PASS setup-pack-digest/)
  assert.match(doctor.stdout, /PASS pack-cli/)
  assert.doesNotMatch(doctor.stdout, /profile-defaults|workspace-documents/)
})

test('setup leaves a user-owned locale row byte-identical on any profile', () => {
  const { root, dsh } = temp()
  const home = path.join(root, 'home')
  install(root, dsh, 'shared')
  const profile = path.join(home, 'profiles/shared')
  const patchFile = path.join(profile, 'cordis.patch.yml')
  const prior = "- id: locale\n  name: '@deepseek-ai/dsh-client-locale'\n  config:\n    preference: en\n"
  fs.writeFileSync(patchFile, prior)
  const result = bsim(['setup', '--profile', 'shared', '--home', home, '--workspace', workspaceOf(root), '--dsh', dsh, '--json'])
  assert.equal(result.status, 0, result.stderr)
  assert.equal(fs.readFileSync(patchFile, 'utf8'), prior)
  assert.equal(readRecord(home, 'shared').profile, 'shared')
})

test('installer setup refuses before writing when the pack is not a profile layer', () => {
  const { root, dsh } = temp()
  const home = path.join(root, 'home')
  const env = { ...process.env, DSH_HOME: home }
  spawnSync(process.execPath, [dsh, '--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], { env })
  const patchFile = path.join(home, 'profiles/bizsim/cordis.patch.yml')
  const before = fs.readFileSync(patchFile, 'utf8')
  const result = bsim(['setup', '--home', home, '--workspace', workspaceOf(root), '--dsh', dsh])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /not a profile layer/)
  assert.equal(fs.existsSync(path.join(home, 'bizsim/setup.json')), false)
  assert.equal(fs.readFileSync(patchFile, 'utf8'), before)
})

test('setup refuses a workspace inside the home before writing', () => {
  const { root, dsh } = temp()
  const home = path.join(root, 'home')
  install(root, dsh, 'bizsim')
  const inside = path.join(home, 'profiles/bizsim/node_modules/project')
  fs.mkdirSync(inside, { recursive: true })
  const result = bsim(['setup', '--home', home, '--workspace', inside, '--dsh', dsh])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /inside the DSH home/)
  assert.equal(fs.existsSync(path.join(home, 'bizsim/setup.json')), false)
})

test('doctor fails a copied home, a tampered pack, an unselected pack, a file root, and port zero', () => {
  const { root, dsh } = temp()
  const home = path.join(root, 'home')
  assert.equal(runSetup(root, dsh).status, 0)

  const ws = workspaceOf(root)
  const copy = path.join(root, 'home-copy')
  fs.cpSync(home, copy, { recursive: true })
  const copied = bsim(['doctor', '--home', copy, '--profile', 'bizsim', '--workspace', ws, '--dsh', dsh, '--no-port'])
  assert.equal(copied.status, 1)
  assert.match(copied.stdout, /FAIL setup-home/)

  const installed = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack/lib/index.js')
  fs.appendFileSync(installed, '\n// tampered\n')
  const tampered = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--workspace', ws, '--dsh', dsh, '--no-port'])
  assert.equal(tampered.status, 1)
  assert.match(tampered.stdout, /FAIL setup-pack-digest/)

  const profilePkg = path.join(home, 'profiles/bizsim/package.json')
  const pkg = JSON.parse(fs.readFileSync(profilePkg, 'utf8')) as {
    dsh: { profile: { bundles: string[] } }
  }
  pkg.dsh.profile.bundles = pkg.dsh.profile.bundles.filter((name: string) => name !== 'dsh-bizsim-pack')
  fs.writeFileSync(profilePkg, `${JSON.stringify(pkg, null, 2)}\n`)
  const unselected = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--workspace', ws, '--dsh', dsh, '--no-port'])
  assert.equal(unselected.status, 1)
  assert.match(unselected.stdout, /FAIL pack-selected/)

  const fileWorkspace = path.join(root, 'workspace-file')
  fs.writeFileSync(fileWorkspace, 'not a directory\n')
  const record = readRecord(home)
  record.workspace = { path: fileWorkspace }
  writeRecord(home, record)
  const fileRoot = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--dsh', dsh, '--no-port'])
  assert.equal(fileRoot.status, 1)
  assert.match(fileRoot.stdout, /FAIL workspace/)

  const zero = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--dsh', dsh, '--port', '0'])
  assert.equal(zero.status, 1)
  assert.match(zero.stdout, /FAIL port: 0/)
  assert.doesNotMatch(zero.stderr, /RangeError/)
})

test('a blank home resolves to the global default and a workspace inside it is refused', () => {
  const { root, dsh } = temp()
  const blank = bsim(['setup', '--dsh', dsh, '--json'], { DSH_HOME: '', BSIM_HOME: '' })
  assert.equal(blank.status, 2)
  assert.match(blank.stderr, /global DSH home/)
  const insideWorkspace = path.join(root, 'home/profiles/bizsim/node_modules/project')
  fs.mkdirSync(insideWorkspace, { recursive: true })
  const inside = bsim([
    'setup', '--home', path.join(root, 'home'),
    '--workspace', insideWorkspace,
    '--dsh', dsh,
  ])
  assert.equal(inside.status, 2)
  assert.match(inside.stderr, /inside the DSH home/)
})

test('the installer reads and upgrades a schema-1 setup record on the next setup', () => {
  const { root, dsh } = temp()
  const home = path.join(root, 'home')
  assert.equal(runSetup(root, dsh).status, 0)
  const file = path.join(home, 'bizsim/setup.json')
  const value = JSON.parse(fs.readFileSync(file, 'utf8')) as ProfileDoc
  fs.writeFileSync(file, `${JSON.stringify({ schema: 1, ...value.profiles.bizsim }, null, 2)}\n`)
  const doctor = bsim(['doctor', '--home', home, '--profile', 'bizsim', '--workspace', workspaceOf(root), '--dsh', dsh, '--no-port'])
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr)
  assert.equal(runSetup(root, dsh).status, 0)
  const after = JSON.parse(fs.readFileSync(file, 'utf8')) as ProfileDoc
  assert.equal(after.schema, 2)
  assert.equal(after.profiles.bizsim?.profile, 'bizsim')
  assert.equal(after.profiles.bizsim?.profileMode, undefined)
})

test('a symlinked spelling of the same home passes', () => {
  const { root, dsh } = temp()
  const realHome = path.join(root, 'home')
  install(root, dsh)
  const link = path.join(root, 'home-link')
  fs.symlinkSync(realHome, link, 'dir')
  const setup = bsim(['setup', '--home', link, '--workspace', workspaceOf(root), '--dsh', dsh, '--json'])
  assert.equal(setup.status, 0, setup.stderr)
  const doctor = bsim(['doctor', '--home', realHome, '--profile', 'bizsim', '--workspace', workspaceOf(root), '--dsh', dsh, '--no-port'])
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr)
  assert.match(doctor.stdout, /PASS setup-home/, 'the same tree through a symlink is the same home')
})

