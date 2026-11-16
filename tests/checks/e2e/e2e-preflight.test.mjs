import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decisionSurfaceError, probePrerequisiteError, workspaceArgError, workspaceChipError } from '../../../probes/e2e/preflight.mjs';

test('a named workspace must exist and be a directory', () => {
  assert.equal(workspaceArgError(null), null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-e2e-ws-'));
  assert.equal(workspaceArgError(dir), null);
  const file = path.join(dir, 'not-a-dir');
  fs.writeFileSync(file, 'x');
  assert.match(workspaceArgError(file), /not a directory/);
  assert.match(workspaceArgError(path.join(dir, 'missing')), /does not exist/);
});

test('a stale page workspace is refused before the turn', () => {
  assert.equal(workspaceChipError(null, 'case-a'), null);
  assert.equal(workspaceChipError('runs/case-a', null), null);
  assert.equal(workspaceChipError('runs/case-a', 'case-a'), null);
  assert.equal(workspaceChipError('runs/case-a/', 'case-a'), null);
  assert.equal(workspaceChipError('/tmp/cases/case-a', '/tmp/cases/case-a'), null);
  const refusal = workspaceChipError('runs/case-a', 'case-b');
  assert.match(refusal, /workspace not selected/);
  assert.match(refusal, /case-b/);
  assert.match(refusal, /case-a/);
});

test('a legacy or error state is not a rendered decision surface', () => {
  assert.equal(decisionSurfaceError({ kind: 'document', text: 'Conditional go' }), null);
  const legacy = decisionSurfaceError({
    kind: 'state',
    text: 'This case predates the decision brief; FINAL is available',
  });
  assert.match(legacy, /rendered a state, not the decision brief/);
  assert.match(legacy, /predates the decision brief/);
  assert.match(decisionSurfaceError({ kind: 'state', text: 'The case is not available yet: fetch failed' }), /not available/);
  assert.equal(decisionSurfaceError({ kind: 'none' }), null);
});

test('the probe refuses missing prerequisites before spawning', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-e2e-root-'));
  assert.match(probePrerequisiteError({ root }), /dist is missing/);

  fs.mkdirSync(path.join(root, 'vendor/dsh/apps/web/dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'vendor/dsh/apps/web/dist/index.html'), 'built');
  assert.equal(probePrerequisiteError({ root }), null);

  const missing = path.join(root, 'missing-dsh');
  assert.match(probePrerequisiteError({ dshBin: missing, root }), /does not exist/);
  const dsh = path.join(root, 'dsh');
  fs.writeFileSync(dsh, 'x');
  assert.equal(probePrerequisiteError({ dshBin: dsh, root }), null);

  assert.match(probePrerequisiteError({ chromeBin: path.join(root, 'missing-chrome') }), /Chrome not found/);
  assert.equal(probePrerequisiteError({ chromeBin: 'google-chrome' }), null);
});
