import { test } from 'vitest'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../../helpers/run.mjs'
import { taggedArtifactProblems } from '../../../checks/release/tag-artifact.ts'

type TaggedArtifactRecord = {
  format: number
  name: string
  version: string
  tarball: string
  bytes: number
  sha256: string
  baseline: string
}

const artifact: TaggedArtifactRecord = {
  format: 1,
  name: 'dsh-bizsim-pack',
  version: '0.5.4',
  tarball: 'dsh-bizsim-pack-0.5.4.tgz',
  bytes: 223673,
  sha256: 'a'.repeat(64),
  baseline: 'dsh-v0.2.1-rc.5',
}

test('the tag record and the working-tree record pass when they name the same bytes', () => {
  const { errors, warnings } = taggedArtifactProblems({
    tag: '0.5.4',
    taggedArtifact: artifact,
    worktreeArtifact: { ...artifact },
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(warnings, [])
})

test('a digest, size, or baseline change under a tagged version fails and names the bump', () => {
  const driftCases: Array<['sha256' | 'bytes' | 'baseline', string | number]> = [
    ['sha256', 'b'.repeat(64)],
    ['bytes', 1],
    ['baseline', 'dsh-v0.2.1-rc.4'],
  ]
  for (const [field, value] of driftCases) {
    const { errors } = taggedArtifactProblems({
      tag: '0.5.4',
      taggedArtifact: artifact,
      worktreeArtifact: { ...artifact, [field]: value },
    })
    assert.ok(errors.length > 0, `${field} drift was accepted`)
    assert.match(errors.join('\n'), new RegExp(field))
    assert.match(errors.join('\n'), /bump both package\.json versions/)
  }
})

test('a tag that predates the artifact record warns instead of failing history', () => {
  const { errors, warnings } = taggedArtifactProblems({
    tag: '0.1.0',
    taggedArtifact: null,
    worktreeArtifact: artifact,
  })
  assert.deepEqual(errors, [])
  assert.match(warnings.join('\n'), /predates the artifact record/)
})

test('a missing working-tree record fails', () => {
  const { errors } = taggedArtifactProblems({
    tag: '0.5.4',
    taggedArtifact: artifact,
    worktreeArtifact: null,
  })
  assert.match(errors.join('\n'), /run pnpm export-dist/)
})

test('the repository follows its own rule for the current version', () => {
  const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8')
  const version = (JSON.parse(read('packages/bizsim-pack/package.json')) as { version: string }).version
  const tag = execFileSync('git', ['tag', '--list', version], { cwd: ROOT, encoding: 'utf8' }).trim()
  if (!tag) {
    console.info(`${version} is untagged; the identity check applies once the release step cuts the tag`)
    return
  }
  const taggedArtifact = JSON.parse(
    execFileSync('git', ['show', `${tag}:checks/release/artifact-manifest.json`], { cwd: ROOT, encoding: 'utf8' }),
  ) as TaggedArtifactRecord
  const worktreeArtifact = JSON.parse(read('checks/release/artifact-manifest.json')) as TaggedArtifactRecord
  assert.deepEqual(taggedArtifactProblems({ tag, taggedArtifact, worktreeArtifact }).errors, [])
})

test('export-dist applies the identity guard', () => {
  const source = fs.readFileSync(path.join(ROOT, 'tools/release/export-dist.mjs'), 'utf8')
  assert.match(source, /taggedArtifactProblems/, 'export-dist does not apply the artifact identity rule')
})
