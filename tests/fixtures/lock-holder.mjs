/**
 * Test fixture: hold one case's writer lock for N milliseconds, then exit.
 * A separate process is the only way to exercise the cross-process lock.
 */
import { withLock } from '../../packages/bizsim-pack/src/lib/state.mjs';

const [dir, ms] = process.argv.slice(2);
withLock(dir, () => {
  process.stdout.write('held\n');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(ms));
  process.stdout.write('released\n');
});
