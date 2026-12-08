import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { bsim, ROOT, runCliInProcess } from '../helpers/run.ts'
import { resolveHome } from '../../packages/bizsim-pack/scripts/bsim/env.ts'

/** The profile manifest fields this suite mutates. */
interface ProfileManifestView {
  dependencies?: Record<string, string>
  dsh: { profile: { bundles: string[] } }
}

/** The stored setup record fields these assertions read. */
interface SetupRecordView {
  profile: string
  workspace: { path: string }
  pack: { name: string; version: string; digest: string }
  cli: string
  casesRoot?: unknown
  profileMode?: unknown
  workspaceConfined?: unknown
  dsh?: string
  dshArgs?: string[]
}

interface SetupFileView {
  schema?: number
  profiles?: Record<string, SetupRecordView>
}

/** One `doctor --data` inventory row this suite reads. */
interface DoctorDataRow {
  id: string
  path: string
  owner: string
  delete: string
}

/** One `doctor --json` check row this suite reads. */
interface DoctorCheckRow {
  id: string
  ok: boolean
  level?: string
  detail: string
}

interface DoctorPayload {
  ok?: boolean
  data?: DoctorDataRow[]
  checks?: DoctorCheckRow[]
}

const PACK = path.join(ROOT, 'packages/bizsim-pack')
const LINK_TYPE = process.platform === 'win32' ? 'junction' : 'dir'
const version = (JSON.parse(fs.readFileSync(path.join(PACK, 'package.json'), 'utf8')) as { version: string }).version

function setupFile(home: string): string {
  return path.join(home, 'bizsim/setup.json')
}

function readRecord(home: string, profile = 'bizsim'): SetupRecordView {
  const value = JSON.parse(fs.readFileSync(setupFile(home), 'utf8')) as SetupFileView
  if (value.schema === 2) {
    const stored = value.profiles?.[profile]
    if (!stored) throw new Error(`setup.json has no ${profile} profile record`)
    return stored
  }
  return value as SetupRecordView
}

function patchFile(home: string, profile = 'bizsim'): string {
  return path.join(home, 'profiles', profile, 'cordis.patch.yml')
}

/** A profile on disk, optionally with the pack installed as a layer. */
function makeProfile(home: string, profile = 'bizsim', { pack = true, patch = '', cli = 'file', dependency = true, presets = 'file' }: { pack?: boolean; patch?: string; cli?: string; dependency?: boolean; presets?: string } = {}) {
  const dir = path.join(home, 'profiles', profile)
  fs.mkdirSync(dir, { recursive: true })
  const bundles = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app']
  if (pack) bundles.push('dsh-bizsim-pack')
  const manifest = {
    name: `dsh-profile-${profile}`,
    private: true,
    dsh: { profile: { bundles } },
    dependencies: pack && dependency ? { 'dsh-bizsim-pack': `file:${PACK}` } : {},
  }
  fs.writeFileSync(path.join(dir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  if (pack) {
    const installed = path.join(dir, 'node_modules', 'dsh-bizsim-pack')
    fs.mkdirSync(path.join(installed, 'scripts', 'bsim'), { recursive: true })
    fs.writeFileSync(path.join(installed, 'package.json'), `${JSON.stringify({ name: 'dsh-bizsim-pack', version })}\n`)
    if (cli === 'file') fs.writeFileSync(path.join(installed, 'scripts', 'bsim', 'cli.mjs'), '#!/usr/bin/env node\n')
    else if (cli === 'dir') fs.mkdirSync(path.join(installed, 'scripts', 'bsim', 'cli.mjs'), { recursive: true })
    if (presets === 'file') {
      fs.mkdirSync(path.join(installed, 'presets', 'lead', 'skills', 'intake'), { recursive: true })
      fs.writeFileSync(path.join(installed, 'presets', 'lead', 'skills', 'intake', 'SKILL.md'), '# intake\n')
    } else if (presets === 'empty-role') {
      fs.mkdirSync(path.join(installed, 'presets', 'lead', 'skills'), { recursive: true })
    }
  }
  fs.writeFileSync(patchFile(home, profile), patch)
  return dir
}

function fakeDsh(root: string): string {
  const file = path.join(root, 'dsh')
  fs.writeFileSync(file, '#!/bin/sh\nif [ "$1" = "--version" ]; then echo 0.2.1-rc.2; exit 0; fi\nexit 0\n')
  fs.chmodSync(file, 0o755)
  return file
}

function temp({ pack = true, patch = '', cli = 'file', dependency = true, presets = 'file' }: { pack?: boolean; patch?: string; cli?: string; dependency?: boolean; presets?: string } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-setup-'))
  const home = path.join(root, 'home')
  const workspace = path.join(root, 'project')
  const dsh = fakeDsh(root)
  fs.mkdirSync(home, { recursive: true, mode: 0o700 })
  fs.chmodSync(home, 0o700)
  fs.mkdirSync(workspace, { recursive: true })
  makeProfile(home, 'bizsim', { pack, patch, cli, dependency, presets })
  return { root, home, workspace, dsh }
}

/**
 * Hold one loopback port for the duration of `fn`. A port already in use is the
 * same condition, so the test does not depend on the host being idle there.
 */
const portLocks = new Map<number, Promise<unknown>>()

/** Serialize tests that occupy the same fixed dev port; a second hold would race the first's release. */
async function withPortBusy(port: number, fn: () => Promise<unknown>): Promise<unknown> {
  const previous = portLocks.get(port) ?? Promise.resolve()
  const run = previous.catch(() => {}).then(() => holdPort(port, fn))
  portLocks.set(port, run)
  return run
}

async function holdPort(port: number, fn: () => Promise<unknown>): Promise<unknown> {
  const server = net.createServer()
  let held = false
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'EADDRINUSE') resolve()
        else reject(error)
      })
      server.listen(port, '127.0.0.1', () => {
        held = true
        resolve()
      })
    })
    return await fn()
  } finally {
    if (held) await new Promise<void>(resolve => server.close(() =>{  resolve() }))
  }
}


