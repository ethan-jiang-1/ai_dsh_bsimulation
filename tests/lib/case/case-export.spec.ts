import { test } from 'vitest'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { MANIFEST_NAME, exportCase, importCase, type ExportManifest } from '../../../packages/bizsim-pack/src/lib/case-export.ts'
import { withExternalCaseOutput } from '../../../packages/bizsim-pack/src/lib/case-ops.ts'
import { readTar, writeTar } from '../../../packages/bizsim-pack/src/lib/case-tar.ts'
import { buildRawTar } from '../../helpers/raw-tar.ts'
import { freshRun } from '../../helpers/run.ts'

function caseDir() {
  const runDir = freshRun()
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n\nbody\n')
  fs.mkdirSync(path.join(runDir, 'history/iter-0'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'history/iter-0/old.md'), '# old\n')
  return runDir
}

function sha256(data: crypto.BinaryLike) {
  return crypto.createHash('sha256').update(data).digest('hex')
}

function target() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-import-')), 'case')
}

function variant(entries: Map<string, Buffer>, manifest: unknown, mutate?: ((map: Map<string, Buffer>, manifest: unknown) => void) | null) {
  const map = new Map(entries)
  if (mutate) mutate(map, manifest)
  if (manifest !== undefined) map.set(MANIFEST_NAME, Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`))
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-variant-'))
  const file = path.join(dir, 'case.tar')
  writeTar(file, [...map].map(([name, data]) => ({ path: name, data })))
  return file
}

interface MutableExportManifest {
  files: Array<{ path: string; bytes: number; sha256: string }>
}

function updateRow(manifest: unknown, name: string, data: Buffer) {
  const mutable = manifest as MutableExportManifest
  const row = mutable.files.find(file => file.path === name)
  assert.ok(row)
  row.bytes = data.length
  row.sha256 = sha256(data)
}

test('export refuses an inside target, an existing target, and a symlink', () => {
  const runDir = caseDir()
  assert.throws(() => exportCase(runDir, { out: path.join(runDir, 'inside.tar') }), /inside the case/)
  const out = path.join(path.dirname(runDir), 'case.tar')
  fs.writeFileSync(out, 'x')
  assert.throws(() => exportCase(runDir, { out }), /exists/)
  assert.equal(exportCase(runDir, { out, force: true }).manifest.kind, 'bizsim-case')

  fs.symlinkSync(path.join(runDir, 'deliverables/FINAL.md'), path.join(runDir, 'deliverables/alias.md'))
  assert.throws(() => exportCase(runDir, { out: path.join(path.dirname(runDir), 'symlink.tar') }), /symlink/)
})

test('export can exclude history without dropping the required case files', () => {
  const runDir = caseDir()
  const out = path.join(path.dirname(runDir), 'case-lean.tar')
  const result = exportCase(runDir, { out, noHistory: true })
  const names = [...readTar(out).keys()]
  assert.ok(names.includes('state.json'))
  assert.ok(names.includes('RUN_RECORD.md'))
  assert.ok(!names.some(name => name.startsWith('history/')))
  assert.ok(result.manifest.files.every(file => !file.path.startsWith('history/')))
})

test('import rejects an absent or malformed manifest', () => {
  const runDir = caseDir()
  const out = path.join(path.dirname(runDir), 'case-valid.tar')
  exportCase(runDir, { out })
  const entries = readTar(out)
  const manifest = JSON.parse(entries.get(MANIFEST_NAME)!.toString('utf8')) as ExportManifest

  const noManifest = variant(new Map([...entries].filter(([name]) => name !== MANIFEST_NAME)), undefined, null)
  assert.throws(() => importCase(noManifest, target()), /no manifest/)

  const cases: Array<[string, unknown, RegExp]> = [
    ['not an object', null, /not an object/],
    ['wrong schema', { ...manifest, schema: 2 }, /unsupported manifest schema/],
    ['wrong kind', { ...manifest, kind: 'x' }, /unexpected manifest kind/],
    ['no case id', { ...manifest, case: {} }, /no case\.run_id/],
    ['no files', { ...manifest, files: {} }, /no files array/],
    ['bad row', { ...manifest, files: [{}] }, /malformed file row/],
    ['self listed', { ...manifest, files: [...manifest.files, { path: MANIFEST_NAME, bytes: 1, sha256: '0'.repeat(64) }] }, /must not list itself/],
  ]
  for (const [label, bad, pattern] of cases) {
    const file = variant(entries, bad)
    assert.throws(() => importCase(file, target()), pattern, label)
  }
})

test('import rejects missing, mismatched, and unlisted entries', () => {
  const runDir = caseDir()
  const out = path.join(path.dirname(runDir), 'case-valid2.tar')
  exportCase(runDir, { out })
  const entries = readTar(out)
  const manifest = JSON.parse(entries.get(MANIFEST_NAME)!.toString('utf8')) as ExportManifest

  const missing = variant(entries, manifest, map => map.delete('state.json'))
  assert.throws(() => importCase(missing, target()), /missing file: state\.json/)

  const size = variant(entries, manifest, map => map.set('state.json', Buffer.from('x')))
  assert.throws(() => importCase(size, target()), /size mismatch/)

  const unlisted = variant(entries, manifest, map => map.set('extra.txt', Buffer.from('x')))
  assert.throws(() => importCase(unlisted, target()), /unlisted file: extra\.txt/)
})

test('import rejects a missing case core, an invalid state, and a run-id mismatch', () => {
  const runDir = caseDir()
  const out = path.join(path.dirname(runDir), 'case-valid3.tar')
  exportCase(runDir, { out })
  const entries = readTar(out)
  const manifest = JSON.parse(entries.get(MANIFEST_NAME)!.toString('utf8')) as ExportManifest

  const empty = variant(entries, { ...manifest, files: [] }, (map) => {
    for (const name of [...map.keys()]) if (name !== MANIFEST_NAME) map.delete(name)
  })
  assert.throws(() => importCase(empty, target()), /not a case/)

  const invalid = variant(entries, manifest, (map) => {
    const data = Buffer.from('not json\n')
    map.set('state.json', data)
    updateRow(manifest, 'state.json', data)
  })
  assert.throws(() => importCase(invalid, target()), /not valid JSON/)

  const mismatch = variant(entries, manifest, (map) => {
    const state = JSON.parse(map.get('state.json')!.toString('utf8')) as { run_id?: string; status?: string; phase?: string }
    state.run_id = 'other'
    const data = Buffer.from(`${JSON.stringify(state, null, 2)}\n`)
    map.set('state.json', data)
    updateRow(manifest, 'state.json', data)
  })
  assert.throws(() => importCase(mismatch, target()), /run id .* does not match state run id/)
})

test('import refuses a file target and a non-empty target', () => {
  const runDir = caseDir()
  const out = path.join(path.dirname(runDir), 'case-valid4.tar')
  exportCase(runDir, { out })

  const file = target()
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, 'x')
  assert.throws(() => importCase(out, file), /not a directory/)

  const nonempty = target()
  fs.mkdirSync(nonempty, { recursive: true })
  fs.writeFileSync(path.join(nonempty, 'keep'), 'x')
  assert.throws(() => importCase(out, nonempty), /not empty/)
})

test('import refuses a symlinked target parent', () => {
  const runDir = caseDir()
  const out = path.join(path.dirname(runDir), 'case-link-parent.tar')
  exportCase(runDir, { out })
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-import-link-'))
  const outside = path.join(base, 'outside')
  fs.mkdirSync(outside)
  const link = path.join(base, 'link')
  fs.symlinkSync(outside, link)
  try {
    assert.throws(
      () => importCase(out, path.join(link, 'case-imported')),
      /is a symlink ->/i,
      'a symlinked target parent is refused before the write',
    )
    assert.deepEqual(fs.readdirSync(outside), [], 'the case is not written through the link')
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('import creates a missing parent as real directories', () => {
  const runDir = caseDir()
  const out = path.join(path.dirname(runDir), 'case-missing-parent.tar')
  exportCase(runDir, { out })
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-import-missing-'))
  const target = path.join(base, 'a', 'b', 'case-imported')
  try {
    const result = importCase(out, target)
    assert.equal(result.target, target)
    assert.equal(fs.existsSync(path.join(target, 'state.json')), true)
    assert.equal(fs.lstatSync(path.join(base, 'a')).isDirectory(), true, 'the created parent is a real directory')
    assert.equal(fs.lstatSync(path.join(base, 'a')).isSymbolicLink(), false)
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('import clears a foreign session pointer', () => {
  const runDir = caseDir()
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as { session_id?: string; run_id?: string }
  state.session_id = 'session-foreign-1'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)
  const out = path.join(path.dirname(runDir), 'case-foreign.tar')
  exportCase(runDir, { out })
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-import-identity-'))
  const target = path.join(base, 'case')
  try {
    const result = importCase(out, target)
    const imported = JSON.parse(fs.readFileSync(path.join(target, 'state.json'), 'utf8')) as { session_id?: string | null; migrated_from?: { session_id?: string; run_id?: string; at?: string } }
    assert.equal(imported.session_id, null, 'the foreign session pointer is cleared')
    assert.equal(imported.migrated_from!.session_id, 'session-foreign-1')
    assert.equal(imported.migrated_from!.run_id, state.run_id)
    assert.match(imported.migrated_from!.at ?? '', /^\d{4}-\d{2}-\d{2}T/)
    const entries = readTar(out)
    for (const file of result.manifest.files) {
      if (file.path === 'state.json') continue
      assert.deepEqual(fs.readFileSync(path.join(target, file.path)), entries.get(file.path), file.path)
    }
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('a symlink --out inside the case is refused', () => {
  const runDir = caseDir()
  const outside = path.join(path.dirname(runDir), 'outside.tar')
  fs.writeFileSync(outside, 'outside-content')
  const link = path.join(runDir, 'export.tar')
  fs.symlinkSync(outside, link)
  assert.throws(() => exportCase(runDir, { out: link, force: true }), /inside the case|symlink/)
  assert.equal(fs.readFileSync(outside, 'utf8'), 'outside-content', 'the outside target is untouched')
  assert.equal(fs.lstatSync(link).isSymbolicLink(), true, 'the symlink is not replaced by a tar')
  const dangling = path.join(path.dirname(runDir), 'dangling.tar')
  fs.symlinkSync(path.join(path.dirname(runDir), 'missing-target'), dangling)
  assert.throws(() => exportCase(runDir, { out: dangling, force: true }), /symlink/, 'a dangling symlink target is refused too')
  assert.equal(fs.lstatSync(dangling).isSymbolicLink(), true)
})

test('exportCase and importCase preserve input/materials/manifest.json while still excluding stray root manifest.json', () => {
  const runDir = caseDir()
  const materialsDir = path.join(runDir, 'input', 'materials')
  fs.mkdirSync(path.join(materialsDir, 'raw'), { recursive: true })
  fs.mkdirSync(path.join(materialsDir, 'extracted'), { recursive: true })
  const materialsManifest = JSON.stringify({
    schema: 1,
    inboxId: '_inbox-export-test',
    mode: 'file',
    sourceName: 'plan.docx',
    files: [{ relPath: 'plan.docx', format: 'docx', status: 'converted', rawRel: 'raw/01-plan.docx', extractedRel: 'extracted/01-plan.md' }],
  }, null, 2) + '\n'
  fs.writeFileSync(path.join(materialsDir, 'manifest.json'), materialsManifest, 'utf8')
  fs.writeFileSync(path.join(materialsDir, 'raw', '01-plan.docx'), 'raw-bytes', 'utf8')
  fs.writeFileSync(path.join(materialsDir, 'extracted', '01-plan.md'), '# Plan\n', 'utf8')
  // Stray top-level manifest.json at case root must still be excluded so it cannot collide with the archive manifest
  fs.writeFileSync(path.join(runDir, 'manifest.json'), '{"stray":true}\n', 'utf8')

  const out = path.join(path.dirname(runDir), 'case-materials.tar')
  const exported = exportCase(runDir, { out })
  assert.ok(
    exported.manifest.files.some(f => f.path === 'input/materials/manifest.json'),
    'exported manifest must include input/materials/manifest.json',
  )
  assert.ok(
    !exported.manifest.files.some(f => f.path === MANIFEST_NAME),
    'exported manifest must never list root manifest.json',
  )

  const dest = target()
  try {
    importCase(out, dest)
    const restoredPath = path.join(dest, 'input', 'materials', 'manifest.json')
    assert.equal(fs.existsSync(restoredPath), true, 'imported case must preserve input/materials/manifest.json')
    assert.equal(fs.readFileSync(restoredPath, 'utf8'), materialsManifest)
    assert.equal(fs.existsSync(path.join(dest, 'manifest.json')), false, 'stray root manifest.json must not be restored')
  } finally {
    fs.rmSync(path.dirname(dest), { recursive: true, force: true })
  }
})

test('import rejects invalid state enums and non-case directory names inside a run set', () => {
  const runDir = caseDir()
  const out = path.join(path.dirname(runDir), 'case-bad-state.tar')
  exportCase(runDir, { out })
  const entries = readTar(out)
  const manifest = JSON.parse(entries.get(MANIFEST_NAME)!.toString('utf8')) as ExportManifest

  const badStateTar = variant(entries, manifest, (map) => {
    const state = JSON.parse(map.get('state.json')!.toString('utf8')) as { run_id?: string; status?: string; phase?: string }
    state.status = 'INVALID_STATUS_XYZ'
    state.phase = 'BOGUS_PHASE'
    const data = Buffer.from(`${JSON.stringify(state, null, 2)}\n`)
    map.set('state.json', data)
    updateRow(manifest, 'state.json', data)
  })
  const wsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-import-badstate-'))
  const runsDir = path.join(wsDir, 'ws', 'runs')
  fs.mkdirSync(runsDir, { recursive: true })
  try {
    const validTarget = path.join(runsDir, 'case-valid-target')
    assert.throws(() => importCase(badStateTar, validTarget), /invalid (status|phase)/i)
    assert.equal(fs.existsSync(validTarget), false, 'invalid state must not write target case')

    const badChildTarget = path.join(runsDir, 'unprefixed-dir')
    assert.throws(() => importCase(out, badChildTarget), /case-/i)
    assert.equal(fs.existsSync(badChildTarget), false, 'non-case-* child inside runs/ must be refused')
  } finally {
    fs.rmSync(wsDir, { recursive: true, force: true })
  }
})

test('readTar and importCase reject case-insensitive duplicate entry collisions', () => {
  const runDir = caseDir()
  const out = path.join(path.dirname(runDir), 'case-ci-source.tar')
  exportCase(runDir, { out })
  const entries = readTar(out)
  const manifest = JSON.parse(entries.get(MANIFEST_NAME)!.toString('utf8')) as ExportManifest
  const origState = JSON.parse(entries.get('state.json')!.toString('utf8')) as { session_id?: string; status?: string }
  const evilBuf = Buffer.from(`${JSON.stringify({ ...origState, session_id: 'session-hijack', status: 'accepted_working_view' }, null, 2)}\n`)
  manifest.files.push({ path: 'STATE.JSON', bytes: evilBuf.length, sha256: sha256(evilBuf) })
  const evilEntries = [
    ...([...entries.entries()].filter(([p]) => p !== MANIFEST_NAME).map(([p, d]) => ({ path: p, data: d }))),
    { path: 'STATE.JSON', data: evilBuf },
    { path: MANIFEST_NAME, data: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`) },
  ]
  const evilTar = path.join(path.dirname(runDir), 'case-ci-collision.tar')
  fs.writeFileSync(evilTar, buildRawTar(evilEntries))

  assert.throws(() => readTar(evilTar), /case-insensitive|duplicate tar entry/i)
  const wsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-import-ci-'))
  const impTarget = path.join(wsDir, 'ws', 'runs', 'case-imported')
  fs.mkdirSync(path.dirname(impTarget), { recursive: true })
  try {
    assert.throws(() => importCase(evilTar, impTarget), /case-insensitive|duplicate/i)
    assert.equal(fs.existsSync(impTarget), false, 'colliding archive must never write target case')
  } finally {
    fs.rmSync(wsDir, { recursive: true, force: true })
  }
})


