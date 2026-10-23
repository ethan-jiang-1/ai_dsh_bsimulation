import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { basisDigest, planDigest } from '../../packages/bizsim-pack/src/lib/digest.mjs';
import { V9_FINAL_SECTIONS } from '../../packages/bizsim-pack/src/lib/gates/final.mjs';
import { latestDecision } from '../../packages/bizsim-pack/src/lib/ledger.mjs';
import { ROOT, BP } from './paths.mjs';
import { briefBlock, ensureBrief } from './brief.mjs';

export { ROOT, BP };
export const CLI = path.join(ROOT, 'packages/bizsim-pack/scripts/bsim/cli.mjs');

/** Fresh run bundle in a temp dir. The caller may leave it behind. */
export function freshRun({ type = 'quick_review' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-fixture-'));
  const runDir = path.join(root, 'run');
  initRun({ runDir, bpPath: BP, runType: type });
  return runDir;
}

export function writeBasis(runDir, rows = [defaultBasisRow()]) {
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true });
  const bpSha = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')).bp_sha256;
  const header = [
    '| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | route_or_revisit | frame_ref |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ];
  const body = rows.map((row) => `| ${row.join(' | ')} |`);
  fs.writeFileSync(
    path.join(runDir, 'basis/BASIS.md'),
    [
      '# Simulation Basis',
      '',
      '## Basis Items',
      '',
      ...header,
      ...body,
      '',
      '## Readiness Summary',
      '',
      '| readiness_class | basis_refs | safe_summary | route_or_revisit |',
      '|---|---|---|---|',
      '| decision_critical | B-001 | priced seats | none |',
      '',
      '## Sources',
      '',
      '| source_id | kind | locator | owner | sha256 | readiness | sensitivity | note |',
      '|---|---|---|---|---|---|---|---|',
      `| SRC-1 | bp | input/BP.md | lead | ${bpSha} | evidence_ready | internal | fixture BP |`,
      '',
      '## Coverage',
      '',
      '| item | requirement | state | route |',
      '|---|---|---|---|',
      '| pricing | required | available | none |',
      '',
    ].join('\n'),
    'utf8',
  );
  fs.writeFileSync(
    path.join(runDir, 'basis/sources.json'),
    `${JSON.stringify({
      schema: 1,
      sources: [{
        source_id: 'SRC-1',
        kind: 'bp',
        locator: 'input/BP.md',
        owner: 'lead',
        sha256: bpSha,
        readiness: 'evidence_ready',
        sensitivity: 'internal',
        note: 'fixture BP',
      }],
    }, null, 2)}\n`,
    'utf8',
  );
  const keys = ['basis_id', 'role', 'source_ref', 'value_kind', 'value', 'unit', 'time_scope', 'materiality', 'use_mode', 'status', 'confidence', 'route_or_revisit', 'frame_ref'];
  fs.writeFileSync(
    path.join(runDir, 'basis/basis.json'),
    `${JSON.stringify({ schema_version: 1, items: rows.map((row) => Object.fromEntries(keys.map((key, index) => [key, row[index] ?? '']))) }, null, 2)}\n`,
    'utf8',
  );
}

export function defaultBasisRow(id = 'B-001') {
  return [id, 'bp_number', 'SRC-1', 'number', '120', 'EUR/seat/year', 'month 1-12', 'decision_critical', 'base', 'usable', 'medium', 'none', ''];
}

export function writeAssessment(runDir, rows = [defaultDecisionRow()]) {
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true });
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  fs.writeFileSync(
    path.join(runDir, 'assessment/ASSESSMENT.md'),
    [
      '# Assessment',
      '',
      `- source_iteration: ${state.iteration}`,
      `- source_basis_digest: ${state.basis_digest ?? 'TBD'}`,
      '',
      '## Core conclusion',
      '',
      'The plan depends on seat pricing holding.',
      '',
      '## Human decisions needed',
      '',
      'Approve the base case.',
      '',
    ].join('\n'),
    'utf8',
  );
  const header = [
    '| D-ID | claim / judgment | basis_refs | evidence_refs | confidence | impact | status | reviewer | plan_effect |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  fs.writeFileSync(
    path.join(runDir, 'assessment/DECISIONS.md'),
    ['# Decision register (D-*)', '', ...header, ...rows.map((row) => `| ${row.join(' | ')} |`), ''].join('\n'),
    'utf8',
  );
  if (Number.isInteger(state.run_schema_version) && state.run_schema_version >= 9) ensureBrief(runDir);
}

export function defaultDecisionRow(id = 'D-001') {
  return [id, 'Seat pricing holds at 120', 'B-001', 'SRC-1', 'medium', 'high', 'accepted', 'human:founder', 'base'];
}

