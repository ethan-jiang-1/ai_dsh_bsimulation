import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { bundlePatchProblems } from '../../../packages/bizsim-pack/scripts/bsim/commands/doctor.ts'
import type { PackageManifestJson } from '../../../packages/bizsim-pack/scripts/bsim/env.ts'
import { write } from '../../helpers/paths.ts'
import { tempRoot } from '../../helpers/paths.ts'

function manifest(patch: readonly unknown[] | undefined): PackageManifestJson {
  return { name: 'dsh-bizsim-pack', version: '1.0.0', dsh: { bundle: { patch } } }
}

test('a complete install names no missing patch', () => {
  const root = tempRoot()
  const installed = path.join(root, 'node_modules/dsh-bizsim-pack')
  write(installed, 'cordis.patch.yml', '[]\n')
  write(installed, 'presets/lead/preset.patch.yml', '[]\n')
  assert.deepEqual(bundlePatchProblems(installed, manifest([
    './cordis.patch.yml',
    './presets/lead/preset.patch.yml',
  ])), [])
})

test('a patch omitted by the build is named, not silently skipped', () => {
  const root = tempRoot()
  const installed = path.join(root, 'node_modules/dsh-bizsim-pack')
  write(installed, 'cordis.patch.yml', '[]\n')
  const problems = bundlePatchProblems(installed, manifest([
    './cordis.patch.yml',
    './presets/validator/preset.patch.yml',
  ]))
  assert.equal(problems.length, 1)
  assert.match(problems[0] ?? '', /presets\/validator\/preset\.patch\.yml/)
})

test('a pack with no declared patch list cannot compose and says so', () => {
  const root = tempRoot()
  const installed = path.join(root, 'node_modules/dsh-bizsim-pack')
  fs.mkdirSync(installed, { recursive: true })
  assert.match(bundlePatchProblems(installed, manifest(undefined)).join('\n'), /declares no dsh\.bundle\.patch/)
  assert.match(bundlePatchProblems(installed, manifest([])).join('\n'), /declares no dsh\.bundle\.patch/)
})

test('non-string entries are ignored rather than crashing the doctor', () => {
  const root = tempRoot()
  const installed = path.join(root, 'node_modules/dsh-bizsim-pack')
  write(installed, 'cordis.patch.yml', '[]\n')
  assert.deepEqual(bundlePatchProblems(installed, manifest([1, null, './cordis.patch.yml'])), [])
})
