import fs from 'node:fs'
import path from 'node:path'
import { walk } from './lib.ts'

export function checkHostBoundary(root: string): { ok: boolean; errors: string[] } {
  const errors: string[] = []
  const pack = path.join(root, 'packages/bizsim-pack')
  const codeFiles = walk(pack).filter(file => /\.(mjs|js|ts|tsx)$/.test(file))
  if (codeFiles.length === 0) {
    errors.push('packages/bizsim-pack: no code files found (an empty scan proves nothing)')
  }
  for (const file of codeFiles) {
    const text = fs.readFileSync(file, 'utf8')
    if (/from\s+['"][^'"]*vendor\/dsh/.test(text) || /import\s*\(['"][^'"]*vendor\/dsh/.test(text)) {
      errors.push(
        `${path.relative(root, file)} imports vendor/dsh internals `
        + '(remove the vendor/dsh import; record host gaps in _backlog/issues/ and consume public DSH slots instead)',
      )
    }
    if (path.relative(pack, file).startsWith('src/') && /from\s+['"][^'"]*scripts\/bsim/.test(text)) {
      errors.push(
        `${path.relative(root, file)} imports the CLI tree from the host half `
        + '(extract shared helpers into packages/bizsim-pack/src/lib/ instead)',
      )
    }
  }
  return { ok: errors.length === 0, errors }
}
