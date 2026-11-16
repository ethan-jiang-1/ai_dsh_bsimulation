import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MUTANTS, onlySelectionErrors, suiteConfigErrors } from '../../../checks/mutants/run.mjs';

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

test('a mutant suite must be a suite file, not any regular file', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mutants-suite-grammar-'));
  fs.mkdirSync(path.join(root, 'tests/lib/gates'), { recursive: true });
  fs.writeFileSync(path.join(root, 'tests/README.md'), '# readme\n');
  fs.writeFileSync(path.join(root, 'tests/lib/gates/real.spec.mjs'), '// real\n');
  try {
    const notSuite = suiteConfigErrors([{ id: 'M1', name: 'readme', suite: 'tests/README.md' }], root);
    assert.equal(notSuite.length, 1, notSuite.join('; '));
    assert.match(notSuite[0], /M1/);
    assert.match(notSuite[0], /not a suite file/);

    assert.deepEqual(
      suiteConfigErrors([{ id: 'M2', name: 'real', suite: 'tests/lib/gates/real.spec.mjs' }], root),
      [],
    );
    const missing = suiteConfigErrors([{ id: 'M3', name: 'missing', suite: 'tests/lib/gates/nope.spec.mjs' }], root);
    assert.match(missing[0], /not a regular file/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('an unknown mutant --only id is a configuration error', () => {
  assert.deepEqual(onlySelectionErrors([]), []);
  assert.deepEqual(onlySelectionErrors(['--only', 'M1']), []);

  const unknown = onlySelectionErrors(['--only', 'M99']);
  assert.equal(unknown.length, 1, unknown.join('; '));
  assert.match(unknown[0], /M99/);

  const missing = onlySelectionErrors(['--only']);
  assert.equal(missing.length, 1, missing.join('; '));
  assert.match(missing[0], /needs a mutant id/);
});
