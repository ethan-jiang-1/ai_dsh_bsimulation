#!/usr/bin/env node
/**
 * Baseline anti-relaxation guard for coverage, suite-census, mutants, and
 * complexity budgets.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { errorMessage, formatScalar, repoRoot, type GateOutcome } from '../gates/lib.ts'

export const BASELINE_PATHS = {
  coverage: 'checks/quality/coverage-baseline.json',
  census: 'checks/test/suite-census.json',
  mutants: 'checks/mutants/baseline.json',
  complexity: 'checks/quality/complexity-budget.json',
} as const

export const NEW_FILE_MAX_UNCOVERED = {
  host: 8,
  client: 12,
} as const

const RELAX_HINT = 'protected baseline relaxation: revert the loosening or obtain independent review and set BSIM_ALLOW_BASELINE_RELAX="<reason>"'
const CLIENT_PREFIX = 'packages/bizsim-pack/src/client/'
const CLIENT_TOP_RE = /^packages\/bizsim-pack\/src\/client\/([^/]+)\.mjs$/
const CLIENT_SURFACE_RE = /^packages\/bizsim-pack\/src\/client\/surfaces\/([^/]+)\.mjs$/

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val))
}

function stripScriptExt(rel: string): string {
  return rel.replace(/\.(?:mjs|js|ts|tsx)$/, '')
}

function isLegacyScript(rel: string): boolean {
  return /\.(?:mjs|js)$/.test(rel)
}

function isTypeScriptFile(rel: string): boolean {
  return /\.(?:ts|tsx)$/.test(rel)
}

function buildRenameMap(baseKeys: Set<string>, currKeys: Set<string>): Map<string, string> {
  const removedByStem = new Map<string, string[]>()
  for (const oldKey of baseKeys) {
    if (currKeys.has(oldKey) || !isLegacyScript(oldKey)) continue
    const stem = stripScriptExt(oldKey)
    const list = removedByStem.get(stem) ?? []
    list.push(oldKey)
    removedByStem.set(stem, list)
  }
  const addedByStem = new Map<string, string[]>()
  for (const newKey of currKeys) {
    if (baseKeys.has(newKey) || !isTypeScriptFile(newKey)) continue
    const stem = stripScriptExt(newKey)
    const list = addedByStem.get(stem) ?? []
    list.push(newKey)
    addedByStem.set(stem, list)
  }
  const renamedToOld = new Map<string, string>()
  const matchedOld = new Set<string>()
  for (const [stem, newList] of addedByStem) {
    const oldList = removedByStem.get(stem)
    if (newList.length === 1 && oldList?.length === 1 && newList[0] && oldList[0]) {
      renamedToOld.set(newList[0], oldList[0])
      matchedOld.add(oldList[0])
    }
  }

  const unmatchedOld = [...baseKeys].filter(k => !currKeys.has(k) && isLegacyScript(k) && !matchedOld.has(k))
  const unmatchedNew = [...currKeys].filter(k => !baseKeys.has(k) && isTypeScriptFile(k) && !renamedToOld.has(k))
  const remainingNewSet = new Set(unmatchedNew)

  for (const oldKey of unmatchedOld) {
    const m = oldKey.match(CLIENT_TOP_RE)
    if (!m?.[1]) continue
    const contractMatches = [...remainingNewSet].filter(newKey => (
      newKey === `${CLIENT_PREFIX}contract/${m[1]}.ts` || newKey === `${CLIENT_PREFIX}contract/${m[1]}.tsx`
    ))
    if (contractMatches.length === 1 && contractMatches[0]) {
      renamedToOld.set(contractMatches[0], oldKey)
      matchedOld.add(oldKey)
      remainingNewSet.delete(contractMatches[0])
    }
  }

  const remainingByBaseStem = new Map<string, string[]>()
  for (const newKey of remainingNewSet) {
    if (!newKey.startsWith(CLIENT_PREFIX)) continue
    const baseStem = stripScriptExt(path.posix.basename(newKey))
    const list = remainingByBaseStem.get(baseStem) ?? []
    list.push(newKey)
    remainingByBaseStem.set(baseStem, list)
  }
  const surfaceOldByStem = new Map<string, string[]>()
  for (const oldKey of unmatchedOld) {
    if (matchedOld.has(oldKey)) continue
    const m = oldKey.match(CLIENT_SURFACE_RE)
    if (!m?.[1]) continue
    const list = surfaceOldByStem.get(m[1]) ?? []
    list.push(oldKey)
    surfaceOldByStem.set(m[1], list)
  }
  for (const [stem, oldList] of surfaceOldByStem) {
    const newList = remainingByBaseStem.get(stem)
    if (oldList.length === 1 && newList?.length === 1 && oldList[0] && newList[0]) {
      renamedToOld.set(newList[0], oldList[0])
      matchedOld.add(oldList[0])
      remainingNewSet.delete(newList[0])
    }
  }

  return renamedToOld
}

function readJsonFile(filePath: string, label: string): { data: unknown; error?: undefined } | { error: string; data?: undefined } {
  if (!fs.existsSync(filePath)) return { error: `${label}: missing baseline file` }
  try {
    return { data: JSON.parse(fs.readFileSync(filePath, 'utf8')) }
  } catch (error) {
    return { error: `${label}: invalid JSON (${errorMessage(error)})` }
  }
}

function readGitJson(
  root: string,
  ref: string,
  rel: string,
  label: string,
): { data: unknown; error?: undefined } | { error: string; data?: undefined } {
  try {
    const raw = execFileSync('git', ['show', `${ref}:${rel}`], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    return { data: JSON.parse(raw) }
  } catch (error) {
    return { error: `${label}: cannot read ${rel} from git ref ${ref} (${errorMessage(error).split('\n')[0]})` }
  }
}

function validateIgnoreEntry(scopeLabel: string, file: string, ignore: unknown, errors: string[]): void {
  if (!ignore) return
  const rec = isPlainRecord(ignore) ? ignore : {}
  const lines = Array.isArray(rec.lines) ? rec.lines : []
  if (lines.length === 0) errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): ignore needs a non-empty lines array`)
  if (lines.some(line => !Number.isInteger(line) || Number(line) <= 0)) {
    errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): ignore lines must be positive integers`)
  }
  if (new Set(lines).size !== lines.length) {
    errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): ignore lines must be unique`)
  }
  if (!formatScalar(rec.reason).trim()) errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): ignore needs a reason`)
  if (!formatScalar(rec.remove).trim()) {
    errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): ignore needs a remove condition`)
  }
}

function checkStaticCoverage(coverage: unknown, errors: string[]): void {
  if (!isPlainRecord(coverage) || coverage.format !== 3) {
    errors.push(`${BASELINE_PATHS.coverage}: expected format 3 baseline`)
    return
  }
  for (const field of ['branchFloor', 'clientBranchFloor', 'lineAllowance', 'clientLineAllowance'] as const) {
    const value = coverage[field]
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      errors.push(`${BASELINE_PATHS.coverage}: ${field} must be a non-negative finite number`)
    }
  }
  const clientFiles = isPlainRecord(coverage.client) ? coverage.client.files : undefined
  const scopes: Array<[string, unknown]> = [['host', coverage.files], ['client', clientFiles]]
  for (const [scopeLabel, map] of scopes) {
    if (!isPlainRecord(map)) {
      errors.push(`${BASELINE_PATHS.coverage}: missing ${scopeLabel} files map`)
      continue
    }
    for (const [file, entry] of Object.entries(map)) {
      const rec = isPlainRecord(entry) ? entry : null
      if (!rec || !Number.isInteger(rec.maxUncovered) || Number(rec.maxUncovered) < 0) {
        errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): maxUncovered must be a non-negative integer`)
      }
      validateIgnoreEntry(scopeLabel, file, rec?.ignore, errors)
    }
  }
  const exemptMap = isPlainRecord(coverage.exempt) ? coverage.exempt : {}
  for (const [file, entry] of Object.entries(exemptMap)) {
    const rec = isPlainRecord(entry) ? entry : {}
    if (!formatScalar(rec.reason).trim()) errors.push(`${BASELINE_PATHS.coverage} (exempt ${file}): exemption needs a reason`)
    if (!formatScalar(rec.remove).trim()) {
      errors.push(`${BASELINE_PATHS.coverage} (exempt ${file}): exemption needs a remove condition`)
    }
  }
}

function checkStaticCensus(census: unknown, errors: string[]): void {
  if (!isPlainRecord(census) || census.schema !== 2 || !isPlainRecord(census.suites)) {
    errors.push(`${BASELINE_PATHS.census}: expected schema 2 with a suites map`)
    return
  }
  const entries = Object.entries(census.suites)
  if (entries.length === 0) {
    errors.push(`${BASELINE_PATHS.census}: suites map must not be empty`)
    return
  }
  for (const [rel, entry] of entries) {
    const rec = isPlainRecord(entry) ? entry : null
    if (!rec || typeof rec.lane !== 'string' || !rec.lane || !Number.isInteger(rec.tests) || Number(rec.tests) < 0) {
      errors.push(`${BASELINE_PATHS.census} (${rel}): expected { lane, tests >= 0 }`)
    }
  }
}

function checkStaticMutants(mutants: unknown, errors: string[]): void {
  if (!isPlainRecord(mutants) || mutants.format !== 1) {
    errors.push(`${BASELINE_PATHS.mutants}: expected format 1 mutation baseline`)
    return
  }
  if (!Number.isInteger(mutants.total) || Number(mutants.total) <= 0) {
    errors.push(`${BASELINE_PATHS.mutants}: total must be a positive integer`)
  }
  if (!Number.isInteger(mutants.killed) || mutants.killed !== mutants.total) {
    errors.push(
      `${BASELINE_PATHS.mutants}: killed (${String(mutants.killed)}) !== total (${String(mutants.total)}); `
      + 'fix surviving mutants instead of accepting survivors',
    )
  }
  if (!Array.isArray(mutants.survivors) || mutants.survivors.length > 0) {
    const label = Array.isArray(mutants.survivors) ? (mutants.survivors.map(String).join(', ') || 'empty') : 'invalid type'
    errors.push(`${BASELINE_PATHS.mutants}: survivors must be empty (found ${label})`)
  }
}

function checkStaticComplexity(complexity: unknown, errors: string[]): void {
  if (!isPlainRecord(complexity) || !Number.isInteger(complexity.max) || Number(complexity.max) < 1) {
    errors.push(`${BASELINE_PATHS.complexity}: max must be a positive integer`)
    return
  }
  const max = Number(complexity.max)
  const allow = complexity.allow ?? {}
  if (!isPlainRecord(allow)) {
    errors.push(`${BASELINE_PATHS.complexity}: allow must be an object`)
    return
  }
  for (const [fn, limit] of Object.entries(allow)) {
    if (!Number.isInteger(limit) || Number(limit) <= max) {
      errors.push(`${BASELINE_PATHS.complexity} (${fn}): allowlist value (${String(limit)}) must be an integer > max (${max})`)
    }
  }
}

export interface BaselineBundle {
  coverage?: unknown
  census?: unknown
  mutants?: unknown
  complexity?: unknown
}

/** Check static baseline invariants without needing a prior git revision. */
export function staticBaselineProblems({ coverage, census, mutants, complexity }: BaselineBundle = {}): string[] {
  const errors: string[] = []
  if (coverage !== undefined) checkStaticCoverage(coverage, errors)
  if (census !== undefined) checkStaticCensus(census, errors)
  if (mutants !== undefined) checkStaticMutants(mutants, errors)
  if (complexity !== undefined) checkStaticComplexity(complexity, errors)
  return errors
}

