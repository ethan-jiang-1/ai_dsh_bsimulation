import { test } from 'vitest'
import assert from 'node:assert/strict'
import { dirtyTreeProblem } from '../../../tools/release/dirty-guard.ts'

test('a clean tree does not block export-dist', () => {
  assert.equal(dirtyTreeProblem(''), null)
  assert.equal(dirtyTreeProblem('  \n'), null)
})

test('a dirty tree blocks export-dist unless explicitly allowed', () => {
  const status = ' M packages/bizsim-pack/presets/lead/preset.patch.yml\n?? tests/checks/dev/fresh-start.test.ts\n'
  assert.match(dirtyTreeProblem(status) ?? '', /working tree is dirty/)
  assert.match(dirtyTreeProblem(status) ?? '', /preset\.patch\.yml/)
  assert.equal(dirtyTreeProblem(status, true), null)
})

test('the dirty guard names every changed path', () => {
  const status = ' M a\n M b\n?? c\n'
  const message = dirtyTreeProblem(status)
  assert.ok(message)
  for (const line of status.trim().split('\n')) assert.ok(message.includes(line))
})

test('artifact identity problems name the field, both values, and the remedy', async () => {
  const { artifactFieldProblems } = await import('../../../checks/release/tag-artifact.ts')
  const problems = artifactFieldProblems({
    expected: { name: 'dsh-bizsim-pack', version: '0.6.2', tarball: 'dsh-bizsim-pack-0.6.2.tgz', bytes: 1, sha256: 'a'.repeat(64), baseline: 'dsh-v0.2.2-rc.5' },
    actual: { name: 'dsh-bizsim-pack', version: '0.6.2', tarball: 'dsh-bizsim-pack-0.6.2.tgz', bytes: 2, sha256: 'b'.repeat(64), baseline: 'dsh-v0.2.2-rc.5' },
    prefix: 'checks/release/artifact-manifest.json',
    expectedLabel: 'in the tracked record',
    actualLabel: 'rebuilt from the current tree',
    remedy: 'run pnpm export-dist',
  })
  assert.equal(problems.length, 2)
  assert.match(problems.join('\n'), /bytes/)
  assert.match(problems.join('\n'), /sha256/)
  assert.match(problems.join('\n'), /run pnpm export-dist/)
  assert.doesNotMatch(problems.join('\n'), /baseline/)
})

test('the reproduction verdict compares rebuilt bytes with both the tag and the tracked record', async () => {
  const { distCheckProblems } = await import('../../../checks/release/tag-artifact.ts')
  const record = { name: 'dsh-bizsim-pack', version: '0.6.2', tarball: 'dsh-bizsim-pack-0.6.2.tgz', bytes: 1, sha256: 'a'.repeat(64), baseline: 'dsh-v0.2.2-rc.5' }
  const aligned = distCheckProblems({ tag: '0.6.2', taggedArtifact: record, trackedArtifact: record, rebuilt: record })
  assert.deepEqual(aligned.errors, [])
  assert.deepEqual(aligned.warnings, [])

  const drifted = distCheckProblems({
    tag: '0.6.2',
    taggedArtifact: record,
    trackedArtifact: record,
    rebuilt: { ...record, sha256: 'b'.repeat(64) },
  })
  assert.equal(drifted.errors.length, 2)
  assert.match(drifted.errors.join('\n'), /tag 0\.6\.2/)
  assert.match(drifted.errors.join('\n'), /checks\/release\/artifact-manifest\.json/)

  const untracked = distCheckProblems({ tag: '0.6.2', taggedArtifact: record, trackedArtifact: null, rebuilt: record })
  assert.match(untracked.errors.join('\n'), /run pnpm export-dist/)

  const untagged = distCheckProblems({ tag: '0.6.3', taggedArtifact: null, trackedArtifact: record, rebuilt: record })
  assert.deepEqual(untagged.errors, [])
  assert.match(untagged.warnings.join('\n'), /no checks\/release\/artifact-manifest\.json at the tag/)
})

test('export-dist wires the read-only check branch and never writes in it', async () => {
  const fs = await import('node:fs')
  const path = await import('node:path')
  const { ROOT } = await import('../../helpers/run.ts')
  const source = fs.readFileSync(path.join(ROOT, 'tools/release/export-dist.ts'), 'utf8')
  const branch = source.slice(source.indexOf('if (checkOnly)'), source.indexOf('let applied: ReturnType<typeof refreshDist>'))
  assert.ok(branch.length > 0, 'export-dist has no --check branch')
  assert.match(branch, /distCheckProblems/)
  assert.match(branch, /export-dist --check: PASS/)
  assert.doesNotMatch(branch, /refreshDist|writeFileSync|copyFileSync/, 'the check branch must not write')
})
