import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import type { PathOrFileDescriptor } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  mutateState,
  mutateStateWithAudit,
  newState,
  readState,
  validateState,
  withGuardedCaseLock,
  withLock,
} from '../../../packages/bizsim-pack/src/lib/state.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { BP } from '../../helpers/paths.ts'

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-lock-internals-'))
}

/** Swap `node:fs` functions for fault injection, then restore every one. */
function patchFs(overrides: Partial<typeof fs>): () => void {
  const saved = new Map<keyof typeof fs, unknown>()
  for (const key of Object.keys(overrides) as Array<keyof typeof fs>) {
    saved.set(key, fs[key])
  }
  Object.assign(fs, overrides)
  return () => {
    Object.assign(fs, Object.fromEntries(saved))
  }
}

/** Make the deadline pass after one wait, without sleeping. */
function patchNow() {
  const original = Date.now
  const values = [0, 1000, 5000]
  let index = 0
  Date.now = () => original() + (values[Math.min(index++, values.length - 1)] ?? 0)
  return () => { Date.now = original }
}

test('newState rejects an unknown run type', () => {
  assert.throws(() => newState({ runId: 'x', runType: 'bogus', bpSha256: 'e'.repeat(64) }), /invalid run type/)
})

test('validateState rejects an unversioned agent pack and a malformed behavior digest', () => {
  const state = newState({ runId: 'x', runType: 'quick_review', bpSha256: 'e'.repeat(64) })
  assert.throws(
    () => validateState({ ...state, run_schema_version: 10, agent_pack: null }),
    /agent_pack must name/,
  )
  assert.throws(
    () => validateState({ ...state, agent_pack: { ...state.agent_pack, behaviorDigest: 'nope' } }),
    /behaviorDigest must be 64 hex/,
  )
})

