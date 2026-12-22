/**
 * Child-process coverage for the Vitest node project.
 *
 * The Vitest v8 provider only sees the worker it runs. Suites that spawn the
 * product CLI (`node .../cli.mjs ...`, which strips its TypeScript in place)
 * would otherwise contribute zero lines, silently lowering the host baseline
 * when the remaining `node:test` domains move to Vitest.
 *
 * The setup file exports `NODE_V8_COVERAGE` for those children. After the run
 * this module reads the V8 JSON, reproduces each executed file with
 * `stripTypeScriptTypes` (strip mode preserves byte offsets), converts the
 * ranges to Istanbul data, and renders LCOV so the existing LCOV union merge
 * (`mergeLcovTexts`) can fold it into the report the coverage gate reads.
 *
 * Dumps of the same file are summed before that conversion. The directory is
 * read in filename order, and a `--help` process can sort ahead of the process
 * that actually ran the lines; keeping only the first dump drops the rest.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire, stripTypeScriptTypes } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { errorMessage } from '../gates/lib.ts'

/** The prefix the host coverage baseline owns; children outside it are ignored. */
const DEFAULT_INCLUDE_PREFIX = 'packages/bizsim-pack/'
/** Generated outputs are never coverage subjects. */
const DEFAULT_EXCLUDED_SEGMENTS = ['node_modules/', 'packages/bizsim-pack/lib/'] as const

/** One executed script inside a V8 coverage file. */
export interface V8Script {
  scriptId?: string
  url: string
  functions: unknown[]
}

/** A V8 coverage JSON document (`coverage-<pid>-<stamp>-<n>.json`). */
export interface V8CoverageDocument {
  result: V8Script[]
}

/** Read the executed scripts out of a parsed V8 coverage document. */
export function v8ScriptsOf(document: unknown): V8Script[] {
  if (typeof document !== 'object' || document === null || !('result' in document)) return []
  const result = (document as { result?: unknown }).result
  if (!Array.isArray(result)) return []
  return result.filter((item): item is V8Script => typeof item === 'object'
    && item !== null
    && typeof (item as { url?: unknown }).url === 'string')
}

/** The repo-relative path a V8 script url names, or null for non-files. */
export function scriptPathOf(url: string, root: string): string | null {
  if (!url.startsWith('file://')) return null
  try {
    // Compare real paths: a temp root may be reached through a symlink
    // (`/var` -> `/private/var`) while the V8 url carries the real one.
    const lexicalRoot = path.resolve(root)
    const lexicalFile = fileURLToPath(url)
    const realRoot = (() => { try { return fs.realpathSync(lexicalRoot) } catch { return lexicalRoot } })()
    const realFile = (() => { try { return fs.realpathSync(lexicalFile) } catch { return lexicalFile } })()
    const rel = path.relative(realRoot, realFile).replaceAll(path.sep, '/')
    return rel.startsWith('..') ? null : rel
  } catch {
    return null
  }
}

/** True when a repo-relative path belongs in the host coverage report. */
export function isCoverageSubject(
  rel: string,
  { includePrefix = DEFAULT_INCLUDE_PREFIX, excluded = DEFAULT_EXCLUDED_SEGMENTS }: {
    includePrefix?: string
    excluded?: readonly string[]
  } = {},
): boolean {
  if (!rel.startsWith(includePrefix)) return false
  if (excluded.some(segment => rel.includes(segment))) return false
  return /\.(?:ts|mts|cts|tsx|mjs|js)$/i.test(rel)
}

/** The required Istanbul/Vite pieces, structurally typed (their packages ship no root types). */
interface CoverageMapLike {
  merge(other: CoverageMapLike): void
}
interface CoverageLib {
  createCoverageMap(data: Record<string, unknown>): CoverageMapLike
}
interface ReportLib {
  createContext(options: { dir: string; coverageMap: CoverageMapLike }): unknown
}
interface ReportsLib {
  create(name: string, options: { file: string }): { execute(context: unknown): void }
}
interface ViteAstModule {
  parseAstAsync(code: string): Promise<unknown>
}
interface AstConverterModule {
  convert(input: {
    ast: unknown
    code: string
    coverage: V8Script
    wrapperLength: number
  }): Promise<Record<string, unknown>>
}

/** Load the converter stack from the package that links it (`@vitest/coverage-v8`). */
async function loadConverterStack(): Promise<{
  vite: ViteAstModule
  convert: AstConverterModule
  coverage: CoverageLib
  report: ReportLib
  reports: ReportsLib
}> {
  const baseRequire = createRequire(import.meta.url)
  const coverageRequire = createRequire(baseRequire.resolve('@vitest/coverage-v8/package.json'))
  // `vite` and `ast-v8-to-istanbul` are ESM-only; the istanbul report stack is CJS.
  const vite = await import(pathToFileURL(coverageRequire.resolve('vite')).href) as ViteAstModule
  const convert = await import(pathToFileURL(coverageRequire.resolve('ast-v8-to-istanbul')).href) as AstConverterModule
  return {
    vite,
    convert,
    coverage: coverageRequire('istanbul-lib-coverage') as CoverageLib,
    report: coverageRequire('istanbul-lib-report') as ReportLib,
    reports: coverageRequire('istanbul-reports') as ReportsLib,
  }
}

