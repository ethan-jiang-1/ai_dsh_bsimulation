import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { repoRoot } from '../../checks/gates/lib.mjs';
import { checkChangeShape } from '../../checks/gates/openspec.mjs';

const root = repoRoot();

test('the scaffolder --no-issue source_issue passes the shape gate', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-new-change-'));
  try {
    fs.cpSync(path.join(root, 'checks'), path.join(tmp, 'checks'), { recursive: true });
    fs.cpSync(path.join(root, 'openspec/schemas'), path.join(tmp, 'openspec/schemas'), { recursive: true });
    fs.copyFileSync(path.join(root, 'openspec/config.yaml'), path.join(tmp, 'openspec/config.yaml'));
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'), 'dir');

    execFileSync(process.execPath, ['checks/openspec/new-change.mjs', 'probe', '--no-issue', '--no-spec'], {
      cwd: tmp,
      encoding: 'utf8',
    });

    const changeDir = path.join(tmp, 'openspec/changes/probe');
    const metadata = fs.readFileSync(path.join(changeDir, '.openspec.yaml'), 'utf8');
    assert.match(metadata, /^schema: bizsim$/m);
    assert.match(metadata, /^skip_specs: true$/m);
    const proposal = fs.readFileSync(path.join(changeDir, 'proposal.md'), 'utf8');
    assert.match(proposal, /^- source_issue: none$/m);

    const errors = checkChangeShape(tmp, changeDir);
    assert.doesNotMatch(errors.join('; '), /source_issue/, 'a no-issue scaffold must not fail source_issue');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
