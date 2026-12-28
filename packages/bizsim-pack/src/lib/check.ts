import { checkAgentPack } from './gates/agent-pack.ts'
import { checkAssessment } from './gates/assessment.ts'
import { checkAuthorize } from './gates/authorize.ts'
import { checkBasis } from './gates/basis.ts'
import { checkBrief } from './gates/brief.ts'
import { checkFinal } from './gates/final.ts'
import { checkFrame } from './gates/frame.ts'
import { checkPanel } from './gates/panel.ts'
import { checkPev } from './gates/pev.ts'
import { checkPlan } from './gates/plan.ts'
import { GATE_MIN_SCHEMA, gateApplies } from './gates/phase-gates.ts'
import { runSchemaVersion, type GateCheckResult, type ValidatorProvenance } from './gates/read-state.ts'
import { checkRecord } from './gates/record.ts'
import { checkReview } from './gates/review.ts'
import { checkScenario } from './gates/scenario.ts'
import { checkSources } from './gates/sources.ts'
import { checkStructure } from './gates/structure.ts'
import { checkTrace } from './gates/trace.ts'
import { RUN_SCHEMA_VERSION, unsupportedSchemaError } from './state-core.ts'
import { errorMessageOf } from './value.ts'
import { isArtifactReadError } from './read.ts'

export type { GateCheckResult } from './gates/read-state.ts'
export { phaseGates } from './gates/phase-gates.ts'

/** Evaluation context a transition knows and a standalone check does not. */
export interface GateEvalOptions {
  /** The phase the run is about to enter; a gate may judge that boundary. */
  readonly targetPhase?: string | undefined
}

const CHECKS: Readonly<Record<string, (runDir: string, options?: GateEvalOptions) => GateCheckResult>> = {
  structure: checkStructure,
  pack: checkAgentPack,
  record: checkRecord,
  frame: checkFrame,
  basis: checkBasis,
  sources: checkSources,
  authorize: checkAuthorize,
  assessment: checkAssessment,
  brief: checkBrief,
  scenario: checkScenario,
  panel: checkPanel,
  pev: checkPev,
  plan: checkPlan,
  final: checkFinal,
  review: checkReview,
  trace: checkTrace,
}

/** Every gate, in reporting order. `all` and `full` are one alias pair. */
const GATE_NAMES = Object.keys(CHECKS)

/** Every checkable gate name plus `all` and `full` aliases. */
export const GATES: readonly string[] = [...GATE_NAMES, 'all', 'full']

export interface NamedGateResult extends GateCheckResult {
  readonly name: string
}

export interface GateAggregateResult {
  readonly ok: boolean
  readonly errors: string[]
  readonly parts: NamedGateResult[]
  readonly legacy?: string[]
}

interface RunGateResultBase {
  readonly gate: string
  readonly ok: boolean
  readonly errors: string[]
  readonly note?: string | undefined
  readonly readiness?: unknown
  readonly digest?: string | null | undefined
  readonly validator_provenance?: ValidatorProvenance | undefined
  readonly name?: string | undefined
}

/** One gate's result: `legacy` is the gate-level boolean skip label. */
export interface RunGateLeafResult extends RunGateResultBase {
  readonly legacy?: boolean | undefined
  readonly parts?: undefined
}

/** An aggregate (`all`/`full`/composite) result: `legacy` lists the skipped gate names. */
export interface RunGateAggregateResult extends RunGateResultBase {
  readonly parts: NamedGateResult[]
  readonly legacy: string[]
}

export type RunGateResult = RunGateLeafResult | RunGateAggregateResult

/**
 * The append-only `logs/checks.md` gate strings each phase's rail shows. This is
 * the one vocabulary for the cockpit: `check:<gate>` for a standalone check and
 * `advance:<phase>` for a phase advance, plus the fixed `init`/`publish` rows.
 */
export const PHASE_LOG_GATES: Readonly<Record<string, readonly string[]>> = {
  intake: ['init', 'check:frame', 'check:record'],
  framed: ['check:frame', 'advance:framed'],
  basis: ['check:basis', 'check:sources', 'check:authorize', 'advance:basis'],
  simulated: ['check:scenario', 'check:assessment', 'advance:simulated'],
  reviewed: ['check:panel', 'check:pev', 'check:brief', 'check:review', 'advance:reviewed'],
  candidates: ['check:plan', 'advance:candidates'],
  validated: ['check:final', 'advance:validated'],
  closed: ['check:final', 'check:brief', 'check:record', 'check:trace', 'publish', 'advance:closed'],
}