test('setup records a deployment and leaves the profile patch byte-identical', () => {
  const prior = '# user-owned header\n- id: locale\n  config:\n    preference: en\n'
  const { home, workspace, dsh } = temp({ patch: prior })
  const before = fs.readFileSync(patchFile(home), 'utf8')
  const result = bsim(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh, '--json'])
  assert.equal(result.status, 0, result.stderr)
  const record = readRecord(home)
  assert.equal(record.profile, 'bizsim')
  assert.equal(record.workspace.path, fs.realpathSync(workspace))
  assert.equal(record.casesRoot, undefined, 'setup records no case root')
  assert.equal(record.profileMode, undefined, 'setup records no profile mode')
  assert.equal(record.workspaceConfined, undefined, 'setup records no confinement')
  assert.match(record.pack.digest, /^[a-f0-9]{64}$/)
  assert.match(record.cli, /node_modules\/dsh-bizsim-pack\/scripts\/bsim\/cli\.mjs$/)
  const afterPatch = fs.readFileSync(patchFile(home), 'utf8')
  assert.equal(afterPatch, before, `setup edited the profile patch\nBEFORE=${JSON.stringify(before)}\nAFTER=${JSON.stringify(afterPatch)}`)
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(home).mode & 0o777, 0o700)
    assert.equal(fs.statSync(setupFile(home)).mode & 0o777, 0o600)
  }
})

test('CLI setup refuses before writing when the pack is not a profile layer', () => {
  const { home, dsh } = temp({ pack: false })
  const patch = fs.readFileSync(patchFile(home), 'utf8')
  const result = bsim(['setup', '--home', home, '--dsh', dsh])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /not a profile layer/)
  assert.equal(fs.existsSync(setupFile(home)), false, 'a failed setup wrote a record')
  assert.equal(fs.readFileSync(patchFile(home), 'utf8'), patch, 'a failed setup edited the profile')
})