function numField(rec: Record<string, unknown>, key: string): number | null {
  const value = rec[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function filesRecord(raw: unknown): Record<string, Record<string, unknown>> {
  if (!isPlainRecord(raw)) return {}
  const out: Record<string, Record<string, unknown>> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (isPlainRecord(v)) out[k] = v
  }
  return out
}

function checkCoverageRelaxation(baseRaw: unknown, currRaw: unknown, errors: string[]): void {
  if (!isPlainRecord(baseRaw) || !isPlainRecord(currRaw)) return
  for (const floorField of ['branchFloor', 'clientBranchFloor'] as const) {
    const bVal = numField(baseRaw, floorField)
    const cVal = numField(currRaw, floorField)
    if (bVal !== null && cVal !== null && cVal < bVal) {
      errors.push(`${BASELINE_PATHS.coverage}: ${floorField} lowered ${bVal} -> ${cVal} (${RELAX_HINT})`)
    }
  }
  for (const allowField of ['lineAllowance', 'clientLineAllowance'] as const) {
    const bVal = numField(baseRaw, allowField)
    const cVal = numField(currRaw, allowField)
    if (bVal !== null && cVal !== null && cVal > bVal) {
      errors.push(`${BASELINE_PATHS.coverage}: ${allowField} raised ${bVal} -> ${cVal} (${RELAX_HINT})`)
    }
  }

  const baseClient = isPlainRecord(baseRaw.client) ? baseRaw.client.files : undefined
  const currClient = isPlainRecord(currRaw.client) ? currRaw.client.files : undefined
  const scopes: Array<['host' | 'client', Record<string, Record<string, unknown>>, Record<string, Record<string, unknown>>]> = [
    ['host', filesRecord(baseRaw.files), filesRecord(currRaw.files)],
    ['client', filesRecord(baseClient), filesRecord(currClient)],
  ]

  for (const [scopeLabel, baseFiles, currFiles] of scopes) {
    const renamedToOld = buildRenameMap(new Set(Object.keys(baseFiles)), new Set(Object.keys(currFiles)))
    const checkEntryContinuity = (
      baseKey: string,
      currKey: string,
      baseEntry: Record<string, unknown>,
      currEntry: Record<string, unknown>,
    ): void => {
      const label = baseKey === currKey ? currKey : `${baseKey} -> ${currKey}`
      const bMax = numField(baseEntry, 'maxUncovered')
      const cMax = numField(currEntry, 'maxUncovered')
      if (bMax !== null && cMax !== null && Number.isInteger(bMax) && Number.isInteger(cMax) && cMax > bMax) {
        errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${label}): maxUncovered raised ${bMax} -> ${cMax} (${RELAX_HINT})`)
      }
      const bIgnore = isPlainRecord(baseEntry.ignore) && Array.isArray(baseEntry.ignore.lines)
        ? baseEntry.ignore.lines.filter((n): n is number => typeof n === 'number')
        : []
      const cIgnore = isPlainRecord(currEntry.ignore) && Array.isArray(currEntry.ignore.lines)
        ? currEntry.ignore.lines.filter((n): n is number => typeof n === 'number')
        : []
      const baseIgnoreLines = new Set(bIgnore)
      const addedIgnoreLines = cIgnore.filter(line => !baseIgnoreLines.has(line))
      if (addedIgnoreLines.length > 0) {
        errors.push(
          `${BASELINE_PATHS.coverage} (${scopeLabel} ${label}): ignore.lines expanded with [${addedIgnoreLines.join(', ')}] (${RELAX_HINT})`,
        )
      }
    }
    for (const [file, baseEntry] of Object.entries(baseFiles)) {
      const currEntry = currFiles[file]
      if (!currEntry) continue
      checkEntryContinuity(file, file, baseEntry, currEntry)
    }
    const newFileCap = NEW_FILE_MAX_UNCOVERED[scopeLabel]
    for (const [file, currEntry] of Object.entries(currFiles)) {
      if (Object.hasOwn(baseFiles, file)) continue
      const oldFile = renamedToOld.get(file)
      if (oldFile !== undefined && baseFiles[oldFile]) {
        checkEntryContinuity(oldFile, file, baseFiles[oldFile], currEntry)
        continue
      }
      if (currEntry.ignore) {
        errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): new ignore entry added (${RELAX_HINT})`)
      }
      const cMax = numField(currEntry, 'maxUncovered')
      if (cMax !== null && Number.isInteger(cMax) && cMax > newFileCap) {
        errors.push(
          `${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): new file maxUncovered (${cMax}) exceeds cap ${newFileCap} (${RELAX_HINT})`,
        )
      }
    }
  }
  const baseExempt = isPlainRecord(baseRaw.exempt) ? baseRaw.exempt : {}
  const currExempt = isPlainRecord(currRaw.exempt) ? currRaw.exempt : {}
  for (const file of Object.keys(currExempt)) {
    if (!baseExempt[file]) {
      errors.push(`${BASELINE_PATHS.coverage}: new exempt entry added for ${file} (${RELAX_HINT})`)
    }
  }
}

