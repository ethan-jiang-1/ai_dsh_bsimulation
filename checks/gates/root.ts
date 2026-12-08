import path from 'node:path'
import { exists } from './lib.ts'

export function checkRoot(root: string): { ok: boolean; errors: string[] } {
  const errors: string[] = []
  const files = [
    'AGENTS.md',
    'README.md',
    'CONTEXT-MAP.md',
    'package.json',
    'pnpm-workspace.yaml',
    'tsconfig.json',
    '.gitignore',
    'tools/dev/env.sh',
    'checks/verify/verify.ts',
  ]
  for (const rel of files) if (!exists(path.join(root, rel))) errors.push(`missing ${rel}`)
  if (exists(path.join(root, 'notes'))) errors.push('notes/ exists (R-047)')
  if (exists(path.join(root, '_backlog/plans'))) errors.push('_backlog/plans/ exists (R-047)')
  return { ok: errors.length === 0, errors }
}