test('setup refuses a pack layer without scripts/bsim/cli.mjs', async () => {
  for (const cli of ['missing', 'dir']) {
    const { home, workspace, dsh } = temp({ cli })
    const result = await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])
    assert.equal(result.status, 2, `${cli}: ${result.stdout}${result.stderr}`)
    assert.match(result.stderr, /scripts\/bsim\/cli\.mjs/)
    assert.equal(fs.existsSync(setupFile(home)), false, `${cli}: a failed setup wrote a record`)
  }

  const { home, workspace, dsh } = temp()
  assert.equal((await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])).status, 0)
  fs.rmSync(path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs'))
  const doctor = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.equal(doctor.status, 1, doctor.stdout + doctor.stderr)
  assert.match(doctor.stdout, /FAIL pack-cli/)
})

test('setup refuses a pack layer with no preset skills', async () => {
  for (const presets of ['missing', 'empty-role']) {
    const { home, workspace, dsh } = temp({ presets })
    const result = await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])
    assert.equal(result.status, 2, `${presets}: ${result.stdout}${result.stderr}`)
    assert.match(result.stderr, /presets/)
    assert.equal(fs.existsSync(setupFile(home)), false, `${presets}: a failed setup wrote a record`)
  }

  const { home, workspace, dsh } = temp()
  assert.equal((await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])).status, 0)
  fs.rmSync(path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack/presets'), { recursive: true, force: true })
  const doctor = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.equal(doctor.status, 1, doctor.stdout + doctor.stderr)
  assert.match(doctor.stdout, /FAIL skill-root/)
})