export const SCENARIOS = `# Scenarios

## Driver Tree

| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |
|---|---|---|---|---|---|---|
| D1 | D2 x 10 | B-001, B-002 | 100 | EUR | month 1-12 | none |

## Derived Metrics

| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |
|---|---|---|---|---|---|---|
| M1 | cash / burn | calc.runway.v1 | B-001 | 1 | months | month 1-12 |

## Scenario Matrix

| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |
|---|---|---|---|---|---|---|---|
| base | plan as written | D1 | 100 | none | cash < 0 | founder |  |
| upside | expansion | D1 | 120 | seats | 12 seats measured | founder |  |

## Notes
`;

export function writeScenarios(runDir) {
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true });
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), SCENARIOS, 'utf8');
  fs.writeFileSync(
    path.join(runDir, 'scenarios/model.json'),
    `${JSON.stringify({
      schema_version: 1,
      drivers: [],
      scenarios: [],
      derived: [{
        metric_id: 'M1',
        formula_ref: 'calc.runway.v1',
        inputs: { cash: 'B-001', monthly_burn: 'B-001' },
        output: 1,
        unit: 'months',
        time_scope: 'month 1-12',
      }],
    }, null, 2)}\n`,
    'utf8',
  );
}

export const FINAL_SECTIONS = [
  'One-minute summary',
  'Decision question',
  'BP basis and fragile assumptions',
  'Scenario table',
  'Key judgments',
  'Expert panel',
  'Red team',
  'Risks and triggers',
  '90-day actions',
  'Evidence map',
  'Human decision record',
  'Open gaps',
];

export function writeFinal(runDir, { sections = null, body = 'The plan depends on seat pricing and cash.' } = {}) {
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  const v9 = Number.isInteger(state.run_schema_version) && state.run_schema_version >= 9;
  const list = (sections ?? (v9 ? V9_FINAL_SECTIONS : FINAL_SECTIONS))
    .map((section) => (v9 && section === 'One-minute summary' ? 'Decision brief' : section));
  if (v9) ensureBrief(runDir);
  const block = v9 ? briefBlock(runDir) : null;
  const text = list
    .map((section) => {
      if (section === 'Decision brief') return block;
      if (section === 'Evidence map') {
        return '## Evidence map\n\n| claim | basis | judgment | decision | evidence |\n|---|---|---|---|---|\n| summary | B-001 | none | DEC-001 | BP |';
      }
      if (section === 'Human decision record') return '## Human decision record\n\nDEC-001 adopted.';
      if (section === 'Open gaps') return '## Open gaps\n\nnone';
      return `## ${section}\n\n${body}`;
    })
    .join('\n\n');
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), `# FINAL\n\n- outcome_kind: adopted\n\n${text}\n`, 'utf8');
}

export function writePanel(runDir, verdicts = [0, 1, 2]) {
  fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true });
  fs.writeFileSync(
    path.join(runDir, 'panel/RUBRIC.md'),
    '# Panel rubric\n\n| criterion | weight | what good looks like |\n|---|---|---|\n| evidence | 0.4 | cites B-* |\n',
    'utf8',
  );
  fs.writeFileSync(path.join(runDir, 'panel/PANEL.md'), '# PANEL\n\nConsensus: conditional. Dissent: ops.\n', 'utf8');
  // A valid panel includes a filled brief; the init scaffold is blank by
  // design and must not pass the panel gate.
  fs.writeFileSync(
    path.join(runDir, 'panel/brief.md'),
    [
      '# Panel brief (frozen)',
      '',
      '- Run: fixture-run',
      '- Decision question: does the plan hold?',
      '- Basis summary (B-* refs): B-001 seats at 120',
      '- Scenario table (S-* refs): base, upside',
      '- Red-team summary: churn understated',
      '- Questions for every panelist: what kills this?',
      '- Lens: cfo / cmo / ops',
      '- Allowed files: BASIS.md, SCENARIOS.md',
      '- Output path: `panel/verdicts/<lens>.json`',
      '',
    ].join('\n'),
    'utf8',
  );
  for (const lens of ['cfo', 'cmo', 'ops', 'cdo', 'legal'].slice(0, verdicts.length)) {
    fs.writeFileSync(
      path.join(runDir, `panel/verdicts/${lens}.json`),
      JSON.stringify({
        verdict: 'conditional',
        confidence: 0.6,
        top_strengths: [`${lens} strength`],
        top_risks: [`${lens} risk`],
        must_answer: [`${lens} question`],
        kill_criteria: [`${lens} kill`],
        basis_refs: ['B-001'],
      }),
      'utf8',
    );
  }
}

