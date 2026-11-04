import { execFileSync } from 'node:child_process';

/**
 * The release smoke scripts share one child-process runner: cwd defaults to the
 * repository root, output is UTF-8, and the child's V8 coverage is disabled so it
 * cannot merge into the parent's `--experimental-test-coverage` report.
 */
export function makeRunner(root) {
  return (file, args, env = {}, cwd = root) => execFileSync(file, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 300000,
    env: { ...process.env, NODE_V8_COVERAGE: '', ...env },
  });
}