test('setup refuses a pack that is not a profile dependency', async () => {
  const broken = temp({ dependency: false })
  const refused = await runCliInProcess(['setup', '--home', broken.home, '--workspace', broken.workspace, '--dsh', broken.dsh])
  assert.equal(refused.status, 2, refused.stdout + refused.stderr)
  assert.match(refused.stderr, /dependencies|profile dependency/)
  assert.equal(fs.existsSync(setupFile(broken.home)), false, 'a failed setup wrote a record')

  const { home, workspace, dsh } = temp()
  assert.equal((await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])).status, 0)
  const manifestFile = path.join(home, 'profiles/bizsim/package.json')
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')) as ProfileManifestView
  if (manifest.dependencies) delete manifest.dependencies['dsh-bizsim-pack']
  fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`)
  const doctor = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.equal(doctor.status, 1, doctor.stdout + doctor.stderr)
  assert.match(doctor.stdout, /FAIL pack-dependency/)
})

test('setup refuses the global home and a workspace inside the pack', async () => {
  const { root, home, dsh } = temp()
  const global = await runCliInProcess(['setup', '--home', path.join(os.homedir(), '.dsh'), '--dsh', dsh])
  assert.equal(global.status, 2)
  assert.match(global.stderr, /global DSH home/)
  const inside = await runCliInProcess(['setup', '--home', home, '--workspace', PACK, '--dsh', dsh])
  assert.equal(inside.status, 2)
  assert.match(inside.stderr, /inside the pack/)
  const link = path.join(root, 'pack-link')
  fs.symlinkSync(PACK, link, LINK_TYPE)
  const viaLink = await runCliInProcess(['setup', '--home', path.join(link, 'inside'), '--dsh', dsh])
  assert.equal(viaLink.status, 2)
  assert.match(viaLink.stderr, /inside the pack/)
})

test('setup refuses the default global DSH home as a workspace', async () => {
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-global-home-'))
  const global = path.join(fakeHome, '.dsh')
  fs.mkdirSync(global, { recursive: true })
  const { home, dsh } = temp()
  const result = await runCliInProcess(['setup', '--home', home, '--workspace', global, '--dsh', dsh], {
    HOME: fakeHome,
    DSH_HOME: '',
    BSIM_HOME: '',
  })
  assert.equal(result.status, 2, result.stdout + result.stderr)
  assert.match(result.stderr, /inside the DSH home/)
  assert.ok(result.stderr.includes(global), 'the refusal names the default home')
  assert.equal(fs.existsSync(setupFile(home)), false, 'a refused setup wrote a record')
})

test('setup refuses the default global home when another DSH_HOME is configured', async () => {
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-global-configured-'))
  const global = path.join(fakeHome, '.dsh')
  fs.mkdirSync(global, { recursive: true })
  const { home, dsh } = temp()
  const result = await runCliInProcess(['setup', '--home', home, '--workspace', global, '--dsh', dsh], {
    HOME: fakeHome,
    DSH_HOME: home,
    BSIM_HOME: '',
  })
  assert.equal(result.status, 2, result.stdout + result.stderr)
  assert.match(result.stderr, /inside the DSH home/)
  assert.ok(result.stderr.includes(global), 'the refusal names the default home')
  assert.equal(fs.existsSync(setupFile(home)), false, 'a refused setup wrote a record')
})

test('setup refuses a home nested inside the global DSH home', async () => {
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-nested-global-'))
  const nested = path.join(fakeHome, '.dsh', 'nested')
  fs.mkdirSync(nested, { recursive: true })
  makeProfile(nested, 'bizsim', { pack: true })
  const { dsh } = temp()
  const result = await runCliInProcess(['setup', '--home', nested, '--dsh', dsh], {
    HOME: fakeHome,
    DSH_HOME: '',
    BSIM_HOME: '',
  })
  assert.equal(result.status, 2, result.stdout + result.stderr)
  assert.match(result.stderr, /global DSH home/)
  assert.ok(result.stderr.includes(path.join(fakeHome, '.dsh')), 'the refusal names the global root')
  assert.equal(fs.existsSync(setupFile(nested)), false, 'a refused setup wrote a record')

  const link = path.join(fakeHome, 'global-link')
  fs.symlinkSync(path.join(fakeHome, '.dsh'), link, process.platform === 'win32' ? 'junction' : 'dir')
  const symlinked = await runCliInProcess(['setup', '--home', link, '--dsh', dsh], {
    HOME: fakeHome,
    DSH_HOME: '',
    BSIM_HOME: '',
  })
  assert.equal(symlinked.status, 2, symlinked.stdout + symlinked.stderr)
  assert.match(symlinked.stderr, /global DSH home/)
})

test('setup allows the exact global home with --allow-global', async () => {
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-exact-global-'))
  const global = path.join(fakeHome, '.dsh')
  fs.mkdirSync(global, { recursive: true })
  makeProfile(global, 'bizsim', { pack: true })
  const { dsh } = temp()
  const result = await runCliInProcess(['setup', '--home', global, '--allow-global', '--dsh', dsh], {
    HOME: fakeHome,
    DSH_HOME: '',
    BSIM_HOME: '',
  })
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.equal(fs.existsSync(setupFile(global)), true)
})

test('setup refuses the removed install and mode flags without writing', async () => {
  const { home, workspace, dsh } = temp()
  for (const flag of ['--install', '--link', '--profile-mode', '--confine-workspace']) {
    const result = await runCliInProcess(['setup', flag, '--home', home, '--workspace', workspace, '--dsh', dsh])
    assert.equal(result.status, 2, `${flag} was accepted`)
    assert.match(result.stderr, /no longer|removed/i, `${flag} did not name the replacement`)
    assert.equal(fs.existsSync(setupFile(home)), false, `${flag} wrote a record`)
  }
})

test('setup supports a custom profile name', async () => {
  const { home, workspace, dsh } = temp()
  makeProfile(home, 'acme', { pack: true })
  const result = await runCliInProcess(['setup', '--profile', 'acme', '--home', home, '--workspace', workspace, '--dsh', dsh, '--json'])
  assert.equal(result.status, 0, result.stderr)
  assert.equal(readRecord(home, 'acme').profile, 'acme')
})

test('setup records no case root and refuses a missing dsh', async () => {
  const { home, workspace } = temp()
  const missing = await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', path.join(home, 'nope')])
  assert.equal(missing.status, 2)
  assert.match(missing.stderr, /dsh not found/)
  assert.equal(fs.existsSync(setupFile(home)), false)
})

test('setup --create makes a missing workspace and refuses without it', async () => {
  const { root, home, dsh } = temp()
  const missing = path.join(root, 'new-project')
  const refused = await runCliInProcess(['setup', '--home', home, '--workspace', missing, '--dsh', dsh])
  assert.equal(refused.status, 2)
  const made = await runCliInProcess(['setup', '--create', '--home', home, '--workspace', missing, '--dsh', dsh, '--json'])
  assert.equal(made.status, 0, made.stderr)
  assert.equal(fs.existsSync(missing), true)
})

test('setup rejects an invalid profile name and a file home or workspace', async () => {
  assert.throws(() => resolveHome({ home: true }), /missing --home <dir>/)
  const { root, home, dsh } = temp()
  const bad = await runCliInProcess(['setup', '--profile', '../escape', '--home', home, '--dsh', dsh])
  assert.equal(bad.status, 2)
  assert.match(bad.stderr, /profile/)
  const file = path.join(root, 'a-file')
  fs.writeFileSync(file, 'x')
  const fileHome = await runCliInProcess(['setup', '--home', file, '--dsh', dsh])
  assert.equal(fileHome.status, 2)
  assert.match(fileHome.stderr, /not a directory/)
  const fileWorkspace = await runCliInProcess(['setup', '--home', home, '--workspace', file, '--dsh', dsh])
  assert.equal(fileWorkspace.status, 2)
})

test('setup keeps another profile record on a rerun', async () => {
  const { home, workspace, dsh } = temp()
  makeProfile(home, 'acme', { pack: true })
  assert.equal((await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])).status, 0)
  assert.equal((await runCliInProcess(['setup', '--profile', 'acme', '--home', home, '--workspace', workspace, '--dsh', dsh])).status, 0)
  const registry = JSON.parse(fs.readFileSync(setupFile(home), 'utf8')) as SetupFileView
  assert.equal(registry.schema, 2)
  assert.deepEqual(Object.keys(registry.profiles ?? {}).sort(), ['acme', 'bizsim'])
})

test('doctor passes a clean setup and fails a missing pack or a one-of-two conflict', async () => {
  const { home, workspace, dsh } = temp()
  assert.equal((await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])).status, 0)
  const clean = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.equal(clean.status, 0, clean.stderr)
  assert.match(clean.stdout, /PASS pack-cli/)
  assert.doesNotMatch(clean.stdout, /profile-defaults|workspace-documents/)

  const manifestFile = path.join(home, 'profiles/bizsim/package.json')
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')) as ProfileManifestView
  manifest.dsh.profile.bundles = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app']
  fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`)
  const missing = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.notEqual(missing.status, 0)
  assert.match(missing.stdout, /FAIL pack-selected/)

  manifest.dsh.profile.bundles = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'dsh-bizsim-pack', '@deepseek-ai/dsh-experimental-agent-team-profile']
  fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`)
  const both = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.notEqual(both.status, 0)
  assert.match(both.stdout, /FAIL one-of-two/)
})

test('setup records a prototype-key profile and doctor reads it', async () => {
  const { home, workspace, dsh } = temp()
  makeProfile(home, '__proto__', { pack: true })
  const result = await runCliInProcess(['setup', '--profile', '__proto__', '--home', home, '--workspace', workspace, '--dsh', dsh, '--json'])
  assert.equal(result.status, 0, result.stderr)
  const registry = JSON.parse(fs.readFileSync(setupFile(home), 'utf8')) as SetupFileView
  assert.ok(Object.hasOwn(registry.profiles ?? {}, '__proto__'), 'the setup record was not written as an own key')
  const doctor = await runCliInProcess(['doctor', '--home', home, '--profile', '__proto__', '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr)
  assert.match(doctor.stdout, /PASS setup-profile: __proto__/)
})

test('doctor fails an empty setup registry instead of passing', async () => {
  const { home, workspace, dsh } = temp()
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true })
  fs.writeFileSync(setupFile(home), `${JSON.stringify({ schema: 2, profiles: {} }, null, 2)}\n`)
  const result = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.equal(result.status, 1, result.stdout + result.stderr)
  assert.match(result.stdout, /FAIL setup-record/)
})

test('doctor warns when setup.json records a different pack version', async () => {
  const { home, workspace, dsh } = temp()
  assert.equal((await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])).status, 0)
  const record = readRecord(home)
  record.pack = { ...record.pack, version: '0.0.1' }
  const registry = JSON.parse(fs.readFileSync(setupFile(home), 'utf8')) as SetupFileView
  registry.profiles = { ...(registry.profiles ?? {}), bizsim: record }
  fs.writeFileSync(setupFile(home), `${JSON.stringify(registry, null, 2)}\n`)
  const result = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.match(result.stdout, /WARN setup-pack/)
})

test('doctor --data prints the inventory with owner and deletion', async () => {
  const { home, workspace, dsh } = temp()
  assert.equal((await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])).status, 0)
  const result = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port', '--data', '--json'])
  assert.equal(result.status, 0, result.stderr)
  const payload = JSON.parse(result.stdout) as DoctorPayload
  const ids = (payload.data ?? []).map(row => row.id)
  for (const id of ['home', 'setup-record', 'workspace', 'run-set', 'profile', 'profile-patch', 'pack', 'cli']) {
    assert.ok(ids.includes(id), `missing data row ${id}`)
  }
  for (const row of payload.data ?? []) {
    assert.ok(row.owner.length > 0, `${row.id} has no owner`)
    assert.ok(row.delete.length > 0, `${row.id} has no delete instruction`)
  }
})

test('doctor rejects corrupt setup.json and an invalid port', async () => {
  const { home, workspace, dsh } = temp()
  fs.mkdirSync(path.dirname(setupFile(home)), { recursive: true })
  fs.writeFileSync(setupFile(home), '{nope}\n')
  const corrupt = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.notEqual(corrupt.status, 0)
  assert.match(corrupt.stdout, /FAIL setup-record:.*invalid setup\.json/)

  const clean = temp()
  const port = await runCliInProcess(['doctor', '--home', clean.home, '--workspace', clean.workspace, '--dsh', clean.dsh, '--port', 'nope'])
  assert.notEqual(port.status, 0)
  assert.match(port.stdout, /FAIL port/)
})

test('doctor fails a profile that carries the pack but no Web surface', async () => {
  const { home, workspace, dsh } = temp()
  assert.equal((await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])).status, 0)
  const manifestFile = path.join(home, 'profiles/bizsim/package.json')
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')) as ProfileManifestView
  manifest.dsh.profile.bundles = ['@deepseek-ai/dsh-base', 'dsh-bizsim-pack']
  fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`)

  const result = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.notEqual(result.status, 0)
  assert.match(result.stdout, /FAIL web-surface/)
  assert.match(result.stdout, /cannot open the Web surface/)
})

