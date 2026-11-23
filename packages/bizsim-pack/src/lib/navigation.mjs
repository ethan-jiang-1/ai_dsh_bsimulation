import path from 'node:path';
import { comparisonSet, latestDecision, retryExhausted } from './decisions.mjs';
import { sectionBody } from './md.mjs';
import { postureSummary } from './posture.mjs';
import { caseFiles, finalFile } from './read.mjs';

const PANEL_RUN_TYPES = ['stress_test', 'decision_review'];

/** Top-level case paths the static README map must cover. */
export const CASE_MAP_PATHS = [
  'AGENTS.md',
  'README.md',
  'CURRENT.md',
  'RUN.md',
  'RUN_RECORD.md',
  'state.json',
  'reference/',
  'NODES.md',
  'method-library.md',
  'question-patterns.md',
  'input/',
  'frame/',
  'basis/',
  'scenarios/',
  'work/',
  'research/',
  'panel/',
  'assessment/',
  'candidates/',
  'pev/',
  'deliverables/',
  'decisions/',
  'human/',
  'logs/',
  'history/',
  'journal.md',
  'TRACE.md',
  'bin/',
];

const STATUS_LABEL = {
  draft_by_agent: 'agent working',
  human_review_needed: 'waiting for a human decision',
  accepted_working_view: 'accepted working view (published)',
  closed_unpublished: 'closed, awaiting publish',
  blocked: 'blocked',
  superseded: 'superseded',
};

const SKILL = {
  intake: 'intake',
  framed: 'basis',
  basis: 'basis',
  simulated: 'simulate',
  reviewed: null,
  candidates: 'candidate',
  validated: 'deliver',
  closed: 'deliver',
};

/** The route/disposition facts the resolver reads from one case. */
export function readCompassFacts(runDir) {
  return {
    reviewRoute: latestDecision(runDir, 'review_route', ['reviewed'])?.option ?? null,
    candidateDisposition: latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])?.option ?? null,
  };
}

/**
 * One entry skill for one reachable state, or null. Pure: the caller supplies
 * the state and the recorded review facts.
 */
export function phaseSkill(state, facts = {}) {
  if (state.status === 'blocked' || state.status === 'superseded') return null;
  if (state.phase === 'reviewed') {
    const route = facts.reviewRoute ?? null;
    if (route === 'finalize') return 'deliver';
    if (route === 'stop') return null;
    if (route === 'candidates') return facts.candidateDisposition ? 'deliver' : 'candidate';
    return 'synthesize';
  }
  if (state.phase === 'closed') return state.status === 'accepted_working_view' ? null : 'deliver';
  return SKILL[state.phase] ?? null;
}

/** True when the confirmed comparison set has used up its retry budget. */
function routeExhausted(runDir) {
  const members = comparisonSet(runDir);
  return members !== null && retryExhausted(runDir, members);
}

function statusLabel(status) {
  return STATUS_LABEL[status] ?? status;
}

/** One-line next action for the compass. */
export function nextAction(state, facts = {}) {
  if (facts.routeExhausted) {
    return 'The candidate route is terminal-blocked (retry cap exhausted): record no H2 or FINAL; hand off to human review or start a new case.';
  }
  if (state.status === 'blocked') return 'Record block_disposition block|resume|supersede.';
  if (state.status === 'superseded') return 'Terminal; no further action.';
  if (state.phase === 'intake') {
    return 'H0: fill frame/GOAL.md, write the question in RUN.md, record frame_run confirm; advance to framed.';
  }
  if (state.phase === 'framed') return 'Build the Simulation Basis (B-* rows, gaps, routes); then advance to basis.';
  if (state.phase === 'basis') {
    return 'Record basis_authorize approve with `./bin/bsim digest`; then advance to simulated.';
  }
  if (state.phase === 'simulated') {
    return 'Continue analysis, red team, panel, and PEV-A; when complete load synthesize, write the assessment, and advance to reviewed.';
  }
  if (state.phase === 'candidates') {
    return Number.isInteger(state.comparison_round) && state.comparison_round >= 1
      ? `Run PEV-C for every confirmed set member (comparison round ${state.comparison_round}); the gate needs a current-round pass for each; then advance to validated.`
      : 'Run PEV-C on the active candidate; then advance to validated.';
  }
  if (state.phase === 'validated') return 'H2: record candidate_disposition; write FINAL; then advance to closed.';
  if (state.phase === 'closed') {
    return state.status === 'accepted_working_view'
      ? 'Published and accepted; done.'
      : 'Present FINAL and run `./bin/bsim publish`.';
  }
  if (state.phase === 'reviewed') {
    const route = facts.reviewRoute ?? null;
    if (!route) return 'Record review_route finalize|candidates|stop; load synthesize if the assessment is not written.';
    if (route === 'stop') return 'Stopped at H1; no further action.';
    if (route === 'finalize' || facts.candidateDisposition) {
      return 'H2: record candidate_disposition; write FINAL; then advance to closed.';
    }
    return 'Select/build the candidate and run PEV-C; then advance to validated.';
  }
  return 'No next action defined.';
}

/**
 * The gate set for the next meaningful transition. `target` is null when the
 * next step is a decision rather than an advance.
 */
