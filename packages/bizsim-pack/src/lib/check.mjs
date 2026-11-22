import path from 'node:path';
import { caseFiles } from './read.mjs';
import { checkAgentPack } from './gates/agent-pack.mjs';
import { checkAssessment } from './gates/assessment.mjs';
import { checkAuthorize } from './gates/authorize.mjs';
import { checkBasis } from './gates/basis.mjs';
import { checkBrief } from './gates/brief.mjs';
import { checkFinal } from './gates/final.mjs';
import { checkFrame } from './gates/frame.mjs';
import { checkPanel } from './gates/panel.mjs';
import { checkPev } from './gates/pev.mjs';
import { checkPlan } from './gates/plan.mjs';
import { checkRecord, declaredRecordVersion } from './gates/record.mjs';
import { checkReview } from './gates/review.mjs';
import { checkScenario } from './gates/scenario.mjs';
import { checkSources } from './gates/sources.mjs';
import { checkStructure } from './gates/structure.mjs';
import { checkTrace } from './gates/trace.mjs';
import { RUN_SCHEMA_VERSION } from './state.mjs';

const CHECKS = {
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
};

/**
 * The minimum run-contract version each gate needs. A gate absent here applies
 * to every run, including a legacy one. I2–I7 add their gates with a higher
 * version; the value is the run contract version, not a package version.
 */
const GATE_MIN_SCHEMA = {
  record: 1,
  sources: 2,
  frame: 3,
  authorize: 3,
  review: 3,
  plan: 7,
  brief: 9,
};

/** Every gate, in reporting order. `all` and `full` are one alias pair. */
const GATE_NAMES = Object.keys(CHECKS);

export const GATES = [...GATE_NAMES, 'all', 'full'];

const PANEL_RUN_TYPES = ['stress_test', 'decision_review'];

/**
 * True when the gate belongs to the run's contract. A missing state (`null`)
 * does not skip anything: the gate must fail on the missing state, not report
 * a legacy pass.
 */
function gateApplies(gate, version) {
  if (version === null || version === undefined) return true;
  return (GATE_MIN_SCHEMA[gate] ?? 0) <= version;
}

/** The run's contract version; 0 for a legacy run, null when state is absent. */
function runSchemaVersion(runDir) {
  try {
    const state = JSON.parse(caseFiles(runDir).read(path.join(runDir, 'state.json')));
    if (Number.isInteger(state.run_schema_version)) return state.run_schema_version;
    // A version-declaring record means the state lost its version, not that the
    // run is legacy: use the record so the gates run and the mismatch is reported.
    return declaredRecordVersion(runDir) ?? 0;
  } catch {
    return null;
  }
}

/**
 * One table: what every run needs to enter a phase, and what a long run adds.
 * `quick_review` never adds the long lanes; panel and PEV-A only exist for
 * `stress_test` and `decision_review`.
 */
const PHASE_GATES = {
  intake: { all: [] },
  framed: { all: ['frame'] },
  basis: { all: [] },
  simulated: { all: ['basis', 'sources', 'authorize'] },
  reviewed: { all: ['authorize', 'structure', 'brief', 'assessment', 'scenario'], long: ['panel', 'pev'] },
  candidates: { all: ['review'] },
  validated: { all: ['structure', 'pev', 'plan'] },
  closed: { all: ['authorize', 'structure', 'brief', 'record', 'final', 'review'], long: ['panel', 'pev'] },
};

/**
 * The append-only `logs/checks.md` gate strings each phase's rail shows. This is
 * the one vocabulary for the cockpit: `check:<gate>` for a standalone check and
 * `advance:<phase>` for a phase advance, plus the fixed `init`/`publish` rows.
 */
export const PHASE_LOG_GATES = {
  intake: ['init', 'check:frame', 'check:record'],
  framed: ['check:frame', 'advance:framed'],
  basis: ['check:basis', 'check:sources', 'check:authorize', 'advance:basis'],
  simulated: ['check:scenario', 'check:assessment', 'advance:simulated'],
  reviewed: ['check:panel', 'check:pev', 'check:review', 'advance:reviewed'],
  candidates: ['check:plan', 'advance:candidates'],
  validated: ['check:final', 'advance:validated'],
  closed: ['check:final', 'check:brief', 'check:record', 'check:trace', 'publish', 'advance:closed'],
};

/**
 * Gates a run must pass to enter `target`, derived from its run type and the
 * run's contract version. A gate above the version is filtered out; it is not
 * silently passed.
 */
export function phaseGates(runType, target, version = RUN_SCHEMA_VERSION) {
  const row = PHASE_GATES[target];
  if (!row) return [];
  const gates = PANEL_RUN_TYPES.includes(runType) ? [...row.all, ...(row.long ?? [])] : [...row.all];
  return gates.filter((name) => gateApplies(name, version));
}

function legacyResult(name, version) {
  const required = GATE_MIN_SCHEMA[name];
  return {
    name,
    ok: true,
    errors: [],
    legacy: true,
    note: `legacy: skipped ${name} (requires v${required}); this run is v${version}`,
  };
}

function evaluateGate(runDir, name, version) {
  if (!gateApplies(name, version)) return legacyResult(name, version);
  try {
    return { name, ...CHECKS[name](runDir) };
  } catch (error) {
    // A grammar violation is a failed gate with its rule id, not a crash.
    if (error?.name === 'GrammarError') return { name, ok: false, errors: [error.message] };
    // Any other throw is a malformed artifact or a bug: still a failed gate.
    return { name, ok: false, errors: [`gate crashed: ${error.message}`] };
  }
}

function evaluate(runDir, names, version) {
  const parts = names.map((name) => evaluateGate(runDir, name, version));
  return {
    ok: parts.every((part) => part.ok),
    errors: parts.flatMap((part) => part.errors.map((error) => `${part.name}: ${error}`)),
    parts,
  };
}

/** Evaluate a gate set; every error names the gate that produced it. */
export function runGates(runDir, gates, version = runSchemaVersion(runDir)) {
  const parts = gates.flatMap((name) => {
    if (name === 'all' || name === 'full') return evaluate(runDir, GATE_NAMES, version).parts;
    return [{ name, ...runGate(runDir, name) }];
  });
  return {
    ok: parts.every((part) => part.ok),
    errors: parts.flatMap((part) => part.errors.map((error) => `${part.name}: ${error}`)),
    parts,
    legacy: parts.filter((part) => part.legacy).map((part) => part.name),
  };
}

export function runGate(runDir, gate) {
  const version = runSchemaVersion(runDir);
  if (gate === 'all' || gate === 'full') {
    const result = evaluate(runDir, GATE_NAMES, version);
    return {
      gate,
      ...result,
      legacy: result.parts.filter((part) => part.legacy).map((part) => part.name),
    };
  }
  if (!CHECKS[gate]) throw new Error(`unknown gate: ${gate}`);
  return { gate, ...evaluateGate(runDir, gate, version) };
}