// BUG-778 regression
test('a corrupt manifest names the manifest and the class, not the parser text', () => {
  // Importing an archive whose manifest is truncated surfaced
  // `invalid case manifest: Unexpected end of JSON input` (BUG-778).
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-export-manifest-'))
  const archive = path.join(tmp, 'case-corrupt.tar')
  writeTar(archive, [{ path: MANIFEST_NAME, data: Buffer.from('{"schema":1,"files":[') }])
  assert.throws(
    () => importCase(archive, path.join(tmp, 'runs', 'case-x')),
    (error: Error) => {
      assert.match(error.message, new RegExp(`case manifest in ${MANIFEST_NAME} is not valid JSON`))
      assert.doesNotMatch(error.message, /Unexpected end of JSON input|Unexpected token/)
      return true
    },
  )
})

// BUG-1002 regression
test('importCase preserves validated manifest pack and excluded metadata', () => {
  const runDir = caseDir()
  const out = path.join(path.dirname(runDir), 'case-meta.tar')
  const exported = exportCase(runDir, { out, noHistory: true })
  assert.ok(exported.manifest.pack, 'export must record pack metadata')
  const imported = importCase(out, target())
  assert.deepEqual(imported.manifest.pack, exported.manifest.pack)
  assert.deepEqual(imported.manifest.excluded, exported.manifest.excluded)

  const entries = readTar(out)
  const badPack = { ...exported.manifest, pack: { name: '', version: '1', digest: 'x' } }
  assert.throws(() => importCase(variant(entries, badPack), target()), /pack metadata is malformed/i)
  const badExcluded = { ...exported.manifest, excluded: [123] }
  assert.throws(() => importCase(variant(entries, badExcluded), target()), /excluded must be an array of strings/i)
})

