/**
 * The phase-gate table and its version filter.
 *
 * Kept in its own module so the structure gate can compare CURRENT.md's
 * `- Gate:` line against the same table `bsim advance` enforces without
 * importing the registry that owns every gate (an import cycle).
 */
import { RUN_SCHEMA_VERSION } from '../state-core.ts'

/** The run types that carry the panel and PEV lanes. */
const PANEL_RUN_TYPES = ['stress_test', 'decision_review']

/**
 * The minimum run-contract version each gate needs. A gate absent here applies
 * to every run, including a legacy one. I2–I7 add their gates with a higher
 * version; the value is the run contract version, not a package version.
 */
export const GATE_MIN_SCHEMA: Readonly<Record<string, number>> = {
  record: 1,
  sources: 2,
  frame: 3,
  authorize: 3,
  review: 3,
  plan: 7,
  brief: 9,
}

/**
 * True when the gate belongs to the run's contract. A missing state (`null`)
 * does not skip anything: the gate must fail on the missing state, not report
 * a legacy pass.
 */
export function gateApplies(gate: string, version: number | null | undefined): boolean {
  if (version === null || version === undefined) return true
  const min = Object.hasOwn(GATE_MIN_SCHEMA, gate) ? (GATE_MIN_SCHEMA[gate] ?? 0) : 0
  return min <= version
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
 * Gates a run must pass to enter `target`, derived from its run type and the
 * run's contract version. A gate above the version is filtered out; it is not
 * silently passed.
 */
export function phaseGates(runType: string, target: string, version: number | null = RUN_SCHEMA_VERSION): string[] {
  const row = Object.hasOwn(PHASE_GATES, target) ? PHASE_GATES[target] : undefined
  if (!row) return []
  const gates = PANEL_RUN_TYPES.includes(runType) ? [...row.all, ...(row.long ?? [])] : [...row.all]
  return gates.filter(name => gateApplies(name, version))
}
