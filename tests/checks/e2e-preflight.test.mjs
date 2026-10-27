import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { workspaceArgError, workspaceChipError } from '../../probes/e2e/preflight.mjs';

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
