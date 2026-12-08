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
import { runSchemaVersion, type GateCheckResult } from './gates/read-state.ts'
import { checkRecord } from './gates/record.ts'
import { checkReview } from './gates/review.ts'
import { checkScenario } from './gates/scenario.ts'
import { checkSources } from './gates/sources.ts'
import { checkStructure } from './gates/structure.ts'
import { checkTrace } from './gates/trace.ts'
import { RUN_SCHEMA_VERSION } from './state.ts'
import { errorMessageOf } from './value.ts'

export type { GateCheckResult } from './gates/read-state.ts'

const CHECKS: Readonly<Record<string, (runDir: string) => GateCheckResult>> = {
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

/**
 * The minimum run-contract version each gate needs. A gate absent here applies
 * to every run, including a legacy one. I2–I7 add their gates with a higher
 * version; the value is the run contract version, not a package version.
 */
const GATE_MIN_SCHEMA: Readonly<Record<string, number>> = {
  record: 1,
  sources: 2,
  frame: 3,
  authorize: 3,
  review: 3,
  plan: 7,
  brief: 9,
}

/** Every gate, in reporting order. `all` and `full` are one alias pair. */
const GATE_NAMES = Object.keys(CHECKS)

/** Every checkable gate name plus `all` and `full` aliases. */
export const GATES: readonly string[] = [...GATE_NAMES, 'all', 'full']

const PANEL_RUN_TYPES = ['stress_test', 'decision_review']

export interface NamedGateResult extends GateCheckResult {
  readonly name: string
}

export interface GateAggregateResult {
  readonly ok: boolean
  readonly errors: string[]
  readonly parts: NamedGateResult[]
  readonly legacy?: string[]
}

export interface RunGateResult {
  readonly gate: string
  readonly ok: boolean
  readonly errors: string[]
  readonly legacy?: boolean | string[] | undefined
  readonly note?: string | undefined
  readonly readiness?: unknown
  readonly digest?: string | null | undefined
  readonly parts?: NamedGateResult[] | undefined
  readonly name?: string | undefined
}

/**
 * True when the gate belongs to the run's contract. A missing state (`null`)
 * does not skip anything: the gate must fail on the missing state, not report
 * a legacy pass.
 */
function gateApplies(gate: string, version: number | null | undefined): boolean {
  if (version === null || version === undefined) return true
  return (GATE_MIN_SCHEMA[gate] ?? 0) <= version
}

/**
 * One table: what every run needs to enter a phase, and what a long run adds.
 * `quick_review` never adds the long lanes; panel and PEV-A only exist for
 * `stress_test` and `decision_review`.
 */
const PHASE_GATES: Readonly<Record<string, { readonly all: readonly string[]; readonly long?: readonly string[] }>> = {
  intake: { all: [] },
  framed: { all: ['frame'] },
  basis: { all: [] },
  simulated: { all: ['basis', 'sources', 'authorize'] },
  reviewed: { all: ['authorize', 'structure', 'brief', 'assessment', 'scenario'], long: ['panel', 'pev'] },
  candidates: { all: ['review'] },
  validated: { all: ['structure', 'pev', 'plan'] },
  closed: { all: ['authorize', 'structure', 'brief', 'record', 'final', 'review'], long: ['panel', 'pev'] },
}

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

/**
 * Gates a run must pass to enter `target`, derived from its run type and the
 * run's contract version. A gate above the version is filtered out; it is not
 * silently passed.
 */
export function phaseGates(runType: string, target: string, version: number | null = RUN_SCHEMA_VERSION): string[] {
  const row = PHASE_GATES[target]
  if (!row) return []
  const gates = PANEL_RUN_TYPES.includes(runType) ? [...row.all, ...(row.long ?? [])] : [...row.all]
  return gates.filter(name => gateApplies(name, version))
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

function evaluateGate(runDir: string, name: string, version: number | null): NamedGateResult {
  if (!gateApplies(name, version)) return legacyResult(name, version)
  const check = CHECKS[name]
  if (!check) throw new Error(`unknown gate: ${name}`)
  try {
    return { name, ...check(runDir) }
  } catch (error) {
    // A grammar violation is a failed gate with its rule id, not a crash.
    if (error instanceof Error && error.name === 'GrammarError') return { name, ok: false, errors: [error.message] }
    // Any other throw is a malformed artifact or a bug: still a failed gate.
    return { name, ok: false, errors: [`gate crashed: ${errorMessageOf(error)}`] }
  }
}

function evaluate(runDir: string, names: readonly string[], version: number | null): GateAggregateResult {
  const parts = names.map(name => evaluateGate(runDir, name, version))
  return {
    ok: parts.every(part => part.ok),
    errors: parts.flatMap(part => part.errors.map(error => `${part.name}: ${error}`)),
    parts,
  }
}

/** Evaluate a gate set; every error names the gate that produced it. */
export function runGates(runDir: string, gates: readonly string[], version: number | null = runSchemaVersion(runDir)): GateAggregateResult {
  const parts = gates.flatMap((name): NamedGateResult[] => {
    if (name === 'all' || name === 'full') return evaluate(runDir, GATE_NAMES, version).parts
    return [evaluateGate(runDir, name, version)]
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
  const version = runSchemaVersion(runDir)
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
      if (!CHECKS[name]) throw new Error(`unknown gate: ${gate}`)
    }
    const result = evaluate(runDir, composite, version)
    return {
      gate,
      ...result,
      legacy: result.parts.filter(part => part.legacy).map(part => part.name),
    }
  }
  if (!CHECKS[gate]) throw new Error(`unknown gate: ${gate}`)
  return { gate, ...evaluateGate(runDir, gate, version) }
}
