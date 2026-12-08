import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import type { PathLike, Stats } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { insidePath, assertCaseTarget, assertContainedPath, archivedReplacementHint } from '../../../packages/bizsim-pack/src/lib/paths.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { freezeTraceSummary, writeTrace } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { readTextResult } from '../../../packages/bizsim-pack/src/lib/read.ts'
import { writeAtomic } from '../../../packages/bizsim-pack/src/lib/write.ts'
import { tempDir } from '../../helpers/paths.ts'
import { BP } from '../../helpers/paths.ts'

function scratch() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-path-'))
}

test('G17: containment is decided on segments, not a string prefix', () => {
  const root = scratch()
  const inside = path.join(root, 'a', 'b')
  const sibling = path.join(root, 'a', 'bc')
  fs.mkdirSync(inside, { recursive: true })
  fs.mkdirSync(sibling, { recursive: true })
  assert.equal(insidePath(inside, path.join(inside, 'c.md')), true)
  assert.equal(insidePath(inside, inside), true)
  assert.equal(insidePath(inside, path.join(sibling, 'c.md')), false, 'a sibling prefix is outside')
  assert.equal(insidePath(inside, path.join(inside, '..', 'escape.md')), false, 'a parent walk is outside')
  fs.rmSync(root, { recursive: true, force: true })
})

test('G18: a symlink that leaves the case root is outside', () => {
  const root = scratch()
  const caseDir = path.join(root, 'case')
  const outside = path.join(root, 'outside')
  fs.mkdirSync(caseDir)
  fs.mkdirSync(outside)
  fs.symlinkSync(outside, path.join(caseDir, 'link'))
  assert.equal(insidePath(caseDir, path.join(caseDir, 'link', 'x.md')), false)
  fs.rmSync(root, { recursive: true, force: true })
})

test('G17: a run-set root is not a case target', () => {
  const root = scratch()
  const runs = path.join(root, 'runs')
  const leaf = path.join(runs, 'case-x')
  fs.mkdirSync(leaf, { recursive: true })
  assert.throws(() => assertCaseTarget(runs), /\bG17\b.*(run-set|case leaf)/)
  assert.equal(assertCaseTarget(leaf), path.resolve(leaf))
  fs.rmSync(root, { recursive: true, force: true })
})

test('G17/G18/G19: assertContainedPath and writeAtomic surface rule ids and clean temps on failure', () => {
  const root = scratch()
  const caseDir = path.join(root, 'case')
  const outside = path.join(root, 'outside')
  fs.mkdirSync(caseDir)
  fs.mkdirSync(outside)
  fs.symlinkSync(outside, path.join(caseDir, 'link'))

  assert.throws(() => assertContainedPath(caseDir, path.join(outside, 'x.md')), /\bG17\b/)
  assert.throws(() => assertContainedPath(caseDir, path.join(caseDir, 'link', 'x.md')), /\bG18\b/)

  const target = path.join(caseDir, 'doc.md')
  writeAtomic(caseDir, target, 'v1\n')
  assert.equal(fs.readFileSync(target, 'utf8'), 'v1\n')

  assert.throws(
    () => writeAtomic(caseDir, target, 'v2\n', {
      rename() {
        throw new Error('disk full')
      },
    }),
    /\bG19\b.*disk full/,
  )
  assert.equal(fs.readFileSync(target, 'utf8'), 'v1\n')
  assert.deepEqual(fs.readdirSync(caseDir).filter(name => name.endsWith('.tmp')), [])
  fs.rmSync(root, { recursive: true, force: true })
})

