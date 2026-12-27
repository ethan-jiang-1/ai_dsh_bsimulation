#!/usr/bin/env node
/**
 * Baseline anti-relaxation guard for coverage, mutants, and complexity budgets.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { errorMessage, formatScalar, repoRoot, type GateOutcome } from '../gates/lib.ts'
import { UNKNOWN_CASTS_BASELINE_PATH } from '../gates/verify-no-unknown-casts.ts'
import { LINT_RULESET_BASELINE } from './lint-ruleset.ts'
import { OWNER_ID, exemptionLockErrors } from './coverage-gate.ts'

export const BASELINE_PATHS = {
  coverage: 'checks/quality/coverage-baseline.json',
  mutants: 'checks/mutants/baseline.json',
  complexity: 'checks/quality/complexity-budget.json',
  lintRuleset: LINT_RULESET_BASELINE,
  documentDebt: 'checks/quality/document-debt.baseline.json',
} as const

const DOCUMENT_DEBT_SWALLOW_KEYS = [
  'emptyCatch',
  'catchContinue',
  'catchStringSentinel',
  'dotCatchSwallow',
  'uncheckedResponseJsonCast',
] as const

const LINT_RULE_RANK: Readonly<Record<string, number>> = { error: 2, warn: 1, off: 0 }

export const NEW_FILE_MAX_UNCOVERED = {
  host: 8,
  client: 12,
} as const

const RELAX_HINT = 'protected baseline relaxation: revert the loosening or obtain independent review and set BSIM_ALLOW_BASELINE_RELAX="<baseline path>: <reason>"'

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val))
}

function readJsonFile(filePath: string, label: string): { data: unknown; error?: undefined } | { error: string; data?: undefined } {
  let stat: fs.Stats
  try {
    stat = fs.lstatSync(filePath)
  } catch {
    return { error: `${label}: missing baseline file` }
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    return { error: `${label}: baseline must be a regular file (symlinks refused)` }
  }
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
  errors.push(...exemptionLockErrors(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): ignore`, rec))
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
    errors.push(...exemptionLockErrors(`${BASELINE_PATHS.coverage} (exempt ${file}): exemption`, rec))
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
  for (const [fn, raw] of Object.entries(allow)) {
    const limit = allowlistLimit(raw)
    if (limit === null) {
      errors.push(
        `${BASELINE_PATHS.complexity} (${fn}): allowlist entry must be { limit, reason, owner, approver, expires } — `
        + 'a bare number is an undated, unowned debt',
      )
      continue
    }
    if (!Number.isInteger(limit) || limit <= max) {
      errors.push(`${BASELINE_PATHS.complexity} (${fn}): allowlist limit (${limit}) must be an integer > max (${max})`)
    }
    if (!isPlainRecord(raw)) continue
    if (!formatScalar(raw.reason).trim()) errors.push(`${BASELINE_PATHS.complexity} (${fn}): allowlist needs a reason`)
    errors.push(...exemptionLockErrors(`${BASELINE_PATHS.complexity} (${fn}): allowlist`, raw))
    const approver = formatScalar(raw.approver).trim()
    if (!approver) errors.push(`${BASELINE_PATHS.complexity} (${fn}): allowlist needs an approver (human:<name>)`)
    else if (!OWNER_ID.test(approver)) {
      errors.push(`${BASELINE_PATHS.complexity} (${fn}): allowlist approver "${approver}" must be human:<name>`)
    }
  }
}

/** The integer limit of an allowlist entry, or null when the entry is not an object. */
export function allowlistLimit(raw: unknown): number | null {
  if (!isPlainRecord(raw)) return null
  const limit = raw.limit
  return typeof limit === 'number' && Number.isInteger(limit) ? limit : null
}

/** The pre-object allowlist shape: a bare integer. */
function legacyAllowLimit(raw: unknown): number {
  return typeof raw === 'number' && Number.isInteger(raw) ? raw : 0
}

export interface BaselineBundle {
  coverage?: unknown
  mutants?: unknown
  complexity?: unknown
  lintRuleset?: unknown
  documentDebt?: unknown
}

