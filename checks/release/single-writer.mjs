import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/**
 * Prove an installed pack rejects the second concurrent writer.
 *
 * A dead-PID lock forces both writers through stale reclamation; the winning
 * writer owns the run, the loser fails closed. This runs against the installed
 * CLI, not the repository copy, so a release artifact carries the same guard.
 */
export function assertSingleWriter({ cli, workspace, bp, cwd }) {
  fs.mkdirSync(workspace, { recursive: true });
  const env = { ...process.env, DSH_HOME: '' };
  const init = spawnSync(process.execPath, [
    cli, 'init', '--workspace', workspace, '--slug', 'single-writer', '--bp', bp, '--type', 'quick_review',
  ], { cwd, encoding: 'utf8', env });
  if (init.status !== 0) {
    throw new Error(`installed init failed (${init.status}): ${(init.stderr ?? '').trim()}`);
  }
  const runDir = path.join(workspace, 'runs', 'case-single-writer');
  fs.writeFileSync(path.join(runDir, '.bsim.lock'), '999999', 'utf8');
  const ids = ['session-single-writer-a', 'session-single-writer-b'];
  const results = ids.map((id) => spawnSync(process.execPath, [
    cli, 'session', runDir, '--id', id,
  ], { cwd, encoding: 'utf8', env }));
  const won = results.filter((result) => result.status === 0);
  if (won.length !== 1) {
    const detail = results.map((result) => `${result.status}: ${(result.stderr ?? '').trim()}`).join(' | ');
    throw new Error(`installed pack allowed ${won.length} concurrent owners: ${detail}`);
  }
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  if (!ids.includes(state.session_id)) {
    throw new Error(`installed pack recorded owner ${JSON.stringify(state.session_id)}`);
  }
}
