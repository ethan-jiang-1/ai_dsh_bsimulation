import fs from 'node:fs'
import path from 'node:path'
import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { createRequire } from 'node:module'
import ts from 'typescript'
import { errorMessage, repoRoot, spawnCommandAsync } from './lib.ts'
import { checkedFiles, productFiles, SOURCE_ROOTS } from './product-files.ts'

const require = createRequire(import.meta.url)

export { checkedFiles, productFiles }

/** Every shipped host, CLI, and client module is checked under `--strictNullChecks`. */
export const STRICT_FILES: string[] = checkedFiles(repoRoot())

function resolveTsc(tscPath: string | null): { ok: boolean; errors: string[]; tsc: string | null } {
  let tsc = tscPath
  if (!tsc) {
    try {
      tsc = require.resolve('typescript/bin/tsc')
    } catch (error) {
      return { ok: false, errors: [`static-shapes: cannot resolve typescript: ${errorMessage(error)}`], tsc: null }
    }
  }
  if (!fs.existsSync(tsc)) {
    return { ok: false, errors: [`static-shapes: cannot run tsc: ${tsc} does not exist`], tsc: null }
  }
  return { ok: true, errors: [], tsc }
}

function collectTscErrors(result: SpawnSyncReturns<string>, prefix = ''): string[] {
  if (result.error) {
    return [`static-shapes: cannot run tsc: ${result.error.message}`]
  }
  const output = `${result.stdout}\n${result.stderr}`
  const errors = output
    .split('\n')
    .map(line => line.trim())
    .filter(line => /error TS\d+/.test(line))
    .map(line => (prefix ? `${prefix} ${line}` : line))
  if (result.status !== 0 && errors.length === 0) {
    errors.push(`static-shapes: tsc exited ${String(result.status ?? 'null')}: ${output.trim() || '(no output)'}`)
  }
  return errors
}

/**
 * The `tsc` argv for a file-list check.
 *
 * Both the synchronous and the asynchronous runner build their argv here, so the
 * `strictNullChecks` ratchet exists in exactly one place. M33 mutates that line
 * and asserts a single occurrence: duplicating the argv for the async twin made
 * the site appear twice and the mutant reported INVALID.
 */
function tscFileArgs(
  tsc: string,
  files: readonly string[],
  { types = ['node'], strictNullChecks = false }: { types?: readonly string[]; strictNullChecks?: boolean } = {},
): string[] {
  const args = [
    tsc,
    '--ignoreConfig',
    '--noEmit',
    '--allowJs',
    '--checkJs',
    '--strict', 'false',
    ...(strictNullChecks ? ['--strictNullChecks', 'true'] : []),
    '--noImplicitAny', 'false',
    '--noUnusedLocals',
    '--noUnusedParameters',
    '--skipLibCheck',
    '--allowImportingTsExtensions',
    '--module', 'nodenext',
    '--moduleResolution', 'nodenext',
    '--target', 'es2022',
  ]
  if (types.length > 0) args.push('--types', types.join(','))
  args.push(...files)
  return args
}

function runTsc(
  root: string,
  tsc: string,
  files: readonly string[],
  options: { types?: readonly string[]; strictNullChecks?: boolean } = {},
): string[] {
  const result = spawnSync(process.execPath, tscFileArgs(tsc, files, options), {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })
  return collectTscErrors(result)
}

function runTscProject(root: string, tsc: string, projectArgs: readonly string[], prefix: string): string[] {
  const result = spawnSync(process.execPath, [tsc, ...projectArgs], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })
  return collectTscErrors(result, prefix)
}

/**
 * Where the scripts project's `.tsbuildinfo` lives.
 *
 * `tsconfig.scripts.json` sets `incremental: false`, so the project that covers
 * every `checks/`, `tools/`, `probes/`, and `tests/` file was re-checking all of
 * them on each run: 4.5 s cold and 4.5 s warm. Pointing `tsc` at a build-info
 * file under the gitignored `runtime/cache/` keeps a warm run at ~1.25 s without
 * writing a tracked artifact (`hygiene` rejects tracked `*.tsbuildinfo`).
 */
export const SCRIPTS_BUILD_INFO = 'runtime/cache/static-shapes-scripts.tsbuildinfo'

