import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

/**
 * Prove an installed pack rejects the second concurrent writer.
 */
export function assertSingleWriter({
  cli,
  workspace,
  bp,
  cwd,
}: {
  cli: string
  workspace: string
  bp: string
  cwd: string
}): void {
  fs.mkdirSync(workspace, { recursive: true })
  const env = { ...process.env, DSH_HOME: '' }
  const init = spawnSync(process.execPath, [
    cli, 'init', '--workspace', workspace, '--slug', 'single-writer', '--bp', bp, '--type', 'quick_review',
  ], { cwd, encoding: 'utf8', env })
  if (init.status !== 0) {
    throw new Error(`installed init failed (${String(init.status ?? 'null')}): ${init.stderr.trim()}`)
  }
  const runDir = path.join(workspace, 'runs', 'case-single-writer')
  fs.writeFileSync(path.join(runDir, '.bsim.lock'), '999999', 'utf8')
  const ids = ['session-single-writer-a', 'session-single-writer-b']
  const results = ids.map(id => spawnSync(process.execPath, [
    cli, 'session', runDir, '--id', id,
  ], { cwd, encoding: 'utf8', env }))
  const won = results.filter(result => result.status === 0)
  if (won.length !== 1) {
    const detail = results.map(result => `${String(result.status ?? 'null')}: ${result.stderr.trim()}`).join(' | ')
    throw new Error(`installed pack allowed ${won.length} concurrent owners: ${detail}`)
  }
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as { session_id?: string | null }
  if (!state.session_id || !ids.includes(state.session_id)) {
    throw new Error(`installed pack recorded owner ${JSON.stringify(state.session_id)}`)
  }
}