test('setup refuses to replace a directory that is not a profile', async () => {
  const { home, dsh } = temp()
  const dir = path.join(home, 'profiles/owned')
  fs.mkdirSync(dir, { recursive: true })
  const keep = path.join(dir, 'notes.txt')
  fs.writeFileSync(keep, 'keep-me\n')

  const refused = await runCliInProcess(['setup', '--profile', 'owned', '--home', home, '--dsh', dsh])
  assert.equal(refused.status, 2)
  assert.match(refused.stderr, /already exists and is not a DSH profile/)
  assert.equal(fs.readFileSync(keep, 'utf8'), 'keep-me\n', 'the refusal must leave the directory alone')
})

test('doctor fails when the installed pack has no skill files', async () => {
  const { home, workspace, dsh } = temp()
  assert.equal((await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])).status, 0)
  const clean = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.match(clean.stdout, /PASS skill-root/)

  fs.rmSync(path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack/presets'), { recursive: true, force: true })
  fs.mkdirSync(path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack/presets/lead/skills'), { recursive: true })

  const result = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.notEqual(result.status, 0)
  assert.match(result.stdout, /FAIL skill-root/)
  assert.match(result.stdout, /presets\/lead\/skills/)
})

test('doctor and list refuse a run set passed as the workspace', async () => {
  const { home, workspace, dsh } = temp()
  assert.equal((await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])).status, 0)
  const runSet = path.join(workspace, 'runs')
  fs.mkdirSync(path.join(runSet, 'case-a'), { recursive: true })
  fs.writeFileSync(path.join(runSet, '.bizsim.json'), '{}')

  const listed = await runCliInProcess(['list', '--workspace', runSet])
  assert.equal(listed.status, 2)
  assert.match(listed.stderr, /is a run set, not a project directory/)
  assert.ok(listed.stderr.includes(workspace), 'the refusal names the parent directory')

  const doctor = await runCliInProcess(['doctor', '--home', home, '--workspace', runSet, '--dsh', dsh, '--no-port'])
  assert.notEqual(doctor.status, 0)
  assert.match(doctor.stdout, /FAIL workspace/)
  assert.doesNotMatch(doctor.stdout, /runs\/runs/)
})

