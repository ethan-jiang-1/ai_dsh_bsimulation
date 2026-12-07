import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { standardDecoratorPlugin } from '../../vendor/dsh/vitest.shared.ts';

const ROOT = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const DSH = fs.realpathSync(path.join(ROOT, 'vendor/dsh'));
const req = createRequire(path.join(DSH, 'package.json'));
const tsconfigPaths = req('vite-tsconfig-paths').default ?? req('vite-tsconfig-paths');

export default {
  root: DSH,
  server: {
    fs: {
      allow: [ROOT, DSH],
    },
  },
  plugins: [
    standardDecoratorPlugin(),
    tsconfigPaths({ projects: [path.join(DSH, 'tsconfig.base.json')] }),
  ],
  test: {
    environment: 'jsdom',
    include: [
      path.join(ROOT, 'tests/contracts/dsh-whole-client.vitest.ts'),
      path.join(ROOT, 'tests/contracts/dsh-slot-runtime.vitest.ts'),
    ],
    testTimeout: 60000,
  },
};
