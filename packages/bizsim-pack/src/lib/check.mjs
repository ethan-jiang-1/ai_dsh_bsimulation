import { checkAssessment } from './gates/assessment.mjs';
import { checkBasis } from './gates/basis.mjs';
import { checkFinal } from './gates/final.mjs';
import { checkPanel } from './gates/panel.mjs';
import { checkPev } from './gates/pev.mjs';
import { checkScenario } from './gates/scenario.mjs';
import { checkStructure } from './gates/structure.mjs';
import { checkTrace } from './gates/trace.mjs';

export const GATES = ['structure', 'basis', 'assessment', 'scenario', 'panel', 'pev', 'final', 'trace', 'all', 'full'];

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
  if (gate === 'all') {
    const names = ['structure', 'basis', 'assessment'];
    const parts = names.map((name) => ({ name, ...CHECKS[name](runDir) }));
    return { gate, ok: parts.every((part) => part.ok), errors: parts.flatMap((part) => part.errors.map((error) => `${part.name}: ${error}`)) };
  }
  if (gate === 'full') {
    const parts = Object.keys(CHECKS).map((name) => ({ name, ...CHECKS[name](runDir) }));
    return { gate, ok: parts.every((part) => part.ok), errors: parts.flatMap((part) => part.errors.map((error) => `${part.name}: ${error}`)) };
  }
  if (!CHECKS[gate]) throw new Error(`unknown gate: ${gate}`);
  return { gate, ...CHECKS[gate](runDir) };
}
