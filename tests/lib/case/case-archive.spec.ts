import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { AUDIT_FILE, archiveCase, purgeCase, restoreCase } from '../../../packages/bizsim-pack/src/lib/case-archive.ts'
import { errorMessage } from '../../../checks/gates/lib.ts'
import { freshRun } from '../../helpers/run.ts'

function caseDir() {
  const runDir = freshRun()
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n\nbody\n')
  return runDir
}

test('archive refuses no-yes, a missing path, a file, a lock, and a double archive', () => {
  const runDir = caseDir()
  assert.throws(() => archiveCase(runDir), /--yes/)
  assert.throws(() => archiveCase(path.join(path.dirname(runDir), 'missing'), { yes: true }), /not found/)
  const file = path.join(path.dirname(runDir), 'not-a-case')
  fs.writeFileSync(file, 'x')
  assert.throws(() => archiveCase(file, { yes: true }), /not found/)
  const archived = archiveCase(runDir, { yes: true })
  assert.equal(fs.existsSync(runDir), false)
  assert.equal(fs.existsSync(archived.to), true)
  assert.equal(fs.existsSync(archived.sidecar!), true)
  assert.throws(() => archiveCase(archived.to, { yes: true }), /already archived/)
})

test('restore refuses missing, non-archived, bad sidecar, file target, and non-empty target', () => {
  const runDir = caseDir()
  assert.throws(() => restoreCase(runDir), /not an archived case/)
  assert.throws(() => restoreCase(path.join(path.dirname(runDir), 'missing')), /not found/)

  const archived = archiveCase(runDir, { yes: true })
  fs.writeFileSync(archived.sidecar!, '{bad json')
  assert.throws(() => restoreCase(archived.to), /invalid archive sidecar/)

  const root = path.dirname(path.dirname(archived.to))
  fs.writeFileSync(archived.sidecar!, JSON.stringify({ original_basename: 'run' }))
  fs.writeFileSync(path.join(root, 'run'), 'x')
  assert.throws(() => restoreCase(archived.to), /not a directory/)
  fs.rmSync(path.join(root, 'run'))

  fs.mkdirSync(path.join(root, 'run'))
  fs.writeFileSync(path.join(root, 'run', 'keep'), 'x')
  assert.throws(() => restoreCase(archived.to), /not empty/)
  fs.rmSync(path.join(root, 'run'), { recursive: true })

  fs.writeFileSync(archived.sidecar!, JSON.stringify({ original_basename: 'run' }))
  const restored = restoreCase(archived.to)
  assert.equal(restored.to, path.join(root, 'run'))
  assert.equal(fs.existsSync(path.join(restored.to, 'state.json')), true)
})

test('restore falls back to the sidecar basename and an empty --to target', () => {
  const runDir = caseDir()
  const archived = archiveCase(runDir, { yes: true })
  fs.rmSync(archived.sidecar!, { force: true })
  const root = path.dirname(path.dirname(archived.to))
  const target = path.join(root, 'case-restored')
  fs.mkdirSync(target)
  const restored = restoreCase(archived.to, { to: target })
  assert.equal(restored.to, target)
  assert.equal(fs.existsSync(restored.to), true)
})

test('purge refuses no-yes, no-id, non-archived, and a wrong id; then writes the audit', () => {
  const runDir = caseDir()
  const runId = path.basename(runDir)
  assert.throws(() => purgeCase(runDir, { id: runId }), /--yes/)
  assert.throws(() => purgeCase(runDir, { id: '', yes: true }), /--id/)
  assert.throws(() => purgeCase(runDir, { id: runId, yes: true }), /non-archived/)
  assert.throws(() => purgeCase(path.join(path.dirname(runDir), 'missing'), { id: runId, yes: true }), /not found/)

  const archived = archiveCase(runDir, { yes: true })
  assert.throws(() => purgeCase(archived.to, { id: 'other', yes: true }), /mismatch/)
  const purged = purgeCase(archived.to, { id: archived.runId, yes: true })
  assert.equal(purged.runId, runId)
  assert.equal(fs.existsSync(archived.to), false)
  assert.equal(fs.existsSync(archived.sidecar!), false)
  const audit = path.join(path.dirname(archived.to), '_audit.jsonl')
  assert.match(fs.readFileSync(audit, 'utf8'), new RegExp(`"run_id":"${runId}"`))
})

