import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { apply, type HostContext, type UserQuestionsHookPayload } from '../../../packages/bizsim-pack/src/index.ts'
import { effectiveWorkingDirOf, sessionDirectoryOf } from '../../../packages/bizsim-pack/src/host/workspace.ts'
import { resolvePackRoot } from '../../../packages/bizsim-pack/src/lib/paths.ts'

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-host-listener-'))
  const workspace = path.join(root, 'project')
  const run = path.join(workspace, 'runs', 'case-x')
  fs.mkdirSync(run, { recursive: true })
  fs.writeFileSync(path.join(run, 'state.json'), JSON.stringify({ run_id: 'case-x', phase: 'intake' }), 'utf8')
  fs.writeFileSync(path.join(run, 'RUN_RECORD.md'), '# RUN_RECORD\n', 'utf8')
  return { root, workspace, run }
}

function agent(cwd: string) {
  return { session: { header: { cwd } } }
}

test('the public working-directory service wins over the session header', () => {
  const { root, workspace, run } = fixture()
  try {
    const ctx = { get: (name: string) => (name === 'workingDirectory' ? { get: () => run } : null) }
    assert.equal(sessionDirectoryOf(ctx, agent(workspace)), run)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a missing service resolves the single run under the project workspace', () => {
  const { workspace, run } = fixture()
  assert.equal(sessionDirectoryOf({}, agent(workspace)), run)
  assert.equal(sessionDirectoryOf({ get: () => null }, agent(workspace)), run)
})

test('a throwing service falls back to the single run without failing the turn', () => {
  const { workspace, run } = fixture()
  const ctx = { get: () => ({ get: () => { throw new Error('not ready') } }) }
  assert.equal(sessionDirectoryOf(ctx, agent(workspace)), run)
})

test('a ctx.get failure falls back to the single run without failing the turn', () => {
  const { workspace, run } = fixture()
  const ctx = { get: () => { throw new Error('no services') } }
  assert.equal(sessionDirectoryOf(ctx, agent(workspace)), run)
})

test('a header cwd that is a run is rejected, and no session or no cwd returns null', () => {
  const { run } = fixture()
  assert.equal(sessionDirectoryOf({}, agent(run)), null)
  assert.equal(sessionDirectoryOf({}, {}), null)
  assert.equal(sessionDirectoryOf({}, { session: { header: {} } }), null)
})

test('the HITL listener reads answers from the service directory, not the header', async () => {
  const { root, workspace, run } = fixture()
  fs.mkdirSync(path.join(run, 'human'), { recursive: true })
  fs.writeFileSync(path.join(run, 'human/ANSWERS.json'), JSON.stringify({
    schema: 1,
    operatorSupplied: true,
    answers: { 'h0-frame': { selected: ['Confirm'] } },
  }), 'utf8')

  const handlers: {
    'user-questions/request'?: (request: UserQuestionsHookPayload, next: () => Promise<unknown>) => Promise<unknown>
  } = {}
  const registrations: Array<{ type: string; options?: { prepend?: boolean } | undefined }> = []
  const on: HostContext['on'] = (
    type: string,
    fn: (...args: never[]) => unknown,
    options?: { prepend?: boolean },
  ) => {
    if (type === 'user-questions/request') {
      handlers[type] = fn as (request: UserQuestionsHookPayload, next: () => Promise<unknown>) => Promise<unknown>
    }
    registrations.push({ type, options })
    return () => {}
  }
  const ctx: HostContext = {
    get: (name: string) => (name === 'workingDirectory' ? { get: () => run } : null),
    inject: (_names, callback) => callback({
      webServer: { register: () => () => {} },
      effect: (fn) => { const dispose = fn(); return () => { dispose?.() } },
    }),
    on,
  }
  apply(ctx)
  assert.equal(registrations.find(r => r.type === 'user-questions/request')?.options?.prepend, true)

  const questions = [{ id: 'h0-frame', question: 'Confirm?', options: [{ label: 'Confirm' }, { label: 'Revise' }] }]
  const result = await handlers['user-questions/request']!(
    { agent: { session: { header: { cwd: workspace } } }, questions },
    async () => 'next',
  )
  assert.deepEqual(result, { answers: [{ id: 'h0-frame', selected: ['Confirm'] }] })
  fs.rmSync(root, { recursive: true, force: true })
})

test('sessionDirectoryOf ignores non-run workingDirectory workspace and resolves owned run for egress and HITL', () => {
  const { root, workspace, run } = fixture()
  try {
    const second = path.join(workspace, 'runs', 'case-y')
    fs.mkdirSync(second, { recursive: true })
    fs.writeFileSync(path.join(second, 'state.json'), JSON.stringify({ run_id: 'case-y', phase: 'intake' }), 'utf8')
    fs.writeFileSync(path.join(second, 'RUN_RECORD.md'), '# RUN_RECORD\n', 'utf8')

    const st = JSON.parse(fs.readFileSync(path.join(run, 'state.json'), 'utf8')) as { session_id?: string }
    st.session_id = 'sess-owned'
    fs.writeFileSync(path.join(run, 'state.json'), JSON.stringify(st), 'utf8')

    const ctx = { get: (name: string) => (name === 'workingDirectory' ? { get: (s: { header: { cwd: string } }) => s.header.cwd } : null) }
    assert.equal(
      sessionDirectoryOf(ctx, { session: { header: { id: 'sess-owned', cwd: workspace } } }),
      run,
    )
    assert.equal(
      sessionDirectoryOf(ctx, { session: { header: { id: 'sess-unowned', cwd: workspace } } }),
      null,
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('effectiveWorkingDirOf resolves service override, falls back to header.cwd on throw, and rejects missing session', () => {
  const { root, workspace, run } = fixture()
  try {
    assert.equal(effectiveWorkingDirOf({}, {}), null)
    assert.equal(effectiveWorkingDirOf({}, { session: { header: {} } }), null)
    assert.equal(
      effectiveWorkingDirOf({ get: () => ({ get: () => run }) }, { session: { header: { cwd: workspace } } }),
      run,
    )
    assert.equal(
      effectiveWorkingDirOf({ get: () => { throw new Error('service down') } }, { session: { header: { cwd: workspace } } }),
      workspace,
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('resolvePackRoot locates package root from lib/ or src/lib/ and falls back cleanly when absent', () => {
  const packDir = path.resolve(import.meta.dirname, '../../../packages/bizsim-pack')
  assert.equal(resolvePackRoot(path.join(packDir, 'lib')), packDir)
  assert.equal(resolvePackRoot(path.join(packDir, 'src/lib')), packDir)
  assert.equal(resolvePackRoot(path.parse(packDir).root), path.parse(packDir).root)
  const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-nopack-root-'))
  const nested = path.join(isolated, 'a/b/c/d/e/f')
  fs.mkdirSync(nested, { recursive: true })
  try {
    assert.equal(resolvePackRoot(nested), path.resolve(nested, '../..'))
  } finally {
    fs.rmSync(isolated, { recursive: true, force: true })
  }
})
