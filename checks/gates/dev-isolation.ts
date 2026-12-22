import fs from 'node:fs'
import path from 'node:path'
import { exists, has, readJson, walk } from './lib.ts'

export function checkDevIsolation(root: string): { ok: boolean; errors: string[] } {
  const errors: string[] = []
  const envFile = path.join(root, 'tools/dev/env.sh')
  if (!exists(envFile)) {
    errors.push('missing tools/dev/env.sh')
  } else {
    const env = fs.readFileSync(envFile, 'utf8')
    if (!env.includes('DSH_HOME') || !env.includes('runtime/harness-home')) {
      errors.push('tools/dev/env.sh does not force DSH_HOME to runtime/harness-home')
    }
  }
  const guide = path.join(root, 'docs/engineering/dev-environment.md')
  if (!exists(guide)) errors.push('missing docs/engineering/dev-environment.md')
  const agents = path.join(root, 'AGENTS.md')
  if (!exists(agents) || !has(fs.readFileSync(agents, 'utf8'), 'Isolated dev home')) {
    errors.push('AGENTS.md missing Isolated dev home rule')
  }
  const readme = path.join(root, 'tools/dev/README.md')
  if (!exists(readme) || !has(fs.readFileSync(readme, 'utf8'), 'Isolation contract')) {
    errors.push('tools/dev/README.md missing Isolation contract')
  }
  const pkg = readJson(path.join(root, 'package.json')) as { scripts?: { dsh?: string } }
  const dshScript = pkg.scripts?.dsh ?? ''
  if (!dshScript.includes('vendor/dsh')) errors.push('package.json dsh script does not use vendor/dsh')
  const codeFiles: string[] = []
  for (const dir of ['tools', 'probes', 'checks'] as const) {
    const found = walk(path.join(root, dir)).filter(file => /\.(sh|mjs|js|ts)$/.test(file))
    if (found.length === 0) {
      errors.push(`${dir}/: no code files found (a missing or empty scan root must fail, not pass)`)
    }
    codeFiles.push(...found)
  }
  // Build the forbidden literals/patterns by concatenation so this gate does not match itself.
  const dshDir = '.dsh'
  const globalHome = ['~', dshDir].join('/')
  const homeHome = ['$HOME', dshDir].join('/')
  const bracedHome = ['${HOME}', dshDir].join('/')
  const homedirJoinRe = new RegExp(`\\bhomedir\\s*\\(\\s*\\)[^\\n]*['"\`]\\/?${dshDir.replace('.', '\\.')}['"\`/]`)
  const globalPortRe = new RegExp(['--port', '(?:=|\\s+)', '3080\\b'].join(''))
  // Allow only isolation guard files that name the global home solely to refuse it.
  const GLOBAL_HOME_GUARD_ALLOW = new Set([
    'tools/dev/lib/dev-instance.ts',
    'tools/dev/lib/e2e-sandbox.ts',
    'probes/analyze/runs.ts',
    'probes/e2e/session.ts',
  ])
  for (const file of codeFiles) {
    const rel = path.relative(root, file).split(path.sep).join('/')
    const lines = fs.readFileSync(file, 'utf8').split('\n')
      .filter(line => !line.trim().startsWith('#'))
    for (const line of lines) {
      if (line.includes(globalHome) || line.includes(homeHome) || line.includes(bracedHome)) {
        errors.push(`${path.relative(root, file)} references the global home`)
        break
      }
      if (homedirJoinRe.test(line) && !GLOBAL_HOME_GUARD_ALLOW.has(rel)) {
        errors.push(`${path.relative(root, file)} references the global home`)
        break
      }
      if (globalPortRe.test(line)) {
        errors.push(`${path.relative(root, file)} binds the global GUI port 3080`)
        break
      }
    }
  }
  return { ok: errors.length === 0, errors }
}