function suiteTests(entry: unknown): number {
  return isPlainRecord(entry) && typeof entry.tests === 'number' ? entry.tests : 0
}

function checkCensusRelaxation(baseRaw: unknown, currRaw: unknown, errors: string[]): void {
  if (!isPlainRecord(baseRaw) || !isPlainRecord(currRaw)) return
  const baseSuites = isPlainRecord(baseRaw.suites) ? baseRaw.suites : null
  const currSuites = isPlainRecord(currRaw.suites) ? currRaw.suites : null
  if (!baseSuites || !currSuites) return

  const baseEntries = Object.entries(baseSuites)
  const currEntries = Object.entries(currSuites)
  const baseTotal = baseEntries.reduce((sum, [, e]) => sum + suiteTests(e), 0)
  const currTotal = currEntries.reduce((sum, [, e]) => sum + suiteTests(e), 0)

  let removedTests = 0
  let addedTests = 0
  let addedSuites = 0
  const deletedSuites: string[] = []
  const reducedSuites: Array<{ rel: string; before: number; after: number }> = []

  for (const [rel, entry] of baseEntries) {
    const bCount = suiteTests(entry)
    if (!Object.hasOwn(currSuites, rel)) {
      removedTests += bCount
      deletedSuites.push(`${rel} (${bCount})`)
    } else {
      const cCount = suiteTests(currSuites[rel])
      if (cCount < bCount) reducedSuites.push({ rel, before: bCount, after: cCount })
    }
  }
  for (const [rel, entry] of currEntries) {
    if (!Object.hasOwn(baseSuites, rel)) {
      addedSuites += 1
      addedTests += suiteTests(entry)
    }
  }

  if (currTotal < baseTotal) {
    errors.push(`${BASELINE_PATHS.census}: net static test count dropped ${baseTotal} -> ${currTotal} (${RELAX_HINT})`)
  }
  const droppedInExisting = reducedSuites.reduce((sum, item) => sum + (item.before - item.after), 0)
  const combinedDeficit = removedTests + droppedInExisting
  const unreplacedDelete = deletedSuites.length > 0 && (currTotal < baseTotal || addedSuites === 0 || addedTests < combinedDeficit)
  if (unreplacedDelete) {
    errors.push(`${BASELINE_PATHS.census}: suite(s) removed without equivalent replacement [${deletedSuites.join(', ')}] (${RELAX_HINT})`)
  }
  if (reducedSuites.length > 0 && (currTotal < baseTotal || addedTests < combinedDeficit)) {
    for (const item of reducedSuites) {
      errors.push(`${BASELINE_PATHS.census}: ${item.rel} static test count dropped ${item.before} -> ${item.after} (${RELAX_HINT})`)
    }
  }
}