function checkStaticDocumentDebt(debt: unknown, errors: string[]): void {
  if (!isPlainRecord(debt) || debt.format !== 1) {
    errors.push(`${BASELINE_PATHS.documentDebt}: expected format 1 baseline`)
    return
  }
  const allow = debt.maxPackLintAllow
  if (typeof allow !== 'number' || !Number.isInteger(allow) || allow < 0) {
    errors.push(`${BASELINE_PATHS.documentDebt}: maxPackLintAllow must be a non-negative integer`)
  }
  const ceilings = isPlainRecord(debt.errorSwallowCeilings) ? debt.errorSwallowCeilings : null
  if (!ceilings) {
    errors.push(`${BASELINE_PATHS.documentDebt}: errorSwallowCeilings must be an object`)
    return
  }
  const allowedKeys = new Set<string>(DOCUMENT_DEBT_SWALLOW_KEYS)
  for (const key of Object.keys(ceilings).sort()) {
    if (!allowedKeys.has(key)) {
      errors.push(`${BASELINE_PATHS.documentDebt}: errorSwallowCeilings.${key} is not a recognized ceiling key`)
    }
  }
  for (const key of DOCUMENT_DEBT_SWALLOW_KEYS) {
    const val = ceilings[key]
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0) {
      errors.push(`${BASELINE_PATHS.documentDebt}: errorSwallowCeilings.${key} must be a non-negative integer`)
    }
  }
}

function checkStaticLintRuleset(ruleset: unknown, errors: string[]): void {
  if (!isPlainRecord(ruleset) || ruleset.format !== 1) {
    errors.push(`${BASELINE_PATHS.lintRuleset}: expected format 1 baseline`)
    return
  }
  if (!Array.isArray(ruleset.overrides) || ruleset.overrides.length === 0) {
    errors.push(`${BASELINE_PATHS.lintRuleset}: overrides must be non-empty`)
    return
  }
  const rawOverrides: unknown[] = ruleset.overrides
  for (let index = 0; index < rawOverrides.length; index += 1) {
    const entry = rawOverrides[index]
    if (!isPlainRecord(entry) || !isPlainRecord(entry.rules)) {
      errors.push(`${BASELINE_PATHS.lintRuleset} (override[${index}]): rules must be an object`)
      continue
    }
    for (const [rule, rawLevel] of Object.entries(entry.rules)) {
      if (typeof rawLevel !== 'string' || !Object.hasOwn(LINT_RULE_RANK, rawLevel)) {
        errors.push(`${BASELINE_PATHS.lintRuleset} (override[${index}] ${rule}): invalid level ${formatScalar(rawLevel)}`)
      }
    }
  }
}

