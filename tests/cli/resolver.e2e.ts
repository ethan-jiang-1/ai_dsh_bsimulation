import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { bsim, ROOT } from '../helpers/run.ts'

/** The state.json fields this suite mutates and reads. */
interface StateFile {
  created_with: string
  agent_pack: { version?: string }
  pack_accept: { version?: string; digest?: string; accepted_at?: string } | null
}

/** What the resolver contract line names for one run. */
interface WhichResult {
  branch: string
  recorded: string | null
  cli: string
}

const PACK = path.join(ROOT, 'packages/bizsim-pack')
const posix = process.platform !== 'win32'

/**
 * A run created by the real init, inside a tree that also holds a pack checkout —
 * the shape a dev run has, and the shape that made the two resolvers disagree.
 */
function repoShapedRun() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-resolver-'))
  const workspace = path.join(root, 'project')
  fs.mkdirSync(path.join(workspace, 'packages'), { recursive: true })
  const link = path.join(workspace, 'packages', 'bizsim-pack')
  fs.symlinkSync(PACK, link, 'dir')
  const created = bsim(['init', '--workspace', workspace, '--slug', 'probe', '--bp', path.join(ROOT, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review'])
  assert.equal(created.status, 0, created.stderr)
  return { root, run: path.join(workspace, 'runs/case-probe') }
}

function stubBin(root: string): string {
  const dir = path.join(root, 'stubbin')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, 'bsim')
  fs.writeFileSync(file, '#!/usr/bin/env sh\necho "STUB-PACK $*"\n', { mode: 0o755 })
  return dir
}

/** Run one resolver with a controlled PATH; returns its single output line. */
function resolve(
  run: string,
  resolver: 'shell' | 'mjs',
  { pathPrefix = '', bsimPack = '', dshHome = '' }: { pathPrefix?: string; bsimPack?: string; dshHome?: string } = {},
): WhichResult {
  const env = {
    ...process.env,
    DSH_HOME: dshHome,
    PATH: [pathPrefix, path.dirname(process.execPath), '/usr/bin', '/bin', '/usr/local/bin'].filter(Boolean).join(path.delimiter),
    BSIM_PACK: bsimPack,
  }
  const command: [string, string[]] = resolver === 'shell'
    ? [path.join(run, 'bin/bsim'), ['--which']]
    : [process.execPath, [path.join(run, 'bin/bsim.mjs'), '--which']]
  const result = spawnSync(command[0], command[1], { encoding: 'utf8', env })
  assert.equal(result.status, 0, `${resolver} --which failed: ${result.stderr}`)
  const lines = result.stdout.trim().split('\n')
  assert.equal(lines.length, 1, `${resolver} --which printed ${lines.length} lines`)
  const match = /^bsim: branch=([A-Z_]+)(?: recorded=(\S+))? cli=(.+)$/.exec(lines[0] ?? '')
  assert.ok(match, `${resolver} --which line is not the contract: ${lines[0]}`)
  return { branch: match[1] ?? '', recorded: match[2] ?? null, cli: match[3] ?? '' }
}

test('both resolvers name the same branch for each condition', { skip: !posix }, () => {
  const { root, run } = repoShapedRun()
  const stub = stubBin(root)

  for (const condition of [
    { name: 'PATH', options: { pathPrefix: stub }, expected: 'PATH' },
    { name: 'BSIM_PACK', options: { pathPrefix: stub, bsimPack: PACK }, expected: 'BSIM_PACK' },
  ]) {
    const fromShell = resolve(run, 'shell', condition.options)
    const fromMjs = resolve(run, 'mjs', condition.options)
    assert.equal(fromShell.branch, condition.expected, `shell branch for ${condition.name}`)
    assert.equal(fromMjs.branch, fromShell.branch, `the two resolvers disagree for ${condition.name}`)
    // The paths can differ by a symlinked prefix (/var vs /private/var); the file must not.
    assert.equal(fs.realpathSync(fromMjs.cli), fs.realpathSync(fromShell.cli), `different file for ${condition.name}`)
  }
})

/**
 * The checkout-shaped tree from `repoShapedRun()` still holds a pack; a user project
 * must not. Both resolvers have to refuse rather than fall back to that layout.
 */
test('a checkout-shaped workspace is not a resolver branch', { skip: !posix }, () => {
  const { run } = repoShapedRun()
  for (const resolver of ['shell', 'mjs'] as const) {
    const env = {
      ...process.env,
      DSH_HOME: '',
      BSIM_PACK: '',
      PATH: [path.dirname(process.execPath), '/usr/bin', '/bin'].join(path.delimiter),
    }
    const command: [string, string[]] = resolver === 'shell'
      ? [path.join(run, 'bin/bsim'), ['--which']]
      : [process.execPath, [path.join(run, 'bin/bsim.mjs'), '--which']]
    const result = spawnSync(command[0], command[1], { encoding: 'utf8', env })
    assert.notEqual(result.status, 0, `${resolver} must not resolve through the checkout`)
    assert.doesNotMatch(`${result.stdout}${result.stderr}`, /REPO_FALLBACK/, `${resolver} still names the checkout branch`)
    assert.match(`${result.stdout}${result.stderr}`, /BSIM_PACK|install the pack/i, `${resolver} failure is not the guidance`)
  }
})

test('the installed pack the case records wins over PATH', { skip: !posix }, () => {
  const { root, run } = repoShapedRun()
  const stub = stubBin(root)
  const home = path.join(root, 'home')
  const recorded = (JSON.parse(fs.readFileSync(path.join(run, 'state.json'), 'utf8')) as StateFile).created_with.replace('dsh-bizsim-pack@', '')
  const installed = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack')
  fs.mkdirSync(path.join(installed, 'scripts/bsim'), { recursive: true })
  fs.writeFileSync(path.join(installed, 'package.json'), JSON.stringify({ name: 'dsh-bizsim-pack', version: recorded }))
  fs.writeFileSync(path.join(installed, 'scripts/bsim/cli.mjs'), '#!/usr/bin/env node\n')
  for (const resolver of ['shell', 'mjs'] as const) {
    const resolved = resolve(run, resolver, { pathPrefix: stub, dshHome: home })
    assert.equal(resolved.branch, 'INSTALLED_PACK', `${resolver} branch`)
    assert.equal(resolved.recorded, `dsh-bizsim-pack@${recorded}`, `${resolver} names the record`)
    assert.equal(fs.realpathSync(resolved.cli), fs.realpathSync(path.join(installed, 'scripts/bsim/cli.mjs')))
  }
})

test('a recorded version no installed pack matches refuses', { skip: !posix }, () => {
  const { root, run } = repoShapedRun()
  const stub = stubBin(root)
  const home = path.join(root, 'home')
  const other = path.join(home, 'profiles/other/node_modules/dsh-bizsim-pack')
  fs.mkdirSync(path.join(other, 'scripts/bsim'), { recursive: true })
  fs.writeFileSync(path.join(other, 'package.json'), JSON.stringify({ name: 'dsh-bizsim-pack', version: '0.0.0' }))
  fs.writeFileSync(path.join(other, 'scripts/bsim/cli.mjs'), '#!/usr/bin/env node\n')
  const recorded = (JSON.parse(fs.readFileSync(path.join(run, 'state.json'), 'utf8')) as StateFile).created_with.replace('dsh-bizsim-pack@', '')
  for (const resolver of ['shell', 'mjs'] as const) {
    const env = { ...process.env, DSH_HOME: home, BSIM_PACK: '', PATH: [stub, path.dirname(process.execPath), '/usr/bin', '/bin'].join(path.delimiter) }
    const command: [string, string[]] = resolver === 'shell'
      ? [path.join(run, 'bin/bsim'), ['--which']]
      : [process.execPath, [path.join(run, 'bin/bsim.mjs'), '--which']]
    const result = spawnSync(command[0], command[1], { encoding: 'utf8', env })
    assert.notEqual(result.status, 0, `${resolver} must refuse a mismatch`)
    assert.match(`${result.stdout}${result.stderr}`, new RegExp(recorded.replaceAll('.', '\\.')), `${resolver} names the recorded version`)
    assert.match(`${result.stdout}${result.stderr}`, /other@0\.0\.0|0\.0\.0/, `${resolver} names the found version`)
  }
})

test('the shell wrapper hands off on PATH without node', { skip: !posix }, () => {
  const { root, run } = repoShapedRun()
  const stub = stubBin(root)
  // `/bin` has the shell the stub needs, not node (which lives in a node dir).
  const env = { ...process.env, DSH_HOME: '', BSIM_PACK: '', PATH: [stub, '/bin'].join(path.delimiter) }
  const result = spawnSync(path.join(run, 'bin/bsim'), ['--which'], { encoding: 'utf8', env })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout.trim(), /^bsim: branch=PATH cli=.+bsim$/)
})

