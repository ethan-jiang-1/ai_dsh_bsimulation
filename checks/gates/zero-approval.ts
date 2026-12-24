import fs from 'node:fs'
import path from 'node:path'
import { walk } from './lib.ts'

const SCAN_EXTENSIONS = /\.(?:ts|tsx|mts|cts|js|cjs|mjs|jsx|md|markdown|yml|yaml|json)$/

/**
 * Tokens whose presence in a shipped carrier means the carrier creates or
 * recommends an approval-reliant path: the host plugin-manager surface (every
 * call escalates to `danger-full-access` and opens an approval card), and the
 * permission modes that widen reach instead of confining it.
 */
const SCAN_TOKENS: readonly string[] = [
  'plugin_manager',
  'danger-full-access',
  'auto-approval',
  '--permission-mode',
  'bypassPermissions',
]

const SCAN_PATTERNS: ReadonlyArray<{ readonly label: string; readonly re: RegExp }> = [
  { label: 'approval: never', re: /\b['"]?approval\b['"]?\s*:\s*['"]?never['"]?\b/i },
  { label: 'permissionMode bypass', re: /\bpermissionMode\s*[:=]\s*['"]?(?:danger|bypass|full-access)/i },
]

const SKIP_DIRS = new Set(['lib', 'node_modules'])

/**
 * CHARTER §17 static face: no shipped BizSim carrier may name the host
 * escalation surfaces or recommend a wider permission mode. Guidance that
 * creates or recommends an approval-reliant path is how an approval card ends
 * up in front of a user who has no `ui-permission` surface to recover with.
 * The invariant and the metered extreme-situation valve live in
 * `openspec/policies/zero-approval-runtime.md`; `CHANGELOG.md` is history, not
 * guidance, and the built `lib/` mirror is excluded with the source.
 */
export function checkZeroApproval(root: string): { ok: boolean; errors: string[] } {
  const errors: string[] = []
  const pack = path.join(root, 'packages', 'bizsim-pack')
  const targets: string[] = fs.existsSync(pack)
    ? walk(pack).filter((file) => {
      const relPosix = path.relative(pack, file).split(path.sep).join('/')
      const parts = relPosix.split('/')
      // `lib/` is the gitignored build output; `src/lib/` is shipped source and stays in the scan.
      if (SKIP_DIRS.has(parts[0] ?? '')) return false
      if (parts.includes('node_modules')) return false
      if (path.basename(relPosix) === 'CHANGELOG.md') return false
      return SCAN_EXTENSIONS.test(file)
    })
    : []
  if (targets.length === 0) {
    errors.push('packages/bizsim-pack: no carrier files found (an empty scan proves nothing)')
  }
  const manual = path.join(root, '_dist', '安装手册.md')
  if (fs.existsSync(manual)) targets.push(manual)
  for (const file of targets) {
    const text = fs.readFileSync(file, 'utf8')
    for (const token of SCAN_TOKENS) {
      if (text.includes(token)) {
        errors.push(`${path.relative(root, file)}: names "${token}" (zero-approval, CHARTER §17): approval-reliant guidance must not ship`)
      }
    }
    for (const { label, re } of SCAN_PATTERNS) {
      if (re.test(text)) {
        errors.push(`${path.relative(root, file)}: matches "${label}" (zero-approval, CHARTER §17): keep paths within workspace-write instead of bypassing approval`)
      }
    }
  }
  return { ok: errors.length === 0, errors }
}