/** Check static baseline invariants without needing a prior git revision. */
export function staticBaselineProblems({ coverage, mutants, complexity, lintRuleset, documentDebt }: BaselineBundle = {}): string[] {
  const errors: string[] = []
  if (coverage !== undefined) checkStaticCoverage(coverage, errors)
  if (mutants !== undefined) checkStaticMutants(mutants, errors)
  if (complexity !== undefined) checkStaticComplexity(complexity, errors)
  if (lintRuleset !== undefined) checkStaticLintRuleset(lintRuleset, errors)
  if (documentDebt !== undefined) checkStaticDocumentDebt(documentDebt, errors)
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

/**
 * An expiry that moves later buys time the debt did not earn: compare it like
 * any other relaxation. Shared by the coverage ignore/exempt entries and the
 * complexity allowlist.
 */
function expiryPushoutProblems(
  label: string,
  baseEntry: Record<string, unknown> | undefined,
  currEntry: Record<string, unknown> | undefined,
  errors: string[],
): void {
  if (!baseEntry || !currEntry) return
  const oldExpires = formatScalar(baseEntry.expires).trim()
  const newExpires = formatScalar(currEntry.expires).trim()
  if (oldExpires && newExpires && newExpires > oldExpires) {
    errors.push(`${label}: expiry pushed out ${oldExpires} -> ${newExpires} (${RELAX_HINT})`)
  }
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
    const checkEntryContinuity = (
      currKey: string,
      baseEntry: Record<string, unknown>,
      currEntry: Record<string, unknown>,
    ): void => {
      const bMax = numField(baseEntry, 'maxUncovered')
      const cMax = numField(currEntry, 'maxUncovered')
      if (bMax !== null && cMax !== null && Number.isInteger(bMax) && Number.isInteger(cMax) && cMax > bMax) {
        errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${currKey}): maxUncovered raised ${bMax} -> ${cMax} (${RELAX_HINT})`)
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
          `${BASELINE_PATHS.coverage} (${scopeLabel} ${currKey}): ignore.lines expanded with [${addedIgnoreLines.join(', ')}] (${RELAX_HINT})`,
        )
      }
      expiryPushoutProblems(
        `${BASELINE_PATHS.coverage} (${scopeLabel} ${currKey}): ignore`,
        isPlainRecord(baseEntry.ignore) ? baseEntry.ignore : undefined,
        isPlainRecord(currEntry.ignore) ? currEntry.ignore : undefined,
        errors,
      )
    }
    for (const [file, baseEntry] of Object.entries(baseFiles)) {
      const currEntry = currFiles[file]
      if (!currEntry) {
        errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): ledger entry removed (${RELAX_HINT})`)
        continue
      }
      checkEntryContinuity(file, baseEntry, currEntry)
    }
    const newFileCap = NEW_FILE_MAX_UNCOVERED[scopeLabel]
    for (const [file, currEntry] of Object.entries(currFiles)) {
      if (Object.hasOwn(baseFiles, file)) continue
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
      continue
    }
    expiryPushoutProblems(
      `${BASELINE_PATHS.coverage} (exempt ${file}): exemption`,
      isPlainRecord(baseExempt[file]) ? baseExempt[file] : undefined,
      isPlainRecord(currExempt[file]) ? currExempt[file] : undefined,
      errors,
    )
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
  for (const [fn, rawEntry] of Object.entries(currAllow)) {
    const limit = allowlistLimit(rawEntry) ?? 0
    if (baseAllow[fn] !== undefined) {
      // A legacy bare number and an object entry are the same debt: compare the
      // limits, not the shapes, so migrating to the dated form is not read as a
      // loosening.
      const oldLimit = allowlistLimit(baseAllow[fn]) ?? legacyAllowLimit(baseAllow[fn])
      if (limit > oldLimit) {
        errors.push(`${BASELINE_PATHS.complexity}: allowlist for ${fn} raised ${oldLimit} -> ${limit} (${RELAX_HINT})`)
      }
      expiryPushoutProblems(
        `${BASELINE_PATHS.complexity}: allowlist for ${fn}`,
        isPlainRecord(baseAllow[fn]) ? baseAllow[fn] : undefined,
        isPlainRecord(rawEntry) ? rawEntry : undefined,
        errors,
      )
      continue
    }
    errors.push(`${BASELINE_PATHS.complexity}: new complexity debt allowlist added for ${fn}=${limit} (${RELAX_HINT})`)
  }
}

function splitScopeGlobs(raw: string): string[] {
  const globs: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]
    if (ch === '{') depth += 1
    else if (ch === '}' && depth > 0) depth -= 1
    else if (ch === ',' && depth === 0) {
      const part = raw.slice(start, i).trim()
      if (part) globs.push(part)
      start = i + 1
    }
  }
  const tail = raw.slice(start).trim()
  if (tail) globs.push(tail)
  return globs
}