function checkMutantsRelaxation(baseRaw: unknown, currRaw: unknown, errors: string[]): void {
  if (!isPlainRecord(baseRaw) || !isPlainRecord(currRaw)) return
  const bTotal = numField(baseRaw, 'total')
  const cTotal = numField(currRaw, 'total')
  const bKilled = numField(baseRaw, 'killed')
  const cKilled = numField(currRaw, 'killed')
  if (bTotal !== null && cTotal !== null && Number.isInteger(bTotal) && Number.isInteger(cTotal) && cTotal < bTotal) {
    errors.push(`${BASELINE_PATHS.mutants}: total mutants decreased ${bTotal} -> ${cTotal} (${RELAX_HINT})`)
  }
  if (bKilled !== null && cKilled !== null && Number.isInteger(bKilled) && Number.isInteger(cKilled) && cKilled < bKilled) {
    errors.push(`${BASELINE_PATHS.mutants}: killed mutants decreased ${bKilled} -> ${cKilled} (${RELAX_HINT})`)
  }
  const survivorsLen = Array.isArray(currRaw.survivors) ? currRaw.survivors.length : 0
  if (cKilled !== cTotal || survivorsLen > 0) {
    errors.push(`${BASELINE_PATHS.mutants}: baseline must remain all-killed with 0 survivors (${RELAX_HINT})`)
  }
}

