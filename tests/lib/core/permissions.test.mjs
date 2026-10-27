import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { freshRun } from '../../helpers/run.mjs';

const posix = process.platform !== 'win32';

test('a fresh case directory is private on POSIX', { skip: !posix }, () => {
  const runDir = freshRun();
  assert.equal(fs.statSync(runDir).mode & 0o777, 0o700);
});
