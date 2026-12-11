import { test } from 'vitest'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import { workspaceRouteProblems } from '../../../checks/release/boot-workspace.ts'

const expected = path.join(os.tmpdir(), 'bsim-workspace-route-expected')
const other = path.join(os.tmpdir(), 'bsim-workspace-route-other')

test('the workspace the smoke exported passes', () => {
  assert.deepEqual(
    workspaceRouteProblems({ status: 200, body: { workspace: expected } }, expected),
    [],
  )
})

test('a 404 proves the host row never registered the route', () => {
  const problems = workspaceRouteProblems({ status: 404, body: '<html>not found</html>' }, expected)
  assert.equal(problems.length, 1)
  const first = problems[0]
  assert.ok(first)
  assert.match(first, /answered 404/)
  assert.match(first, /PENDING or missing/)
})

test('a 200 without a workspace is not ACTIVE', () => {
  const problems = workspaceRouteProblems({ status: 200, body: { workspace: null } }, expected)
  assert.match(problems.join('\n'), /returned no workspace/)

  const noJson = workspaceRouteProblems({ status: 200, body: '<html>login</html>' }, expected)
  assert.match(noJson.join('\n'), /did not return a JSON object/)
})

test('a different workspace is named, not silently accepted', () => {
  const problems = workspaceRouteProblems({ status: 200, body: { workspace: other } }, expected)
  assert.match(problems.join('\n'), /expected/)
  assert.match(problems.join('\n'), new RegExp(path.basename(expected)))
})
