import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { errorMessage, repoRoot } from './lib.ts'

const BASELINE_FILE = 'checks/quality/mjs-legacy-baseline.json'

const EXCLUDED_PREFIXES = [
  'vendor/',
  'runtime/',
  'node_modules/',
  '_dist/',
  'openspec/',
  '_backlog/',
  'packages/bizsim-pack/lib/',
  // Recorded expected workspaces are evidence (the scaffold shell's byte copy), not repo scripts.
  'snapshots/',
]

export const PERMANENT_JS_EXCEPTIONS = new Set([
  'packages/bizsim-pack/scripts/bsim/cli.mjs',
  'packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs',
])

export const PERMANENT_SH_PREFIX = 'tools/dev/'

function isIgnored(rel: string): boolean {
  return EXCLUDED_PREFIXES.some(prefix => rel.startsWith(prefix))
}

function isTrackableScriptOrShell(rel: string): boolean {
  return /\.(?:mjs|cjs|js|sh)$/.test(rel) && !isIgnored(rel)
}

/** Collect all tracked + untracked-non-ignored legacy JS/MJS/CJS/SH files in repo. */
export function scanScriptAndShellFiles(root: string): string[] {
  if (fs.existsSync(path.join(root, '.git'))) {
    const raw = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    })
    return [...new Set(raw.split('\0').filter(Boolean).map(p => p.replaceAll('\\', '/')).filter(isTrackableScriptOrShell))]
      .filter((rel) => {
        try {
          return fs.statSync(path.join(root, rel)).isFile()
        } catch {
          return false
        }
      })
      .sort()
  }
  const out: string[] = []
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      const rel = path.relative(root, full).split(path.sep).join('/')
      if (isIgnored(rel) || isIgnored(`${rel}/`) || entry.name === '.git' || entry.name === 'node_modules') continue
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile() && isTrackableScriptOrShell(rel)) out.push(rel)
    }
  }
  walk(root)
  return out.sort()
}

export interface LanguageDisciplineBaseline {
  format?: unknown
  permanentJs?: unknown
  permanentSh?: unknown
  legacy?: unknown
}

function readBaseline(root: string): { data?: unknown; error?: string } {
  const file = path.join(root, BASELINE_FILE)
  if (!fs.existsSync(file)) return { error: `language-discipline: missing ${BASELINE_FILE}` }
  try {
    return { data: JSON.parse(fs.readFileSync(file, 'utf8')) }
  } catch (error) {
    return { error: `language-discipline: invalid JSON in ${BASELINE_FILE}: ${errorMessage(error)}` }
  }
}

/**
 * Validate live script/shell paths against the closed exception + legacy baseline.
 */
export function languageDisciplineProblems(liveFiles: readonly string[], baseline: unknown): string[] {
  const baseObj = baseline as LanguageDisciplineBaseline | null
  if (!baseObj || typeof baseObj !== 'object' || baseObj.format !== 1) {
    return [`${BASELINE_FILE}: expected format 1 baseline`]
  }
  const permJs = Array.isArray(baseObj.permanentJs) ? baseObj.permanentJs.map(v => String(v)) : null
  const permSh = Array.isArray(baseObj.permanentSh) ? baseObj.permanentSh.map(v => String(v)) : null
  const legacy = Array.isArray(baseObj.legacy) ? baseObj.legacy.map(v => String(v)) : null
  if (!permJs || !permSh || !legacy) {
    return [`${BASELINE_FILE}: permanentJs, permanentSh, and legacy arrays are required`]
  }

  const errors: string[] = []
  for (const rel of permJs) {
    if (!PERMANENT_JS_EXCEPTIONS.has(rel)) {
      errors.push(`${BASELINE_FILE}: unauthorized permanentJs entry ${rel}`)
    }
  }
  for (const rel of permSh) {
    if (!rel.startsWith(PERMANENT_SH_PREFIX) || !rel.endsWith('.sh')) {
      errors.push(`${BASELINE_FILE}: unauthorized permanentSh entry ${rel}`)
    }
  }

  const checkDuplicates = (label: string, list: readonly string[]): Set<string> => {
    const seen = new Set<string>()
    for (const item of list) {
      if (seen.has(item)) errors.push(`${BASELINE_FILE}: duplicate ${label} entry ${item}`)
      seen.add(item)
    }
    return seen
  }
  const permJsSet = checkDuplicates('permanentJs', permJs)
  const permShSet = checkDuplicates('permanentSh', permSh)
  const legacySet = checkDuplicates('legacy', legacy)

  const liveSet = new Set(liveFiles)
  for (const rel of permJsSet) {
    if (!liveSet.has(rel)) errors.push(`${BASELINE_FILE}: missing permanentJs file on disk: ${rel}`)
  }
  for (const rel of permShSet) {
    if (!liveSet.has(rel)) errors.push(`${BASELINE_FILE}: missing permanentSh file on disk: ${rel}`)
  }
  if (legacy.length > 0) {
    errors.push(`${BASELINE_FILE}: legacy entries are retired with the node:test fork; author in .ts or add a permanent exception (${legacy.join(', ')})`)
  }
  for (const rel of legacySet) {
    if (permJsSet.has(rel) || permShSet.has(rel)) {
      errors.push(`${BASELINE_FILE}: ${rel} appears in both permanent and legacy lists`)
    }
    if (!liveSet.has(rel)) {
      errors.push(`${BASELINE_FILE}: stale legacy entry ${rel} no longer exists; prune it`)
    }
  }
  for (const rel of liveFiles) {
    if (!permJsSet.has(rel) && !permShSet.has(rel) && !legacySet.has(rel)) {
      errors.push(`language-discipline: new non-TypeScript file is forbidden (${rel}); author in .ts/.tsx or use closed exceptions`)
    }
  }
  return errors.sort()
}

export function checkLanguageDiscipline(root: string = repoRoot()): { ok: boolean; errors: string[] } {
  const loaded = readBaseline(root)
  if (loaded.error !== undefined) return { ok: false, errors: [loaded.error] }
  const liveFiles = scanScriptAndShellFiles(root)
  if (liveFiles.length === 0) {
    return { ok: false, errors: ['language-discipline: discovered 0 script/shell files (empty scan cannot pass)'] }
  }
  const errors = languageDisciplineProblems(liveFiles, loaded.data)
  return { ok: errors.length === 0, errors }
}
