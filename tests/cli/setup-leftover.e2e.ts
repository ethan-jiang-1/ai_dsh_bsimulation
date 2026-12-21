import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { bsim, ROOT } from '../helpers/run.ts'
import { tempDir } from '../helpers/paths.ts'

const PACK = path.join(ROOT, 'packages/bizsim-pack')
const version = (JSON.parse(fs.readFileSync(path.join(PACK, 'package.json'), 'utf8')) as { version: string }).version

/** A web profile on disk with the pack installed as a layer. */
function makeProfile(home: string, profile = 'bizsim'): void {
  const dir = path.join(home, 'profiles', profile)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'package.json'), `${JSON.stringify({
    name: `dsh-profile-${profile}`,
    private: true,
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'dsh-bizsim-pack'] } },
    dependencies: { 'dsh-bizsim-pack': `file:${PACK}` },
  }, null, 2)}\n`)
  const installed = path.join(dir, 'node_modules', 'dsh-bizsim-pack')
  fs.mkdirSync(path.join(installed, 'scripts', 'bsim'), { recursive: true })
  fs.writeFileSync(path.join(installed, 'package.json'), `${JSON.stringify({ name: 'dsh-bizsim-pack', version })}\n`)
  fs.writeFileSync(path.join(installed, 'scripts', 'bsim', 'cli.mjs'), '#!/usr/bin/env node\n')
  fs.mkdirSync(path.join(installed, 'presets', 'lead', 'skills', 'intake'), { recursive: true })
  fs.writeFileSync(path.join(installed, 'presets', 'lead', 'skills', 'intake', 'SKILL.md'), '# intake\n')
  fs.writeFileSync(path.join(dir, 'cordis.patch.yml'), '')
}

function fakeDsh(root: string): string {
  const file = path.join(root, 'dsh')
  fs.writeFileSync(file, '#!/bin/sh\nif [ "$1" = "--version" ]; then echo 0.2.1-rc.2; exit 0; fi\nexit 0\n')
  fs.chmodSync(file, 0o755)
  return file
}

test('a failed setup removes a workspace it created', () => {
  const root = tempDir('bsim-setup-leftover-')
  const home = path.join(root, 'home')
  const workspace = path.join(root, 'new-workspace')
  const dsh = fakeDsh(root)
  fs.mkdirSync(home, { recursive: true, mode: 0o700 })
  makeProfile(home)

  // The setup record is written under `$DSH_HOME/bizsim`. A symlink there makes
  // the final write fail after `--create` has already made the workspace.
  const elsewhere = path.join(root, 'elsewhere')
  fs.mkdirSync(elsewhere)
  fs.symlinkSync(elsewhere, path.join(home, 'bizsim'))

  const result = bsim(
    ['setup', '--home', home, '--workspace', workspace, '--create', '--dsh', dsh, '--json'],
    { DSH_HOME: '', DSH_BIN: '', BSIM_WORKSPACE: '' },
  )
  assert.equal(result.status, 2, result.stdout + result.stderr)
  assert.match(result.stderr, /symbolic link/)
  assert.equal(fs.existsSync(workspace), false, 'a failed setup left the workspace it created')
  assert.equal(fs.existsSync(path.join(elsewhere, 'setup.json')), false, 'a failed setup wrote a record through the link')
})

test('a successful setup keeps the workspace it created and records it', () => {
  const root = tempDir('bsim-setup-leftover-')
  const home = path.join(root, 'home')
  const workspace = path.join(root, 'new-workspace')
  const dsh = fakeDsh(root)
  fs.mkdirSync(home, { recursive: true, mode: 0o700 })
  makeProfile(home)

  const result = bsim(
    ['setup', '--home', home, '--workspace', workspace, '--create', '--dsh', dsh, '--json'],
    { DSH_HOME: '', DSH_BIN: '', BSIM_WORKSPACE: '' },
  )
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.equal(fs.existsSync(workspace), true)
  const registry = JSON.parse(fs.readFileSync(path.join(home, 'bizsim/setup.json'), 'utf8')) as {
    profiles?: Record<string, { workspace?: { path?: string } }>
  }
  assert.equal(registry.profiles?.bizsim?.workspace?.path, fs.realpathSync(workspace))
})
