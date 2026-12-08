import { test, onTestFinished } from 'vitest'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PACK_ARCHIVE_MAX_BUFFER, readPackArchive } from '../../../checks/release/tag-archive.ts'

test('a pack archive larger than the 1 MiB default maxBuffer is readable', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-archive-'))
  onTestFinished(() =>{  fs.rmSync(dir, { recursive: true, force: true }) })
  execFileSync('git', ['init', '-q'], { cwd: dir })
  fs.mkdirSync(path.join(dir, 'packages/bizsim-pack'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'packages/bizsim-pack/big.bin'), Buffer.alloc(1_200_000, 7))
  execFileSync('git', ['add', '-A'], { cwd: dir })
  execFileSync('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture'], { cwd: dir })
  execFileSync('git', ['tag', '1.0.0'], { cwd: dir })

  const archive = readPackArchive('1.0.0', { cwd: dir })
  assert.ok(archive.length > 1_200_000, `archive is only ${archive.length} bytes`)
  assert.ok(archive.includes(Buffer.from('packages/bizsim-pack/big.bin')), 'archive does not carry the pack path')
})

test('the archive bound leaves room above the source tree', () => {
  assert.ok(PACK_ARCHIVE_MAX_BUFFER > 4 * 1024 * 1024, `maxBuffer ${PACK_ARCHIVE_MAX_BUFFER} is too close to the default`)
})