test('doctor fails when the installed pack has no presets tree at all', async () => {
  const { home, workspace, dsh } = temp()
  assert.equal((await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])).status, 0)
  fs.rmSync(path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack/presets'), { recursive: true, force: true })

  const result = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.notEqual(result.status, 0, 'an install with no preset tree must not pass doctor')
  assert.match(result.stdout, /FAIL skill-root/)
  assert.match(result.stdout, /no preset role/)
  assert.match(result.stdout, /dsh-bizsim-pack\/presets/)
})

test('doctor fails when a preset role keeps no skills directory', async () => {
  const { home, workspace, dsh } = temp()
  assert.equal((await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh])).status, 0)
  const presets = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack/presets')
  fs.rmSync(path.join(presets, 'lead/skills'), { recursive: true, force: true })
  fs.writeFileSync(path.join(presets, 'lead/preset.patch.yml'), '# patch without skills\n')

  const result = await runCliInProcess(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--no-port'])
  assert.notEqual(result.status, 0, 'a role without its skills directory must not pass doctor')
  assert.match(result.stdout, /FAIL skill-root/)
  assert.match(result.stdout, /presets\/lead/)
})

test('a valueless --port is a usage error, not port 1', async () => {
  const { home, workspace, dsh } = temp()
  const result = await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--port', '--dsh', dsh, '--json'], { DSH_HOME: '', DSH_BIN: '', BSIM_WORKSPACE: '' })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /--port must be a TCP port/)
  assert.equal(fs.existsSync(path.join(home, 'bizsim/setup.json')), false, 'a usage error must not write a record')
})

