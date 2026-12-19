import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { bsim, freshRun, workspaceOf } from '../helpers/run.ts'

/** The archive sidecar and result rows these assertions read. */
interface ArchiveResult {
  runId: string
  to: string
}

interface ArchiveSidecar {
  original_basename: string
}

function withCase() {
  const runDir = freshRun()
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n\nbody\n')
  return runDir
}

test('archive requires --yes, moves under .archive, and list hides it', () => {
  const runDir = withCase()
  const root = path.dirname(runDir)
  const no = bsim(['archive', runDir])
  assert.equal(no.status, 2)
  assert.match(no.stderr, /--yes/)
  const yes = bsim(['archive', runDir, '--yes', '--json'])
  assert.equal(yes.status, 0, yes.stderr)
  const result = JSON.parse(yes.stdout) as ArchiveResult
  assert.equal(result.runId, path.basename(runDir))
  assert.ok(result.to.includes(`${path.sep}.archive${path.sep}`))
  assert.equal(fs.existsSync(runDir), false)
  assert.equal(fs.existsSync(path.join(result.to, 'state.json')), true)
  assert.equal(fs.existsSync(`${result.to}.json`), true)
  const listed = bsim(['list', '--workspace', workspaceOf(runDir)])
  assert.equal(listed.status, 0, listed.stderr)
  assert.doesNotMatch(listed.stdout, /\brun\b/)
  assert.equal(bsim(['index', '--workspace', workspaceOf(runDir)]).status, 0)
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'INDEX.md'), 'utf8'), /case-run/)
})

