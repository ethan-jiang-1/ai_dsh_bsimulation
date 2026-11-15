import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MUTANTS, suiteConfigErrors } from '../../checks/mutants/run.mjs';

test('a missing mutant suite is a config error, not KILLED', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mutants-config-'));
  fs.mkdirSync(path.join(root, 'tests/lib/gates'), { recursive: true });
  fs.writeFileSync(path.join(root, 'tests/lib/gates/present.spec.mjs'), '// present\n');
  try {
    const missing = suiteConfigErrors([
      { id: 'M1', name: 'fence-blind heading', suite: 'tests/lib/gates/does-not-exist.spec.mjs' },
    ], root);
    assert.equal(missing.length, 1, missing.join('; '));
    assert.match(missing[0], /M1/);
    assert.match(missing[0], /tests\/lib\/gates\/does-not-exist\.spec\.mjs/);

    const directory = suiteConfigErrors([{ id: 'M2', name: 'directory suite', suite: 'tests/lib/gates' }], root);
    assert.equal(directory.length, 1, directory.join('; '));
    assert.match(directory[0], /M2/);

    assert.deepEqual(
      suiteConfigErrors([{ id: 'M3', name: 'present', suite: 'tests/lib/gates/present.spec.mjs' }], root),
      [],
    );
    assert.deepEqual(suiteConfigErrors(MUTANTS), [], 'a curated mutant lost its suite');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
