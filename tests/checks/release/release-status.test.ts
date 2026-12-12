import { test } from 'vitest'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../../helpers/paths.ts'

const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('the status section names the real last tagged release', () => {
  const tags = execFileSync('git', ['tag', '--list', '0.*', '--sort=-v:refname'], {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim().split('\n').filter(Boolean)
  const latest = tags[0]
  assert.ok(latest, 'no release tags found')
  assert.match(latest, /^\d+\.\d+\.\d+$/, `latest tag is not semver: ${latest}`)
  for (const rel of ['README.md', 'docs/distribution/release.md']) {
    assert.ok(
      read(rel).includes(`\`${latest}\` is the tagged release`),
      `${rel} must name the latest tagged release ${latest}`,
    )
  }
})