test('G18: dangling symlinks, lexical .. across symlinks, and symlink loops never bypass containment', () => {
  const root = scratch()
  const caseDir = path.join(root, 'case')
  const outside = path.join(root, 'outside')
  fs.mkdirSync(path.join(caseDir, 'deliverables'), { recursive: true })
  fs.mkdirSync(outside, { recursive: true })

  // C1.1: dangling symlink pointing to a non-existent path outside the case
  fs.symlinkSync(path.join(outside, 'missing-secret.md'), path.join(caseDir, 'deliverables', 'dangling.md'))
  fs.symlinkSync(path.join(outside, 'missing-dir'), path.join(caseDir, 'dangling_dir'))
  assert.equal(insidePath(caseDir, path.join(caseDir, 'deliverables', 'dangling.md')), false)
  assert.equal(insidePath(caseDir, path.join(caseDir, 'dangling_dir', 'secret.md')), false)
  assert.throws(() => assertContainedPath(caseDir, 'deliverables/dangling.md'), /\bG18\b/)
  assert.throws(() => assertContainedPath(caseDir, 'dangling_dir/secret.md'), /\bG18\b/)

  // Intra-case dangling symlink stays inside when symlinks are allowed, fails G18 when rejectSymlinks: true
  fs.symlinkSync('real-missing.md', path.join(caseDir, 'deliverables', 'intra.md'))
  assert.equal(insidePath(caseDir, path.join(caseDir, 'deliverables', 'intra.md')), true)
  assert.equal(assertContainedPath(caseDir, 'deliverables/intra.md').rel, 'deliverables/real-missing.md')
  assert.throws(() => assertContainedPath(caseDir, 'deliverables/intra.md', { rejectSymlinks: true }), /\bG18\b/)

  // Symlink cycle terminates cleanly with G18
  fs.symlinkSync('loop_b', path.join(caseDir, 'loop_a'))
  fs.symlinkSync('loop_a', path.join(caseDir, 'loop_b'))
  assert.throws(() => assertContainedPath(caseDir, 'loop_a'), /\bG18\b/)

  // C1.2: lexical .. collapse must not skip an interior escaping symlink, while .. escape is G17
  fs.symlinkSync(outside, path.join(caseDir, 'escape_real'))
  assert.throws(() => assertContainedPath(caseDir, 'escape_real/../deliverables/ok.md', { rejectSymlinks: true }), /\bG18\b/)
  assert.throws(() => assertContainedPath(caseDir, 'escape_real/../deliverables/ok.md'), /\bG18\b/)
  assert.throws(() => assertContainedPath(caseDir, '../escape.md'), /\bG17\b/)
  assert.equal(assertContainedPath(caseDir, 'deliverables/../ok.md').rel, 'ok.md')

  fs.rmSync(root, { recursive: true, force: true })
})

