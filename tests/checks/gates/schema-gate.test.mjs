import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { repoRoot } from '../../../checks/gates/lib.mjs';
import { checkOpenSpec } from '../../../checks/gates/openspec.mjs';

const root = repoRoot();

test('checkOpenSpec fails when the project schema does not validate', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-schema-gate-'));
  try {
    fs.mkdirSync(path.join(tmp, 'openspec/schemas/bizsim'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'openspec/schemas/bizsim/schema.yaml'), 'name: [unclosed\n', 'utf8');
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'), 'dir');

    const result = checkOpenSpec(tmp);
    assert.equal(result.ok, false);
    assert.match(result.errors.join('; '), /schema validate bizsim failed/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