test('PATH wins when no profile pack matches the record', { skip: !posix }, () => {
  const { root, run } = repoShapedRun()
  const stub = stubBin(root)
  const resolved = resolve(run, 'shell', { pathPrefix: stub })
  assert.equal(resolved.branch, 'PATH')
  assert.equal(resolved.cli, path.join(stub, 'bsim'))
})

test('the CLI answers DIRECT when nothing resolved it', () => {
  const result = spawnSync(process.execPath, [path.join(PACK, 'scripts/bsim/cli.mjs'), '--which'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout.trim(), /^bsim: branch=DIRECT cli=.+cli\.mjs$/)
})

test('BSIM_CLI_FORCE_LIB=1 executes cli.mjs via compiled lib/bsim-cli.js in bare Node', () => {
  const env = { ...process.env, BSIM_CLI_FORCE_LIB: '1' }
  const whichRes = spawnSync(process.execPath, [path.join(PACK, 'scripts/bsim/cli.mjs'), '--which'], {
    encoding: 'utf8',
    env,
  })
  assert.equal(whichRes.status, 0, whichRes.stderr)
  assert.match(whichRes.stdout.trim(), /^bsim: branch=DIRECT cli=.+scripts[\\/]bsim[\\/]cli\.mjs$/)

  const helpRes = spawnSync(process.execPath, [path.join(PACK, 'scripts/bsim/cli.mjs'), '--help'], {
    encoding: 'utf8',
    env,
  })
  assert.equal(helpRes.status, 0, helpRes.stderr)
  assert.match(helpRes.stdout, /bsim — BizSim run CLI/)
})

test('--which reads no run and creates no file', { skip: !posix }, () => {
  const { run } = repoShapedRun()
  const before = fs.readdirSync(run).sort()
  resolve(run, 'shell', { bsimPack: PACK })
  resolve(run, 'mjs', { bsimPack: PACK })
  assert.deepEqual(fs.readdirSync(run).sort(), before)
})

test('run-local bin/bsim honors state.pack_accept.version after upgrade without BSIM_PACK', { skip: !posix }, () => {
  const { root, run } = repoShapedRun()
  const stub = stubBin(root)
  const home = path.join(root, 'home')
  const statePath = path.join(run, 'state.json')
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as StateFile
  state.created_with = 'dsh-bizsim-pack@0.5.6'
  state.agent_pack = { ...state.agent_pack, version: '0.5.6' }
  state.pack_accept = { version: '0.5.7', digest: 'a'.repeat(64), accepted_at: '2026-12-03T00:00:00.000Z' }
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`)

  const upgraded = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack')
  fs.mkdirSync(path.join(upgraded, 'scripts/bsim'), { recursive: true })
  fs.writeFileSync(path.join(upgraded, 'package.json'), JSON.stringify({ name: 'dsh-bizsim-pack', version: '0.5.7' }))
  fs.writeFileSync(path.join(upgraded, 'scripts/bsim/cli.mjs'), '#!/usr/bin/env node\n')

  for (const resolver of ['shell', 'mjs'] as const) {
    const resolved = resolve(run, resolver, { pathPrefix: stub, dshHome: home })
    assert.equal(resolved.branch, 'INSTALLED_PACK', `${resolver} must resolve accepted pack version`)
    assert.equal(resolved.recorded, 'dsh-bizsim-pack@0.5.7', `${resolver} names accepted pack version`)
    assert.equal(fs.realpathSync(resolved.cli), fs.realpathSync(path.join(upgraded, 'scripts/bsim/cli.mjs')))
  }
})
