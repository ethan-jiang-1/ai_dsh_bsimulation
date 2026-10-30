import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { repoRoot } from '../gates/lib.mjs';

/**
 * Keyless install gate: pack the current tree, install the tarball into a
 * temporary profile, and run the standalone setup/doctor path in a second
 * temporary home. No model, no product port, no global home.
 */
export function checkPackInstall(root = repoRoot()) {
  try {
    const output = execFileSync(process.execPath, [path.join(root, 'checks/release/profile-smoke.mjs')], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 300000,
      // Do not let the child's vendor/DSH coverage merge into the parent
      // `--experimental-test-coverage` report.
      env: { ...process.env, NODE_V8_COVERAGE: '' },
    });
    return { ok: true, errors: [], detail: output.trim() };
  } catch (error) {
    const detail = String(error.stderr ?? '').trim() || error.message;
    return { ok: false, errors: [`profile/standalone smoke failed: ${detail}`] };
  }
}
