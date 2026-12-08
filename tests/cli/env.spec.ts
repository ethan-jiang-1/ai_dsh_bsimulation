import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  DEFAULT_PORT,
  dshInvocation,
  dshVersion,
  profileManifest,
  expandHome,
  inside,
  isGlobalHome,
  readSetup,
  readSetupRegistry,
  removeSetup,
  resolveHome,
  resolveSetupProfile,
  setupProfiles,
  writeProfilePatch,
  writeSetup,
} from '../../packages/bizsim-pack/scripts/bsim/env.ts'

/** The written registry row this suite reads back. */
interface RegistryJson {
  profiles: Record<string, { profile: string }>
}

function home() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-env-'))
}

function record(profile = 'bizsim', overrides = {}) {
  return {
    home: '/tmp/home',
    profile,
    casesRoot: '/tmp/cases',
    workspaceDocuments: '/tmp/workspace',
    binDir: '/tmp/bin',
    installSpec: 'file:/tmp/pack',
    port: DEFAULT_PORT,
    pack: { name: 'dsh-bizsim-pack', version: '0.1.6', digest: 'a'.repeat(64) },
    ...overrides,
  }
}

function writeRegistry(dir: string, value: unknown) {
  fs.mkdirSync(path.join(dir, 'bizsim'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'bizsim/setup.json'), `${JSON.stringify(value, null, 2)}\n`)
}

test('resolveHome follows flags, env, and the default', () => {
  const dir = home()
  assert.equal(resolveHome({ home: dir }), path.resolve(dir))
  const previousHome = process.env.DSH_HOME
  const previousBsim = process.env.BSIM_HOME
  try {
    process.env.DSH_HOME = dir
    delete process.env.BSIM_HOME
    assert.equal(resolveHome({}), path.resolve(dir))
    process.env.BSIM_HOME = path.join(dir, 'bsim')
    assert.equal(resolveHome({}), path.resolve(dir, 'bsim'))
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    if (previousBsim === undefined) delete process.env.BSIM_HOME
    else process.env.BSIM_HOME = previousBsim
  }
  assert.equal(expandHome('~'), path.resolve(os.homedir()))
  assert.equal(expandHome('~nobody'), '~nobody')
  assert.equal(isGlobalHome(path.join(os.homedir(), '.dsh')), true)
  assert.equal(isGlobalHome(path.join(os.homedir(), '.dsh', 'nested')), true)
  assert.equal(isGlobalHome(path.join(os.homedir(), '.dsh2')), false)
  assert.equal(isGlobalHome(dir), false)
})

test('setup registry accepts schema 1 and schema 2 and names invalid records', () => {
  const dir = home()
  const one = record()
  writeRegistry(dir, { schema: 1, ...one })
  const legacy = readSetupRegistry(dir)
  assert.equal(legacy?.schema, 1)
  assert.deepEqual(setupProfiles(dir).map(row => row.profile), ['bizsim'])

  writeRegistry(dir, { schema: 2, profiles: { bizsim: one, other: record('other') } })
  const registry = readSetupRegistry(dir)
  assert.equal(registry?.schema, 2)
  assert.deepEqual(setupProfiles(dir).map(row => row.profile), ['bizsim', 'other'])
  assert.equal(readSetup(dir, 'other')?.profile, 'other')
  assert.equal(resolveSetupProfile(dir, null), 'bizsim')

  const invalid: [unknown, RegExp][] = [
    [[], /expected an object/],
    [{ schema: 3 }, /unsupported schema/],
    [{ schema: 2 }, /needs a profiles object/],
    [{ schema: 2, profiles: { 'bad/key': one } }, /invalid profile key/],
    [{ schema: 2, profiles: { other: one } }, /does not name that profile/],
    [{ schema: 2, profiles: { bizsim: record('bizsim', { port: 0 }) } }, /port must be an integer/],
    [{ schema: 2, profiles: { bizsim: record('bizsim', { pack: { name: 'x' } }) } }, /pack must name/],
    [{ schema: 2, profiles: { bizsim: record('bizsim', { profileMode: 'other' }) } }, /profileMode/],
    [{ schema: 2, profiles: { bizsim: record('bizsim', { workspaceConfined: 'yes' }) } }, /workspaceConfined/],
    [{ schema: 2, profiles: { bizsim: record('bizsim', { dshArgs: [1] }) } }, /dshArgs/],
  ]
  for (const [value, pattern] of invalid) {
    writeRegistry(dir, value)
    assert.throws(() => readSetupRegistry(dir), pattern)
  }
})

