import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkStaticShapes, checkedFiles, productFiles } from '../../../checks/gates/static-shapes.mjs';
import { ROOT } from '../../helpers/run.mjs';
import { tempDir } from '../../helpers/paths.mjs';

function tmp() {
  return tempDir('bsim-shapes-');
}

test('an undeclared option property fails the shape gate', () => {
  const root = tmp();
  fs.writeFileSync(path.join(root, 'bad.mjs'), 'export function read({ id } = {}) { return id; }\n');
  const result = checkStaticShapes(root, { files: ['bad.mjs'], types: [] });
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /TS2339/);
});

test('an unknown key at a declared call site fails the shape gate', () => {
  const root = tmp();
  fs.writeFileSync(
    path.join(root, 'bad.mjs'),
    "/** @param {{ id?: string }} [options] */\nexport function read({ id } = {}) { return id; }\nread({ idx: 'x' });\n",
  );
  const result = checkStaticShapes(root, { files: ['bad.mjs'], types: [] });
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /TS2353/);
});

test('a clean object passes the shape gate', () => {
  const root = tmp();
  fs.writeFileSync(
    path.join(root, 'clean.mjs'),
    "/** @param {{ id?: string }} [options] */\nexport function read({ id } = {}) { return id; }\nread({ id: 'x' });\n",
  );
  const result = checkStaticShapes(root, { files: ['clean.mjs'], types: [] });
  assert.deepEqual(result, { ok: true, errors: [] });
});

test('an unused local fails the shape gate', () => {
  const root = tmp();
  fs.writeFileSync(path.join(root, 'bad.mjs'), 'const unused = 1;\nexport const value = 2;\n');
  const result = checkStaticShapes(root, { files: ['bad.mjs'], types: [] });
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /TS6133/);
});

test('an unstartable compiler is a gate error, not a crash', () => {
  const root = tmp();
  fs.writeFileSync(path.join(root, 'bad.mjs'), 'export function read({ id } = {}) { return id; }\n');
  const result = checkStaticShapes(root, {
    files: ['bad.mjs'],
    types: [],
    tscPath: path.join(root, 'missing-tsc.mjs'),
  });
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /cannot run tsc/);
});

test('an empty file list is a failure, not a vacuous pass', () => {
  const root = tmp();
  const result = checkStaticShapes(root, { files: [] });
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /no product files/);
  assert.match(result.errors.join('\n'), /packages\/bizsim-pack\/src/);
});

test('the product file list excludes the client half from the coverage floor', () => {
  const files = productFiles(ROOT);
  assert.ok(files.includes('packages/bizsim-pack/src/lib/state.mjs'));
  assert.equal(
    files.some((file) => file.startsWith('packages/bizsim-pack/src/client/')),
    false,
    'the client half enters the coverage floor with product-file-floor, not here',
  );
});

test('the shape gate checks the client modules but not the generated bundle', () => {
  const files = checkedFiles(ROOT);
  assert.ok(files.includes('packages/bizsim-pack/src/client/index.mjs'), 'the module graph is shipped source');
  assert.equal(files.includes('packages/bizsim-pack/src/client/client.js'), false, 'the bundle is an artifact');
});
