import path from 'node:path';
import { exists } from './lib.mjs';

export function checkRoot(root) {
  const errors = [];
  const files = [
    'AGENTS.md',
    'README.md',
    'CONTEXT-MAP.md',
    'package.json',
    'pnpm-workspace.yaml',
    'tsconfig.json',
    '.gitignore',
    'tools/dev/env.sh',
    'checks/verify/verify.mjs',
  ];
  for (const rel of files) if (!exists(path.join(root, rel))) errors.push(`missing ${rel}`);
  if (exists(path.join(root, 'notes'))) errors.push('notes/ exists (removed by D6)');
  if (exists(path.join(root, '_backlog/plans'))) errors.push('_backlog/plans/ exists (removed by D6)');
  return { ok: errors.length === 0, errors };
}