/** One V8 function range (`startOffset` / `endOffset` / `count`). */
interface V8Range {
  startOffset: number
  endOffset: number
  count: number
}

/** One V8 function entry inside a script dump. */
interface V8Function {
  functionName: string
  isBlockCoverage: boolean
  ranges: V8Range[]
}

/** A script whose counts are ready to convert once. */
interface PendingScript {
  url: string
  functions: V8Function[]
}

/** Narrow one raw V8 function, or reject a record the converter cannot trust. */
function asV8Function(value: unknown): V8Function | null {
  if (typeof value !== 'object' || value === null) return null
  const record = value as { functionName?: unknown; isBlockCoverage?: unknown; ranges?: unknown }
  if (typeof record.functionName !== 'string' || typeof record.isBlockCoverage !== 'boolean' || !Array.isArray(record.ranges)) {
    return null
  }
  const ranges: V8Range[] = []
  for (const item of record.ranges) {
    if (typeof item !== 'object' || item === null) return null
    const range = item as { startOffset?: unknown; endOffset?: unknown; count?: unknown }
    if (typeof range.startOffset !== 'number' || typeof range.endOffset !== 'number' || typeof range.count !== 'number') {
      return null
    }
    ranges.push({ startOffset: range.startOffset, endOffset: range.endOffset, count: range.count })
  }
  return { functionName: record.functionName, isBlockCoverage: record.isBlockCoverage, ranges }
}

/** The function list of a script, or null when it is empty or malformed. */
function functionsOf(script: V8Script): V8Function[] | null {
  if (script.functions.length === 0) return null
  const functions: V8Function[] = []
  for (const item of script.functions) {
    const fn = asV8Function(item)
    if (!fn) return null
    functions.push(fn)
  }
  return functions
}

/** True when two function entries describe the same ranges and can share counts. */
function sameFunctionShape(left: V8Function, right: V8Function): boolean {
  if (left.functionName !== right.functionName || left.isBlockCoverage !== right.isBlockCoverage) return false
  if (left.ranges.length !== right.ranges.length) return false
  return left.ranges.every((range, index) => {
    const other = right.ranges[index]
    return other !== undefined && range.startOffset === other.startOffset && range.endOffset === other.endOffset
  })
}

/** True when two dumps of one script line up function-for-function. */
function alignedFunctions(left: readonly V8Function[], right: readonly V8Function[]): boolean {
  return left.length === right.length && left.every((fn, index) => {
    const other = right[index]
    return other !== undefined && sameFunctionShape(fn, other)
  })
}

/** Add the execution counts of an aligned dump onto the ranges already kept. */
function sumAlignedFunctions(left: readonly V8Function[], right: readonly V8Function[]): V8Function[] {
  return left.map((fn, index) => {
    const other = right[index]
    return {
      functionName: fn.functionName,
      isBlockCoverage: fn.isBlockCoverage,
      ranges: fn.ranges.map((range, rangeIndex) => ({
        startOffset: range.startOffset,
        endOffset: range.endOffset,
        count: range.count + (other?.ranges[rangeIndex]?.count ?? 0),
      })),
    }
  })
}

/** Fold one script into the bucket for its file. A different shape stays separate. */
function absorbScript(bucket: PendingScript[], script: V8Script): void {
  const functions = functionsOf(script)
  if (!functions) return
  for (const pending of bucket) {
    if (!alignedFunctions(pending.functions, functions)) continue
    pending.functions = sumAlignedFunctions(pending.functions, functions)
    return
  }
  bucket.push({ url: script.url, functions })
}

/** Group every host subject in the spool by repo-relative path. */
function collectPendingScripts(
  v8Dir: string,
  root: string,
  includePrefix: string,
  excluded: readonly string[],
): Map<string, PendingScript[]> {
  const grouped = new Map<string, PendingScript[]>()
  if (!fs.existsSync(v8Dir)) return grouped
  for (const name of fs.readdirSync(v8Dir)) {
    if (!name.endsWith('.json')) continue
    let document: unknown
    try {
      document = JSON.parse(fs.readFileSync(path.join(v8Dir, name), 'utf8'))
    } catch {
      continue
    }
    for (const script of v8ScriptsOf(document)) {
      const rel = scriptPathOf(script.url, root)
      if (!rel || !isCoverageSubject(rel, { includePrefix, excluded })) continue
      const bucket = grouped.get(rel) ?? []
      absorbScript(bucket, script)
      if (bucket.length > 0) grouped.set(rel, bucket)
    }
  }
  return grouped
}

