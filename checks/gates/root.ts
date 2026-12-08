import fs from 'node:fs'
import path from 'node:path'
import { exists } from './lib.ts'

/**
 * A repo-relative file a package.json script spells out. The leading class
 * keeps `--config vitest.config.ts` and quoted arguments matched while ignoring
 * relative imports and flags; the extension class keeps prose and bare command
 * names out.
 */
const SCRIPT_ROOTS = 'checks|tools|probes|tests|docs|packages|vendor|openspec|snapshots|_dist'
const SCRIPT_EXTENSIONS = 'ts|tsx|mts|cts|mjs|cjs|js|json|jsonc|yml|yaml|sh|md'
const SCRIPT_PATH_RE = new RegExp(
  `(?:^|[\\s"'=:(])((?:\\./)?(?:${SCRIPT_ROOTS})/[A-Za-z0-9_./-]+\\.(?:${SCRIPT_EXTENSIONS}))`,
  'g',
)

/**
 * Every concrete repo file a `package.json` script names must exist.
 *
 * A command that points at a renamed or deleted file still starts fine and
 * fails only when someone runs it, so a closeout can pass while `pnpm <script>`
 * is broken. This turns that into a gate failure. Globs, `<placeholder>`
 * templates, and `$VARS` are skipped: they are not nameable files.
 * @param root - repository root
 * @param scripts - the parsed `package.json#scripts` value
 * @returns one message per missing path, empty when every token resolves
 */
export function scriptPathProblems(root: string, scripts: unknown): string[] {
  if (!scripts || typeof scripts !== 'object' || Array.isArray(scripts)) {
    return ['package.json#scripts is missing or is not an object']
  }
  const problems: string[] = []
  for (const [name, raw] of Object.entries(scripts).sort(([a], [b]) => a.localeCompare(b))) {
    for (const match of String(raw).matchAll(SCRIPT_PATH_RE)) {
      const rel = (match[1] ?? '').replace(/^\.\//, '')
      if (rel === '' || /[*<>${}]/.test(rel)) continue
      if (!exists(path.join(root, rel))) {
        problems.push(`package.json script "${name}" names a missing path: ${rel}`)
      }
    }
  }
  return problems
}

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

  const pkgFile = path.join(root, 'package.json')
  if (exists(pkgFile)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8')) as { scripts?: unknown }
      errors.push(...scriptPathProblems(root, pkg.scripts))
    } catch {
      errors.push('package.json is not valid JSON')
    }
  }
  return { ok: errors.length === 0, errors }
}
