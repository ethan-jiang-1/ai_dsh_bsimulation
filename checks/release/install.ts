import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { errorStderrOrMessage, repoRoot } from '../gates/lib.ts'

/**
 * Keyless install gate: pack the current tree, install the tarball into a
 * temporary profile, and run the standalone setup/doctor path in a second
 * temporary home. No model, no product port, no global home.
 */
export function checkPackInstall(root: string = repoRoot()): { ok: boolean; errors: string[]; detail?: string } {
  try {
    const output = execFileSync(process.execPath, [path.join(root, 'checks/release/profile-smoke.ts')], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 300000,
      // Do not let the child's vendor/DSH coverage merge into the parent coverage report.
      env: { ...process.env, NODE_V8_COVERAGE: '' },
    })
    return { ok: true, errors: [], detail: output.trim() }
  } catch (error) {
    return { ok: false, errors: [`profile/standalone smoke failed: ${errorStderrOrMessage(error)}`] }
  }
}
