import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPackInstall } from '../../checks/release/install.mjs';
import { ROOT } from '../helpers/paths.mjs';

test('the install gate packs, installs, and composes the tarball and standalone profiles', () => {
  const result = checkPackInstall(ROOT);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.match(result.detail, /profile smoke: PASS/);
  assert.match(result.detail, /standalone smoke: PASS/);
});