function checkComplexityRelaxation(baseRaw: unknown, currRaw: unknown, errors: string[]): void {
  if (!isPlainRecord(baseRaw) || !isPlainRecord(currRaw)) return
  const bMax = numField(baseRaw, 'max')
  const cMax = numField(currRaw, 'max')
  if (bMax !== null && cMax !== null && Number.isInteger(bMax) && Number.isInteger(cMax) && cMax > bMax) {
    errors.push(`${BASELINE_PATHS.complexity}: max complexity raised ${bMax} -> ${cMax} (${RELAX_HINT})`)
  }
  const baseAllow = isPlainRecord(baseRaw.allow) ? baseRaw.allow : {}
  const currAllow = isPlainRecord(currRaw.allow) ? currRaw.allow : {}
  const splitFnKey = (key: string): { file: string; fn: string } | null => {
    const idx = key.indexOf('::')
    return idx < 0 ? null : { file: key.slice(0, idx), fn: key.slice(idx + 2) }
  }
  const removedByStem = new Map<string, string[]>()
  for (const key of Object.keys(baseAllow)) {
    if (currAllow[key] !== undefined) continue
    const parts = splitFnKey(key)
    if (!parts || !isLegacyScript(parts.file)) continue
    const stemKey = `${stripScriptExt(parts.file)}::${parts.fn}`
    const list = removedByStem.get(stemKey) ?? []
    list.push(key)
    removedByStem.set(stemKey, list)
  }
  const addedByStem = new Map<string, string[]>()
  for (const key of Object.keys(currAllow)) {
    if (baseAllow[key] !== undefined) continue
    const parts = splitFnKey(key)
    if (!parts || !isTypeScriptFile(parts.file)) continue
    const stemKey = `${stripScriptExt(parts.file)}::${parts.fn}`
    const list = addedByStem.get(stemKey) ?? []
    list.push(key)
    addedByStem.set(stemKey, list)
  }
  for (const [fn, rawLimit] of Object.entries(currAllow)) {
    const limit = typeof rawLimit === 'number' ? rawLimit : 0
    if (baseAllow[fn] !== undefined) {
      const oldLimit = typeof baseAllow[fn] === 'number' ? baseAllow[fn] : 0
      if (limit > oldLimit) {
        errors.push(`${BASELINE_PATHS.complexity}: allowlist for ${fn} raised ${oldLimit} -> ${limit} (${RELAX_HINT})`)
      }
      continue
    }
    const parts = splitFnKey(fn)
    const stemKey = parts && isTypeScriptFile(parts.file) ? `${stripScriptExt(parts.file)}::${parts.fn}` : null
    const oldMatches = stemKey ? removedByStem.get(stemKey) : null
    const newMatches = stemKey ? addedByStem.get(stemKey) : null
    if (oldMatches?.length === 1 && newMatches?.length === 1 && oldMatches[0]) {
      const oldKey = oldMatches[0]
      const oldLimit = typeof baseAllow[oldKey] === 'number' ? baseAllow[oldKey] : 0
      if (limit > oldLimit) {
        errors.push(`${BASELINE_PATHS.complexity}: allowlist for ${oldKey} -> ${fn} raised ${oldLimit} -> ${limit} (${RELAX_HINT})`)
      }
      continue
    }
    errors.push(`${BASELINE_PATHS.complexity}: new complexity debt allowlist added for ${fn}=${limit} (${RELAX_HINT})`)
  }
}