function checkLintOverrideRelaxation(
  index: number,
  baseEntry: unknown,
  currEntry: unknown,
  errors: string[],
): void {
  if (!isPlainRecord(currEntry)) {
    errors.push(`${BASELINE_PATHS.lintRuleset}: override[${index}] removed (${RELAX_HINT})`)
    return
  }
  if (isPlainRecord(baseEntry) && typeof baseEntry.files === 'string') {
    const currGlobs = new Set(typeof currEntry.files === 'string' ? splitScopeGlobs(currEntry.files) : [])
    for (const glob of splitScopeGlobs(baseEntry.files)) {
      if (!currGlobs.has(glob)) {
        errors.push(`${BASELINE_PATHS.lintRuleset} (override[${index}]): scope glob ${glob} removed (${RELAX_HINT})`)
      }
    }
  }
  const baseRules = isPlainRecord(baseEntry) && isPlainRecord(baseEntry.rules) ? baseEntry.rules : {}
  const currRules = isPlainRecord(currEntry.rules) ? currEntry.rules : {}
  for (const rule of Object.keys(baseRules).sort()) {
    const baseLevel = typeof baseRules[rule] === 'string' ? baseRules[rule] : ''
    const rawCurr = currRules[rule]
    if (rawCurr === undefined) {
      errors.push(`${BASELINE_PATHS.lintRuleset} (override[${index}]): rule ${rule} removed (${RELAX_HINT})`)
      continue
    }
    const currLevel = typeof rawCurr === 'string' ? rawCurr : ''
    const baseRank = LINT_RULE_RANK[baseLevel] ?? -1
    const currRank = LINT_RULE_RANK[currLevel] ?? -1
    if (currRank < baseRank) {
      errors.push(
        `${BASELINE_PATHS.lintRuleset} (override[${index}]): rule ${rule} downgraded ${baseLevel} -> ${currLevel} (${RELAX_HINT})`,
      )
    }
  }
}

function checkLintRulesetRelaxation(baseRaw: unknown, currRaw: unknown, errors: string[]): void {
  if (!isPlainRecord(baseRaw) || !isPlainRecord(currRaw)) return
  const baseOverrides = Array.isArray(baseRaw.overrides) ? baseRaw.overrides : []
  const currOverrides = Array.isArray(currRaw.overrides) ? currRaw.overrides : []
  for (let index = 0; index < baseOverrides.length; index += 1) {
    checkLintOverrideRelaxation(index, baseOverrides[index], currOverrides[index], errors)
  }
  const errorRank = LINT_RULE_RANK.error ?? 2
  for (let index = baseOverrides.length; index < currOverrides.length; index += 1) {
    const added: unknown = currOverrides[index]
    if (!isPlainRecord(added) || !isPlainRecord(added.rules)) continue
    for (const rule of Object.keys(added.rules).sort()) {
      const rawLevel = added.rules[rule]
      const level = typeof rawLevel === 'string' ? rawLevel : ''
      const rank = Object.hasOwn(LINT_RULE_RANK, level) ? (LINT_RULE_RANK[level] ?? -1) : -1
      if (rank < errorRank) {
        errors.push(
          `${BASELINE_PATHS.lintRuleset} (override[${index}]): appended override sets ${rule} to ${level || String(rawLevel)} (${RELAX_HINT})`,
        )
      }
    }
  }
}

function checkDocumentDebtRelaxation(baseRaw: unknown, currRaw: unknown, errors: string[]): void {
  if (!isPlainRecord(baseRaw) || !isPlainRecord(currRaw)) return
  const bAllow = numField(baseRaw, 'maxPackLintAllow')
  const cAllow = numField(currRaw, 'maxPackLintAllow')
  if (cAllow === null || !Number.isInteger(cAllow) || cAllow < 0) {
    errors.push(`${BASELINE_PATHS.documentDebt}: maxPackLintAllow must be a non-negative integer (${RELAX_HINT})`)
  } else if (bAllow !== null && Number.isInteger(bAllow) && cAllow > bAllow) {
    errors.push(`${BASELINE_PATHS.documentDebt}: maxPackLintAllow raised ${bAllow} -> ${cAllow} (${RELAX_HINT})`)
  }
  const baseCeilings = isPlainRecord(baseRaw.errorSwallowCeilings) ? baseRaw.errorSwallowCeilings : {}
  if (!isPlainRecord(currRaw.errorSwallowCeilings)) {
    errors.push(`${BASELINE_PATHS.documentDebt}: errorSwallowCeilings must be an object (${RELAX_HINT})`)
    return
  }
  const currCeilings = currRaw.errorSwallowCeilings
  for (const key of Object.keys(currCeilings).sort()) {
    if (!Object.hasOwn(baseCeilings, key)) {
      errors.push(`${BASELINE_PATHS.documentDebt}: errorSwallowCeilings.${key} added unexpectedly (${RELAX_HINT})`)
    }
  }
  for (const key of Object.keys(baseCeilings).sort()) {
    const bVal = numField(baseCeilings, key)
    const cVal = numField(currCeilings, key)
    if (cVal === null) {
      errors.push(`${BASELINE_PATHS.documentDebt}: errorSwallowCeilings.${key} removed or non-numeric (${RELAX_HINT})`)
      continue
    }
    if (!Number.isInteger(cVal) || cVal < 0) {
      errors.push(`${BASELINE_PATHS.documentDebt}: errorSwallowCeilings.${key} must be a non-negative integer (${RELAX_HINT})`)
      continue
    }
    if (bVal !== null && Number.isInteger(bVal) && cVal > bVal) {
      errors.push(`${BASELINE_PATHS.documentDebt}: errorSwallowCeilings.${key} raised ${bVal} -> ${cVal} (${RELAX_HINT})`)
    }
  }
}

