import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const PACK = path.join(ROOT, 'packages/bizsim-pack')

function run(command: string, args: string[], env: NodeJS.ProcessEnv, cwd = ROOT) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8', timeout: 180000, maxBuffer: 64 * 1024 * 1024 })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${path.basename(command)} ${args.join(' ')} failed (${result.status})\n${result.stdout ?? ''}\n${result.stderr ?? ''}`)
  }
  return result
}

test('the packed tarball installs into a clean profile and exposes bsim', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-entry-'))
  const home = path.join(tmp, 'home')
  try {
    run('pnpm', ['pack', '--pack-destination', tmp], process.env, PACK)
    const manifest = JSON.parse(fs.readFileSync(path.join(PACK, 'package.json'), 'utf8')) as { name: string; version: string }
    const tarball = path.join(tmp, `${manifest.name}-${manifest.version}.tgz`)
    assert.ok(fs.existsSync(tarball), `pack did not produce ${tarball}`)

    const source = process.env.DSH_BIN ? [] : ['--import', 'tsx/esm', path.join(ROOT, 'vendor/dsh/apps/cli/src/bin.ts')]
    const dsh = (args: string[]) => run(
      process.env.DSH_BIN ?? process.execPath,
      [...source, ...args],
      { ...process.env, DSH_HOME: home },
    )
    dsh(['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'])
    dsh(['plugin', '--profile', 'bizsim', 'add', `file:${tarball}`])

    const installed = path.join(home, 'profiles/bizsim/node_modules', manifest.name)
    const cli = path.join(installed, 'scripts/bsim/cli.mjs')
    assert.ok(fs.existsSync(cli), 'installed tarball has no bsim CLI')
    const help = run(process.execPath, [cli, '--help'], { ...process.env, DSH_HOME: home })
    assert.match(help.stdout, /Usage:\s*bsim|bsim — BizSim run CLI/)

    // DSH 0.3.0 config-schema inspection: must emit valid Draft 2020-12 JSON without any BizSim patch load errors.
    // Upstream currently exits 1 when preset carriers or non-Schemastery Standard-Schema entries yield `complete: false`.
    const schemaRun = spawnSync(
      process.env.DSH_BIN ?? process.execPath,
      [...source, '--profile', 'bizsim', '--dump-config-schema'],
      { cwd: ROOT, env: { ...process.env, DSH_HOME: home }, encoding: 'utf8', timeout: 180000, maxBuffer: 64 * 1024 * 1024 },
    )
    if (schemaRun.error) throw schemaRun.error
    assert.ok(schemaRun.status === 0 || schemaRun.status === 1, `unexpected --dump-config-schema exit status ${schemaRun.status}\n${schemaRun.stderr ?? ''}`)
    assert.doesNotMatch(schemaRun.stderr ?? '', /patch:\s*entry\s+[^\n]*not found/i, `--dump-config-schema stderr must have zero patch-not-found warnings:\n${schemaRun.stderr ?? ''}`)
    const schemaDoc = JSON.parse(schemaRun.stdout ?? '') as {
      $schema?: string
      'x-cordis'?: { complete?: unknown; entries?: Array<{ id?: string; status?: string }> }
    }
    assert.equal(schemaDoc.$schema, 'https://json-schema.org/draft/2020-12/schema')
    assert.equal(typeof schemaDoc['x-cordis']?.complete, 'boolean')
    const entries = schemaDoc['x-cordis']?.entries ?? []
    assert.ok(Array.isArray(entries) && entries.length > 0, 'x-cordis.entries must be a non-empty array')
    const bizsimEntry = entries.find(entry => entry?.id === 'bizsim-hitl-answerer')
    assert.ok(bizsimEntry, 'x-cordis.entries must include mounted bizsim-hitl-answerer entry')
    assert.notEqual(bizsimEntry.status, 'error', `bizsim-hitl-answerer status must not be error: ${JSON.stringify(bizsimEntry)}`)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
