import fs from 'node:fs'
import path from 'node:path'

/**
 * Severity ledger for the Oxlint rule set.
 *
 * `.oxlintrc.json` is this repo's rule constitution: 101 explicit rules across 6
 * overrides, `categories.correctness` off, so the explicit list *is* the coverage.
 * Without a ledger, lowering one rule from `error` to `off` only makes the tree
 * greener — nobody finds out. This module keeps the tracked snapshot honest and
 * reports the exact override/rule that moved.
 */

/** One override, reduced to what a review can read: its scope and its rules. */
export interface RulesetOverride {
  files: string
  rules: Record<string, string>
}

export interface Ruleset {
  overrides: RulesetOverride[]
}

export const LINT_RULESET_BASELINE = 'checks/quality/lint-ruleset.baseline.json'

const LEVELS = new Set(['error', 'warn', 'off'])
const RANK: Record<string, number> = { error: 2, warn: 1, off: 0 }

function levelOf(raw: unknown): string {
  const value = Array.isArray(raw) ? (raw as unknown[])[0] : raw
  if (typeof value === 'number') {
    if (value === 0) return 'off'
    if (value === 1) return 'warn'
    if (value === 2) return 'error'
    return `invalid:${String(value)}`
  }
  if (typeof value === 'string') return value
  return `invalid:${String(value)}`
}

function filesOf(raw: unknown): string {
  if (Array.isArray(raw)) return raw.filter(item => typeof item === 'string').join(', ')
  return typeof raw === 'string' ? raw : '(unscoped)'
}

/** Reduce a raw `.oxlintrc.json` shape to the comparable ledger shape. */
export function normalizeRuleset(config: unknown): Ruleset {
  const overrides = (config as { overrides?: unknown } | null)?.overrides
  if (!Array.isArray(overrides)) return { overrides: [] }
  return {
    overrides: overrides.map((entry) => {
      const raw = (entry ?? {}) as { files?: unknown; rules?: unknown }
      const rules: Record<string, string> = {}
      const source: unknown = raw.rules ?? {}
      if (typeof source === 'object' && source !== null && !Array.isArray(source)) {
        for (const key of Object.keys(source).sort()) {
          rules[key] = levelOf((source as Record<string, unknown>)[key])
        }
      }
      return { files: filesOf(raw.files), rules }
    }),
  }
}

/** Read the live Oxlint config through the same normalization the ledger uses. */
export function readLiveRuleset(root: string): Ruleset {
  const file = path.join(root, '.oxlintrc.json')
  if (!fs.existsSync(file)) return { overrides: [] }
  return normalizeRuleset(JSON.parse(fs.readFileSync(file, 'utf8')))
}

/** Compare the tracked ledger with the live config; every string is a finding. */
export function rulesetProblems(tracked: unknown, live: Ruleset): string[] {
  const problems: string[] = []
  const base = tracked as { overrides?: unknown } | null | undefined
  if (!base || !Array.isArray(base.overrides)) {
    return [`${LINT_RULESET_BASELINE}: missing or malformed; the rule-set ledger must exist`]
  }
  const recorded = base.overrides as Array<{ files?: unknown; rules?: unknown }>
  if (live.overrides.length === 0) problems.push('.oxlintrc.json: no overrides parsed; an empty rule set proves nothing')
  if (recorded.length !== live.overrides.length) {
    problems.push(
      `.oxlintrc.json: ${live.overrides.length} override(s) now, ${recorded.length} tracked; `
      + 'register the change in the ledger or restore the override',
    )
  }
  const limit = Math.min(recorded.length, live.overrides.length)
  for (let index = 0; index < limit; index += 1) {
    const trackedOverride = recorded[index] ?? {}
    const liveOverride = live.overrides[index]
    if (!liveOverride) continue
    const trackedFiles = filesOf(trackedOverride.files)
    if (trackedFiles !== liveOverride.files) {
      problems.push(
        `override[${index}]: scope moved\n    tracked: ${trackedFiles}\n    live:    ${liveOverride.files}`,
      )
    }
    const trackedRules = (trackedOverride.rules ?? {}) as Record<string, unknown>
    const names = new Set([...Object.keys(trackedRules), ...Object.keys(liveOverride.rules)])
    for (const name of [...names].sort()) {
      const before = trackedRules[name] === undefined ? null : levelOf(trackedRules[name])
      const after = liveOverride.rules[name] ?? null
      if (before === after) continue
      if (before === null) {
        problems.push(`override[${index}] (${liveOverride.files}): rule added ${name}=${after}`)
        continue
      }
      if (after === null) {
        problems.push(`override[${index}] (${liveOverride.files}): rule removed ${name} (${before})`)
        continue
      }
      const lowered = LEVELS.has(before) && LEVELS.has(after) && (RANK[after] ?? 0) < (RANK[before] ?? 0)
      const verb = lowered ? 'downgraded' : 'raised'
      problems.push(`override[${index}] (${liveOverride.files}): rule ${verb} ${name} ${before} -> ${after}`)
    }
  }
  return problems
}

/** Per-override rule counts, in file order — the size half of the ledger. */
export function overrideRuleCounts(ruleset: Ruleset): number[] {
  return ruleset.overrides.map(override => Object.keys(override.rules).length)
}