export function nextGate(state) {
  if (state.status === 'blocked' || state.status === 'superseded') return { target: null, gates: [] };
  const long = PANEL_RUN_TYPES.includes(state.run_type);
  const panelPev = long ? ['panel', 'pev'] : [];
  if (state.phase === 'intake') return { target: 'framed', gates: ['frame'] };
  if (state.phase === 'framed') return { target: 'basis', gates: [] };
  if (state.phase === 'basis') return { target: 'simulated', gates: ['basis', 'sources', 'authorize'] };
  if (state.phase === 'simulated') {
    return { target: 'reviewed', gates: ['authorize', 'structure', 'assessment', 'scenario', ...panelPev] };
  }
  if (state.phase === 'candidates') return { target: 'validated', gates: ['structure', 'pev', 'plan'] };
  if (state.phase === 'validated') {
    return { target: 'closed', gates: ['authorize', 'structure', 'record', 'final', 'review', ...panelPev] };
  }
  if (state.phase === 'reviewed') {
    // The caller renders the decision branch; without facts, no advance gate.
    return { target: null, gates: [] };
  }
  return { target: null, gates: [] };
}

/** The gate set for a reviewed state, once its route is known. */
function reviewedGate(state, facts = {}) {
  if (state.status === 'blocked' || state.status === 'superseded') return { target: null, gates: [] };
  const long = PANEL_RUN_TYPES.includes(state.run_type);
  const panelPev = long ? ['panel', 'pev'] : [];
  if (facts.reviewRoute === 'stop') return { target: null, gates: [] };
  if (facts.reviewRoute === 'finalize' || facts.candidateDisposition) {
    return { target: 'closed', gates: ['authorize', 'structure', 'record', 'final', 'review', ...panelPev] };
  }
  if (facts.reviewRoute === 'candidates') return { target: 'candidates', gates: ['review'] };
  return { target: null, gates: [] };
}

/** The exact H0 question from RUN.md, or the pending marker. */
/** The decision question, or null when the run cannot answer (unreadable state). */
export function readQuestionSafe(runDir) {
  try {
    return readQuestion(runDir);
  } catch (error) {
    if (error?.name === 'GrammarError' || error?.name === 'SyntaxError'
      || error?.code === 'ENOENT' || error?.code === 'ENOTDIR' || error?.code === 'EISDIR' || error?.code === 'EACCES') {
      return null;
    }
    throw error;
  }
}

export function readQuestion(runDir) {
  const file = path.join(runDir, 'RUN.md');
  const files = caseFiles(runDir);
  if (!files.exists(file)) return '(H0 pending)';
  const confirmation = latestDecision(runDir, 'frame_run', ['intake']);
  if (confirmation?.option !== 'confirm') return '(H0 pending)';
  const body = sectionBody(files.read(file), 'Decision question');
  if (!body) return '(H0 pending)';
  const text = body.replace(/\s+/g, ' ').trim();
  if (!text || /^(TBD in H0\.?|<.*>)$/i.test(text)) return '(H0 pending)';
  return text;
}

/** Derived case compass; never authority; never a second writer. */
export function deriveCompass(runDir, state = null) {
  const files = caseFiles(runDir);
  const current = state ?? JSON.parse(files.read(path.join(runDir, 'state.json')));
  let facts = { reviewRoute: null, candidateDisposition: null, routeExhausted: false };
  try {
    facts = { ...readCompassFacts(runDir), routeExhausted: routeExhausted(runDir) };
  } catch {
    /* a malformed ledger must not block regenerating the compass */
  }
  const skill = phaseSkill(current, facts);
  const action = nextAction(current, facts);
  const gate = current.phase === 'reviewed' ? reviewedGate(current, facts) : nextGate(current);
  const finalState = finalFile(runDir).isFile ? 'exists' : 'not yet';
  const language = ['zh', 'en'].includes(current.language) ? current.language : 'zh';
  const gateText = gate.target
    ? `${gate.target}: ${gate.gates.length ? gate.gates.map((name) => `\`${name}\``).join(' + ') : 'none'}`
    : 'none (decision step; see `reference/PHASES.md`)';
  return [
    `# CASE — ${current.run_id}`,
    '',
    '> Derived compass. Do not edit. Regenerate with `bsim status` or `bsim advance`.',
    '',
    '## Question',
    '',
    readQuestionSafe(runDir) ?? '(H0 pending)',
    '',
    '## Where this is',
    '',
    `- phase: ${current.phase}`,
    `- status: ${statusLabel(current.status)} (${current.status})`,
    `- run_type: ${current.run_type}`,
    `- posture: ${postureSummary(runDir)}`,
    `- language: ${language}`,
    `- iteration: ${current.iteration}`,
    `- schema: ${current.run_schema_version ?? 'legacy'}`,
    `- active_decision: ${current.active_decision ?? 'none'}`,
    `- active_candidate: ${current.active_candidate ?? 'none'}`,
    '',
    '## Next',
    '',
    `- Entry skill: ${skill ? `\`${skill}\`` : 'none'}`,
    `- ${action}`,
    `- Gate: ${gateText}`,
    `- FINAL: \`deliverables/FINAL.md\` (${finalState})`,
    '',
    '## Read budget',
    '',
    'L0 is this compass plus the injected AGENTS chain. Do not scan the tree; load the',
    'named skill and read only its files. If lost, read `README.md` or',
    '`reference/PHASES.md`.',
    '',
  ].join('\n');
}
