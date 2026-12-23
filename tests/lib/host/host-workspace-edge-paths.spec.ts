import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  clearHostViewSession,
  enterSession,
  fenceScopeOf,
  isHostResetSession,
  markHostViewSession,
  ownershipRefusalReason,
  retirePriorViewers,
  runInsideWorkspace,
} from '../../../packages/bizsim-pack/src/host/workspace.ts'

function tmp(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function withHome<T>(home: string, run: () => T): T {
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    return run()
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
}

test('a run-shaped directory without its markers still makes the run set unreadable', () => {
  const workspace = tmp('bsim-hostws-damaged-')
  fs.mkdirSync(path.join(workspace, 'runs', 'leftover'), { recursive: true })
  fs.writeFileSync(path.join(workspace, 'runs', 'leftover', 'state.json'), '{}\n')
  const scope = fenceScopeOf(null, { session: { header: { id: 'session-damaged', cwd: workspace } } })
  assert.equal(scope.unreadable, true)
  assert.deepEqual(scope.cases, [])
})

test('a view-mark cleanup that cannot delete logs a warning instead of throwing', () => {
  const home = tmp('bsim-hostws-clear-')
  const id = 'session-view-clear-probe'
  withHome(home, () => {
    markHostViewSession({}, id)
    const original = fs.rmSync
    Reflect.set(fs, 'rmSync', () => {
      throw Object.assign(new Error('EACCES'), { code: 'EACCES' })
    })
    try {
      assert.doesNotThrow(() => { clearHostViewSession({}, id) })
    } finally {
      Reflect.set(fs, 'rmSync', original)
    }
    fs.rmSync(home, { recursive: true, force: true })
  })
})

test('an unreadable reset mark logs and fails closed as reset instead of throwing', () => {
  const home = tmp('bsim-hostws-reset-')
  withHome(home, () => {
    const original = fs.lstatSync
    Reflect.set(fs, 'lstatSync', (target: fs.PathLike) => {
      if (String(target).includes('reset-sessions')) {
        throw Object.assign(new Error('EACCES'), { code: 'EACCES' })
      }
      return original(target)
    })
    try {
      assert.equal(isHostResetSession({}, 'session-reset-unreadable'), true)
    } finally {
      Reflect.set(fs, 'lstatSync', original)
    }
    fs.rmSync(home, { recursive: true, force: true })
  })
})

test('a session-log read error degrades ownership lookup to its header fields', () => {
  const home = tmp('bsim-hostws-logerror-')
  fs.mkdirSync(path.join(home, 'sessions'), { recursive: true })
  withHome(home, () => {
    const original = fs.readdirSync
    fs.readdirSync = ((target: fs.PathLike, ...rest: unknown[]) => {
      if (String(target).includes(`${path.sep}sessions`)) {
        throw Object.assign(new Error('EIO'), { code: 'EIO' })
      }
      return (original as (...args: unknown[]) => unknown)(target, ...rest)
    }) as typeof fs.readdirSync
    try {
      assert.equal(
        ownershipRefusalReason(null, { session: { header: { id: 'session-log-error', cwd: '/tmp' } } }),
        null,
      )
    } finally {
      fs.readdirSync = original
    }
  })
})

test('a session log whose origin is subagent still refuses ownership when the header omits it', () => {
  const home = tmp('bsim-hostws-logorigin-')
  const id = 'session-log-origin-probe'
  const dir = path.join(home, 'sessions', '--group--', id)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(
    path.join(dir, 'session.v4.jsonl'),
    `${JSON.stringify({ type: 'session', id, cwd: '/tmp', origin: 'subagent' })}\n`,
  )
  withHome(home, () => {
    assert.match(
      ownershipRefusalReason(null, { session: { header: { id, cwd: '/tmp' } } }) ?? '',
      /refusing subagent session/,
    )
  })
})

test('mode=reset refuses with an explicit code when the workingDirectory service is unavailable', async () => {
  const workspace = tmp('bsim-hostws-reset-service-')
  const agent = { session: { header: { cwd: workspace } } }
  const ctx = {
    get: (name: string) => (name === 'agents' ? { get: () => agent } : null),
  }
  const result = await enterSession(ctx, { sessionId: 'session-reset-service', mode: 'reset', workspace })
  assert.equal(result.code, 'no-working-directory')
})


test('a non-string workspace passed by an untyped caller reaches the fail-closed path inside runInsideWorkspace', () => {
  assert.throws(() => Reflect.apply(runInsideWorkspace, null, ['/tmp/case', null]), /string/i)
})

test('an unexpected canonicalPath failure is rethrown rather than read as an absent workspace', async () => {
  const workspace = tmp('bsim-hostws-canonical-fault-')
  const original = Reflect.get(path, 'resolve')
  Reflect.set(path, 'resolve', () => {
    throw Object.assign(new Error('EIO'), { code: 'EIO' })
  })
  try {
    await assert.rejects(retirePriorViewers(null, { workspace, candidates: ['session-candidate'] }), /EIO/)
  } finally {
    Reflect.set(path, 'resolve', original)
    fs.rmSync(workspace, { recursive: true, force: true })
  }
})