export function writePevLane(runDir, laneRel, iteration, verdict) {
  const lane = path.join(runDir, laneRel, `iter-${iteration}`);
  fs.mkdirSync(lane, { recursive: true });
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  const candidate = laneRel.startsWith('candidates/');
  const headers = candidate
    ? `- source_iteration: ${state.iteration}\n- plan_digest: TBD\n- source_set: PLAN.md`
    : `- source_iteration: ${state.iteration}\n- source_basis_digest: ${state.basis_digest ?? 'TBD'}`;
  for (const name of ['PLAN.md', 'EXECUTE.md', 'DISPOSITION.md']) {
    fs.writeFileSync(path.join(lane, name), name === 'PLAN.md' ? `# PLAN\n\n${headers}\n` : `# ${name}\n`, 'utf8');
  }
  fs.writeFileSync(path.join(lane, 'VALIDATE.md'), `# VALIDATE\n\n${headers}\n\nvalidation_verdict: ${verdict}\n`, 'utf8');
}

function setHeader(text, key, value) {
  const pattern = new RegExp(`^\\s*-\\s*${key}:.*$`, 'im');
  if (pattern.test(text)) return text.replace(pattern, `- ${key}: ${value}`);
  const lines = text.split('\n');
  lines.splice(1, 0, '', `- ${key}: ${value}`);
  return lines.join('\n');
}

/** Put the current iteration/digests into the evidence the gates inspect. */
export function syncEvidenceHeaders(runDir) {
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  const iteration = String(state.iteration ?? 0);
  const basis = state.basis_digest ?? 'null';
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md');
  if (fs.existsSync(assessment)) {
    let text = fs.readFileSync(assessment, 'utf8');
    text = setHeader(text, 'source_iteration', iteration);
    text = setHeader(text, 'source_basis_digest', basis);
    fs.writeFileSync(assessment, text, 'utf8');
  }
  const pevA = path.join(runDir, 'pev/a');
  if (fs.existsSync(pevA)) {
    for (const entry of fs.readdirSync(pevA).filter((name) => name.startsWith('iter-'))) {
      for (const file of ['PLAN.md', 'VALIDATE.md']) {
        const target = path.join(pevA, entry, file);
        if (!fs.existsSync(target)) continue;
        let text = fs.readFileSync(target, 'utf8');
        text = setHeader(text, 'source_iteration', iteration);
        text = setHeader(text, 'source_basis_digest', basis);
        fs.writeFileSync(target, text, 'utf8');
      }
    }
  }
  const active = state.active_candidate;
  if (!active) return;
  const plan = path.join(runDir, 'candidates', active, 'PLAN.md');
  if (fs.existsSync(plan)) {
    let text = fs.readFileSync(plan, 'utf8');
    text = setHeader(text, 'source_iteration', iteration);
    text = setHeader(text, 'source_basis_digest', basis);
    fs.writeFileSync(plan, text, 'utf8');
  }
  const lane = path.join(runDir, 'candidates', active, 'pev/c');
  if (!fs.existsSync(lane) || !fs.existsSync(plan)) return;
  const digest = planDigest(runDir, active);
  for (const entry of fs.readdirSync(lane).filter((name) => name.startsWith('iter-'))) {
    for (const file of ['PLAN.md', 'VALIDATE.md']) {
      const target = path.join(lane, entry, file);
      if (!fs.existsSync(target)) continue;
      let text = fs.readFileSync(target, 'utf8');
      text = setHeader(text, 'source_iteration', iteration);
      text = setHeader(text, 'plan_digest', digest);
      fs.writeFileSync(target, text, 'utf8');
    }
  }
}

/** A candidate directory with a full draft-level plan and current headers. */
export function writeCandidate(runDir, id = 'C1') {
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  const dir = path.join(runDir, 'candidates', id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'PLAN.md'),
    [
      `# Candidate ${id}`,
      '',
      '- plan_level: draft',
      `- source_iteration: ${state.iteration}`,
      `- source_basis_digest: ${state.basis_digest ?? 'TBD'}`,
      '',
      '## Plan At A Glance',
      '',
      '| item | statement | linked D-ID or assumption |',
      '|---|---|---|',
      '| goal / decision question | test the plan | B-001 |',
      '| candidate path | base plan | D-001 |',
      '',
      '## Decision Basis',
      '',
      '| claim | linked D-ID / assumption | review status | evidence | plan effect | validation route |',
      '|---|---|---|---|---|---|',
      '| seat pricing holds | D-001 | accepted | SRC-1 | base | PEV-C |',
      '',
      '## Scenario Fit',
      '',
      '| scenario | why this path fits | key assumption | trigger |',
      '|---|---|---|---|',
      '| base | the plan as written | pricing holds | cash below zero |',
      '',
      '## Workstreams',
      '',
      '| workstream | action / output | owner | dependency | start condition | completion condition |',
      '|---|---|---|---|---|---|',
      '| sales | close 12 seats | founder | pricing | H2 adopt | 12 seats |',
      '',
      '## KPI And Guardrails',
      '',
      '| metric | role | baseline | target / decision rule | owner | cadence |',
      '|---|---|---|---|---|---|',
      '| gross margin | guardrail | 0.4 | stop below 0.35 | founder | monthly |',
      '',
      '## Risks, Triggers, And Contingencies',
      '',
      '| risk | trigger | early signal | owner | response | linked D-ID |',
      '|---|---|---|---|---|---|',
      '| churn | retention below 0.8 | pipeline drop | founder | revise | D-001 |',
      '',
      'Built on B-001.',
      '',
    ].join('\n'),
    'utf8',
  );
  return dir;
}

