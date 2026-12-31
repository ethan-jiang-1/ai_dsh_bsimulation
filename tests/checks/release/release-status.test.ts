import { test } from 'vitest'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../../helpers/paths.ts'
import { readStatusBlock, releaseStatusLine, replaceStatusBlock } from '../../../tools/release/status.ts'

const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('the generated status block names the package version and the previous release', () => {
  const manifest = JSON.parse(read('packages/bizsim-pack/package.json')) as { version?: string }
  const version = manifest.version ?? ''
  assert.match(version, /^\d+\.\d+\.\d+$/, 'pack version must be semver')
  const tags = execFileSync('git', ['tag', '--list', '0.*', '--sort=-v:refname'], {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim().split('\n').filter(tag => /^\d+\.\d+\.\d+$/.test(tag))
  const previous = tags.find(tag => tag !== version) ?? null
  const expected = releaseStatusLine(version, previous)
  for (const rel of ['README.md', 'README.en.md', 'docs/distribution/release.md']) {
    assert.equal(readStatusBlock(read(rel)), expected, `${rel} must carry the generated status block`)
  }
})

test('replaceStatusBlock changes only the marked block', () => {
  const text = 'before\n<!-- release-status:start -->\nold\n<!-- release-status:end -->\nafter\n'
  assert.equal(
    replaceStatusBlock(text, 'new'),
    'before\n<!-- release-status:start -->\nnew\n<!-- release-status:end -->\nafter\n',
  )
})
