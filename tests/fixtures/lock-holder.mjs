/**
 * Test fixture: hold one case's writer lock either for N milliseconds or until
 * stdin receives a line / EOF (`--manual`). A separate process is the only way
 * to exercise the cross-process lock deterministically.
 */
import fs from 'node:fs';
import { withLock } from '../../packages/bizsim-pack/src/lib/state.mjs';

const [dir, ms, mode] = process.argv.slice(2);
withLock(dir, () => {
  process.stdout.write('held\n');
  if (mode === '--manual') {
    const buf = Buffer.alloc(1);
    while (true) {
      try {
        const read = fs.readSync(0, buf, 0, 1, null);
        if (read === 0 || buf[0] === 0x0a) break;
      } catch (err) {
        if (err && err.code === 'EAGAIN') {
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
          continue;
        }
        break;
      }
    }
  } else {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(ms));
  }
  process.stdout.write('released\n');
});