/** Everything a `reviewed` advance needs: Basis, assessment row, scenarios. */
export function seedReviewed(runDir) {
  writeBasis(runDir);
  writeAssessment(runDir);
  writeScenarios(runDir);
}

/** Run the product CLI; never throws, and keeps stderr on success too. */
export function bsim(args, env = {}) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return {
    status: result.status ?? -1,
    stdout: String(result.stdout ?? ''),
    stderr: String(result.stderr ?? ''),
  };
}

/** Temp run bundle created through the real CLI `init` (optionally seeded). */
export function initViaCli(type = 'quick_review', { seed = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cli-'));
  const runDir = path.join(root, 'run');
  const init = bsim(['init', runDir, '--bp', BP, '--type', type]);
  if (init.status !== 0) throw new Error(`init failed: ${init.stderr}`);
  if (seed) seedReviewed(runDir);
  return runDir;
}

/** A filled H0 frame; the negative tests write their own broken variants. */
export function writeFrame(runDir) {
  fs.writeFileSync(
    path.join(runDir, 'frame/GOAL.md'),
    [
      '# GOAL — fixture',
      '',
      '## Objective',
      '',
      'Decide whether the plan holds.',
      '',
      '## Intended outcome',
      '',
      'A defensible go/no-go.',
      '',
      '## Success measures',
      '',
      '| id | measure | target | horizon | owner |',
      '|---|---|---|---|---|',
      '| SM-1 | gross margin | 0.4 | 12 months | founder |',
      '',
      '## Fixed constraints',
      '',
      '| id | constraint | source |',
      '|---|---|---|',
      '| FC-1 | budget | BP |',
      '',
      '## Decision preferences',
      '',
      '| id | preference | tradeoff |',
      '|---|---|---|',
      '| DP-1 | speed | cost |',
      '',
      '## Decision owner',
      '',
      'founder',
      '',
      '## Non-goals',
      '',
      '- hiring',
      '',
      '## Risk posture',
      '',
      'balanced',
      '',
    ].join('\n'),
    'utf8',
  );
  const runFile = path.join(runDir, 'RUN.md');
  fs.writeFileSync(
    runFile,
    fs.readFileSync(runFile, 'utf8').replace('TBD in H0.', 'Should the plan hold?'),
    'utf8',
  );
}

/** A filled H0 frame plus a confirmed frame_run, for happy-path advances. */
export function confirmFrame(runDir) {
  writeFrame(runDir);
  const result = bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator']);
  if (result.status !== 0) throw new Error(`frame_run: ${result.stderr}`);
}

/** Advance through the CLI, seeding the human decisions a happy path needs. */
export function advanceViaCli(runDir, phases) {
  for (const phase of phases) {
    if (phase === 'framed') confirmFrame(runDir);
    if (phase === 'simulated') {
      const result = bsim(['decide', runDir, '--type', 'basis_authorize', '--option', 'approve', '--digest', basisDigest(runDir), '--owner', 'operator']);
      if (result.status !== 0) throw new Error(`basis_authorize: ${result.stderr}`);
    }
    if (phase === 'candidates') {
      const result = bsim(['decide', runDir, '--type', 'review_route', '--option', 'candidates', '--owner', 'operator']);
      if (result.status !== 0) throw new Error(`review_route: ${result.stderr}`);
    }
    if (phase === 'closed') {
      const route = latestDecision(runDir, 'review_route', ['reviewed']);
      const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
      const candidateClose = route?.option === 'candidates' && state.phase === 'validated' && state.run_type === 'decision_review';
      if (!candidateClose) {
        const result = bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator']);
        if (result.status !== 0) throw new Error(`review_route: ${result.stderr}`);
      }
    }
    syncEvidenceHeaders(runDir);
    const result = bsim(['advance', runDir, '--to', phase]);
    if (result.status !== 0) throw new Error(`${phase}: ${result.stderr}`);
  }
  return runDir;
}

/** Swap DSH_HOME for one call; `undefined` unsets it. */
export function withHome(home, fn) {
  const previous = process.env.DSH_HOME;
  if (home === undefined) delete process.env.DSH_HOME;
  else process.env.DSH_HOME = home;
  try {
    return fn();
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
  }
}