/** Detect unidirectional relaxation across all four baseline JSON files. */
export function baselineRelaxationProblems(
  { base = {}, current = {} }: { base?: BaselineBundle; current?: BaselineBundle } = {},
): string[] {
  const errors: string[] = []
  checkCoverageRelaxation(base.coverage, current.coverage, errors)
  checkCensusRelaxation(base.census, current.census, errors)
  checkMutantsRelaxation(base.mutants, current.mutants, errors)
  checkComplexityRelaxation(base.complexity, current.complexity, errors)
  return errors
}

/** Where the delta-comparison base came from, so the report can name it. */
export interface BaselineBase {
  ref: string | null
  source: 'explicit' | 'pull-request' | 'pull-request-missing' | 'head' | 'none'
}

function gitRefExists(root: string, ref: string): boolean {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'ignore', 'ignore'],
    })
    return true
  } catch {
    return false
  }
}

/**
 * Resolve the base the working tree is compared against: an explicit request,
 * the pull-request base CI fetched, or the last commit.
 *
 * `autodetect: false` (the CLI with an explicit `--root`) skips the guesswork:
 * pointing the guard at another tree must not borrow this checkout's `HEAD`.
 *
 * Returns `null` when nothing resolves, and the caller turns that into a
 * warning — an unrun comparison must never read as a pass. A set `GITHUB_BASE_REF`
 * that resolves to nothing is reported separately: CI believes it compares
 * against the pull-request base, and a silent fallback there would compare the
 * merged commit with itself.
 */
