import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { qualifiesAsRunSet, qualifiesAsWorkspace, resolveTarget, assertWorkspace, assertWorkspaceBoundary, workspaceOfInput } from '../../packages/bizsim-pack/scripts/bsim/workspace.ts'
import { errorMessage } from '../../checks/gates/lib.ts'
import { tempDir } from '../helpers/paths.ts'

function tmp() {
  return tempDir('bsim-ws-')
}

function makeRunSet(dir: string, names: string[] = ['case-a']): void {
  fs.mkdirSync(dir, { recursive: true })
  for (const name of names) {
    fs.mkdirSync(path.join(dir, name), { recursive: true })
    fs.writeFileSync(path.join(dir, name, 'state.json'), '{"run_id":"x"}')
  }
}

test('a run set needs a marker or a run child', () => {
  const base = tmp()
  const empty = path.join(base, 'empty')
  fs.mkdirSync(empty)
  assert.equal(qualifiesAsRunSet(empty), false)
  fs.writeFileSync(path.join(empty, '.bizsim.json'), '{}')
  assert.equal(qualifiesAsRunSet(empty), true)
  const real = path.join(base, 'real')
  makeRunSet(real)
  assert.equal(qualifiesAsRunSet(real), true)
  const hiddenOnly = path.join(base, 'hidden-only')
  fs.mkdirSync(path.join(hiddenOnly, '.desk'), { recursive: true })
  fs.writeFileSync(path.join(hiddenOnly, '.desk', 'state.json'), '{}')
  assert.equal(qualifiesAsRunSet(hiddenOnly), false, 'hidden dot-dirs such as .desk/state.json must not make a directory qualify as a run set')
  assert.equal(qualifiesAsRunSet(path.join(base, 'missing')), false)
})

test('a workspace is a directory whose runs/ qualifies', () => {
  const ws = tmp()
  assert.equal(qualifiesAsWorkspace(ws), false)
  makeRunSet(path.join(ws, 'runs'))
  assert.equal(qualifiesAsWorkspace(ws), true)
})

test('explicit workspace, run set and run all classify', () => {
  const ws = tmp()
  makeRunSet(path.join(ws, 'runs'))
  assert.equal(resolveTarget({ explicit: ws }).kind, 'workspace')
  assert.equal(resolveTarget({ explicit: path.join(ws, 'runs') }).kind, 'runSet')
  assert.equal(resolveTarget({ explicit: path.join(ws, 'runs', 'case-a') }).kind, 'run')
})

test('env and record are consulted before the ancestor walk', () => {
  const ws = tmp()
  makeRunSet(path.join(ws, 'runs'))
  assert.equal(resolveTarget({ env: ws, cwd: os.tmpdir() }).source, 'env')
  assert.equal(resolveTarget({ record: ws, cwd: os.tmpdir() }).source, 'setup')
})

test('the nearest qualifying ancestor wins from inside a run', () => {
  const outer = tmp()
  makeRunSet(path.join(outer, 'runs'))
  const inner = path.join(outer, 'runs', 'case-a', 'basis')
  fs.mkdirSync(inner, { recursive: true })
  const resolved = resolveTarget({ cwd: inner })
  assert.equal(resolved.kind, 'workspace')
  assert.equal(fs.realpathSync(resolved.workspace), fs.realpathSync(outer))
})

test('nothing resolving names the three commands', () => {
  const empty = tmp()
  assert.throws(() => resolveTarget({ cwd: empty }), /--workspace.*BSIM_WORKSPACE.*bsim setup --workspace/s)
})

test('a missing or non-directory explicit target fails', () => {
  const base = tmp()
  const file = path.join(base, 'file.txt')
  fs.writeFileSync(file, 'x')
  assert.throws(() => resolveTarget({ explicit: path.join(base, 'nope') }), /does not exist/)
  assert.throws(() => resolveTarget({ explicit: file }), /not a directory/)
})

test('protected roots are refused', () => {
  const home = tmp()
  const ws = path.join(home, 'project')
  fs.mkdirSync(ws)
  assert.throws(() => assertWorkspace(ws, { home }), /inside the DSH home/)
  const sibling = `${home}-sibling`
  fs.mkdirSync(sibling, { recursive: true })
  assert.equal(assertWorkspace(sibling, { home }), fs.realpathSync(sibling))
  const outside = tmp()
  fs.mkdirSync(path.join(outside, 'project'))
  assert.equal(assertWorkspace(path.join(outside, 'project'), { home }), fs.realpathSync(path.join(outside, 'project')))
})

test('a run set is refused as a workspace and the parent is named', () => {
  const project = tmp()
  const runSet = path.join(project, 'runs')
  makeRunSet(runSet)
  assert.throws(
    () => workspaceOfInput(runSet),
    (error: unknown) => errorMessage(error).includes('is a run set, not a project directory') && errorMessage(error).includes(project),
  )
  const resolved = workspaceOfInput(project)
  assert.equal(resolved.workspace, project)
  assert.equal(resolved.runSet, runSet)
})

test('a run bundle is refused as a workspace and the parent is named', () => {
  const project = tmp()
  const runSet = path.join(project, 'runs')
  makeRunSet(runSet)
  assert.throws(
    () => assertWorkspace(path.join(runSet, 'case-a')),
    (error: unknown) => errorMessage(error).includes('is a run bundle, not a project directory')
      && errorMessage(error).includes(`pass ${fs.realpathSync(project)} as the workspace`),
  )
  assert.equal(assertWorkspace(project), fs.realpathSync(project))
})

test('the filesystem root is refused as a workspace', () => {
  const fsRoot = path.parse(process.cwd()).root
  assert.throws(() => assertWorkspace(fsRoot), /filesystem root/)
  assert.throws(() => assertWorkspaceBoundary(fsRoot), /filesystem root/)
})

test('a directory that qualifies as both stays a workspace', () => {
  const project = tmp()
  makeRunSet(path.join(project, 'runs'))
  fs.writeFileSync(path.join(project, '.bizsim.json'), '{}')
  const resolved = workspaceOfInput(project)
  assert.equal(resolved.workspace, project)
  assert.equal(qualifiesAsRunSet(project), true)
  assert.equal(qualifiesAsWorkspace(project), true)
  assert.equal(resolveTarget({ explicit: project, env: null, record: null, cwd: project }).kind, 'workspace')
})

test('a symlinked run set is refused by the resolver and the write guard', () => {
  const base = tmp()
  const outside = path.join(base, 'outside')
  fs.mkdirSync(outside)
  const project = path.join(base, 'project')
  fs.mkdirSync(project)
  fs.symlinkSync(outside, path.join(project, 'runs'), 'dir')

  assert.throws(() => workspaceOfInput(project), /symlinked runs/)
  assert.throws(() => assertWorkspace(project), /symlinked runs/)
  assert.throws(() => resolveTarget({ explicit: project, env: null }), /symlinked runs/)

  const fresh = path.join(base, 'fresh')
  fs.mkdirSync(fresh)
  assert.equal(workspaceOfInput(fresh).runSet, path.join(fresh, 'runs'), 'an absent runs/ is legal')

  const fileWorkspace = path.join(base, 'file-workspace')
  fs.mkdirSync(fileWorkspace)
  fs.writeFileSync(path.join(fileWorkspace, 'runs'), 'not a directory\n')
  assert.throws(() => workspaceOfInput(fileWorkspace), /not a run set directory/)
})
