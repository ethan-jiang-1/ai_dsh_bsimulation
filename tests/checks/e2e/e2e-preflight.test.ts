import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { decisionSurfaceError, probePrerequisiteError, workspaceArgError, workspaceChipError } from '../../../probes/e2e/preflight.ts'
import { resolveSignedInWorkspace } from '../../../probes/e2e/decision-signedin.ts'

test('a named workspace must exist and be a directory', () => {
  assert.equal(workspaceArgError(null), null)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-e2e-ws-'))
  assert.equal(workspaceArgError(dir), null)
  const file = path.join(dir, 'not-a-dir')
  fs.writeFileSync(file, 'x')
  assert.match(workspaceArgError(file) ?? '', /not a directory/)
  assert.match(workspaceArgError(path.join(dir, 'missing')) ?? '', /does not exist/)
})

test('a stale page workspace is refused before the turn', () => {
  assert.equal(workspaceChipError(null, 'case-a'), null)
  assert.equal(workspaceChipError('runs/case-a', null), null)
  assert.equal(workspaceChipError('runs/case-a', undefined), null)
  const emptyChip = workspaceChipError('runs/case-a', '')
  assert.ok(emptyChip)
  assert.match(emptyChip, /workspace chip is empty/i)
  const whitespaceChip = workspaceChipError('runs/case-a', '   \t\n  ')
  assert.ok(whitespaceChip)
  assert.match(whitespaceChip, /workspace chip is empty/i)
  assert.equal(workspaceChipError('runs/case-a', 'case-a'), null)
  assert.equal(workspaceChipError('runs/case-a/', 'case-a'), null)
  assert.equal(workspaceChipError('/tmp/cases/case-a', '/tmp/cases/case-a'), null)
  const refusal = workspaceChipError('runs/case-a', 'case-b')
  assert.ok(refusal)
  assert.match(refusal, /workspace not selected/)
  assert.match(refusal, /case-b/)
  assert.match(refusal, /case-a/)
})

test('a legacy or error state is not a rendered decision surface', () => {
  assert.equal(decisionSurfaceError({ kind: 'document', text: 'Conditional go' }), null)
  const legacy = decisionSurfaceError({
    kind: 'state',
    text: 'This case predates the decision brief; FINAL is available',
  })
  assert.ok(legacy)
  assert.match(legacy, /rendered a state, not the decision brief/)
  assert.match(legacy, /predates the decision brief/)
  assert.match(decisionSurfaceError({ kind: 'state', text: 'The case is not available yet: fetch failed' }) ?? '', /not available/)
  assert.equal(decisionSurfaceError({ kind: 'none' }), null)
})

test('the probe refuses missing prerequisites before spawning', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-e2e-root-'))
  assert.match(probePrerequisiteError({ root }) ?? '', /dist is missing/)

  fs.mkdirSync(path.join(root, 'vendor/dsh/apps/web/dist'), { recursive: true })
  fs.writeFileSync(path.join(root, 'vendor/dsh/apps/web/dist/index.html'), 'built')
  assert.equal(probePrerequisiteError({ root }), null)

  const missing = path.join(root, 'missing-dsh')
  assert.match(probePrerequisiteError({ dshBin: missing, root }) ?? '', /does not exist/)
  const dsh = path.join(root, 'dsh')
  fs.writeFileSync(dsh, 'x')
  assert.equal(probePrerequisiteError({ dshBin: dsh, root }), null)

  assert.match(probePrerequisiteError({ chromeBin: path.join(root, 'missing-chrome') }) ?? '', /Chrome not found/)
  assert.equal(probePrerequisiteError({ chromeBin: 'google-chrome' }), null)
})

test('decision-signedin resolves target workspace cleanly without cross-workspace bind refusal', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-signedin-ws-'))
  try {
    const home = path.join(root, 'home')
    const wsDefault = path.join(root, 'default-bsim-workspace')
    const wsOther = path.join(root, 'other-ws')
    fs.mkdirSync(path.join(home, 'storages'), { recursive: true })
    fs.mkdirSync(wsDefault, { recursive: true })
    fs.mkdirSync(wsOther, { recursive: true })

    // Without workspace.json, falls back to the E2E sandbox workspace.
    assert.equal(
      resolveSignedInWorkspace(home, null, root),
      path.join(root, 'runtime/workspaces/e2e-sandbox/e2e'),
    )

    // Explicit --workspace always wins.
    assert.equal(resolveSignedInWorkspace(home, wsOther, root), wsOther)

    // With workspace.json defaultWorkspaceId pointing to an existing dir, resolves to it.
    fs.writeFileSync(
      path.join(home, 'storages/workspace.json'),
      JSON.stringify({
        unit: { name: 'workspace', version: 2 },
        global: { initialized: true, defaultWorkspaceId: 'ws-def', workspaceIds: ['ws-other', 'ws-def'] },
        tables: {
          workspaces: {
            'ws-other': { path: wsOther, title: 'other-ws' },
            'ws-def': { path: wsDefault, title: 'default-bsim-workspace' },
          },
        },
      }),
    )
    assert.equal(resolveSignedInWorkspace(home, null, root), wsDefault)

    // When defaultWorkspaceId is missing on disk, falls back to first existing registered workspace.
    fs.rmSync(wsDefault, { recursive: true, force: true })
    assert.equal(resolveSignedInWorkspace(home, null, root), wsOther)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