export function resolveBaselineBase(
  root: string,
  explicit: string | null = null,
  { autodetect = true }: { autodetect?: boolean } = {},
): BaselineBase {
  const requested = (explicit ?? '').trim()
  if (requested) return { ref: requested, source: 'explicit' }
  if (!autodetect) return { ref: null, source: 'none' }
  const pullRequestBase = (process.env.GITHUB_BASE_REF ?? '').trim()
  if (pullRequestBase) {
    for (const candidate of [`origin/${pullRequestBase}`, pullRequestBase]) {
      if (gitRefExists(root, candidate)) return { ref: candidate, source: 'pull-request' }
    }
    return { ref: null, source: 'pull-request-missing' }
  }
  if (gitRefExists(root, 'HEAD')) return { ref: 'HEAD', source: 'head' }
  return { ref: null, source: 'none' }
}

/** Repository gate entry: checks static invariants and the delta against a base. */
export function checkBaselineGuard(
  root: string = repoRoot(),
  {
    baseRef = null,
    allowRelax = null,
    autodetect = true,
  }: { baseRef?: string | null; allowRelax?: string | null; autodetect?: boolean } = {},
): GateOutcome {
  const errors: string[] = []
  const warnings: string[] = []
  const current: BaselineBundle = {}
  for (const [key, rel] of Object.entries(BASELINE_PATHS) as Array<[keyof BaselineBundle, string]>) {
    const res = readJsonFile(path.join(root, rel), rel)
    if (res.error !== undefined) errors.push(res.error)
    else current[key] = res.data
  }
  errors.push(...staticBaselineProblems(current))

  const resolution = resolveBaselineBase(
    root,
    baseRef ?? ((process.env.BSIM_BASELINE_BASE ?? '').trim() || null),
    { autodetect },
  )
  const effectiveBase = resolution.ref
  const relaxReason = (allowRelax ?? process.env.BSIM_ALLOW_BASELINE_RELAX ?? '').trim() || null

  if (effectiveBase) {
    const base: BaselineBundle = {}
    const gitErrors: string[] = []
    for (const [key, rel] of Object.entries(BASELINE_PATHS) as Array<[keyof BaselineBundle, string]>) {
      const res = readGitJson(root, effectiveBase, rel, rel)
      if (res.error !== undefined) gitErrors.push(res.error)
      else base[key] = res.data
    }
    if (gitErrors.length > 0) {
      errors.push(...gitErrors)
    } else {
      const relaxErrors = baselineRelaxationProblems({ base, current })
      if (relaxErrors.length > 0) {
        if (relaxReason) {
          for (const msg of relaxErrors) warnings.push(`acknowledged (${relaxReason}): ${msg}`)
        } else {
          errors.push(...relaxErrors)
        }
      }
    }
  } else if (resolution.source === 'pull-request-missing') {
    warnings.push(
      `the pull-request base "${(process.env.GITHUB_BASE_REF ?? '').trim()}" is not in this checkout, so the delta `
      + 'comparison would compare the merged commit with itself; fetch it (git fetch origin $GITHUB_BASE_REF)',
    )
  } else {
    warnings.push(
      'no git base resolved; the delta comparison did not run (set BSIM_BASELINE_BASE or run inside a git checkout)',
    )
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    // The report says what was compared, so a green run cannot hide "nothing".
    base: resolution.ref,
    baseSource: resolution.source,
  }
}

