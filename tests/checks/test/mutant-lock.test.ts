import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  acquireMutantLock,
  activeMutantRun,
  mutantLockPath,
  mutantLockMessage,
  readMutantLock,
  releaseMutantLock,
} from '../../../checks/mutants/lock.ts'
import { tempRoot } from '../../helpers/paths.ts'

test('a live lock blocks a second run and carries the owner', () => {
  const root = tempRoot()
  const lock = acquireMutantLock(root, 'abc123')
  assert.ok(lock)
  assert.equal(lock.pid, process.pid)
  assert.equal(lock.commit, 'abc123')
  assert.deepEqual(activeMutantRun(root), lock)
  assert.equal(acquireMutantLock(root, 'def456'), null)
})

test('release removes only the owner’s lock', () => {
  const root = tempRoot()
  const lock = acquireMutantLock(root, 'abc123')
  assert.ok(lock)
  releaseMutantLock(root)
  assert.equal(readMutantLock(root), null)
  assert.ok(!fs.existsSync(mutantLockPath(root)))
})

test('a lock whose pid is gone is stale, not permanent', () => {
  const root = tempRoot()
  fs.mkdirSync(path.dirname(mutantLockPath(root)), { recursive: true })
  fs.writeFileSync(mutantLockPath(root), `${JSON.stringify({ pid: 2147483646, at: '2026-01-01T00:00:00.000Z' })}\n`)
  assert.equal(activeMutantRun(root), null)
  assert.ok(!fs.existsSync(mutantLockPath(root)))
  assert.ok(acquireMutantLock(root, 'abc123'))
})

test('a corrupt lock is ignored and can be replaced', () => {
  const root = tempRoot()
  fs.mkdirSync(path.dirname(mutantLockPath(root)), { recursive: true })
  fs.writeFileSync(mutantLockPath(root), '{not json')
  assert.equal(readMutantLock(root), null)
  assert.equal(activeMutantRun(root), null)
  assert.ok(acquireMutantLock(root, 'abc123'))
})

test('the refusal message names the owner so a reader can wait for it', () => {
  const root = tempRoot()
  const lock = acquireMutantLock(root, 'abc123')
  assert.ok(lock)
  assert.match(mutantLockMessage(lock), new RegExp(`pid ${process.pid}`))
  assert.match(mutantLockMessage(lock), /wait for it to finish/)
  releaseMutantLock(root)
})
