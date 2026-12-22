import { test } from 'vitest'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { exportCase, importCase } from '../../../packages/bizsim-pack/src/lib/case-export.ts'
import { buildTar, readTar } from '../../../packages/bizsim-pack/src/lib/case-tar.ts'
import { buildRawTar } from '../../helpers/raw-tar.ts'
import { BP, tempDir } from '../../helpers/paths.ts'

interface ManifestShape {
  files: { path: string; bytes: number; sha256: string }[]
}

test('tar import rejects entries that collide under host case folding', () => {
  const tmp = tempDir('bsim-round2-fold-')
  const ws = path.join(tmp, 'runs')
  const src = path.join(ws, 'case-src')
  initRun({ runDir: src, bpPath: BP, runType: 'quick_review', question: 'q' })
  const baseTar = path.join(tmp, 'export.tar')
  exportCase(src, { out: baseTar })

  // Boundary: a legitimate export round-trips, and every manifest row reads back
  // with its recorded length and hash (nothing was silently overwritten).
  const cleanTarget = path.join(ws, 'case-clean')
  const clean = importCase(baseTar, cleanTarget)
  assert.ok(clean.manifest.files.length > 0)
  for (const file of clean.manifest.files) {
    if (file.path === 'state.json') continue // importCase rewrites state.json's transferred identity by design
    const data = fs.readFileSync(path.join(cleanTarget, file.path))
    assert.equal(data.length, file.bytes, `imported ${file.path} must match its manifest length`)
    assert.equal(crypto.createHash('sha256').update(data).digest('hex'), file.sha256, `imported ${file.path} must match its manifest hash`)
  }

  // Both pairs collide under full Unicode case-fold (and on APFS) but not under
  // plain JS toLowerCase, which is what the old duplicate guard used.
  for (const [index, [first, second]] of ([['notes/aß.md', 'notes/ass.md'], ['notes/ς.md', 'notes/σ.md']] as const).entries()) {
    const entries = readTar(baseTar)
    const manifest = JSON.parse(entries.get('manifest.json')!.toString('utf8')) as ManifestShape
    for (const [name, content] of [[first, 'FIRST\n'], [second, 'SECOND\n']] as const) {
      const data = Buffer.from(content, 'utf8')
      entries.set(name, data)
      manifest.files.push({ path: name, bytes: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') })
    }
    entries.set('manifest.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8'))
    const colliding = path.join(tmp, `collide-${index}.tar`)
    fs.writeFileSync(colliding, buildRawTar([...entries.entries()].map(([name, data]) => ({ path: name, data }))))

    assert.throws(
      () => readTar(colliding),
      /duplicate/i,
      `${first} and ${second} collide under host case folding and must be rejected`,
    )
    const dst = path.join(ws, `case-collide-${index}`)
    assert.throws(() => importCase(colliding, dst), /duplicate/i, 'import must refuse before writing either entry')
    assert.equal(fs.existsSync(dst), false, 'a colliding archive must not leave an import target behind')
  }

  // Boundary: the existing NFC/NFD guard still rejects composed vs decomposed names.
  const nfdTar = path.join(tmp, 'nfd.tar')
  fs.writeFileSync(nfdTar, buildRawTar([
    { path: 'caf\u00e9.md', data: 'NFC' },
    { path: 'cafe\u0301.md', data: 'NFD' },
  ]))
  assert.throws(() => readTar(nfdTar), /duplicate/i, 'NFC/NFD collisions must still be rejected')
})

test('names the host keeps apart are not treated as a tar collision', () => {
  const tmp = tempDir('bsim-round3-fold-dotless-')
  const archive = path.join(tmp, 'dotless.tar')
  fs.writeFileSync(archive, buildTar([
    { path: 'i.md', data: 'PLAIN\n' },
    { path: 'ı.md', data: 'DOTLESS\n' },
  ]))
  const entries = readTar(archive)
  assert.equal(entries.get('i.md')?.toString('utf8'), 'PLAIN\n')
  assert.equal(entries.get('ı.md')?.toString('utf8'), 'DOTLESS\n')
  assert.equal(entries.size, 2)

  // Boundary: ordinary ASCII case variants still collide on the host.
  const ascii = path.join(tmp, 'ascii-case.tar')
  fs.writeFileSync(ascii, buildRawTar([
    { path: 'Notes.md', data: 'A' },
    { path: 'notes.md', data: 'B' },
  ]))
  assert.throws(() => readTar(ascii), /duplicate/i)
})