test('restore returns the original basename and appends a row', () => {
  const runDir = withCase()

  const archived = JSON.parse(bsim(['archive', runDir, '--yes', '--json']).stdout) as ArchiveResult
  const restored = bsim(['restore', archived.to])
  assert.equal(restored.status, 0, restored.stderr)
  assert.equal(fs.existsSync(runDir), true)
  assert.equal(fs.existsSync(`${archived.to}.json`), false)
  assert.match(fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8'), /\| archive \| PASS \|/)
  assert.match(fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8'), /\| restore \| PASS \|/)
  const status = bsim(['status', runDir])
  assert.equal(status.status, 0, status.stderr)
})

test('archive refuses a live lock and a non-archived purge', () => {
  const runDir = withCase()
  fs.writeFileSync(path.join(runDir, '.bsim.lock'), String(process.pid))
  const locked = bsim(['archive', runDir, '--yes'])
  assert.equal(locked.status, 2)
  assert.match(locked.stderr, /locked/)
  fs.rmSync(path.join(runDir, '.bsim.lock'))
  const purge = bsim(['purge', runDir, '--id', path.basename(runDir), '--yes'])
  assert.equal(purge.status, 2)
  assert.match(purge.stderr, /non-archived/)
})

test('purge needs the archived run id, --yes, and leaves a session log alone', () => {
  const runDir = withCase()
  const root = path.dirname(runDir)
  const home = path.join(root, 'home')
  const session = path.join(home, 'sessions', '--group--', 'session-keep-0001')
  fs.mkdirSync(session, { recursive: true })
  fs.writeFileSync(path.join(session, 'session.v4.jsonl'), '{}\n')
  const archived = JSON.parse(bsim(['archive', runDir, '--yes', '--json'], { DSH_HOME: home }).stdout) as ArchiveResult
  const noId = bsim(['purge', archived.to, '--yes'], { DSH_HOME: home })
  assert.equal(noId.status, 2)
  const wrongId = bsim(['purge', archived.to, '--id', 'other', '--yes'], { DSH_HOME: home })
  assert.equal(wrongId.status, 2)
  const noYes = bsim(['purge', archived.to, '--id', path.basename(runDir)], { DSH_HOME: home })
  assert.equal(noYes.status, 2)
  const purged = bsim(['purge', archived.to, '--id', path.basename(runDir), '--yes', '--json'], { DSH_HOME: home })
  assert.equal(purged.status, 0, purged.stderr)
  assert.equal(fs.existsSync(archived.to), false)
  assert.equal(fs.existsSync(path.join(session, 'session.v4.jsonl')), true)
  const audit = fs.readFileSync(path.join(root, '.archive/_audit.jsonl'), 'utf8')
  assert.match(audit, new RegExp(`"run_id":"${path.basename(runDir)}"`))
})

test('restore refuses an existing target and --to moves to a chosen name', () => {
  const runDir = withCase()
  const root = path.dirname(runDir)
  const archived = JSON.parse(bsim(['archive', runDir, '--yes', '--json']).stdout) as ArchiveResult
  fs.mkdirSync(runDir, { recursive: true })
  fs.writeFileSync(path.join(runDir, 'keep.txt'), 'x')
  const collision = bsim(['restore', archived.to])
  assert.equal(collision.status, 2)
  assert.match(collision.stderr, /not empty/)
  fs.rmSync(runDir, { recursive: true, force: true })
  const target = path.join(root, 'case-restored')
  const moved = bsim(['restore', archived.to, '--to', target])
  assert.equal(moved.status, 0, moved.stderr)
  assert.equal(fs.existsSync(path.join(target, 'state.json')), true)
})

test('restore --to refuses the pack, home, and DSH-owned roots', () => {
  const runDir = withCase()
  const archived = JSON.parse(bsim(['archive', runDir, '--yes', '--json']).stdout) as ArchiveResult
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-restore-home-'))
  const home = path.join(base, 'home')
  fs.mkdirSync(home)
  const target = path.join(home, 'restored-case')
  const refused = bsim(['restore', archived.to, '--to', target], { DSH_HOME: home })
  assert.equal(refused.status, 2)
  assert.match(refused.stderr, /inside the DSH home|case root/)
  assert.equal(fs.existsSync(target), false, 'a refused restore created the protected target')
  assert.ok(fs.existsSync(archived.to), 'a refused restore keeps the archived case')
})

test('a sidecar basename escape is refused without an explicit restore target', () => {
  const runDir = withCase()
  const runs = path.dirname(runDir)
  const workspace = path.dirname(runs)
  const archived = JSON.parse(bsim(['archive', runDir, '--yes', '--json']).stdout) as ArchiveResult
  const sidecar = `${archived.to}.json`
  const data = JSON.parse(fs.readFileSync(sidecar, 'utf8')) as ArchiveSidecar
  data.original_basename = '../escaped'
  fs.writeFileSync(sidecar, JSON.stringify(data), 'utf8')
  const restored = bsim(['restore', archived.to])
  assert.notEqual(restored.status, 0)
  assert.match(restored.stderr, /unsafe original basename|explicit restore target/)
  assert.equal(fs.existsSync(path.join(workspace, 'escaped')), false, 'restore escaped the runs root')
  assert.equal(fs.existsSync(path.join(runs, 'escaped', 'state.json')), false)
})

test('archive leaves the case in place when .archive is a symlink', () => {
  const runDir = withCase()
  const runs = path.dirname(runDir)
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-archive-link-'))
  const archiveDir = path.join(runs, '.archive')
  fs.symlinkSync(outside, archiveDir)
  try {
    const refused = bsim(['archive', runDir, '--yes'])
    assert.notEqual(refused.status, 0, 'a symlinked .archive must not archive')
    assert.match(refused.stderr, /symlink/i)
    assert.ok(fs.existsSync(runDir), 'the case stays in the run set')
    assert.deepEqual(fs.readdirSync(outside), [], 'nothing lands outside the run set')
  } finally {
    fs.rmSync(archiveDir, { force: true })
    fs.rmSync(outside, { recursive: true, force: true })
  }
})

test('archive leaves a symlinked source untouched', () => {
  const runDir = withCase()
  const runs = path.dirname(runDir)
  const link = path.join(runs, 'case-link')
  fs.symlinkSync(runDir, link)
  try {
    const refused = bsim(['archive', link, '--yes'])
    assert.notEqual(refused.status, 0, 'a symlinked case source must not archive')
    assert.match(refused.stderr, /symlink/i)
    assert.ok(fs.lstatSync(link).isSymbolicLink(), 'the link stays where it was')
    assert.equal(fs.existsSync(path.join(runs, '.archive')), false, 'no archive directory is created')
  } finally {
    fs.rmSync(link, { force: true })
  }
})

test('restore does not move through a symlinked parent', () => {
  const runDir = withCase()
  const archived = JSON.parse(bsim(['archive', runDir, '--yes', '--json']).stdout) as ArchiveResult
  const workspace = path.dirname(path.dirname(path.dirname(archived.to)))
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-restore-link-'))
  const link = path.join(workspace, 'link')
  fs.symlinkSync(outside, link)
  try {
    const refused = bsim(['restore', archived.to, '--to', path.join(link, 'runs', 'restored')])
    assert.notEqual(refused.status, 0, 'a symlinked target parent must not restore')
    assert.match(refused.stderr, /symlink/i)
    assert.ok(fs.existsSync(archived.to), 'the archived case stays in place')
    assert.equal(fs.existsSync(path.join(outside, 'runs')), false, 'nothing is created outside')
  } finally {
    fs.rmSync(link, { force: true })
    fs.rmSync(outside, { recursive: true, force: true })
  }
})

test('restore leaves a symlinked archived case alone', () => {
  const runDir = withCase()
  const archived = JSON.parse(bsim(['archive', runDir, '--yes', '--json']).stdout) as ArchiveResult
  const runs = path.dirname(path.dirname(archived.to))
  const real = path.join(runs, '.archive', 'real-case')
  fs.renameSync(archived.to, real)
  fs.symlinkSync(real, archived.to)
  try {
    const refused = bsim(['restore', archived.to])
    assert.notEqual(refused.status, 0, 'a symlinked archived case must not restore')
    assert.match(refused.stderr, /symlink/i)
    assert.ok(fs.lstatSync(archived.to).isSymbolicLink(), 'the link stays in the archive')
    assert.equal(fs.existsSync(runDir), false, 'nothing lands in the run set')
    assert.doesNotMatch(
      fs.readFileSync(path.join(real, 'logs/checks.md'), 'utf8'),
      /\| restore \|/,
      'the audit row does not follow the link',
    )
  } finally {
    fs.rmSync(archived.to, { force: true })
    fs.rmSync(real, { recursive: true, force: true })
  }
})

test('an import target inside an existing run bundle or outside a run set is refused', () => {
  const runDir = withCase()
  const tarOut = path.join(path.dirname(runDir), 'export-containment.tar')
  const exported = bsim(['export', runDir, '--out', tarOut])
  assert.equal(exported.status, 0, exported.stderr)

  const insideCase = bsim(['import', tarOut, path.join(runDir, 'imported')])
  assert.notEqual(insideCase.status, 0, 'import inside an existing run bundle must be refused')

  const plainDir = path.join(path.dirname(path.dirname(runDir)), 'plain-target')
  const outsideRunSet = bsim(['import', tarOut, plainDir])
  assert.notEqual(outsideRunSet.status, 0, 'import outside a runs/ run set must be refused')
})
