import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  phaseSkill,
  nextAction,
  nextGate,
  readQuestion,
  readCompassFacts,
  deriveCompass,
} from '../../../packages/bizsim-pack/src/lib/navigation.mjs';
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.mjs';
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { bsim, freshRun } from '../../helpers/run.mjs';

function at(runDir, phase, status = 'draft_by_agent') {
  mutateState(runDir, (state) => {
    state.phase = phase;
    state.status = status;
  });
  return readState(runDir);
}

test('the resolver covers every reachable state and route', () => {
  const runDir = freshRun({ type: 'decision_review' });
  assert.equal(phaseSkill(readState(runDir)), 'intake');
  assert.equal(phaseSkill(at(runDir, 'framed')), 'basis');
  assert.equal(phaseSkill(at(runDir, 'basis')), 'basis');
  assert.equal(phaseSkill(at(runDir, 'simulated')), 'simulate');
  assert.equal(phaseSkill(at(runDir, 'reviewed', 'human_review_needed')), 'synthesize');
  assert.equal(phaseSkill(at(runDir, 'reviewed', 'human_review_needed'), { reviewRoute: 'finalize' }), 'deliver');
  assert.equal(phaseSkill(at(runDir, 'reviewed', 'human_review_needed'), { reviewRoute: 'candidates' }), 'candidate');
  assert.equal(
    phaseSkill(at(runDir, 'reviewed', 'human_review_needed'), { reviewRoute: 'candidates', candidateDisposition: 'adopt' }),
    'deliver',
  );
  assert.equal(phaseSkill(at(runDir, 'reviewed', 'human_review_needed'), { reviewRoute: 'stop' }), null);
  assert.equal(phaseSkill(at(runDir, 'candidates')), 'candidate');
  assert.equal(phaseSkill(at(runDir, 'validated')), 'deliver');
  assert.equal(phaseSkill(at(runDir, 'closed')), 'deliver');
  assert.equal(phaseSkill(at(runDir, 'closed', 'accepted_working_view')), null);
  assert.equal(phaseSkill(at(runDir, 'simulated', 'blocked')), null);
  assert.equal(phaseSkill(at(runDir, 'simulated', 'superseded')), null);
});

test('the resolver reads the recorded route and disposition from the case', () => {
  const runDir = freshRun({ type: 'decision_review' });
  at(runDir, 'reviewed', 'human_review_needed');
  appendDecision(runDir, { type: 'review_route', option: 'candidates', owner: 'operator' });
  const reviewed = readState(runDir);
  const facts = readCompassFacts(runDir);
  assert.equal(phaseSkill(reviewed, facts), 'candidate');
  assert.match(nextAction(reviewed, facts), /candidate|PEV-C/i);
  mutateState(runDir, (state) => {
    state.active_candidate = 'C1';
  });
  fs.mkdirSync(path.join(runDir, 'candidates/C1'), { recursive: true });
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' });
  const returned = readState(runDir);
  assert.equal(phaseSkill(returned, readCompassFacts(runDir)), 'deliver');
});

test('the next gate matches the phase graph for short and long runs', () => {
  const runDir = freshRun({ type: 'quick_review' });
  assert.deepEqual(nextGate(readState(runDir)), { target: 'framed', gates: ['frame'] });
  assert.deepEqual(nextGate(at(runDir, 'basis')), {
    target: 'simulated',
    gates: ['basis', 'sources', 'authorize'],
  });
  assert.deepEqual(nextGate(at(runDir, 'simulated')), {
    target: 'reviewed',
    gates: ['authorize', 'structure', 'assessment', 'scenario'],
  });
  assert.deepEqual(nextGate(at(runDir, 'validated')), {
    target: 'closed',
    gates: ['authorize', 'structure', 'record', 'final', 'review'],
  });

  const long = freshRun({ type: 'stress_test' });
  assert.deepEqual(nextGate(at(long, 'simulated')), {
    target: 'reviewed',
    gates: ['authorize', 'structure', 'assessment', 'scenario', 'panel', 'pev'],
  });
});

test('the question is pending until H0 writes RUN.md', () => {
  const runDir = freshRun({ type: 'quick_review' });
  assert.equal(readQuestion(runDir), '(H0 pending)');
  const before = deriveCompass(runDir, readState(runDir));
  assert.match(before, /## Question\n\n\(H0 pending\)/);
  assert.match(before, /Entry skill: `intake`/);

  const runFile = path.join(runDir, 'RUN.md');
  fs.writeFileSync(runFile, fs.readFileSync(runFile, 'utf8').replace('TBD in H0.', 'Should we enter DACH?'), 'utf8');
  assert.equal(readQuestion(runDir), 'Should we enter DACH?');
  const after = deriveCompass(runDir, readState(runDir));
  assert.match(after, /Should we enter DACH\?/);
  assert.doesNotMatch(after, /\(H0 pending\)/);

  const listed = bsim(['list', path.dirname(runDir)]);
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /Should we enter DACH\?/);
});

test('the compass is derived, route-aware, and byte-identical', () => {
  const runDir = freshRun({ type: 'stress_test' });
  const state = readState(runDir);
  const text = deriveCompass(runDir, state);
  assert.match(text, /^# CASE — run$/m);
  assert.match(text, /- phase: intake/);
  assert.match(text, /- status: agent working \(draft_by_agent\)/);
  assert.match(text, /- run_type: stress_test/);
  assert.match(text, /- schema: 10/);
  assert.match(text, /Entry skill: `intake`/);
  assert.match(text, /FINAL: `deliverables\/FINAL\.md` \(not yet\)/);
  assert.doesNotMatch(text, /session_id|basis_digest|- revision:|- updated_at:/);

  const first = deriveCompass(runDir, state);
  assert.equal(first, text);
});

test('the compass names the next skill when the route is known', () => {
  const runDir = freshRun({ type: 'decision_review' });
  at(runDir, 'reviewed', 'human_review_needed');
  appendDecision(runDir, { type: 'review_route', option: 'finalize', owner: 'operator' });
  const text = deriveCompass(runDir, readState(runDir));
  assert.match(text, /Entry skill: `deliver`/);
  assert.match(text, /H2|FINAL/);
});