async function runTscAsyncArgs(
  root: string,
  tsc: string,
  args: readonly string[],
  startErrorPrefix: string,
  errorPrefix = '',
): Promise<string[]> {
  const res = await spawnCommandAsync(process.execPath, [tsc, ...args], { cwd: root })
  if (res.error) return [`${startErrorPrefix}: ${res.error.message}`]
  return collectTscErrors(
    { status: res.status, stdout: res.stdout, stderr: res.stderr, pid: 0, output: [], signal: null },
    errorPrefix,
  )
}

function runTscProjectAsync(
  root: string,
  tsc: string,
  projectArgs: readonly string[],
  prefix: string,
): Promise<string[]> {
  return runTscAsyncArgs(root, tsc, projectArgs, `${prefix} tsc failed to start`, prefix)
}

function runTscAsync(
  root: string,
  tsc: string,
  files: readonly string[],
  options: { types?: readonly string[]; strictNullChecks?: boolean } = {},
): Promise<string[]> {
  return runTscAsyncArgs(root, tsc, tscFileArgs(tsc, files, options).slice(1), 'static-shapes: cannot run tsc')
}

/**
 * Inline escape hatches this repo does not allow. A waiver belongs in a ledger
 * (`coverage-baseline.json` `ignore`, `complexity-budget.json`, the closed-set
 * baselines), where it is reviewable as data — never as a comment that silences
 * a rule the author does not have to name.
 */
const FORBIDDEN_SUPPRESSION = new RegExp(
  [
    String.raw`(?:\/\/|\/\*\*?)\s*@ts-(?:ignore|expect-error|nocheck)\b`,
    String.raw`\/\*\s*eslint-disable\b`,
    String.raw`\/\/\s*eslint-disable(?:-next-line|-line)?\b`,
    String.raw`\/\*\s*oxlint-disable\b`,
    String.raw`\/\/\s*oxlint-disable(?:-next-line|-line)?\b`,
    String.raw`\/\*\s*v8\s+ignore\b`,
    String.raw`\/\/\s*v8\s+ignore\b`,
    String.raw`(?:\/\/|\/\*)\s*jscpd:ignore-(?:start|stop)\b`,
  ].join('|'),
)

function findSuppressionErrors(root: string, files: readonly string[]): string[] {
  const errors: string[] = []
  for (const rel of files) {
    const abs = path.resolve(root, rel)
    if (!fs.existsSync(abs)) continue
    const lines = fs.readFileSync(abs, 'utf8').split('\n')
    for (let i = 0; i < lines.length; i += 1) {
      if (FORBIDDEN_SUPPRESSION.test(lines[i] ?? '')) {
        errors.push(
          `static-shapes: forbidden type/lint suppression at ${rel}:${i + 1}`
          + ' (a waiver belongs in a ledger entry with a reason, not an inline directive)',
        )
      }
    }
  }
  return errors
}

const COMMENT_ALL_ROOTS = ['packages/bizsim-pack/src', 'packages/bizsim-pack/scripts', 'checks', 'tools', 'probes', 'tests'] as const
const COMMENT_NON_TEST_ROOTS = ['packages/bizsim-pack/src', 'packages/bizsim-pack/scripts', 'checks', 'tools', 'probes'] as const
const COMMENT_SKIP_DIR_NAMES = new Set(['node_modules', '.git', 'dist', 'runtime', 'vendor'])
const COMMENT_SKIP_REL_PREFIXES = ['packages/bizsim-pack/lib']
const STALE_COMMENT_TOKEN = /\b(?:reviewer\d+|run\s+\d{9,}|[A-Za-z0-9_./-]+\.mjs)\b/g
const ALLOWED_MJS_COMMENT_TOKENS = new Set([
  'cli.mjs',
  'scripts/bsim/cli.mjs',
  'bsim.mjs',
  'bin/bsim.mjs',
  'scaffold/templates/run/bin/bsim.mjs',
])
const FILE_ALLOWED_MJS_COMMENT_TOKENS: Readonly<Record<string, ReadonlySet<string>>> = {
  'checks/test/lanes.ts': new Set(['spec.mjs', 'a/b.e2e.mjs']),
}