test('a version-changing upgrade is a doctor warning, not a failure', async () => {
  const { home, workspace, dsh } = temp()
  const installed = await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh, '--json'], { DSH_HOME: '' })
  assert.equal(installed.status, 0, installed.stderr)
  const packManifest = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack/package.json')
  const manifest = JSON.parse(fs.readFileSync(packManifest, 'utf8')) as ProfileManifestView
  fs.writeFileSync(packManifest, `${JSON.stringify({ ...manifest, version: '0.5.7' }, null, 2)}\n`)
  const doctor = await runCliInProcess(['doctor', '--home', home, '--profile', 'bizsim', '--workspace', workspace, '--dsh', dsh, '--no-port', '--json'], { DSH_HOME: '' })
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr)
  const payload = JSON.parse(doctor.stdout) as DoctorPayload
  assert.equal(payload.ok, true, 'a normal version upgrade is not a doctor failure')
  const digest = (payload.checks ?? []).find(check => check.id === 'setup-pack-digest')
  assert.ok(digest, 'doctor must report the setup-pack-digest check')
  assert.equal(digest.level, 'warning')
  assert.equal(digest.ok, false)
})

test('the doctor command setup prints for a no-workspace setup exits 0', async () => {
  // bizsim-lint-allow no-hardcoded-dev-port-in-tests: tests default port 3132 busy tolerance
  await withPortBusy(3132, async () => {
    const { home, dsh } = temp()
    const setup = await runCliInProcess(['setup', '--home', home, '--dsh', dsh], { DSH_HOME: '', BSIM_WORKSPACE: '' })
    assert.equal(setup.status, 0, setup.stderr)
    const printed = setup.stdout.split('\n').find(line => line.startsWith('bsim doctor'))
    assert.ok(printed, 'setup prints the verification command')
    const doctorArgs = printed.split(' ').slice(1).map(arg => arg.replace(/^'|'$/g, '').replace(/'\\''/g, "'"))
    // This test owns the busy port above; the printed command's port check is
    // covered by the explicit boundary case below, so run it with that check skipped.
    doctorArgs.push('--no-port')
    const doctor = await runCliInProcess(doctorArgs, { DSH_HOME: '', BSIM_WORKSPACE: '' })
    assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr)
    assert.doesNotMatch(printed, /--no-port/, 'the printed command must keep its own port check')
  })
})

test('doctor fails its explicit port check when 3132 is in use', async () => {
  // bizsim-lint-allow no-hardcoded-dev-port-in-tests: tests doctor default 3132 busy-port detection
  await withPortBusy(3132, async () => {
    const { home, workspace, dsh } = temp()
    const setup = await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh], { DSH_HOME: '' })
    assert.equal(setup.status, 0, setup.stderr)
    const doctor = bsim(['doctor', '--home', home, '--workspace', workspace, '--dsh', dsh, '--json'], { DSH_HOME: '' })
    assert.equal(doctor.status, 1, doctor.stdout + doctor.stderr)
    const payload = JSON.parse(doctor.stdout) as DoctorPayload
    const port = (payload.checks ?? []).find(check => check.id === 'port')
    assert.ok(port, 'doctor must report the port check')
    assert.equal(port.ok, false)
    assert.match(port.detail, /3132 is in use/)
  })
})