interface ParsedGuardCli {
  root: string | null
  baseRef: string | null
  allowRelax: string | null
  json: boolean
  help: boolean
}

function parseCli(argv: string[]): ParsedGuardCli {
  const normalized = argv[0] === '--' ? argv.slice(1) : argv
  const out: ParsedGuardCli = { root: null, baseRef: null, allowRelax: null, json: false, help: false }
  for (let i = 0; i < normalized.length; i += 1) {
    const arg = normalized[i] ?? ''
    if (arg === '--json') out.json = true
    else if (arg === '--help' || arg === '-h') out.help = true
    else if (arg === '--root') {
      const val = normalized[i + 1]
      if (!val || val.startsWith('--')) throw new Error('--root needs a directory path')
      out.root = path.resolve(val)
      i += 1
    } else if (arg === '--base') {
      const val = normalized[i + 1]
      if (!val || val.startsWith('--')) throw new Error('--base needs a git ref')
      out.baseRef = val
      i += 1
    } else if (arg === '--allow-relax') {
      const val = normalized[i + 1]
      if (!val || val.startsWith('--')) throw new Error('--allow-relax needs a reason')
      out.allowRelax = val
      i += 1
    } else {
      throw new Error(`unknown argument: ${arg}`)
    }
  }
  return out
}

function main(): number {
  let opts: ParsedGuardCli
  try {
    opts = parseCli(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`baseline-guard: ${errorMessage(error)}\n`)
    return 2
  }
  if (opts.help) {
    process.stdout.write(
      'usage: tsx checks/quality/baseline-guard.ts [--root <dir>] [--base <ref>] [--allow-relax "<reason>"] [--json]\n',
    )
    return 0
  }
  const result = checkBaselineGuard(opts.root ?? repoRoot(), { ...opts, autodetect: opts.root === null })
  const warns = result.warnings ?? []
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
  } else {
    for (const w of warns) process.stdout.write(`WARN ${w}\n`)
    for (const e of result.errors) process.stderr.write(`FAIL ${e}\n`)
    process.stdout.write(`baseline-guard: ${result.ok ? 'PASS' : `FAIL (${result.errors.length} error(s))`}\n`)
  }
  return result.ok ? 0 : 1
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main()
}