function collectCommentTsFiles(root: string, roots: readonly string[]): string[] {
  const out: string[] = []
  const walk = (absDir: string): void => {
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      const full = path.join(absDir, entry.name)
      const rel = path.relative(root, full).split(path.sep).join('/')
      if (entry.isDirectory()) {
        if (COMMENT_SKIP_DIR_NAMES.has(entry.name)) continue
        if (COMMENT_SKIP_REL_PREFIXES.some(prefix => rel === prefix || rel.startsWith(`${prefix}/`))) continue
        walk(full)
      } else if (entry.isFile() && /\.(?:ts|tsx|mts|cts)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
        out.push(rel)
      }
    }
  }
  for (const relRoot of roots) {
    const absRoot = path.join(root, relRoot)
    if (fs.existsSync(absRoot)) walk(absRoot)
  }
  return out.sort()
}

function isAllowedMjsCommentToken(rel: string, token: string): boolean {
  if (ALLOWED_MJS_COMMENT_TOKENS.has(token)) return true
  return FILE_ALLOWED_MJS_COMMENT_TOKENS[rel]?.has(token) ?? false
}

function forEachParsedSource(
  root: string,
  files: readonly string[] | undefined,
  defaultRoots: readonly string[],
  setParentNodes: boolean,
  onSource: (rel: string, text: string, sf: ts.SourceFile) => void,
): void {
  const targets = files ?? collectCommentTsFiles(root, defaultRoots)
  for (const rawRel of targets) {
    const rel = rawRel.split(path.sep).join('/')
    const abs = path.resolve(root, rel)
    if (!fs.existsSync(abs)) continue
    const text = fs.readFileSync(abs, 'utf8')
    const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, setParentNodes)
    onSource(rel, text, sf)
  }
}

/**
 * Detect consecutive stacked JSDoc blocks (`/** ... *\/`) attached to a single
 * AST declaration (excluding a blank-line-separated module header + first export
 * on the first non-import statement).
 */