test('doctor uses the recorded dsh when no --dsh is given', async () => {
  const { home, workspace, dsh } = temp()
  const setup = await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh], { DSH_HOME: '' })
  assert.equal(setup.status, 0, setup.stderr)
  const printed = setup.stdout.split('\n').find(line => line.startsWith('bsim doctor'))
  assert.ok(printed, 'setup prints the verification command')
  assert.match(printed, /--dsh /, 'the printed doctor command carries the dsh it was set up with')
  const doctor = await runCliInProcess(['doctor', '--home', home, '--profile', 'bizsim', '--workspace', workspace, '--no-port', '--json'], { DSH_HOME: '', DSH_BIN: '' })
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr)
  const payload = JSON.parse(doctor.stdout) as DoctorPayload
  assert.equal((payload.checks ?? []).find(check => check.id === 'dsh')?.detail, '0.2.1-rc.2', 'the recorded fake host is the one probed')
})

test('a node-script host is printed and probed as the script', async () => {
  const { root, home, workspace } = temp()
  const script = path.join(root, 'host.mjs')
  fs.writeFileSync(script, "if (process.argv[2] === '--version') console.log('0.2.1-rc.2');\n", 'utf8')
  const setup = await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', script], { DSH_HOME: '' })
  assert.equal(setup.status, 0, setup.stderr)
  const record = JSON.parse(fs.readFileSync(path.join(home, 'bizsim/setup.json'), 'utf8')) as SetupFileView
  const doc = record.profiles?.bizsim
  assert.ok(doc, 'setup must record the bizsim profile')
  assert.equal(doc.dsh, process.execPath)
  assert.deepEqual(doc.dshArgs, [script])
  const printed = setup.stdout.split('\n').find(line => line.startsWith('bsim doctor'))
  assert.ok(printed, 'setup prints the verification command')
  assert.match(printed, new RegExp(`--dsh '${script.replaceAll('/', '\\/')}'`), 'the printed command names the script, not node')
  const doctor = await runCliInProcess(['doctor', '--home', home, '--profile', 'bizsim', '--workspace', workspace, '--no-port', '--json'], { DSH_HOME: '', DSH_BIN: '' })
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr)
  assert.equal((JSON.parse(doctor.stdout) as DoctorPayload).checks?.find(check => check.id === 'dsh')?.detail, '0.2.1-rc.2')
})

test('setup refuses a mismatched installed package name and bootstraps a missing shipped web profile', async () => {
  const { home, workspace, dsh } = temp()
  const installedManifest = path.join(home, 'profiles', 'bizsim', 'node_modules', 'dsh-bizsim-pack', 'package.json')
  fs.writeFileSync(installedManifest, `${JSON.stringify({ name: 'other-pack', version })}\n`, 'utf8')
  const mismatched = await runCliInProcess(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh], { DSH_HOME: '' })
  assert.notEqual(mismatched.status, 0)
  assert.match(mismatched.stderr, /installed package is other-pack, not dsh-bizsim-pack/)

  const missingWeb = await runCliInProcess(['setup', '--home', home, '--profile', 'web', '--workspace', workspace, '--dsh', dsh], { DSH_HOME: '' })
  assert.notEqual(missingWeb.status, 0)
  assert.match(missingWeb.stderr, /profile web was not created by DSH/)
})


