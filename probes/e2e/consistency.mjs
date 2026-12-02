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
import { buildProjection } from '../../packages/bizsim-pack/src/cockpit/projection.mjs';
import { DECISION_OPTIONS, decisionRejection } from '../../packages/bizsim-pack/src/lib/ledger.mjs';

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

/**
 * The oracle: does this projection agree with what the state writer would accept?
 * Exported so its own rule can be tested against a hand-built projection.
 * @param {string} runDir
 * @param {Record<string, unknown>} state
 * @param {Record<string, unknown>} projection
 * @returns {string[]}
 */
export function oracleProblems(runDir, state, projection) {
  const problems = [];
  const hitl = projection?.ask?.hitl ?? null;
  const refusals = refusalsOf(projection);
  const status = String(state.status ?? '');

  // A terminally blocked run must never look answerable.
  if (status === 'blocked' && !hitlIsTerminal(hitl) && refusals.length === 0) {
    problems.push(
      `status=blocked but projection offers ${hitl ? `hitl.type=${hitl.type}` : 'no hitl'} and no refusal`,
    );
  }
  // A closed run must not ask for a decision.
  if ((status === 'closed' || state.phase === 'closed') && hitl) {
    problems.push(`run is closed but projection offers hitl.type=${hitl.type}`);
  }
  // The projection may only offer what the writer would accept. This is the same
  // predicate the projection consults, so the oracle cannot drift from it.
  if (hitl && hitl.type !== 'blocked' && writerAccepts(runDir, state, hitl.type).length === 0) {
    problems.push(`projection offers hitl.type=${hitl.type} but the writer refuses every option`);
  }
  // The projected run must be the run we asked for.
  const projectedId = projection?.run?.id ?? null;
  if (projectedId && state.run_id && projectedId !== state.run_id) {
    problems.push(`projection run.id=${projectedId} but state.run_id=${state.run_id}`);
  }
  return problems;
}

function judge(runDir) {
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
  const hitl = projection?.ask?.hitl ?? null;
  return {
    name,
    status: String(state.status ?? ''),
    phase: state.phase,
    hitl: hitl ? hitl.type : null,
    refusals: refusalsOf(projection),
    problems: oracleProblems(runDir, state, projection),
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