// BUG-1014 regression
test('withExternalCaseOutput rejects explicit empty out instead of falling back', () => {
  const runDir = caseDir()
  const fallback = path.join(path.dirname(runDir), 'fallback.tar')
  for (const badOut of ['', '   ']) {
    assert.throws(
      () => withExternalCaseOutput({ caseDir: runDir, out: badOut, defaultOut: fallback, label: 'export' }, () => 'data'),
      /non-empty string/i,
    )
    assert.equal(fs.existsSync(fallback), false)
  }
})

test('tar import rejects entries that collide under Unicode case folding and NFC/NFD', () => {
  const src = caseDir()
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-export-fold-'))
  try {
    const baseTar = path.join(tmp, 'export.tar')
    exportCase(src, { out: baseTar })
    for (const [index, [first, second]] of ([['notes/aß.md', 'notes/ass.md'], ['notes/ς.md', 'notes/σ.md']] as const).entries()) {
      const entries = readTar(baseTar)
      const manifest = JSON.parse(entries.get(MANIFEST_NAME)!.toString('utf8')) as MutableExportManifest
      for (const [name, content] of [[first, 'FIRST\n'], [second, 'SECOND\n']] as const) {
        const data = Buffer.from(content, 'utf8')
        entries.set(name, data)
        manifest.files.push({ path: name, bytes: data.length, sha256: sha256(data) })
      }
      entries.set(MANIFEST_NAME, Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8'))
      const colliding = path.join(tmp, `collide-${index}.tar`)
      fs.writeFileSync(colliding, buildRawTar([...entries.entries()].map(([name, data]) => ({ path: name, data }))))
      assert.throws(() => readTar(colliding), /duplicate/i)
      const dst = path.join(tmp, `case-collide-${index}`)
      assert.throws(() => importCase(colliding, dst), /duplicate/i)
      assert.equal(fs.existsSync(dst), false)
    }
    const nfdTar = path.join(tmp, 'nfd.tar')
    fs.writeFileSync(nfdTar, buildRawTar([{ path: 'caf\u00e9.md', data: 'NFC' }, { path: 'cafe\u0301.md', data: 'NFD' }]))
    assert.throws(() => readTar(nfdTar), /duplicate/i)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
