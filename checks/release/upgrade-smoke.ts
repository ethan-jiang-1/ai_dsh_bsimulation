#!/usr/bin/env node
/**
 * Release-only upgrade smoke: install an older pack, create a case, install the
 * current pack over it, and prove the old case fails closed until `accept-pack`,
 * then continues; `migrate-case` forks it; a new case works.
 *
 * Usage: tsx checks/release/upgrade-smoke.ts [--ref <git-ref>] [--keep]
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createVendorDshWrapper, makeRunner } from './smoke-run.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const pack = path.join(root, 'packages/bizsim-pack')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-upgrade-smoke-'))
const home = path.join(tmp, 'home')
const cases = path.join(tmp, 'cases')
const keep = process.argv.includes('--keep')
const refIndex = process.argv.indexOf('--ref')
const historicalRef = refIndex >= 0 ? (process.argv[refIndex + 1] ?? null) : null
if (refIndex >= 0 && (!historicalRef || historicalRef.startsWith('--'))) {
  throw new Error('--ref needs a git ref')
}

const run = makeRunner(root)
const dshWrapper = process.env.DSH_BIN || createVendorDshWrapper(root, tmp)

function result(file: string, args: readonly string[], env: NodeJS.ProcessEnv = {}, cwd = root): SpawnSyncReturns<string> {
  return spawnSync(file, [...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 300000,
    env: { ...process.env, NODE_V8_COVERAGE: '', ...env },
  })
}

function dsh(args: readonly string[], env: NodeJS.ProcessEnv): string {
  if (process.env.DSH_BIN) return run(process.env.DSH_BIN, args, env)
  return run(process.execPath, ['--import', 'tsx/esm', path.join(root, 'vendor/dsh/apps/cli/src/bin.ts'), ...args], env)
}

function setPackVersion(dir: string, version: string): void {
  const manifestFile = path.join(dir, 'package.json')
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')) as { version: string }
  manifest.version = version
  fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`)
}

interface PackPkg {
  name: string
  version: string
  main?: string | undefined
}

interface StateShape {
  run_id?: string
  session_id?: string | null
  agent_pack: { version: string; digest: string }
  pack_accept?: { digest: string }
  migrated_from?: { run_id: string }
}

try {
  const oldPack = path.join(tmp, 'old-pack')
  let oldManifest: PackPkg
  if (historicalRef) {
    const archive = path.join(tmp, 'old-source.tar')
    run('git', ['archive', '--format=tar', '--output', archive, historicalRef, 'packages/bizsim-pack'])
    fs.mkdirSync(oldPack, { recursive: true })
    run('tar', ['-xf', archive, '-C', tmp])
    fs.cpSync(path.join(tmp, 'packages/bizsim-pack'), oldPack, { recursive: true })
    oldManifest = JSON.parse(fs.readFileSync(path.join(oldPack, 'package.json'), 'utf8')) as PackPkg
  } else {
    fs.cpSync(pack, oldPack, {
      recursive: true,
      filter: source => !/[\\/]node_modules([\\/]|$)/.test(source) && !source.endsWith('.tgz'),
    })
    setPackVersion(oldPack, '0.0.9')
    const copiedPkg = JSON.parse(fs.readFileSync(path.join(oldPack, 'package.json'), 'utf8')) as PackPkg
    oldManifest = { name: 'dsh-bizsim-pack', version: '0.0.9', main: copiedPkg.main }
  }
  const currentManifest = JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8')) as PackPkg
  if ((oldManifest.main ?? '').startsWith('./lib/') && !fs.existsSync(path.join(oldPack, 'lib/index.js'))) {
    run(process.execPath, [path.join(root, 'tools/build/pack.ts'), '--pack-dir', oldPack], {}, root)
  }
  if ((currentManifest.main ?? '').startsWith('./lib/') && !fs.existsSync(path.join(pack, 'lib/index.js'))) {
    run(process.execPath, [path.join(root, 'tools/build/pack.ts'), '--pack-dir', pack], {}, root)
  }
  run('npm', ['pack', '--ignore-scripts', '--pack-destination', tmp], {}, oldPack)
  run('pnpm', ['pack', '--pack-destination', tmp], {}, pack)
  const oldTarball = path.join(tmp, `${oldManifest.name}-${oldManifest.version}.tgz`)
  const currentTarball = path.join(tmp, `${currentManifest.name}-${currentManifest.version}.tgz`)
  for (const tarball of [oldTarball, currentTarball]) {
    if (!fs.existsSync(tarball)) throw new Error(`missing tarball ${tarball}`)
  }

  const env = { DSH_HOME: home }
  dsh(['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], env)
  dsh(['plugin', '--profile', 'bizsim', 'add', `file:${oldTarball}`], env)
  const installed = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack')
  const cli = path.join(installed, 'scripts/bsim/cli.mjs')
  if (!fs.existsSync(cli)) throw new Error('old install has no bsim CLI')
  fs.mkdirSync(cases, { recursive: true })
  const oldUsesWorkspace = oldManifest.version === '0.0.9'
    || !/^0\.[012]\./.test(oldManifest.version)
  const oldCase = oldUsesWorkspace ? path.join(cases, 'runs', 'case-old') : path.join(cases, 'case-old')
  if (oldUsesWorkspace) {
    run(process.execPath, [
      cli, 'init', '--workspace', cases, '--slug', 'old',
      '--bp', path.join(root, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review',
    ])
  } else {
    run(process.execPath, [
      cli, 'init', oldCase, '--bp', path.join(root, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review',
    ])
  }
  const oldInitState = JSON.parse(fs.readFileSync(path.join(oldCase, 'state.json'), 'utf8')) as StateShape
  const oldDigest = oldInitState.agent_pack.digest

  dsh(['plugin', '--profile', 'bizsim', 'add', `file:${currentTarball}`], env)
  const installedPkg = JSON.parse(fs.readFileSync(path.join(installed, 'package.json'), 'utf8')) as PackPkg
  if (installedPkg.version !== currentManifest.version) {
    throw new Error(`upgrade installed ${installedPkg.version}, expected ${currentManifest.version}`)
  }
  const project = path.join(tmp, 'project')
  fs.mkdirSync(project, { recursive: true })
  const workspace = oldUsesWorkspace ? cases : project
  const doctor = run(process.execPath, [
    cli, 'doctor', '--home', home, '--profile', 'bizsim', '--workspace', workspace, '--no-port',
    '--dsh', dshWrapper,
  ])
  if (!/doctor: PASS/.test(doctor)) throw new Error(`doctor after upgrade did not PASS:\n${doctor}`)

  const oldStatus = result(process.execPath, [cli, 'status', oldCase])
  if (oldStatus.status !== 0) throw new Error(`old case status failed: ${oldStatus.stderr}`)
  if (!/agent pack mismatch/.test(oldStatus.stderr)) throw new Error('old case did not warn about pack mismatch')
  const oldState = JSON.parse(fs.readFileSync(path.join(oldCase, 'state.json'), 'utf8')) as StateShape
  if (oldState.agent_pack.digest !== oldDigest) throw new Error('old case identity was rewritten during upgrade')
  const advance = result(process.execPath, [cli, 'advance', oldCase, '--to', 'framed'])
  if (advance.status !== 2 || !/agent pack mismatch/.test(advance.stderr)) {
    throw new Error(`old case did not fail closed: ${String(advance.status)} ${advance.stderr}`)
  }

  const accepted = result(process.execPath, [cli, 'accept-pack', oldCase])
  if (accepted.status !== 0) throw new Error(`accept-pack failed: ${accepted.stderr}`)
  const packGate = result(process.execPath, [cli, 'check', oldCase, '--gate', 'pack'])
  if (packGate.status !== 0 || !/PASS pack/.test(packGate.stdout)) {
    throw new Error(`pack gate did not pass after accept-pack: ${packGate.stdout}${packGate.stderr}`)
  }
  const afterAccept = JSON.parse(fs.readFileSync(path.join(oldCase, 'state.json'), 'utf8')) as StateShape
  if (afterAccept.agent_pack.digest !== oldDigest) throw new Error('accept-pack rewrote the recorded identity')
  if (!afterAccept.pack_accept || !/^[a-f0-9]{64}$/.test(afterAccept.pack_accept.digest)) {
    throw new Error('accept-pack did not record the accepted identity')
  }
  const advanceAfterAccept = result(process.execPath, [cli, 'advance', oldCase, '--to', 'framed'])
  if (/agent pack mismatch/.test(advanceAfterAccept.stderr)) {
    throw new Error('accept-pack did not unblock the old case')
  }

  const migrated = path.join(workspace, 'runs', 'case-migrated')
  run(process.execPath, [cli, 'migrate-case', oldCase, migrated])
  const migratedState = JSON.parse(fs.readFileSync(path.join(migrated, 'state.json'), 'utf8')) as StateShape
  if (migratedState.run_id !== 'case-migrated') throw new Error('migrated case has the wrong run_id')
  if (migratedState.session_id !== null) throw new Error('migrated case kept the old session')
  if (migratedState.migrated_from?.run_id !== 'case-old') throw new Error('migrated case lost provenance')
  const migratedStatus = result(process.execPath, [cli, 'status', migrated])
  if (migratedStatus.status !== 0) throw new Error(`migrated case status failed: ${migratedStatus.stderr}`)
  if (/run manual does not match the pack/.test(migratedStatus.stderr)) {
    throw new Error(`migrated case emitted manual drift warning: ${migratedStatus.stderr}`)
  }

  const newCase = path.join(workspace, 'runs', 'case-new')
  run(process.execPath, [
    cli, 'init', '--workspace', workspace, '--slug', 'new',
    '--bp', path.join(root, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review',
  ])
  const newState = JSON.parse(fs.readFileSync(path.join(newCase, 'state.json'), 'utf8')) as StateShape
  if (newState.agent_pack.version !== currentManifest.version) throw new Error('new case did not record the upgraded pack')
  const status = result(process.execPath, [cli, 'status', newCase])
  if (status.status !== 0 || !status.stdout.includes('case-new')) throw new Error('new case is not readable')
  process.stdout.write(
    `upgrade smoke: PASS (${oldManifest.version} -> ${currentManifest.version}, `
    + 'accept-pack continued, migrate-case forked, new case ok)\n',
  )
} finally {
  if (!keep) fs.rmSync(tmp, { recursive: true, force: true })
  else process.stdout.write(`upgrade smoke: kept ${tmp}\n`)
}