/** Detect unidirectional relaxation across the active baseline JSON ledgers. */
export function baselineRelaxationProblems(
  { base = {}, current = {} }: { base?: BaselineBundle; current?: BaselineBundle } = {},
): string[] {
  const errors: string[] = []
  checkCoverageRelaxation(base.coverage, current.coverage, errors)
  checkMutantsRelaxation(base.mutants, current.mutants, errors)
  checkComplexityRelaxation(base.complexity, current.complexity, errors)
  checkLintRulesetRelaxation(base.lintRuleset, current.lintRuleset, errors)
  checkDocumentDebtRelaxation(base.documentDebt, current.documentDebt, errors)
  return errors
}

/** Where the delta-comparison base came from, so the report can name it. */
export interface BaselineBase {
  ref: string | null
  source: 'explicit' | 'pull-request' | 'pull-request-missing' | 'ci-previous' | 'ci-missing' | 'head' | 'none'
}

function gitRefCommit(root: string, ref: string): string | null {
  try {
    const out = execFileSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return out === '' ? null : out
  } catch {
    return null
  }
}

function gitRefExists(root: string, ref: string): boolean {
  return gitRefCommit(root, ref) !== null
}

function isGitHubActions(): boolean {
  return process.env.GITHUB_ACTIONS === 'true'
}

/**
 * Resolve the base the working tree is compared against: an explicit request,
 * the pull-request base CI fetched, or (in CI) the previous commit. A push
 * event has no GITHUB_BASE_REF; falling back to HEAD there compares the commit
 * with itself and silently disables the ratchet. The workflow also sets
 * BSIM_BASELINE_BASE to `github.event.before` for multi-commit pushes.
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
  if (requested && !/^0+$/.test(requested)) return { ref: requested, source: 'explicit' }
  if (!autodetect) return { ref: null, source: 'none' }
  const pullRequestBase = (process.env.GITHUB_BASE_REF ?? '').trim()
  if (pullRequestBase) {
    for (const candidate of [`origin/${pullRequestBase}`, pullRequestBase]) {
      if (gitRefExists(root, candidate)) return { ref: candidate, source: 'pull-request' }
    }
    return { ref: null, source: 'pull-request-missing' }
  }
  if (isGitHubActions()) {
    const head = gitRefCommit(root, 'HEAD')
    for (const candidate of ['HEAD~1', 'origin/master', 'origin/main']) {
      const commit = gitRefCommit(root, candidate)
      if (commit !== null && commit !== head) return { ref: candidate, source: 'ci-previous' }
    }
    return { ref: null, source: 'ci-missing' }
  }
  if (gitRefExists(root, 'HEAD')) return { ref: 'HEAD', source: 'head' }
  return { ref: null, source: 'none' }
}

const KNOWN_BASELINES = new Set<string>(Object.values(BASELINE_PATHS))

/**
 * A relaxation grant names the baseline it relaxes: `<path>[: reason]`, `;`-separated.
 *
 * The old form was one free-text reason that downgraded *every* relaxation at
 * once, so acknowledging one loosened number silently waived the others. A grant
 * that names an unknown path is an error rather than a silent no-op: a typo must
 * not read as "nothing was relaxed".
 */