export interface ChildCoverageOptions {
  /** Directory the children wrote `coverage-*.json` into. */
  v8Dir: string
  /** Repository root the LCOV paths are relative to. */
  root: string
  includePrefix?: string
  excluded?: readonly string[]
}

/**
 * Convert a run's child-process V8 coverage into LCOV text.
 *
 * Returns an empty string when the directory is absent/empty or no child
 * touched a host subject, so the caller can simply append it.
 */
export async function childCoverageLcov({
  v8Dir,
  root,
  includePrefix = DEFAULT_INCLUDE_PREFIX,
  excluded = DEFAULT_EXCLUDED_SEGMENTS,
}: ChildCoverageOptions): Promise<string> {
  const pending = collectPendingScripts(v8Dir, root, includePrefix, excluded)
  if (pending.size === 0) return ''
  const stack = await loadConverterStack()
  const coverageMap = stack.coverage.createCoverageMap({})
  const absoluteToRel = new Map<string, string>()
  for (const [rel, scripts] of pending) {
    const absolute = path.join(root, rel)
    let source: string
    try {
      source = fs.readFileSync(absolute, 'utf8')
    } catch {
      continue
    }
    // Strip mode keeps byte offsets: the V8 ranges stay valid on the source.
    const code = stripTypeScriptTypes(source, { mode: 'strip' })
    let ast: unknown
    try {
      ast = await stack.vite.parseAstAsync(code)
    } catch {
      // A file the converter cannot parse is reported as missing coverage by
      // the baseline, never silently mapped to a wrong line.
      continue
    }
    let converted = false
    for (const script of scripts) {
      try {
        const data = await stack.convert.convert({
          ast,
          code,
          coverage: { url: script.url, functions: script.functions },
          wrapperLength: 0,
        })
        coverageMap.merge(stack.coverage.createCoverageMap(data))
        converted = true
      } catch {
        continue
      }
    }
    if (!converted) continue
    absoluteToRel.set(absolute, rel)
    try {
      // macOS temp roots are symlinked (`/var` -> `/private/var`): record
      // both spellings so the rendered SF line resolves to a known file.
      absoluteToRel.set(fs.realpathSync(absolute), rel)
    } catch {
      // the original spelling is enough when realpath cannot resolve it.
    }
  }
  if (absoluteToRel.size === 0) return ''
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-child-cov-'))
  try {
    const context = stack.report.createContext({ dir: outDir, coverageMap })
    stack.reports.create('lcovonly', { file: 'child.info' }).execute(context)
    const file = path.join(outDir, 'child.info')
    if (!fs.existsSync(file)) return ''
    const rendered = fs.readFileSync(file, 'utf8')
    // `lcovonly` writes SF paths relative to its report directory; rewrite them
    // to the repo-relative form the baseline and the union merge use.
    return rendered.replace(/^SF:(.+)$/gm, (line, raw: string) => {
      // `lcovonly` writes SF relative to the process cwd; a test may pass a
      // different root, so try both anchors before giving up.
      for (const anchor of [process.cwd(), root]) {
        let resolved = path.resolve(anchor, raw)
        try {
          resolved = fs.realpathSync(resolved)
        } catch {
          // keep the unresolved path; the lookup simply misses.
        }
        const rel = absoluteToRel.get(resolved)
        if (rel) return `SF:${rel}`
      }
      return line
    })
  } catch (error) {
    throw new Error(`child coverage could not be rendered: ${errorMessage(error)}`)
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true })
  }
}

/** Run the collector without throwing: a broken conversion must not mask test results. */
export async function safeChildCoverageLcov(options: ChildCoverageOptions): Promise<{ lcov: string; error: string | null }> {
  try {
    return { lcov: await childCoverageLcov(options), error: null }
  } catch (error) {
    return { lcov: '', error: errorMessage(error) }
  }
}

/** The directory a run uses for child V8 files, optionally scoped by pid for concurrency. */
export function childCoverageDir(root: string, pid?: number): string {
  const name = typeof pid === 'number' && Number.isInteger(pid) && pid > 0 ? `child-v8-${pid}` : 'child-v8'
  return path.join(root, 'runtime/reports/test', name)
}

/** Remove the previous run's files; a stale file would inflate coverage. */
export function resetChildCoverageDir(dir: string): void {
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
}

/** True when a Vitest node-project suite should forward `NODE_V8_COVERAGE` to spawned children. */
export function shouldCollectChildCoverage(testPath: string | undefined): boolean {
  if (!testPath) return true
  const normalized = testPath.replaceAll('\\', '/')
  return /\.(?:e2e|entry)\.(?:ts|tsx|mjs)$/.test(normalized)
}
