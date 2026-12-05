import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.BSIM_TEST_ROOT
  ? path.resolve(process.env.BSIM_TEST_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DSH = path.join(ROOT, 'vendor/dsh');
const CONFIG = path.join(ROOT, 'checks/test/whole-client.vitest.config.ts');

const binName = process.platform === 'win32' ? 'vitest.cmd' : 'vitest';
const vitestBin = path.join(DSH, 'node_modules/.bin', binName);

if (!fs.existsSync(vitestBin)) {
  process.stderr.write(
    `test:client:whole: missing ${path.relative(ROOT, vitestBin)}\n`
    + 'Run `CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore && bash tools/dev/vendor-build.sh` first.\n',
  );
  process.exit(2);
}

const includeBuild = path.join(DSH, 'vendor/include/lib/index.js');
if (!fs.existsSync(includeBuild)) {
  process.stderr.write(
    `test:client:whole: vendor build missing (${path.relative(ROOT, includeBuild)})\n`
    + 'Run `CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore && bash tools/dev/vendor-build.sh` first.\n',
  );
  process.exit(2);
}

const args = ['run', '--config', CONFIG, ...process.argv.slice(2)];
const result = spawnSync(vitestBin, args, {
  cwd: ROOT,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.error) {
  process.stderr.write(`test:client:whole: ${result.error.message}\n`);
  process.exit(1);
}
process.exit(result.status ?? 1);
