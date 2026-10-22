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

const PHASE_GATES = {
  intake: [],
  framed: [],
  basis: [],
  simulated: ['basis'],
  reviewed: ['structure', 'assessment', 'scenario'],
  candidates: [],
  validated: ['structure', 'pev'],
  closed: ['structure', 'final'],
};

/** Gates a run must pass to enter `target`, derived from its run type. */
export function phaseGates(runType, target) {
  const gates = [...(PHASE_GATES[target] ?? [])];
  if ((target === 'reviewed' || target === 'closed') && PANEL_RUN_TYPES.includes(runType)) {
    gates.push('panel', 'pev');
  }
  return gates;
}

function evaluate(runDir, names) {
  const parts = names.map((name) => ({ name, ...CHECKS[name](runDir) }));
  return {
    ok: parts.every((part) => part.ok),
    errors: parts.flatMap((part) => part.errors.map((error) => `${part.name}: ${error}`)),
    parts,
  };
}

/** Evaluate a gate set; every error names the gate that produced it. */
export function runGates(runDir, gates) {
  const parts = gates.map((name) => ({ name, ...runGate(runDir, name) }));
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
  return { gate, ...CHECKS[gate](runDir) };
}