test('a dead claim is cleared and the lock is acquired', () => {
  const dir = tempDir()
  try {
    fs.writeFileSync(path.join(dir, '.bsim.lock.reclaim'), '999999\n')
    let ran = false
    withLock(dir, () => { ran = true })
    assert.equal(ran, true)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a live claim waits until the deadline', () => {
  const dir = tempDir()
  const restoreNow = patchNow()
  try {
    fs.writeFileSync(path.join(dir, '.bsim.lock.reclaim'), `${process.pid}\n`)
    assert.throws(() =>{  withLock(dir, () => {}) }, /locked by another bsim process/)
  } finally {
    restoreNow()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('an unreadable claim is treated as live and waits', () => {
  const dir = tempDir()
  const restoreNow = patchNow()
  try {
    fs.mkdirSync(path.join(dir, '.bsim.lock.reclaim'))
    assert.throws(() =>{  withLock(dir, () => {}) }, /locked by another bsim process/)
  } finally {
    restoreNow()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a claim EEXIST during reclaim is cleared and retried', () => {
  const dir = tempDir()
  const restoreNow = patchNow()
  const originalLink = fs.linkSync
  const restoreFs = patchFs({
    linkSync: (from, to) => {
      if (String(to).endsWith('.bsim.lock.reclaim')) throw Object.assign(new Error('EEXIST'), { code: 'EEXIST' })
      originalLink(from, to)
    },
  })
  try {
    fs.writeFileSync(path.join(dir, '.bsim.lock'), '999999\n')
    assert.throws(() =>{  withLock(dir, () => {}) }, /locked by another bsim process/)
  } finally {
    restoreFs()
    restoreNow()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a non-EEXIST claim open error surfaces', () => {
  const dir = tempDir()
  const originalLink = fs.linkSync
  const restoreFs = patchFs({
    linkSync: (from, to) => {
      if (String(to).endsWith('.bsim.lock.reclaim')) throw Object.assign(new Error('EACCES'), { code: 'EACCES' })
      originalLink(from, to)
    },
  })
  try {
    fs.writeFileSync(path.join(dir, '.bsim.lock'), '999999\n')
    assert.throws(() =>{  withLock(dir, () => {}) }, /EACCES/)
  } finally {
    restoreFs()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a missing lock during reclaim retries', () => {
  const dir = tempDir()
  const restoreNow = patchNow()
  const originalLink = fs.linkSync
  const restoreFs = patchFs({
    linkSync: (from, to) => {
      if (String(to).includes('.stale-')) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
      originalLink(from, to)
    },
  })
  try {
    fs.writeFileSync(path.join(dir, '.bsim.lock'), '999999\n')
    assert.throws(() =>{  withLock(dir, () => {}) }, /locked by another bsim process/)
  } finally {
    restoreFs()
    restoreNow()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a replaced lock is restored and reclaimed', () => {
  const dir = tempDir()
  const restoreNow = patchNow()
  const original = fs.linkSync
  const restoreFs = patchFs({
    linkSync: (from, to) => {
      original(from, to)
      if (String(to).includes('.stale-')) fs.writeFileSync(to, '0:foreign\n')
    },
  })
  try {
    fs.writeFileSync(path.join(dir, '.bsim.lock'), '999999\n')
    assert.throws(() =>{  withLock(dir, () => {}) }, /locked by another bsim process/)
  } finally {
    restoreFs()
    restoreNow()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a claim appearing after acquisition gives the lock back', () => {
  const dir = tempDir()
  const restoreNow = patchNow()
  const originalLink = fs.linkSync
  const originalExists = fs.existsSync
  let acquired = false
  const restoreFs = patchFs({
    linkSync: (from, to) => {
      originalLink(from, to)
      if (String(to).endsWith('.bsim.lock')) acquired = true
    },
    existsSync: file => (String(file).endsWith('.bsim.lock.reclaim') ? acquired : originalExists(file)),
  })
  try {
    assert.throws(() =>{  withLock(dir, () => {}) }, /locked by another bsim process/)
  } finally {
    restoreFs()
    restoreNow()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('fresh 0-byte claim or lock is never unlinked as stale and never exposes a 0-byte window', () => {
  const prevWait = process.env.BSIM_LOCK_WAIT_MS
  process.env.BSIM_LOCK_WAIT_MS = '80'
  const dirA = tempDir()
  const dirB = tempDir()
  const dirC = tempDir()
  const dirD = tempDir()
  try {
    // Part 1: A freshly created 0-byte .bsim.lock.reclaim must NOT be unlinked as stale.
    const claimA = path.join(dirA, '.bsim.lock.reclaim')
    const claimFd = fs.openSync(claimA, 'wx')
    try {
      assert.throws(() =>{  withLock(dirA, () => {}) }, /locked by another bsim process/)
      assert.equal(fs.existsSync(claimA), true, 'fresh 0-byte claim must remain linked on disk')
      assert.equal(fs.fstatSync(claimFd).nlink, 1, 'fresh 0-byte claim must not be unlinked')
    } finally {
      fs.closeSync(claimFd)
    }

    // Part 2: A freshly created 0-byte .bsim.lock must NOT be reclaimed as stale.
    const lockB = path.join(dirB, '.bsim.lock')
    const lockFd = fs.openSync(lockB, 'wx')
    try {
      assert.throws(() =>{  withLock(dirB, () => {}) }, /locked by another bsim process/)
      assert.equal(fs.existsSync(lockB), true, 'fresh 0-byte lock must remain linked on disk')
      assert.equal(fs.fstatSync(lockFd).nlink, 1, 'fresh 0-byte lock must not be unlinked')
    } finally {
      fs.closeSync(lockFd)
    }

    // Part 3: Live lock & reclaim-claim publication must never create a 0-byte file at the lock/claim path.
    const lockC = path.join(dirC, '.bsim.lock')
    fs.writeFileSync(lockC, '999999:dead0001\n')
    const origOpen = fs.openSync
    const origWriteFile = fs.writeFileSync
    const origLink = fs.linkSync
    const observed: string[] = []
    const restoreFs = patchFs({
      openSync: (target, ...args) => {
        const s = String(target)
        if (s.endsWith('.bsim.lock') || s.endsWith('.bsim.lock.reclaim')) {
          observed.push(`direct-open:${path.basename(s)}`)
        }
        return origOpen(target, ...args)
      },
      writeFileSync: (target, ...args) => {
        const s = String(target)
        if (s.endsWith('.bsim.lock') || s.endsWith('.bsim.lock.reclaim')) {
          observed.push(`direct-write:${path.basename(s)}`)
        }
        origWriteFile(target, ...args)
      },
      linkSync: (src, dst) => {
        origLink(src, dst)
        const s = String(dst)
        if (s.endsWith('.bsim.lock') || s.endsWith('.bsim.lock.reclaim')) {
          const text = fs.readFileSync(dst, 'utf8').trim()
          observed.push(`atomic-link:${path.basename(s)}:${text.length > 0 ? 'non-empty' : 'empty'}`)
        }
      },
    })
    try {
      let ran = false
      withLock(dirC, () => { ran = true })
      assert.equal(ran, true)
    } finally {
      restoreFs()
    }
    assert.equal(
      observed.some(entry => entry.startsWith('direct-')),
      false,
      `lock/claim must be published atomically without direct open/write at target; saw ${observed.join(', ')}`,
    )
    assert.ok(observed.includes('atomic-link:.bsim.lock.reclaim:non-empty'), `expected atomic claim link; saw ${observed.join(', ')}`)
    assert.ok(observed.includes('atomic-link:.bsim.lock:non-empty'), `expected atomic lock link; saw ${observed.join(', ')}`)

    // Part 4 (boundary): an aged (> grace window) 0-byte orphan lock still self-heals.
    const lockD = path.join(dirD, '.bsim.lock')
    fs.writeFileSync(lockD, '')
    const past = new Date(Date.now() - 10_000)
    fs.utimesSync(lockD, past, past)
    let healed = false
    withLock(dirD, () => { healed = true })
    assert.equal(healed, true, 'aged 0-byte orphan lock must still be reclaimed')
  } finally {
    if (prevWait === undefined) delete process.env.BSIM_LOCK_WAIT_MS
    else process.env.BSIM_LOCK_WAIT_MS = prevWait
    for (const d of [dirA, dirB, dirC, dirD]) fs.rmSync(d, { recursive: true, force: true })
  }
})

test('readState handles concurrent read disappearance and mutateState uses default staleMessage', () => {
  const root = tempDir()
  const runDir = path.join(root, 'runs', 'case-stale')
  initRun({ runDir, bpPath: BP, runType: 'quick_review' })

  assert.throws(
    () => mutateState(runDir, () => {}, { expect: () => false }),
    /run state changed since it was read/,
  )

  const stateFile = path.join(runDir, 'state.json')
  const canonicalStateFile = path.join(fs.realpathSync(runDir), 'state.json')
  const origReadFileSync = fs.readFileSync as (
    target: PathOrFileDescriptor,
    options?: BufferEncoding | null,
  ) => string | Buffer
  const patchedReadFileSync = (target: PathOrFileDescriptor, options?: BufferEncoding | null): string | Buffer => {
    if (String(target) === stateFile || String(target) === canonicalStateFile) {
      throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
    }
    return origReadFileSync(target, options ?? undefined)
  }
  Reflect.set(fs, 'readFileSync', patchedReadFileSync)
  try {
    assert.throws(() => readState(runDir), /state\.json (?:is )?missing/)
  } finally {
    Reflect.set(fs, 'readFileSync', origReadFileSync)
    fs.rmSync(root, { recursive: true, force: true })
  }

  const claimDir = tempDir()
  const lockFile = path.join(claimDir, '.bsim.lock')
  const claimFile = path.join(claimDir, '.bsim.lock.reclaim')
  fs.writeFileSync(lockFile, '999999:dead0002\n')
  fs.writeFileSync(claimFile, '999999:dead0003\n')
  const origRename = fs.renameSync
  let tripped = false
  const restoreRename = patchFs({
    renameSync: (from, to) => {
      if (!tripped && String(from) === claimFile) {
        tripped = true
        throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
      }
      origRename(from, to)
    },
  })
  try {
    withLock(claimDir, () => {})
  } finally {
    restoreRename()
    fs.rmSync(claimDir, { recursive: true, force: true })
  }
})

test('withLock re-enters through a symlink alias without self-deadlock', () => {
  const base = tempDir()
  const realDir = path.join(base, 'real-case')
  const linkDir = path.join(base, 'link-case')
  fs.mkdirSync(realDir)
  fs.symlinkSync(realDir, linkDir)
  const prevWait = process.env.BSIM_LOCK_WAIT_MS
  process.env.BSIM_LOCK_WAIT_MS = '100'
  try {
    let reentered = false
    withLock(realDir, () => {
      withLock(linkDir, () => {
        reentered = true
      })
    })
    assert.equal(reentered, true)
  } finally {
    if (prevWait === undefined) delete process.env.BSIM_LOCK_WAIT_MS
    else process.env.BSIM_LOCK_WAIT_MS = prevWait
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('mutateState, mutateStateWithAudit, and withGuardedCaseLock refuse pack mismatch by default unless opted out', () => {
  const base = tempDir()
  const runDir = path.join(base, 'ws', 'runs', 'case-pack-guard')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Pack guard?' })
  try {
    const stateFile = path.join(runDir, 'state.json')
    const raw = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as {
      agent_pack: Record<string, unknown>
    }
    delete raw.agent_pack.behaviorDigest
    delete raw.agent_pack.assetsDigest
    raw.agent_pack.digest = 'f'.repeat(64)
    fs.writeFileSync(stateFile, `${JSON.stringify(raw, null, 2)}\n`)

    const before = fs.readFileSync(stateFile, 'utf8')
    assert.throws(() => { mutateState(runDir, (draft) => { draft.iteration += 1 }) }, /agent pack mismatch/)
    assert.throws(() => { mutateStateWithAudit(runDir, (draft) => { draft.iteration += 1 }) }, /agent pack mismatch/)
    assert.throws(() => { withGuardedCaseLock(runDir, () => true) }, /agent pack mismatch/)
    assert.equal(fs.readFileSync(stateFile, 'utf8'), before, 'refused writes must leave state.json unchanged')

    // Explicit opt-out (used solely by pack-accept.ts) allows same-schema digest mismatch.
    const allowed = withGuardedCaseLock(runDir, () => 'ok', { allowPackMismatch: true })
    assert.equal(allowed, 'ok')
    const updated = mutateState(runDir, (draft) => { draft.iteration = 2 }, { allowPackMismatch: true })
    assert.equal(updated.iteration, 2)

    // `allowPackMismatch: true` must still enforce schema range (including RUN_RECORD.md fallback).
    const unsupported: Record<string, unknown> = { ...JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>, run_schema_version: 6 }
    fs.writeFileSync(stateFile, `${JSON.stringify(unsupported, null, 2)}\n`)
    assert.throws(
      () => { mutateState(runDir, (draft) => { draft.iteration = 3 }, { allowPackMismatch: true }) },
      /outside this pack's supported range/,
    )
    delete unsupported.run_schema_version
    fs.writeFileSync(stateFile, `${JSON.stringify(unsupported, null, 2)}\n`)
    const recordFile = path.join(runDir, 'RUN_RECORD.md')
    fs.writeFileSync(recordFile, fs.readFileSync(recordFile, 'utf8').replace(/\| run_schema_version \| \d+ \|/, '| run_schema_version | 6 |'))
    assert.throws(
      () => { withGuardedCaseLock(runDir, () => true, { allowPackMismatch: true }) },
      /outside this pack's supported range/,
    )
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('mutateStateWithAudit checks options.expect before running mutate or validateState', () => {
  const base = tempDir()
  const runDir = path.join(base, 'ws', 'runs', 'case-expect-order')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Expect order?' })
  try {
    const stateFile = path.join(runDir, 'state.json')
    const before = fs.readFileSync(stateFile, 'utf8')

    let auditCalls = 0
    assert.throws(
      () => {
        mutateStateWithAudit(
          runDir,
          (draft) => {
            auditCalls += 1
            // Corrupt draft so validateState would fail if invoked before expect.
            Reflect.set(draft, 'phase', 'nonexistent-phase')
          },
          { expect: () => false, staleMessage: 'stale-audit-marker' },
        )
      },
      /stale-audit-marker/,
    )
    assert.equal(auditCalls, 0, 'mutateStateWithAudit must not invoke mutate when expect returns false')

    let defaultMsgCalls = 0
    assert.throws(
      () => {
        mutateStateWithAudit(
          runDir,
          (draft) => {
            defaultMsgCalls += 1
            Reflect.set(draft, 'phase', 'nonexistent-phase')
          },
          { expect: () => false },
        )
      },
      /run state changed since it was read \(revision \d+\); reread and retry/,
    )
    assert.equal(defaultMsgCalls, 0, 'mutateStateWithAudit default stale message must match mutateState')

    let plainCalls = 0
    assert.throws(
      () => {
        mutateState(
          runDir,
          (draft) => {
            plainCalls += 1
            Reflect.set(draft, 'phase', 'nonexistent-phase')
          },
          { expect: () => false, staleMessage: 'stale-plain-marker' },
        )
      },
      /stale-plain-marker/,
    )
    assert.equal(plainCalls, 0, 'mutateState must share the same expect-before-mutate ordering')
    assert.equal(fs.readFileSync(stateFile, 'utf8'), before, 'refused stale writes must leave state.json unchanged')

    // Omitted expect and non-function expect both proceed normally and advance revision.
    const omitted = mutateStateWithAudit(runDir, (draft) => { draft.iteration = 1 })
    assert.equal(omitted.revision, 1)
    const nonFnOpts: Parameters<typeof mutateStateWithAudit>[2] = {}
    Reflect.set(nonFnOpts, 'expect', 'not-a-function')
    const nonFn = mutateStateWithAudit(runDir, (draft) => { draft.iteration = 2 }, nonFnOpts)
    assert.equal(nonFn.revision, 2)

    // assertAgentPackCompat runs before options.expect (mismatch wins over stale error).
    const raw = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as {
      agent_pack: Record<string, unknown>
    }
    delete raw.agent_pack.behaviorDigest
    delete raw.agent_pack.assetsDigest
    raw.agent_pack.digest = 'f'.repeat(64)
    fs.writeFileSync(stateFile, `${JSON.stringify(raw, null, 2)}\n`)
    let compatCalls = 0
    assert.throws(
      () => {
        mutateStateWithAudit(
          runDir,
          () => { compatCalls += 1 },
          { expect: () => false, staleMessage: 'stale-audit-marker' },
        )
      },
      /agent pack mismatch/,
    )
    assert.equal(compatCalls, 0, 'pack mismatch must refuse before expect or mutate')
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})
