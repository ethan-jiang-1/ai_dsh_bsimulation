#!/usr/bin/env node
/**
 * Cross-surface consistency probe: does the read-only projection agree with the
 * state the single writer recorded?
 *
 * This is an on-demand diagnostic, not a gate. It reads `runs/<case>/state.json`
 * and the host's own projection reader for every case under a workspace, then
 * asserts the invariants a UI consumer relies on. It needs no browser, no model,
 * and no running host, so it is cheap enough to run on every exploratory session
 * and to diff before/after a product change.
 *
 * Why it exists: a run whose `status` is terminal-blocked must not be projected as
 * a fresh H2, a closed run must not ask anything, and a run whose brief is
 * unreadable must say so instead of rendering a confident call. Those are exactly
 * the surfaces where "the page looked fine" hides a wrong answer.
 *
 * Usage:
 *   node probes/e2e/consistency.mjs --workspace <dir> [--json] [--only <case>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildProcessDetail } from '../../packages/bizsim-pack/src/cockpit/process.mjs';
import { buildProjection } from '../../packages/bizsim-pack/src/cockpit/projection.mjs';
import { comparisonSet, DECISION_PHASES, decisionNoteValue, iterationNumber, latestDecision, retryExhausted } from '../../packages/bizsim-pack/src/lib/decisions.mjs';
import { basisDigest } from '../../packages/bizsim-pack/src/lib/digest.mjs';
import { DECISION_OPTIONS, decisionRejection } from '../../packages/bizsim-pack/src/lib/ledger.mjs';
import { validationVerdict } from '../../packages/bizsim-pack/src/lib/md.mjs';
import { caseFiles, readJsonObject } from '../../packages/bizsim-pack/src/lib/read.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const argv = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] ?? fallback : fallback;
};
const has = (name) => argv.includes(name);

if (has('--help') || has('-h')) {
  console.log(`consistency.mjs — projection vs state.json for every case in a workspace

  --workspace <dir>   project workspace holding runs/ (default runtime/default-bsim-workspace)
  --only <case>       restrict to one case directory name
  --json              machine-readable result on stdout
  --help

Exit 0 when every case agrees, 1 on the first class of disagreement found.`);
  process.exit(0);
}

const hitlIsTerminal = (hitl) => Boolean(hitl) && hitl.type === 'blocked';
const writerAccepts = (runDir, state, type) => (DECISION_OPTIONS[type] ?? [])
  .filter((option) => decisionRejection(runDir, state, type, option) === null);
const refusalsOf = (projection) => (Array.isArray(projection?.process?.refusals) ? projection.process.refusals : []);

function validPanelVerdictCount(runDir) {
  const dir = path.join(runDir, 'panel/verdicts');
  if (!fs.existsSync(dir)) return 0;
  let valid = 0;
  for (const name of fs.readdirSync(dir).filter((entry) => entry.endsWith('.json'))) {
    if (readJsonObject(runDir, path.join('panel/verdicts', name)).ok) valid += 1;
  }
  return valid;
}

/**
 * Independent PEV active-lane inspector (never shares projection's selector):
 * returns the first active lane whose newest `iter-<n>/VALIDATE.md` is not `pass`,
 * or null when every active lane's newest iteration passes.
 */
function findFailingActivePevLane(runDir, state, members) {
  const candidateIds = members && members.length > 0
    ? members
    : (state?.active_candidate ? [state.active_candidate] : []);
  const lanes = [
    ...candidateIds.map((id) => ({ dir: path.join(runDir, 'candidates', id, 'pev/c'), label: `candidates/${id}/pev/c` })),
    { dir: path.join(runDir, 'pev/c'), label: 'pev/c' },
    { dir: path.join(runDir, 'pev/a'), label: 'pev/a' },
  ];
  for (const lane of lanes) {
    if (!fs.existsSync(lane.dir)) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(lane.dir)
        .map((name) => ({ name, num: iterationNumber(name) }))
        .filter((entry) => entry.num !== null)
        .sort((left, right) => Number(left.num) - Number(right.num));
    } catch {
      continue;
    }
    if (entries.length === 0) continue;
    const newest = entries[entries.length - 1];
    const validateFile = path.join(lane.dir, newest.name, 'VALIDATE.md');
    let verdict = null;
    try {
      if (fs.existsSync(validateFile) && fs.statSync(validateFile).isFile()) {
        verdict = validationVerdict(fs.readFileSync(validateFile, 'utf8'));
      }
    } catch {
      verdict = 'unreadable';
    }
    if (verdict !== 'pass') return { label: lane.label, iteration: newest.name, verdict };
  }
  return null;
}

const OPTIONAL_DECISION_TYPES = new Set(['research_approve']);
const MANDATORY_CHECKPOINT_ORDER = [
  'frame_run',
  'basis_authorize',
  'review_route',
  'candidate_selection',
  'candidate_disposition',
];