export function findStackedJsdocErrors(root: string, files?: readonly string[]): string[] {
  const errors: string[] = []
  forEachParsedSource(root, files, COMMENT_ALL_ROOTS, true, (rel, text, sf) => {
    const firstNonImport = sf.statements.find(stmt => !ts.isImportDeclaration(stmt))
    const seen = new Set<number>()
    const visit = (node: ts.Node): void => {
      if (ts.isSourceFile(node)) {
        ts.forEachChild(node, visit)
        return
      }
      const fullStart = node.getFullStart()
      const start = node.getStart(sf)
      if (fullStart < start && !seen.has(start)) {
        seen.add(start)
        const ranges = (ts.getLeadingCommentRanges(text, fullStart) ?? [])
          .filter(r => text.slice(r.pos, r.pos + 3) === '/**' && !text.slice(r.pos, r.end).startsWith('/***'))
        if (ranges.length >= 2) {
          const first = ranges[0]
          const second = ranges[1]
          const last = ranges[ranges.length - 1]
          const isModuleHeader = node === firstNonImport
            && ranges.length === 2
            && first !== undefined
            && second !== undefined
            && /\n\s*\n/.test(text.slice(first.end, second.pos))
          if (!isModuleHeader && first !== undefined && last !== undefined) {
            const l1 = sf.getLineAndCharacterOfPosition(first.pos).line + 1
            const l2 = sf.getLineAndCharacterOfPosition(last.pos).line + 1
            const declLine = sf.getLineAndCharacterOfPosition(start).line + 1
            errors.push(
              `static-shapes: stacked JSDoc blocks at ${rel}:${l1}->${l2} (declaration L${declLine})`
              + ' — relocate each displaced JSDoc to its owning symbol',
            )
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  })
  return errors
}

function collectAstCommentRanges(sf: ts.SourceFile, text: string): ts.CommentRange[] {
  const seen = new Set<string>()
  const ranges: ts.CommentRange[] = []
  const add = (items: readonly ts.CommentRange[] | undefined): void => {
    for (const item of items ?? []) {
      const key = `${item.pos}:${item.end}`
      if (seen.has(key)) continue
      seen.add(key)
      ranges.push(item)
    }
  }
  const visit = (node: ts.Node): void => {
    add(ts.getLeadingCommentRanges(text, node.pos))
    add(ts.getTrailingCommentRanges(text, node.end))
    for (const child of node.getChildren(sf)) visit(child)
  }
  visit(sf)
  return ranges.sort((a, b) => a.pos - b.pos)
}

/**
 * Reject ephemeral review-turn / CI-run tokens and stale `.mjs` references
 * inside real AST comments of non-test code roots. Resolvable `(BUG-NNN)`
 * anchors and natural-language prose are intentionally never flagged.
 */
export function findStaleCommentTokenErrors(root: string, files?: readonly string[]): string[] {
  const errors: string[] = []
  forEachParsedSource(root, files, COMMENT_NON_TEST_ROOTS, true, (rel, text, sf) => {
    for (const range of collectAstCommentRanges(sf, text)) {
      const body = text.slice(range.pos, range.end)
      const line = sf.getLineAndCharacterOfPosition(range.pos).line + 1
      for (const match of body.matchAll(STALE_COMMENT_TOKEN)) {
        const token = match[0]
        if (token.endsWith('.mjs') && isAllowedMjsCommentToken(rel, token)) continue
        errors.push(
          `static-shapes: stale/ephemeral comment token "${token}" at ${rel}:${line}`
          + ' — rewrite as a HEAD-verifiable invariant without session/CI IDs or retired .mjs names',
        )
      }
    }
  })
  return errors
}

function isJsScript(rel: string): boolean {
  return /\.(?:mjs|js)$/.test(rel)
}

function sameFileSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  const setA = new Set(a)
  return b.every(item => setA.has(item))
}

function prepareStaticShapeRun(
  root: string,
  files: string[] | undefined,
  tscPath: string | null,
): { ok: false; errors: string[] } | { ok: true; checked: string[]; tsc: string; errors: string[] } {
  const checked = files ?? checkedFiles(root)
  if (checked.length === 0) {
    const roots = SOURCE_ROOTS.join(', ')
    return { ok: false, errors: [`static-shapes: no product files under ${roots}; an empty input proves nothing`] }
  }
  const resolved = resolveTsc(tscPath)
  if (!resolved.ok || !resolved.tsc) return { ok: false, errors: resolved.errors }
  const errors = [...findSuppressionErrors(root, checked)]
  if (files === undefined) {
    errors.push(...findStackedJsdocErrors(root))
    errors.push(...findStaleCommentTokenErrors(root))
  }
  return { ok: true, checked, tsc: resolved.tsc, errors }
}

/**
 * `checkStaticShapes` with its independent `tsc` invocations overlapped.
 *
 * The default (non-explicit) path runs `tsc <js files --strictNullChecks>`,
 * `tsc -b packages/bizsim-pack` (or `--noEmit` under `noWrite`), and
 * `tsc --noEmit -p tsconfig.scripts.json`. None reads another's output, so
 * they overlap; `noWrite` skips writing `.tsbuildinfo` / `lib/types`.
 */
export async function checkStaticShapesAsync(
  root: string,
  { types = ['node'], tscPath = null, noWrite = false }: {
    types?: string[]
    tscPath?: string | null
    noWrite?: boolean
  } = {},
): Promise<{ ok: boolean; errors: string[] }> {
  const prep = prepareStaticShapeRun(root, undefined, tscPath)
  if (!prep.ok) return prep

  const { checked, tsc, errors } = prep
  const jsChecked = checked.filter(isJsScript)

  const jobs: Array<Promise<string[]>> = []
  if (jsChecked.length > 0) {
    jobs.push(runTscAsync(root, tsc, jsChecked, { types, strictNullChecks: true })
      .then(errs => errs.map(err => `[strictNullChecks] ${err}`)))
  }
  if (noWrite) {
    if (fs.existsSync(path.join(root, 'packages/bizsim-pack/tsconfig.host.json'))) {
      jobs.push(runTscProjectAsync(root, tsc, ['--noEmit', '-p', 'packages/bizsim-pack/tsconfig.host.json'], '[tsconfig.host]'))
    }
    if (fs.existsSync(path.join(root, 'packages/bizsim-pack/tsconfig.client.json'))) {
      jobs.push(runTscProjectAsync(root, tsc, ['--noEmit', '-p', 'packages/bizsim-pack/tsconfig.client.json'], '[tsconfig.client]'))
    }
    if (fs.existsSync(path.join(root, 'tsconfig.scripts.json'))) {
      jobs.push(runTscProjectAsync(root, tsc, ['--noEmit', '-p', 'tsconfig.scripts.json'], '[tsconfig.scripts]'))
    }
  } else {
    if (fs.existsSync(path.join(root, 'packages/bizsim-pack/tsconfig.json'))) {
      jobs.push(runTscProjectAsync(root, tsc, ['-b', 'packages/bizsim-pack'], '[tsc -b]'))
    }
    if (fs.existsSync(path.join(root, 'tsconfig.scripts.json'))) {
      const buildInfo = path.join(root, SCRIPTS_BUILD_INFO)
      fs.mkdirSync(path.dirname(buildInfo), { recursive: true })
      jobs.push(runTscProjectAsync(
        root,
        tsc,
        ['--noEmit', '-p', 'tsconfig.scripts.json', '--incremental', '--tsBuildInfoFile', buildInfo],
        '[tsconfig.scripts]',
      ))
    }
  }

  for (const result of await Promise.all(jobs)) errors.push(...result)
  return { ok: errors.length === 0, errors }
}

export function checkStaticShapes(
  root: string,
  {
    files,
    strictFiles,
    types = ['node'],
    tscPath = null,
  }: {
    files?: string[] | undefined
    strictFiles?: string[] | undefined
    types?: string[] | undefined
    tscPath?: string | null | undefined
  } = {},
): { ok: boolean; errors: string[] } {
  const prep = prepareStaticShapeRun(root, files, tscPath)
  if (!prep.ok) return prep

  const { checked, tsc, errors } = prep
  const explicitMode = files !== undefined || strictFiles !== undefined

  if (!explicitMode) {
    const jsChecked = checked.filter(isJsScript)
    if (jsChecked.length > 0) {
      for (const err of runTsc(root, tsc, jsChecked, { types, strictNullChecks: true })) {
        errors.push(`[strictNullChecks] ${err}`)
      }
    }
    if (fs.existsSync(path.join(root, 'packages/bizsim-pack/tsconfig.json'))) {
      errors.push(...runTscProject(root, tsc, ['-b', 'packages/bizsim-pack'], '[tsc -b]'))
    }
    if (fs.existsSync(path.join(root, 'tsconfig.scripts.json'))) {
      errors.push(...runTscProject(root, tsc, ['--noEmit', '-p', 'tsconfig.scripts.json'], '[tsconfig.scripts]'))
    }
    return { ok: errors.length === 0, errors }
  }

  const strictTargets = strictFiles ?? checked
  const jsStrict = strictTargets.filter(isJsScript)
  const jsChecked = checked.filter(isJsScript)

  const missing = strictTargets.filter(rel => !fs.existsSync(path.resolve(root, rel)))
  if (missing.length > 0) {
    for (const rel of missing) errors.push(`static-shapes: missing strict file ${rel}`)
    if (jsChecked.length > 0) {
      errors.push(...runTsc(root, tsc, jsChecked, { types, strictNullChecks: false }))
    }
    return { ok: false, errors }
  }

  if (jsStrict.length > 0 && sameFileSet(jsChecked, jsStrict)) {
    for (const err of runTsc(root, tsc, jsStrict, { types, strictNullChecks: true })) {
      errors.push(`[strictNullChecks] ${err}`)
    }
  } else {
    const strictSet = new Set(jsStrict)
    const nonStrict = jsChecked.filter(rel => !strictSet.has(rel))
    if (nonStrict.length > 0) {
      errors.push(...runTsc(root, tsc, nonStrict, { types, strictNullChecks: false }))
    }
    if (jsStrict.length > 0) {
      for (const err of runTsc(root, tsc, jsStrict, { types, strictNullChecks: true })) {
        errors.push(`[strictNullChecks] ${err}`)
      }
    }
  }

  const tsTargets = [...new Set([...checked, ...strictTargets])].filter(rel => !isJsScript(rel))
  if (tsTargets.length > 0) {
    for (const err of runTsc(root, tsc, tsTargets, { types, strictNullChecks: true })) {
      errors.push(`[strict] ${err}`)
    }
  }

  return { ok: errors.length === 0, errors }
}