function legacyResult(name: string, version: number | null | undefined): NamedGateResult {
  const required = GATE_MIN_SCHEMA[name]
  return {
    name,
    ok: true,
    errors: [],
    legacy: true,
    note: `legacy: skipped ${name} (requires v${required}); this run is v${version}`,
  }
}

function evaluateGate(
  runDir: string,
  name: string,
  version: number | null,
  options: GateEvalOptions = {},
): NamedGateResult {
  if (!gateApplies(name, version)) return legacyResult(name, version)
  const check = CHECKS[name]
  if (!check) throw new Error(`unknown gate: ${name}`)
  try {
    return { name, ...check(runDir, options) }
  } catch (error) {
    // A grammar violation or a classified artifact read is a failed gate with
    // its artifact named, not a crash.
    if (error instanceof Error && error.name === 'GrammarError') return { name, ok: false, errors: [error.message] }
    if (isArtifactReadError(error)) return { name, ok: false, errors: [errorMessageOf(error)] }
    // Any other throw is a malformed artifact or a bug: still a failed gate.
    return { name, ok: false, errors: [`gate crashed: ${errorMessageOf(error)}`] }
  }
}

function evaluate(
  runDir: string,
  names: readonly string[],
  version: number | null,
  options: GateEvalOptions = {},
): GateAggregateResult {
  const parts = names.map(name => evaluateGate(runDir, name, version, options))
  return {
    ok: parts.every(part => part.ok),
    errors: parts.flatMap(part => part.errors.map(error => `${part.name}: ${error}`)),
    parts,
  }
}

/** Evaluate a gate set; every error names the gate that produced it. */
export function runGates(
  runDir: string,
  gates: readonly string[],
  version?: number | null,
  options: GateEvalOptions = {},
): GateAggregateResult {
  let resolvedVersion: number | null
  if (version !== undefined) resolvedVersion = version
  else {
    try {
      resolvedVersion = runSchemaVersion(runDir)
    } catch (error) {
      // The plural entry reads the same state as runGate: a hostile record is
      // data, never a throw out of the aggregate (BUG-886).
      return { ok: false, errors: [errorMessageOf(error)], parts: [], legacy: [] }
    }
  }
  if (typeof resolvedVersion === 'number' && resolvedVersion > RUN_SCHEMA_VERSION) {
    return { ok: false, errors: [unsupportedSchemaError(resolvedVersion)], parts: [], legacy: [] }
  }
  const parts = gates.flatMap((name): NamedGateResult[] => {
    if (name === 'all' || name === 'full') return evaluate(runDir, GATE_NAMES, resolvedVersion, options).parts
    return [evaluateGate(runDir, name, resolvedVersion, options)]
  })
  return {
    ok: parts.every(part => part.ok),
    errors: parts.flatMap(part => part.errors.map(error => `${part.name}: ${error}`)),
    parts,
    legacy: parts.filter(part => part.legacy).map(part => part.name),
  }
}

/** Evaluate one named gate (or `'all'` / `'full'`) for `runDir`. */
export function runGate(runDir: string, gate: string): RunGateResult {
  let version: number | null
  try {
    version = runSchemaVersion(runDir)
  } catch (error) {
    return { gate, ok: false, errors: [isArtifactReadError(error) ? errorMessageOf(error) : `gate crashed: ${errorMessageOf(error)}`] }
  }
  if (typeof version === 'number' && version > RUN_SCHEMA_VERSION) {
    return { gate, ok: false, errors: [unsupportedSchemaError(version)] }
  }
  if (gate === 'all' || gate === 'full') {
    const result = evaluate(runDir, GATE_NAMES, version)
    return {
      gate,
      ...result,
      legacy: result.parts.filter(part => part.legacy).map(part => part.name),
    }
  }
  // A documented composite (`basis/sources`, and the comma form) runs every
  // named gate in order, so the playbook's repair row is executable as printed.
  const composite = gate.split(/[/,+]/).map(part => part.trim()).filter(Boolean)
  if (composite.length > 1) {
    for (const name of composite) {
      if (!Object.hasOwn(CHECKS, name)) throw new Error(`unknown gate: ${gate}`)
    }
    const result = evaluate(runDir, composite, version)
    return {
      gate,
      ...result,
      legacy: result.parts.filter(part => part.legacy).map(part => part.name),
    }
  }
  if (!Object.hasOwn(CHECKS, gate)) throw new Error(`unknown gate: ${gate}`)
  return { gate, ...evaluateGate(runDir, gate, version) }
}
