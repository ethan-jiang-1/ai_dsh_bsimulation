#!/usr/bin/env node
/**
 * Release-only tag smoke: extract the pack from a tag, pack it, install it into
 * a temporary profile, and prove the installed tag actually exposes `bsim`.
 *
 * Usage: tsx checks/release/tag-smoke.ts <tag>
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { makeRunner } from './smoke-run.ts'
import { readPackArchive } from './tag-archive.ts'
import { assertSingleWriter } from './single-writer.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const tag = process.argv[2]
if (!tag) {
  console.error('usage: tsx checks/release/tag-smoke.ts <tag>')
  process.exit(2)
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-tag-smoke-'))
const home = path.join(tmp, 'home')
const run = makeRunner(root)

function dsh(args: readonly string[], env: NodeJS.ProcessEnv): string {
  if (process.env.DSH_BIN) return run(process.env.DSH_BIN, args, env)
  return run(process.execPath, ['--import', 'tsx/esm', path.join(root, 'vendor/dsh/apps/cli/src/bin.ts'), ...args], env)
}

try {
  const source = path.join(tmp, 'source')
  fs.mkdirSync(source, { recursive: true })
  const archive = readPackArchive(tag, { cwd: root })
  const extracted = spawnSync('tar', ['-x', '-C', source], { input: archive, encoding: 'utf8' })
  if (extracted.status !== 0) throw new Error(`git archive extract failed: ${extracted.stderr.trim()}`)
  const pack = path.join(source, 'packages/bizsim-pack')
  // `readPackArchive` carries the pack subtree only. The build still needs the
  // vendor tree the tag pins and the workspace dependency tree; reconstruct the
  // first from the submodule and link the second, so the historical source is
  // built against its own DSH rather than whatever the checkout has today.
  const vendorDir = path.join(source, 'vendor/dsh')
  fs.mkdirSync(vendorDir, { recursive: true })
  const vendorSHA = execFileSync('git', ['ls-tree', tag, 'vendor/dsh'], {
    cwd: root,
    encoding: 'utf8',
  }).trim().split(/\s+/)[2]
  if (!vendorSHA) throw new Error(`tag ${tag} has no vendor/dsh gitlink`)
  const vendorArchive = execFileSync('git', ['-C', path.join(root, 'vendor/dsh'), 'archive', vendorSHA], {
    cwd: root,
    encoding: 'buffer',
    maxBuffer: 512 * 1024 * 1024,
  })
  const vendorExtract = spawnSync('tar', ['-x', '-C', vendorDir], { input: vendorArchive })
  if (vendorExtract.status !== 0) {
    throw new Error(`tag ${tag} pins vendor ${vendorSHA}, which this checkout cannot archive: ${vendorExtract.stderr.toString().trim() || 'tar failed'}`)
  }
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(source, 'node_modules'), 'dir')
  fs.mkdirSync(path.join(source, 'runtime/cache'), { recursive: true })
  const manifest = JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8')) as {
    name: string
    version: string
    main?: string
  }
  if (manifest.version !== tag.replace(/^v/, '')) throw new Error(`tag ${tag} has pack version ${manifest.version}`)
  if ((manifest.main ?? '').startsWith('./lib/')) {
    run(process.execPath, [path.join(root, 'tools/build/pack.ts'), '--pack-dir', pack], {}, root)
  }

  // The extracted tag is a historical tree without node_modules; the build
  // above used the repository toolchain. Do not re-run the pack lifecycle here:
  // `prepack --check` would need devDependencies this tree intentionally lacks.
  run('pnpm', ['pack', '--config.ignore-scripts=true', '--pack-destination', tmp], {}, pack)
  const tarball = path.join(tmp, `${manifest.name}-${manifest.version}.tgz`)
  if (!fs.existsSync(tarball)) throw new Error(`pnpm pack from tag ${tag} produced no tarball`)

  const env = { DSH_HOME: home }
  dsh(['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], env)
  dsh(['plugin', '--profile', 'bizsim', 'add', `file:${tarball}`], env)
  const installed = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack')
  const cli = path.join(installed, 'scripts/bsim/cli.mjs')
  if (!fs.existsSync(cli)) throw new Error(`tag ${tag} installed without scripts/bsim/cli.mjs`)
  const bp = path.join(tmp, 'single-writer-bp.md')
  fs.writeFileSync(bp, '# Test BP\n\nA minimal business plan for the installed-writer smoke.\n')
  assertSingleWriter({
    cli,
    workspace: path.join(tmp, 'single-writer-project'),
    bp,
    cwd: root,
  })
  const help = run(process.execPath, [cli, '--help'])
  if (!/bsim — BizSim run CLI|Usage:\s*bsim/.test(help)) throw new Error(`tag ${tag} bsim --help did not mount`)
  process.stdout.write(`tag smoke: PASS (${tag}, ${manifest.version})\n`)
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