test('a setup registry keeps a record for a prototype-key profile name', () => {
  const dir = home()
  const names = ['__proto__', 'constructor', 'toString']
  for (const name of names) {
    assert.equal(writeSetup(dir, record(name)).profile, name)
    const raw = JSON.parse(fs.readFileSync(path.join(dir, 'bizsim/setup.json'), 'utf8')) as RegistryJson
    assert.ok(Object.hasOwn(raw.profiles, name), `${name} is not an own key in the written registry`)
    assert.equal(raw.profiles?.[name]?.profile, name)
    const readBack = readSetupRegistry(dir)
    assert.ok(readBack?.schema === 2, 'the registry must stay schema 2')
    assert.ok(Object.hasOwn(readBack.profiles, name), `${name} is not an own key when read back`)
    assert.equal(readSetup(dir, name)?.profile, name)
  }
  assert.deepEqual(setupProfiles(dir).map(row => row.profile).sort(), [...names].sort())
  for (const name of names) {
    assert.deepEqual(removeSetup(dir, name).removed, [name])
    assert.equal(readSetup(dir, name), null, `${name} survived removeSetup`)
  }
  assert.equal(fs.existsSync(path.join(dir, 'bizsim/setup.json')), false)
})

test('removeSetup removes one profile, all profiles, or reports nothing', () => {
  const dir = home()
  assert.deepEqual(removeSetup(dir, undefined).removed, [])
  writeRegistry(dir, { schema: 2, profiles: { bizsim: record(), other: record('other') } })
  assert.deepEqual(removeSetup(dir, undefined).removed, ['*'])
  writeRegistry(dir, { schema: 2, profiles: { bizsim: record(), other: record('other') } })
  assert.deepEqual(removeSetup(dir, 'missing').removed, [])
  assert.deepEqual(removeSetup(dir, 'other').removed, ['other'])
  const afterRemove = readSetupRegistry(dir)
  assert.ok(afterRemove?.schema === 2, 'the registry must stay schema 2')
  assert.deepEqual(Object.keys(afterRemove.profiles), ['bizsim'])
  assert.deepEqual(removeSetup(dir, 'bizsim').removed, ['bizsim'])
  assert.equal(fs.existsSync(path.join(dir, 'bizsim/setup.json')), false)
})

test('dshInvocation distinguishes ts, mjs, and a bare command', () => {
  // The pack ships no TypeScript loader: a .ts source CLI is refused, not guessed at.
  assert.throws(() => dshInvocation({ dsh: 'dsh.ts' }), /TypeScript loader.*dsh\.ts/s)
  assert.deepEqual(dshInvocation({ dsh: 'dsh.mjs' }).args, ['dsh.mjs'])
  assert.deepEqual(dshInvocation({ dsh: 'dsh' }), { file: 'dsh', args: [] })
  assert.equal(inside('/a', '/a/b'), true)
  assert.equal(inside('/a', '/a'), true)
  assert.equal(inside('/a', '/b'), false)
})


test('missing setup/profile values return empty instead of throwing', () => {
  const dir = home()
  assert.deepEqual(setupProfiles(dir), [])
  assert.equal(profileManifest(dir, 'bizsim'), null)
  assert.equal(dshVersion({ file: path.join(dir, 'missing-dsh'), args: [] }), null)

  const patchPath = path.join(dir, 'profiles', 'bizsim', 'cordis.patch.yml')
  writeProfilePatch(patchPath, 'services: {}\n')
  assert.equal(fs.readFileSync(patchPath, 'utf8'), 'services: {}\n')

  writeRegistry(dir, { schema: 2, profiles: { bizsim: record() } })
  fs.writeFileSync(path.join(dir, 'bizsim', 'keep.txt'), 'keep')
  assert.deepEqual(removeSetup(dir, undefined).removed, ['*'])
  assert.equal(fs.existsSync(path.join(dir, 'bizsim', 'keep.txt')), true)
})
