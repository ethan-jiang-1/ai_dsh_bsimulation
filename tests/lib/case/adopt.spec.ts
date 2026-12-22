import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { exportCase } from '../../../packages/bizsim-pack/src/lib/case-export.ts'
import { readTar } from '../../../packages/bizsim-pack/src/lib/case-tar.ts'
import { copyCaseInto } from '../../../packages/bizsim-pack/src/lib/case-adopt.ts'
import { adopt } from '../../../packages/bizsim-pack/scripts/bsim/commands/adopt.ts'
import { freshRun } from '../../helpers/run.ts'
import { tempDir } from '../../helpers/paths.ts'

function tmp() {
  return tempDir('bsim-case-adopt-')
}

function fixture() {
  const base = tmp()
  const source = path.join(base, 'source')
  fs.mkdirSync(source, { recursive: true })
  fs.writeFileSync(path.join(source, 'state.json'), '{"run_id":"case-old"}\n')
  fs.mkdirSync(path.join(source, 'logs'), { recursive: true })
  const runs = path.join(base, 'runs')
  fs.mkdirSync(runs)
  return { base, source, runs, target: path.join(runs, 'case-old') }
}

test('a throwing copy leaves no target and no staging directory', async () => {
  const { source, runs, target } = fixture()
  assert.throws(
    () => { copyCaseInto(source, target, { cp: () => { throw new Error('copy failed') } }) },
    /copy failed/,
  )
  assert.equal(fs.existsSync(target), false)
  assert.deepEqual(fs.readdirSync(runs), [], 'staging must be removed')
})

test('a copy that does not match the source leaves no target', async () => {
  const { source, runs, target } = fixture()
  assert.throws(() => { copyCaseInto(source, target, { cp: () => {} }) }, /copy verification failed/)
  assert.equal(fs.existsSync(target), false)
  assert.deepEqual(fs.readdirSync(runs), [])
})

test('a successful copy writes the migration record before the rename', async () => {
  const { source, runs, target } = fixture()
  let renamedWithRecord = false
  copyCaseInto(source, target, {
    rename: (from: fs.PathLike, to: fs.PathLike) => {
      renamedWithRecord = fs.existsSync(path.join(String(from), 'logs', 'migration.json'))
      fs.renameSync(from, to)
    },
  })
  const result = undefined
  assert.equal(result, undefined)
  assert.equal(renamedWithRecord, true, 'the migration record must be inside staging before rename')
  assert.ok(fs.existsSync(path.join(target, 'state.json')))
  const record = JSON.parse(fs.readFileSync(path.join(target, 'logs', 'migration.json'), 'utf8')) as { migrated_from?: string }
  assert.equal(record.migrated_from, source)
  assert.deepEqual(fs.readdirSync(runs).filter(name => name.startsWith('.adopt-')), [])
})

test('an occupied target is refused before any staging write', async () => {
  const { source, runs, target } = fixture()
  fs.mkdirSync(target)
  fs.writeFileSync(path.join(target, 'keep.txt'), 'keep\n')
  assert.throws(() => { copyCaseInto(source, target) }, /target already exists/)
  assert.deepEqual(fs.readdirSync(runs).sort(), ['case-old'])
  assert.equal(fs.readFileSync(path.join(target, 'keep.txt'), 'utf8'), 'keep\n')
})

test('adopt and export exclude transient lock and reclaim files without failing copy verification', async () => {
  const { source, target } = fixture()
  const transient = ['.bsim.lock', '.bsim.lock.reclaim', '.bsim.lock.stale-999-abc', '.bsim.lock.999.abc.tmp']
  for (const name of transient) {
    fs.writeFileSync(path.join(source, name), '999:deadbeef\n')
  }
  copyCaseInto(source, target)
  assert.ok(fs.existsSync(path.join(target, 'state.json')))
  for (const name of transient) {
    assert.equal(fs.existsSync(path.join(target, name)), false, `adopt leaked transient lock file ${name}`)
  }

  const runDir = freshRun()
  for (const name of transient) {
    fs.writeFileSync(path.join(runDir, name), '999:deadbeef\n')
  }
  const out = path.join(path.dirname(runDir), 'no-lock-residue.tar')
  const exported = exportCase(runDir, { out })
  const archivedNames = [...readTar(out).keys()]
  for (const name of transient) {
    assert.equal(archivedNames.includes(name), false, `export tar leaked ${name}`)
    assert.equal(exported.manifest.files.some(f => f.path === name), false, `export manifest leaked ${name}`)
  }
})

test('copyCaseInto preserves input materials manifest while excluding root manifest json', async () => {
  const { source, target } = fixture()
  const matDir = path.join(source, 'input', 'materials')
  fs.mkdirSync(matDir, { recursive: true })
  const matBody = `${JSON.stringify({ schema: 1, mode: 'file', files: [] }, null, 2)}\n`
  fs.writeFileSync(path.join(matDir, 'manifest.json'), matBody, 'utf8')
  fs.writeFileSync(path.join(source, 'manifest.json'), '{"stray":true}\n', 'utf8')

  copyCaseInto(source, target)
  assert.equal(fs.existsSync(path.join(target, 'input', 'materials', 'manifest.json')), true)
  assert.equal(fs.readFileSync(path.join(target, 'input', 'materials', 'manifest.json'), 'utf8'), matBody)
  assert.equal(fs.existsSync(path.join(target, 'manifest.json')), false, 'stray root manifest.json must be excluded')
})

// BUG-1012 regression
test('adopt refuses a non-case-* directory name when --slug is omitted', () => {
  const base = tmp()
  const badSource = path.join(base, 'unprefixed-dir')
  const runDir = freshRun()
  fs.cpSync(runDir, badSource, { recursive: true })
  const ws = path.join(base, 'ws')
  fs.mkdirSync(ws, { recursive: true })
  assert.throws(
    () => adopt.run({ positional: ['adopt', badSource], flags: { workspace: ws } }),
    /case-/i,
  )
})