test('G18: writeTrace and freezeTraceSummary refuse symlinked targets inside a case', () => {
  const root = scratch()
  const runDir = path.join(root, 'runs', 'case-trace')
  const outside = path.join(root, 'outside-logs')
  const fakeHome = path.join(root, 'dsh-home')
  const sessionDir = path.join(fakeHome, 'sessions', '--test--', 'session-trace-1')
  fs.mkdirSync(outside, { recursive: true })
  fs.mkdirSync(sessionDir, { recursive: true })
  fs.writeFileSync(
    path.join(sessionDir, 'session.v4.jsonl'),
    `${JSON.stringify({ seq: 1, type: 'session/created', ts: '2026-11-14T00:00:00Z', data: { agentPreset: 'bizsim:lead' } })}\n`,
    'utf8',
  )
  initRun({ runDir, bpPath: BP, runType: 'quick_review' })
  mutateState(runDir, (draft) => {
    draft.session_id = 'session-trace-1'
  })

  fs.rmSync(path.join(runDir, 'logs'), { recursive: true, force: true })
  fs.symlinkSync(outside, path.join(runDir, 'logs'))
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = fakeHome
  try {
    assert.throws(() => freezeTraceSummary(runDir), /\bG18\b/)
    assert.deepEqual(fs.readdirSync(outside), [], 'freezeTraceSummary must not write outside runDir')
    fs.symlinkSync(path.join(outside, 'TRACE.md'), path.join(runDir, 'TRACE.md'))
    assert.throws(() => writeTrace(runDir), /\bG18\b/)
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('assertContainedPath rejects a non-string and a NUL-bearing target', () => {
  const root = tempDir('bsim-paths-')
  assert.throws(() => assertContainedPath(root, 42 as never), /G17|not a path/)
  assert.throws(() => assertContainedPath(root, 'a\0b'), /G17|not a path/)
  assert.doesNotThrow(() => assertContainedPath(root, 'a/b.md'))
})

test('assertContainedPath blocks POSIX backslash symlinks and external symlinks into the case', () => {
  const root = scratch()
  const caseDir = path.join(root, 'case')
  const outsideSecret = path.join(root, 'secret.txt')
  const extLink = path.join(root, 'ext-link.md')
  fs.mkdirSync(caseDir, { recursive: true })
  fs.writeFileSync(outsideSecret, 'TOP_SECRET\n', 'utf8')
  fs.writeFileSync(path.join(caseDir, 'RUN.md'), '# RUN\n', 'utf8')

  if (path.sep === '/') {
    fs.symlinkSync(outsideSecret, path.join(caseDir, 'a\\b.md'))
    assert.throws(() => assertContainedPath(caseDir, 'a\\b.md'), /\bG18\b/)
    const leaked = readTextResult(caseDir, 'a\\b.md')
    assert.equal(leaked.ok, false)
    assert.equal(leaked.status, 'escaped')
    assert.match(leaked.error?.message ?? '', /\bG18\b/)
  }

  fs.symlinkSync(path.join(caseDir, 'RUN.md'), extLink)
  assert.throws(() => assertContainedPath(caseDir, extLink, { rejectSymlinks: true }), /\bG1[78]\b/)
  assert.throws(() => assertContainedPath(caseDir, extLink), /\bG1[78]\b/)
  assert.throws(() => writeAtomic(caseDir, extLink, 'OVERWRITTEN\n', { rejectSymlinks: true }), /\bG1[78]\b/)
  assert.equal(fs.lstatSync(extLink).isSymbolicLink(), true, 'external symlink must never be overwritten')
  assert.equal(fs.readFileSync(path.join(caseDir, 'RUN.md'), 'utf8'), '# RUN\n')
  fs.rmSync(root, { recursive: true, force: true })
})

test('writeAtomic fails cleanly on file root, blocked subdir, and unreadable archive lookup', () => {
  const root = tempDir('bsim-write-err-')
  const notDir = path.join(root, 'regular-file')
  fs.writeFileSync(notDir, 'x', 'utf8')
  assert.throws(() => writeAtomic(notDir, 'a.md', 'y'), /case root is not a directory/)

  const caseDir = path.join(root, 'ws', 'runs', 'case-a')
  fs.mkdirSync(caseDir, { recursive: true })
  fs.writeFileSync(path.join(caseDir, 'blocker'), 'x', 'utf8')
  assert.throws(() => writeAtomic(caseDir, 'blocker/sub/a.md', 'y'), /case root directory does not exist/)

  if (process.platform !== 'win32' && typeof process.getuid === 'function' && process.getuid() !== 0) {
    const roCase = path.join(root, 'ws', 'runs', 'case-ro')
    fs.mkdirSync(roCase, { recursive: true })
    fs.chmodSync(roCase, 0o555)
    try {
      assert.throws(() => writeAtomic(roCase, 'sub/a.md', 'y'))
    } finally {
      fs.chmodSync(roCase, 0o755)
    }

    const archiveDir = path.join(root, 'ws', 'runs', '.archive')
    fs.mkdirSync(archiveDir, { recursive: true })
    fs.chmodSync(archiveDir, 0o000)
    try {
      assert.equal(archivedReplacementHint(path.join(root, 'ws', 'runs', 'case-gone')), null)
    } finally {
      fs.chmodSync(archiveDir, 0o755)
    }

    const origLstat = fs.lstatSync
    const origReaddir = fs.readdirSync
    // The imported namespace is immutable to the type system, not at runtime.
    const patchedLstat = (target: PathLike): Stats => {
      if (String(target) === archiveDir) throw Object.assign(new Error('EIO'), { code: 'EIO' })
      return origLstat(target)
    }
    Reflect.set(fs, 'lstatSync', patchedLstat)
    try {
      assert.throws(() => archivedReplacementHint(path.join(root, 'ws', 'runs', 'case-gone')), /EIO/)
    } finally {
      Reflect.set(fs, 'lstatSync', origLstat)
    }

    const patchedReaddir = (target: PathLike): string[] => {
      if (String(target) === archiveDir) throw Object.assign(new Error('EIO'), { code: 'EIO' })
      return origReaddir(target)
    }
    Reflect.set(fs, 'readdirSync', patchedReaddir)
    try {
      assert.throws(() => archivedReplacementHint(path.join(root, 'ws', 'runs', 'case-gone')), /EIO/)
    } finally {
      Reflect.set(fs, 'readdirSync', origReaddir)
    }
  }
})
