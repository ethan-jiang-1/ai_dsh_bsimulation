import test from 'node:test';
import assert from 'node:assert/strict';
import { bsim } from '../helpers/run.mjs';

/**
 * Direct-entry subprocess smoke for positional arity enforcement; the full
 * 34+ command arity and usage matrix runs in-process in `command-matrix.spec.mjs`.
 */
test('direct entry exits 2 when a command receives an unexpected positional', () => {
  for (const argv of [['doctor', 'extra-0'], ['status', 'extra-0', 'extra-1'], ['research', 'extra-0']]) {
    const result = bsim(argv);
    assert.equal(result.status, 2, `${argv.join(' ')} must exit 2 via direct entry`);
    assert.match(result.stderr, /unexpected argument|unknown .*subcommand/);
  }
});
