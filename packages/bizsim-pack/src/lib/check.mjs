import { checkAssessment } from './gates/assessment.mjs';
import { checkBasis } from './gates/basis.mjs';
import { checkFinal } from './gates/final.mjs';
import { checkPanel } from './gates/panel.mjs';
import { checkPev } from './gates/pev.mjs';
import { checkScenario } from './gates/scenario.mjs';
import { checkStructure } from './gates/structure.mjs';
import { checkTrace } from './gates/trace.mjs';

const CHECKS = {
  structure: checkStructure,
  basis: checkBasis,
  assessment: checkAssessment,
  scenario: checkScenario,
  panel: checkPanel,
  pev: checkPev,
  final: checkFinal,
  trace: checkTrace,
};

/** Every gate, in reporting order. `all` and `full` are one alias pair. */
const GATE_NAMES = Object.keys(CHECKS);

export const GATES = [...GATE_NAMES, 'all', 'full'];

const PANEL_RUN_TYPES = ['stress_test', 'decision_review'];

/**
 * One table: what every run needs to enter a phase, and what a long run adds.
 * `quick_review` never adds the long lanes; panel and PEV-A only exist for
 * `stress_test` and `decision_review`.
 */
const PHASE_GATES = {
  intake: { all: [] },
  framed: { all: [] },
  basis: { all: [] },
  simulated: { all: ['basis'] },
  reviewed: { all: ['structure', 'assessment', 'scenario'], long: ['panel', 'pev'] },
  candidates: { all: [] },
  validated: { all: ['structure', 'pev'] },
  closed: { all: ['structure', 'final'], long: ['panel', 'pev'] },
};

/** Gates a run must pass to enter `target`, derived from its run type. */
export function phaseGates(runType, target) {
  const row = PHASE_GATES[target];
  if (!row) return [];
  return PANEL_RUN_TYPES.includes(runType) ? [...row.all, ...(row.long ?? [])] : [...row.all];
}

function evaluateGate(runDir, name) {
  try {
    return { name, ...CHECKS[name](runDir) };
  } catch (error) {
    // A malformed artifact is a failed gate, not a CLI crash: the caller still
    // gets a result, prints it, and can append one audit row.
    return { name, ok: false, errors: [`gate crashed: ${error.message}`] };
  }
}

function evaluate(runDir, names) {
  const parts = names.map((name) => evaluateGate(runDir, name));
  return {
    ok: parts.every((part) => part.ok),
    errors: parts.flatMap((part) => part.errors.map((error) => `${part.name}: ${error}`)),
    parts,
  };
}

/** Evaluate a gate set; every error names the gate that produced it. */
export function runGates(runDir, gates) {
  const parts = gates.flatMap((name) => {
    if (name === 'all' || name === 'full') return evaluate(runDir, GATE_NAMES).parts;
    return [{ name, ...runGate(runDir, name) }];
  });
  return {
    ok: parts.every((part) => part.ok),
    errors: parts.flatMap((part) => part.errors.map((error) => `${part.name}: ${error}`)),
    parts,
  };
}

export function runGate(runDir, gate) {
  if (gate === 'all' || gate === 'full') {
    return { gate, ...evaluate(runDir, GATE_NAMES) };
  }
  if (!CHECKS[gate]) throw new Error(`unknown gate: ${gate}`);
  return { gate, ...evaluateGate(runDir, gate) };
}