function checkpointDueReason(runDir, type, allowedPhases) {
  const latest = latestDecision(runDir, type, allowedPhases);
  if (!latest) return `unanswered ${type}`;
  if (type === 'frame_run') {
    return latest.option === 'revise' ? 'frame_run=revise' : null;
  }
  if (type === 'candidate_selection') {
    return latest.option === 'revise' || latest.option === 'build_alternatives'
      ? `candidate_selection=${latest.option}`
      : null;
  }
  if (type === 'basis_authorize') {
    if (latest.option === 'revise') return 'basis_authorize=revise';
    if (latest.option !== 'approve') return null;
    try {
      const files = caseFiles(runDir);
      const mdKind = files.kind('basis/BASIS.md');
      const jsonKind = files.kind('basis/basis.json');
      if (mdKind === 'missing' || jsonKind === 'missing') return 'missing basis artifact for basis_authorize';
      if (mdKind !== 'file' || jsonKind !== 'file') return null;
      const expected = basisDigest(runDir);
      if (decisionNoteValue(latest.note, 'basis_digest') !== expected) {
        return 'stale basis_authorize digest';
      }
      return null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Writer-derived HITL completeness: traverse `DECISION_PHASES` x `DECISION_OPTIONS`
 * x `decisionRejection` to determine the next mandatory human checkpoint that the
 * state writer accepts and that no confirmed advancing row satisfies yet.
 * Callers must also check retry-cap exhaustion before demanding a non-blocked HITL.
 */
export function expectedPendingHitl(runDir, state) {
  const status = String(state?.status ?? '');
  const phase = String(state?.phase ?? '');
  if (['blocked', 'superseded', 'closed'].includes(status) || phase === 'closed') return null;
  const orderedTypes = [
    ...MANDATORY_CHECKPOINT_ORDER.filter((type) => Object.hasOwn(DECISION_PHASES, type)),
    ...Object.keys(DECISION_PHASES).filter(
      (type) => !MANDATORY_CHECKPOINT_ORDER.includes(type) && !OPTIONAL_DECISION_TYPES.has(type),
    ),
  ];
  for (const type of orderedTypes) {
    const allowedPhases = DECISION_PHASES[type] ?? [];
    if (!allowedPhases.includes(phase)) continue;
    // At `candidates`, `candidate_selection` is only optional comparison-set reconfirmation.
    if (type === 'candidate_selection' && phase === 'candidates') continue;
    // At `reviewed`, `candidate_selection` belongs exclusively to the `candidates` route.
    if (type === 'candidate_selection' && phase === 'reviewed') {
      const route = latestDecision(runDir, 'review_route', DECISION_PHASES.review_route);
      if (route?.option !== 'candidates') continue;
    }
    if (writerAccepts(runDir, state, type).length === 0) continue;
    const reason = checkpointDueReason(runDir, type, allowedPhases);
    if (reason) return { type, reason };
  }
  return null;
}

/**
 * The oracle: does this projection agree with what the state writer and gates
 * would accept? Exported so its own rules can be tested against known-bad
 * projections without self-proving.
 * @param {string} runDir
 * @param {Record<string, any>} state
 * @param {Record<string, any>} projection
 * @param {Record<string, any> | null} [processDetail]
 * @returns {string[]}
 */
export function oracleProblems(runDir, state, projection, processDetail = null) {
  const problems = [];
  const hitl = projection?.ask?.hitl ?? null;
  const refusals = refusalsOf(projection);
  const status = String(state.status ?? '');
  const phase = String(state.phase ?? '');

  // A terminally blocked run must never look answerable.
  if (status === 'blocked' && !hitlIsTerminal(hitl) && refusals.length === 0) {
    problems.push(
      `status=blocked but projection offers ${hitl ? `hitl.type=${hitl.type}` : 'no hitl'} and no refusal`,
    );
  }
  // A closed run must not ask for a decision.
  if ((status === 'closed' || phase === 'closed') && hitl) {
    problems.push(`run is closed but projection offers hitl.type=${hitl.type}`);
  }
  // A stop refusal must never coexist with an answerable HITL ask.
  if (refusals.some((line) => /review_route:\s*stop/i.test(line)) && hitl && hitl.type !== 'blocked') {
    problems.push(`projection contradicts review_route: stop refusal by offering hitl.type=${hitl.type}`);
  }
  // An exhausted candidate route at reviewed|candidates|validated must project blocked HITL + refusal.
  let members = null;
  try {
    members = comparisonSet(runDir);
  } catch {
    members = null;
  }
  const exhausted = members !== null && retryExhausted(runDir, members);
  if (exhausted && status !== 'superseded' && ['reviewed', 'candidates', 'validated'].includes(phase)) {
    if (!hitlIsTerminal(hitl)) {
      problems.push(`retry cap exhausted at phase=${phase} but projection offers ${hitl ? `hitl.type=${hitl.type}` : 'no hitl'} instead of blocked`);
    }
    if (refusals.length === 0) {
      problems.push(`retry cap exhausted at phase=${phase} but process.refusals is empty`);
    }
  }
  // The projection may only offer what the writer would accept.
  if (hitl && hitl.type !== 'blocked' && writerAccepts(runDir, state, hitl.type).length === 0) {
    problems.push(`projection offers hitl.type=${hitl.type} but the writer refuses every option`);
  }
  // Writer-derived completeness: every active run with a mandatory writer-acceptable
  // checkpoint not yet satisfied by a confirmed advancing row must project that HITL.
  if (!['blocked', 'superseded', 'closed'].includes(status) && !exhausted && phase !== 'closed') {
    try {
      const expected = expectedPendingHitl(runDir, state);
      if (expected && hitl?.type !== expected.type) {
        problems.push(
          `${expected.reason} at ${phase} requires pending ${expected.type} HITL (got ${hitl?.type ?? 'null'})`,
        );
      }
    } catch {
      /* unreadable ledger/basis is surfaced via projection.errors */
    }
  }
  // PEV validation projection and process detail must not claim pass when any active lane's newest iteration fails.
  if (state.run_type !== 'quick_review' && (projection?.reliability?.validation?.state === 'pass' || processDetail?.pev?.verdict === 'pass')) {
    const failingLane = findFailingActivePevLane(runDir, state, members);
    if (failingLane) {
      problems.push(`projection/process PEV claims pass but ${failingLane.label}/${failingLane.iteration} verdict is ${failingLane.verdict ?? 'missing'}`);
    }
  }
  // Panel reliability must not claim ok when zero verdict JSON files parse cleanly.
  if (state.run_type !== 'quick_review' && projection?.reliability?.panel?.state === 'ok') {
    const validSeats = validPanelVerdictCount(runDir);
    if (validSeats === 0) {
      problems.push('projection reliability.panel claims ok with 0 valid verdict JSON files');
    }
  }
  // Superseded runs must never render an active/current phase in detail=process.
  if (status === 'superseded' && Array.isArray(processDetail?.phases)) {
    const activePhase = processDetail.phases.find((p) => p.stage === 'active' || p.state === 'current');
    if (activePhase) {
      problems.push(`status=superseded but detail=process phase ${activePhase.id} is ${activePhase.state}/${activePhase.stage}`);
    }
  }
  // The projected run must be the run we asked for.
  const projectedId = projection?.run?.id ?? null;
  if (projectedId && state.run_id && projectedId !== state.run_id) {
    problems.push(`projection run.id=${projectedId} but state.run_id=${state.run_id}`);
  }
  return problems;
}

export function judge(runDir) {
  const name = path.basename(runDir);
  let state;
  try {
    state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  } catch (error) {
    return { name, problems: [`state.json unreadable: ${error.message}`], state: null };
  }
  let projection;
  try {
    projection = buildProjection(runDir);
  } catch (error) {
    return { name, problems: [`projection threw: ${error.message}`], state };
  }
  let processDetail = null;
  try {
    processDetail = buildProcessDetail(runDir, state);
  } catch (error) {
    return { name, problems: [`process detail threw: ${error.message}`], state };
  }
  const hitl = projection?.ask?.hitl ?? null;
  return {
    name,
    status: String(state.status ?? ''),
    phase: state.phase,
    hitl: hitl ? hitl.type : null,
    refusals: refusalsOf(projection),
    problems: oracleProblems(runDir, state, projection, processDetail),
  };
}

function main() {
  const workspace = path.resolve(flag('--workspace', path.join(ROOT, 'runtime/default-bsim-workspace')));
  const runsDir = path.join(workspace, 'runs');
  const only = flag('--only');
  if (!fs.existsSync(runsDir)) {
    console.error(`consistency: ${path.relative(ROOT, runsDir)} does not exist`);
    process.exit(2);
  }
  const all = fs.readdirSync(runsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .filter((entry) => fs.existsSync(path.join(runsDir, entry.name, 'state.json')))
    .map((entry) => entry.name)
    .filter((name) => !only || name === only)
    .sort();
  
  if (all.length === 0) {
    console.error(`consistency: no case bundles under ${path.relative(ROOT, runsDir)}`);
    process.exit(2);
  }
  
  const results = all.map((name) => judge(path.join(runsDir, name)));
  const failing = results.filter((result) => result.problems.length > 0);
  
  if (has('--json')) {
    console.log(JSON.stringify({ workspace, cases: results, failing: failing.length }, null, 2));
  } else {
    for (const result of results) {
      const label = `${result.name} [${result.status ?? '?'}${result.phase ? `/${result.phase}` : ''}] hitl=${result.hitl ?? '-'}`;
      if (result.problems.length === 0) {
        console.log(`ok   ${label}`);
        continue;
      }
      console.log(`FAIL ${label}`);
      for (const problem of result.problems) console.log(`       ${problem}`);
    }
    console.log(`\n${results.length - failing.length}/${results.length} cases agree with their state.json`);
  }
  process.exit(failing.length === 0 ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