export function parseRelaxGrants(raw: string): {
  problems: string[]
  reasonFor: (message: string) => string | null
} {
  const grants = new Map<string, string>()
  const problems: string[] = []
  for (const part of raw.split(';').map(item => item.trim()).filter(Boolean)) {
    const separator = part.indexOf(':')
    const target = (separator < 0 ? part : part.slice(0, separator)).trim()
    const reason = (separator < 0 ? '' : part.slice(separator + 1)).trim()
    if (!KNOWN_BASELINES.has(target)) {
      problems.push(
        `BSIM_ALLOW_BASELINE_RELAX: "${target}" is not a baseline; grant one of ${[...KNOWN_BASELINES].join(', ')} as "<path>: <reason>"`,
      )
      continue
    }
    if (!reason) {
      problems.push(`BSIM_ALLOW_BASELINE_RELAX: the grant for ${target} needs a reason`)
      continue
    }
    grants.set(target, reason)
  }
  return {
    problems,
    reasonFor: (message: string) => {
      for (const [target, reason] of grants) {
        if (message.startsWith(`${target}:`) || message.startsWith(`${target} (`)) return reason
      }
      return null
    },
  }
}

function isGitPathAbsentAtRef(root: string, ref: string, rel: string): boolean {
  if (!gitRefExists(root, ref)) return false
  try {
    // Only an exit-0 empty listing proves the path is absent from a readable tree;
    // any non-zero exit (corrupt tree/blob, I/O error) must fail closed.
    const listed = execFileSync('git', ['ls-tree', '--name-only', ref, '--', rel], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
    return listed === ''
  } catch {
    return false
  }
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
  if (fs.lstatSync(path.join(root, UNKNOWN_CASTS_BASELINE_PATH), { throwIfNoEntry: false }) !== undefined) {
    errors.push(`${UNKNOWN_CASTS_BASELINE_PATH}: retired zero-debt baseline must not be recreated`)
  }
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
  const relaxRaw = (allowRelax ?? process.env.BSIM_ALLOW_BASELINE_RELAX ?? '').trim()
  const grants = parseRelaxGrants(relaxRaw)
  for (const problem of grants.problems) errors.push(problem)

  if (effectiveBase) {
    const base: BaselineBundle = {}
    const gitErrors: string[] = []
    for (const [key, rel] of Object.entries(BASELINE_PATHS) as Array<[keyof BaselineBundle, string]>) {
      const res = readGitJson(root, effectiveBase, rel, rel)
      if (res.error !== undefined) {
        if (key === 'documentDebt' && isGitPathAbsentAtRef(root, effectiveBase, rel)) {
          continue
        }
        gitErrors.push(res.error)
      } else {
        base[key] = res.data
      }
    }
    if (gitErrors.length > 0) {
      errors.push(...gitErrors)
    } else {
      for (const msg of baselineRelaxationProblems({ base, current })) {
        const reason = grants.reasonFor(msg)
        if (reason) warnings.push(`acknowledged (${reason}): ${msg}`)
        else errors.push(msg)
      }
    }
  } else if (resolution.source === 'pull-request-missing') {
    warnings.push(
      `the pull-request base "${(process.env.GITHUB_BASE_REF ?? '').trim()}" is not in this checkout, so the delta `
      + 'comparison would compare the merged commit with itself; fetch it (git fetch origin $GITHUB_BASE_REF)',
    )
    if (isGitHubActions()) errors.push('baseline guard: CI has no resolvable pull-request base; refusing to compare HEAD with itself')
  } else {
    warnings.push(
      'no git base resolved; the delta comparison did not run (set BSIM_BASELINE_BASE or run inside a git checkout)',
    )
    if (isGitHubActions()) errors.push('baseline guard: CI has no durable comparison base; refusing to compare HEAD with itself')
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
      if (!val || val.startsWith('--')) throw new Error('--allow-relax needs "<baseline path>: <reason>"')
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
      'usage: tsx checks/quality/baseline-guard.ts [--root <dir>] [--base <ref>] [--allow-relax "<baseline path>: <reason>[; ...]"] [--json]\n',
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
