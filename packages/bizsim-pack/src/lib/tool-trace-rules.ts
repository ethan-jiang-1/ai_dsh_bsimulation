import { shellWriteTargets } from './shell.ts'
import { isRecord } from './value.ts'

export const HOST_LOG_FILE = 'bizsim-host.jsonl'
export const HOST_LOG_BACKUP_FILE = 'bizsim-host.1.jsonl'

const TARGET_PATH_IN_CMD = '(?:pev/[^/\\s"\'`]+/[^/\\s"\'`]+/VALIDATE\\.md|panel/verdicts/[^/\\s"\'`]+\\.json)'

export const WRITE_TOOLS = new Set([
  'write', 'edit', 'fs_write', 'fs_edit', 'write_file', 'edit_file', 'apply_patch', 'multi_edit', 'replace_file_content',
])
export const PROTECTED_ARTIFACT_RE = /(?:^|[/\\])(?:pev[/\\][^/\\]+[/\\][^/\\]+[/\\]VALIDATE\.md|panel[/\\]verdicts[/\\][^/\\]+\.json)$/i
const PROTECTED_PATH_IN_CMD_RE = new RegExp(TARGET_PATH_IN_CMD, 'i')
const SHELL_REDIRECT_PROTECTED_RE = new RegExp(`(?:^|[^0-9&])>>?\\s*(?!\\/dev\\/null\\b)(?!&)["']?[^\\s;&|]*?${TARGET_PATH_IN_CMD}`, 'i')
const SHELL_MUTATE_PROTECTED_RE = new RegExp(
  [
    `\\btee\\s+(?:-a\\s+)?["']?[^\\s;&|]*?${TARGET_PATH_IN_CMD}`,
    `\\b(?:cp|mv|rm|truncate|install)\\b[^\\n;&|]*${TARGET_PATH_IN_CMD}`,
    '\\bsed\\s+(?:-[a-z]*i|--in-place)\\b',
    '\\b(?:perl|ruby)\\s+-[a-z]*i\\b',
  ].join('|'),
  'i',
)
const SCRIPT_WRITE_PRIMITIVE_RE = new RegExp(
  [
    '\\b(?:writeFileSync|writeFile|appendFileSync|appendFile|renameSync|rmSync|unlinkSync)\\s*\\(',
    '\\bopen\\s*\\([^)]*,\\s*(?:mode\\s*=\\s*)?[\'"][wax+]',
    '(?:\\.|->)\\s*write(?:_text|_bytes|lines)?\\s*\\(',
    '\\bjson\\.dump\\s*\\(',
    '\\b(?:shutil\\.(?:copy|copy2|copyfile|move)|os\\.(?:remove|unlink|replace|rename))\\s*\\(',
  ].join('|'),
  'is',
)
export const SOURCE_FISHING_RE = /(?:^|[/\\\s"'`])(?:node_modules|vendor[/\\]dsh)[/\\]/i

/**
 * The pack's own shipped files (templates, skills, scaffold, CLI) are product
 * data a Lead legitimately reads on the skills' instruction (BUG-326): only
 * its implementation source under `src/` stays a fishing target alongside
 * `vendor/dsh` and every other `node_modules` tree.
 */
const PACK_ASSET_PREFIX_RE = /node_modules[/\\](?!dsh-bizsim-pack[/\\]src[/\\])dsh-bizsim-pack/g

/** True when a path or command fishes in the vendor or dependency source trees. */
export function isSourceTreeFishing(text: unknown): boolean {
  if (typeof text !== 'string' || text === '') return false
  return SOURCE_FISHING_RE.test(text.replace(PACK_ASSET_PREFIX_RE, '<bizsim-pack>'))
}

const HOME_SEARCH_RE = /\b(?:find|grep|rg|fd|fdfind|ag)\b/
const ABS_PATH_TOKEN_RE = /(?<![\w.~-])(\/[^\s"'`;&|)<>]+)/g

/**
 * True when a shell command runs a search primitive with a root inside the
 * host home tree but outside every allowed root (workspace, run, attachment
 * home, pack). `cd <home> && find .` counts through the cd path itself, and
 * `~` / `$HOME` expand against homeRoot (BUG-326).
 */
export function isHomeFishingBash(
  command: unknown,
  { homeRoot = null, allowedRoots = [] }: { readonly homeRoot?: string | null; readonly allowedRoots?: readonly string[] } = {},
): boolean {
  if (typeof command !== 'string' || command === '') return false
  if (typeof homeRoot !== 'string' || homeRoot === '') return false
  if (!HOME_SEARCH_RE.test(command)) return false
  const home = homeRoot.replace(/[/\\]+$/, '')
  const normalized = command
    .replaceAll('${HOME}', home)
    .replaceAll('$HOME', home)
    .replaceAll('~', home)
  const allowed = allowedRoots
    .filter(item => typeof item === 'string' && item !== '')
    .map(item => item.replace(/[/\\]+$/, ''))
  for (const match of normalized.matchAll(ABS_PATH_TOKEN_RE)) {
    const candidate = match[1]
    if (!candidate || !candidate.startsWith(home)) continue
    if (allowed.some(root => candidate === root || candidate.startsWith(`${root}/`) || candidate.startsWith(`${root}\\`))) continue
    return true
  }
  return false
}

export const BSIM_CLI_INVOCATION_RE = /(?:^|&&|;)\s*node\s+["']?[^"'\s]*dsh-bizsim-pack\/scripts\/bsim\/cli\.mjs["']?\s/
export const SHELL_TOOLS = new Set(['bash', 'pwsh'])

/** True only when a shell command mentions a protected artifact AND performs a write/mutation (not read-only inspection). */
export function isProtectedBashWrite(command: unknown, cwd = '/'): boolean {
  if (typeof command !== 'string') return false
  if (shellWriteTargets(command, cwd).some(target => PROTECTED_ARTIFACT_RE.test(target.replaceAll('\\', '/')))) return true
  if (!PROTECTED_PATH_IN_CMD_RE.test(command)) return false
  return SHELL_REDIRECT_PROTECTED_RE.test(command)
    || SHELL_MUTATE_PROTECTED_RE.test(command)
    || SCRIPT_WRITE_PRIMITIVE_RE.test(command)
}

export function argPathOf(args: unknown): string {
  if (!isRecord(args)) return ''
  for (const key of ['file_path', 'path', 'file', 'filePath', 'target', 'target_file', 'TargetFile', 'Path']) {
    const val = args[key]
    if (typeof val === 'string' && val.trim() !== '') return val.trim()
  }
  return ''
}

/** Patch headers that name a file the batch writes (`*** Add File:`, `*** Update File:`, `*** Delete File:`). */
// Match DSH parsePatch's Unicode `\p{White_Space}` (includes `\u0085` NEL) so leading/trailing whitespace cannot smuggle paths.
const PATCH_WHITE_SPACE_TRIM_RE = /^\p{White_Space}+|\p{White_Space}+$/gu
const PATCH_FILE_HEADER_RE = /^\*{3}\p{White_Space}*(?:Add|Update|Delete)\p{White_Space}+File:\p{White_Space}*(.+?)\p{White_Space}*$/u
const PATCH_MOVE_HEADER_RE = /^\*{3}\p{White_Space}*Move\p{White_Space}+to:\p{White_Space}*(.+?)\p{White_Space}*$/u

/**
 * Every case-relative target one mutating tool call writes.
 *
 * The tool's own schema decides where its target lives: `apply_patch` carries
 * the whole batch in `input`, so its targets are the patch headers, and every
 * other write tool names one path field. One reader, so a new schema cannot
 * bypass a fence that only knew the older field names (BUG-732).
 */
export const DEEP_HOST_TOOLS = new Set(['bizsim_case', 'bizsim_project', 'bizsim_transition', 'bizsim_enter_case'])
const DEEP_PATH_KEYS = ['bp', 'inbox', 'source', 'file', 'run', 'file_path', 'path'] as const

export function argPathsOf(toolName: string, args: unknown): string[] {
  if (DEEP_HOST_TOOLS.has(toolName)) {
    if (!isRecord(args)) return []
    const out: string[] = []
    for (const key of DEEP_PATH_KEYS) {
      const val = args[key]
      if (typeof val === 'string' && val.trim() !== '') out.push(val.trim())
    }
    return out
  }
  if (toolName === 'apply_patch') {
    const patch = isRecord(args) && typeof args.input === 'string' ? args.input : ''
    const paths: string[] = []
    for (const raw of patch.split(/\r?\n/)) {
      // Match DSH parsePatch Unicode `\p{White_Space}` trimming (incl. `\u0085` NEL).
      const line = raw.replace(PATCH_WHITE_SPACE_TRIM_RE, '')
      const header = PATCH_FILE_HEADER_RE.exec(line) ?? PATCH_MOVE_HEADER_RE.exec(line)
      const target = (header?.[1] ?? '').replace(PATCH_WHITE_SPACE_TRIM_RE, '')
      if (target !== '') paths.push(target)
    }
    return paths
  }
  const single = argPathOf(args)
  return single === '' ? [] : [single]
}

export function argCommandOf(args: unknown): string {
  if (!isRecord(args)) return ''
  if (typeof args.command === 'string') return args.command
  if (typeof args.CommandLine === 'string') return args.CommandLine
  return ''
}