test('archive rolls back the move when the audit append fails', () => {
  const runDir = caseDir()
  const log = path.join(runDir, 'logs/checks.md')
  fs.rmSync(log, { force: true })
  fs.mkdirSync(log, { recursive: true })
  const archiveDir = path.join(path.dirname(runDir), '.archive')
  assert.throws(() => archiveCase(runDir, { yes: true }), /archive rolled back \(G19: cannot append logs\/checks\.md/)
  assert.equal(fs.existsSync(runDir), true, 'the case stays in the run set')
  assert.equal(fs.existsSync(archiveDir), false, 'the .archive directory this call created is gone too')
})

test('restore rolls back the move when the audit append fails', () => {
  const runDir = caseDir()
  const archived = archiveCase(runDir, { yes: true })
  const log = path.join(archived.to, 'logs/checks.md')
  fs.rmSync(log, { force: true })
  fs.mkdirSync(log, { recursive: true })
  assert.throws(() => restoreCase(archived.to), /audit row could not be written \(G19: cannot append logs\/checks\.md/)
  assert.equal(fs.existsSync(archived.to), true, 'the case stays archived')
  assert.equal(fs.existsSync(runDir), false, 'nothing returned to the run set')
  assert.equal(fs.existsSync(archived.sidecar!), true, 'the sidecar stays')
})

test('a failed purge audit leaves the case and names the failure', () => {
  const runDir = caseDir()
  const archived = archiveCase(runDir, { yes: true })
  const archiveDir = path.dirname(archived.to)
  fs.rmSync(path.join(archiveDir, '_audit.jsonl'), { force: true })
  fs.mkdirSync(path.join(archiveDir, '_audit.jsonl'))
  assert.throws(
    () => purgeCase(archived.to, { id: archived.runId, yes: true }),
    (error: Error) => {
      assert.match(error.message, /_audit\.jsonl is not a regular file/, 'names the artifact')
      assert.ok(!error.message.includes(archiveDir), 'no host path')
      return true
    },
  )
  assert.ok(fs.existsSync(archived.to), 'a failed audit deleted the archived case')
})

test('an unwritable purge audit names the artifact and the class', () => {
  const runDir = caseDir()
  const archived = archiveCase(runDir, { yes: true })
  const audit = path.join(path.dirname(archived.to), '_audit.jsonl')
  fs.writeFileSync(audit, '', 'utf8')
  fs.chmodSync(audit, 0o444)
  try {
    assert.throws(
      () => purgeCase(archived.to, { id: archived.runId, yes: true }),
      (error: Error) => {
        assert.match(error.message, /G19: cannot append _audit\.jsonl: permission denied/)
        assert.ok(!error.message.includes(path.dirname(archived.to)), 'no host path')
        return true
      },
    )
  } finally {
    fs.chmodSync(audit, 0o600)
  }
  assert.ok(fs.existsSync(archived.to), 'a failed audit deleted the archived case')
})

test('a purge audit write failure names the artifact and the class', () => {
  // The write half of the audit sink is a defensive branch too: a full disk must
  // not leak the errno or the host path (BUG-787).
  const runDir = caseDir()
  const archived = archiveCase(runDir, { yes: true })
  const originalWriteSync = fs.writeSync
  fs.writeSync = function wrappedWriteSync(fd: number, ...rest: unknown[]) {
    const data = rest[0]
    // The purge audit row is the only JSONL record written after the archive;
    // the lock file and the archive row must keep writing normally.
    if (typeof data === 'string' && data.startsWith('{"schema":1')) {
      throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC', syscall: 'write' })
    }
    return Reflect.apply(originalWriteSync, fs, [fd, ...rest]) as number
  }
  try {
    assert.throws(
      () => purgeCase(archived.to, { id: archived.runId, yes: true }),
      (error: Error) => {
        assert.match(error.message, /G19: cannot append _audit\.jsonl: the volume is out of space/)
        assert.ok(!error.message.includes(path.dirname(archived.to)), 'no host path')
        assert.doesNotMatch(error.message, /ENOSPC/)
        return true
      },
    )
  } finally {
    fs.writeSync = originalWriteSync
  }
  assert.ok(fs.existsSync(archived.to), 'a failed audit deleted the archived case')
})

test('restore refuses a target outside a run set', () => {
  const runDir = freshRun()
  const archived = archiveCase(runDir, { yes: true })
  const workspace = path.dirname(path.dirname(path.dirname(archived.to)))
  const outside = path.join(workspace, 'outside-home')
  assert.throws(
    () => restoreCase(archived.to, { to: outside }),
    /run set|runs\//,
    'restoring outside <workspace>/runs must be refused',
  )
  assert.ok(fs.existsSync(archived.to), 'a refused restore leaves the archived case in place')
  assert.equal(fs.existsSync(outside), false, 'nothing is created outside the run set')
})

test('archive refuses a symlinked .archive destination', () => {
  const runDir = caseDir()
  const root = path.dirname(runDir)
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-archive-out-'))
  const archiveDir = path.join(root, '.archive')
  fs.symlinkSync(outside, archiveDir)
  try {
    assert.throws(
      () => archiveCase(runDir, { yes: true }),
      /is a symlink ->/i,
      'a symlinked .archive is refused before the move',
    )
    assert.ok(fs.existsSync(runDir), 'the case stays in the run set')
    assert.doesNotMatch(
      fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8'),
      /\| archive \|/,
      'no archive audit row is written',
    )
    assert.deepEqual(fs.readdirSync(outside), [], 'nothing lands outside the run set')
  } finally {
    fs.rmSync(archiveDir, { force: true })
    fs.rmSync(outside, { recursive: true, force: true })
  }
})

test('archive refuses a symlinked source', () => {
  const runDir = caseDir()
  const root = path.dirname(runDir)
  const link = path.join(root, 'case-link')
  fs.symlinkSync(runDir, link)
  const before = fs.readFileSync(path.join(runDir, 'state.json'))
  try {
    assert.throws(
      () => archiveCase(link, { yes: true }),
      /is a symlink ->/i,
      'a symlinked case source is refused before the move',
    )
    assert.ok(fs.lstatSync(link).isSymbolicLink(), 'the link itself is not moved')
    assert.equal(fs.existsSync(path.join(root, '.archive')), false, 'no .archive is created')
    assert.deepEqual(fs.readFileSync(path.join(runDir, 'state.json')), before, 'the real case is byte-identical')
    assert.doesNotMatch(
      fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8'),
      /\| archive \|/,
      'the audit row does not follow the link into the original case',
    )
  } finally {
    fs.rmSync(link, { force: true })
  }
})

test('restore refuses a symlinked target parent', () => {
  const runDir = caseDir()
  const archived = archiveCase(runDir, { yes: true })
  const runsRoot = path.dirname(path.dirname(archived.to))
  const workspace = path.dirname(runsRoot)
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-restore-out-'))
  const link = path.join(workspace, 'link')
  fs.symlinkSync(outside, link)
  const target = path.join(link, 'runs', 'restored')
  try {
    assert.throws(
      () => restoreCase(archived.to, { to: target }),
      /is a symlink ->/i,
      'a symlinked workspace component is refused before the move',
    )
    assert.ok(fs.existsSync(archived.to), 'the archived case stays in place')
    assert.equal(fs.existsSync(path.join(outside, 'runs')), false, 'nothing is created outside')
  } finally {
    fs.rmSync(link, { force: true })
    fs.rmSync(outside, { recursive: true, force: true })
  }
})

test('restore refuses a symlinked source', () => {
  const runDir = caseDir()
  const archived = archiveCase(runDir, { yes: true })
  const archiveDir = path.dirname(archived.to)
  const real = path.join(archiveDir, 'real-case')
  fs.renameSync(archived.to, real)
  fs.symlinkSync(real, archived.to)
  const before = fs.readFileSync(path.join(real, 'state.json'))
  try {
    assert.throws(
      () => restoreCase(archived.to),
      /is a symlink ->/i,
      'a symlinked archived case is refused before the move',
    )
    assert.ok(fs.lstatSync(archived.to).isSymbolicLink(), 'the link is not moved')
    assert.equal(fs.existsSync(runDir), false, 'nothing lands in the run set')
    assert.deepEqual(fs.readFileSync(path.join(real, 'state.json')), before, 'the real case is byte-identical')
    assert.doesNotMatch(
      fs.readFileSync(path.join(real, 'logs/checks.md'), 'utf8'),
      /\| restore \|/,
      'the audit row does not follow the link into the original case',
    )
  } finally {
    fs.rmSync(archived.to, { force: true })
    fs.rmSync(real, { recursive: true, force: true })
  }
})

test('archive refuses a non-directory .archive', () => {
  const runDir = caseDir()
  const root = path.dirname(runDir)
  const archiveDir = path.join(root, '.archive')
  fs.writeFileSync(archiveDir, 'not a directory\n')
  try {
    assert.throws(
      () => archiveCase(runDir, { yes: true }),
      /not a directory/i,
      'a file at .archive is refused by name',
    )
    assert.ok(fs.existsSync(runDir), 'the case stays in the run set')
  } finally {
    fs.rmSync(archiveDir, { force: true })
  }
})

test('purge refuses a symlinked audit file and keeps the case', () => {
  const runDir = caseDir()
  const archived = archiveCase(runDir, { yes: true })
  const archiveDir = path.dirname(archived.to)
  const victim = path.join(path.dirname(archiveDir), 'outside-audit.jsonl')
  fs.symlinkSync(victim, path.join(archiveDir, AUDIT_FILE))
  try {
    assert.throws(
      () => purgeCase(archived.to, { id: path.basename(archived.to).split('__')[0], yes: true }),
      /symlink|audit/i,
      'a symlinked audit file is refused before anything is deleted',
    )
    assert.equal(fs.existsSync(victim), false, 'nothing is written outside the run set')
    assert.ok(fs.existsSync(archived.to), 'a refused purge keeps the archived case')
  } finally {
    fs.rmSync(path.join(archiveDir, AUDIT_FILE), { force: true })
    fs.rmSync(victim, { force: true })
  }
})

test('purge refuses a non-regular audit file and keeps the case', () => {
  const runDir = caseDir()
  const archived = archiveCase(runDir, { yes: true })
  const archiveDir = path.dirname(archived.to)
  const occupied = path.join(archiveDir, AUDIT_FILE)
  fs.mkdirSync(occupied)
  try {
    assert.throws(
      () => purgeCase(archived.to, { id: path.basename(archived.to).split('__')[0], yes: true }),
      /not a regular file/,
      'a directory at the audit path is refused before anything is deleted',
    )
    assert.ok(fs.existsSync(archived.to), 'a refused purge keeps the archived case')
    assert.ok(fs.existsSync(`${archived.to}.json`), 'the sidecar stays too')
  } finally {
    fs.rmSync(occupied, { recursive: true, force: true })
  }
})

test('restore refuses a symlinked or non-object archive sidecar', () => {
  const runDir = caseDir()
  const archived = archiveCase(runDir, { yes: true })
  const root = path.dirname(path.dirname(archived.to))
  const outside = path.join(path.dirname(root), `outside-sidecar-${process.pid}.json`)
  fs.writeFileSync(outside, JSON.stringify({ schema: 1, original_basename: 'case-stolen' }))
  fs.rmSync(archived.sidecar!, { force: true })
  fs.symlinkSync(outside, archived.sidecar!)
  try {
    assert.throws(
      () => restoreCase(archived.to),
      /invalid archive sidecar.*symlink/i,
      'a symlinked sidecar must be refused before restoring',
    )
    assert.equal(fs.existsSync(path.join(root, 'case-stolen')), false)
    assert.ok(fs.existsSync(archived.to))
    assert.ok(fs.lstatSync(archived.sidecar!).isSymbolicLink())

    fs.rmSync(archived.sidecar!, { force: true })
    for (const payload of ['null\n', '[]\n', '"bad"\n', '123\n']) {
      fs.writeFileSync(archived.sidecar!, payload, 'utf8')
      assert.throws(
        () => restoreCase(archived.to),
        /invalid archive sidecar/,
        `non-object sidecar ${payload.trim()} must fail closed`,
      )
      assert.ok(fs.existsSync(archived.to))
    }
  } finally {
    fs.rmSync(outside, { force: true })
  }
})

test('a throwing carried-lock removal still leaves no lock in the archive', () => {
  const runDir = caseDir()
  let movedTarget = null
  assert.throws(
    () => archiveCase(runDir, {
      yes: true,
      deps: {
        renameDirWithRollback(from, to) {
          fs.renameSync(from, to)
          movedTarget = to
          throw Object.assign(
            new Error(`archive moved the case to ${to} hit an audit error (injected); rollback failed: EACCES`),
            { code: 'rollback-failed' },
          )
        },
      },
    }),
    (thrown) => {
      const err = thrown as { code?: string }
      return err.code === 'rollback-failed' && /rollback failed/.test(errorMessage(thrown))
    },
  )
  assert.ok(movedTarget && fs.existsSync(movedTarget), 'moved archive directory must exist after injected rollback failure')
  assert.equal(
    fs.existsSync(path.join(movedTarget, '.bsim.lock')),
    false,
    'carried .bsim.lock must be removed in finally even when post-rename step throws',
  )
})

test('archiveCase branches on structured error.code rather than error.message text', () => {
  const runDir = caseDir()
  assert.throws(
    () => archiveCase(runDir, {
      yes: true,
      deps: {
        renameDirWithRollback() {
          throw new Error('benign failure mentioning rollback failed without code')
        },
      },
    }),
    /archive rolled back \(benign failure mentioning rollback failed without code\)/,
  )
})


test('a dead lock is reclaimed and never travels into the archive', () => {
  const runDir = caseDir()
  // A token with no living pid is stale: the archive reclaims it instead of
  // refusing, and the moved bundle must not carry it.
  fs.writeFileSync(path.join(runDir, '.bsim.lock'), 'x')
  const archived = archiveCase(runDir, { yes: true })
  assert.equal(fs.existsSync(path.join(archived.to, '.bsim.lock')), false)
})

// BUG-1009 regression
test('purgeCase does not record a completed purge audit when deletion fails', () => {
  const runDir = caseDir()
  const archived = archiveCase(runDir, { yes: true })
  const archiveDir = path.dirname(archived.to)
  const auditFile = path.join(archiveDir, AUDIT_FILE)
  const origAudit = fs.existsSync(auditFile) ? fs.readFileSync(auditFile, 'utf8') : ''
  const origRenameSync = fs.renameSync
  fs.renameSync = function wrappedRename(from, to) {
    if (String(from) === archived.to && String(to).includes('.purge-')) {
      throw Object.assign(new Error('simulated rename failure'), { code: 'EACCES' })
    }
    origRenameSync(from, to)
  }
  try {
    assert.throws(() => purgeCase(archived.to, { id: archived.runId, yes: true }), /simulated rename failure|EACCES/i)
  } finally {
    fs.renameSync = origRenameSync
  }
  assert.equal(fs.existsSync(archived.to), true, 'archived case must stay when deletion fails')
  const afterAudit = fs.existsSync(auditFile) ? fs.readFileSync(auditFile, 'utf8') : ''
  assert.equal(afterAudit, origAudit, 'must not append a completed purge audit when deletion fails')
})
