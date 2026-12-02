import test from 'node:test';
import assert from 'node:assert/strict';
import { nextAction, phaseSkill } from '../../../packages/bizsim-pack/src/lib/navigation.mjs';

test('a blocked run never advises block_disposition block, and a candidates-route H2 is never advised at reviewed', () => {
  const blocked = {
    run_id: 'case-blocked',
    run_type: 'decision_review',
    phase: 'simulated',
    status: 'blocked',
  };
  const blockedAdvice = nextAction(blocked);
  assert.match(blockedAdvice, /block_disposition\s+resume\|supersede/);
  assert.doesNotMatch(blockedAdvice, /block_disposition\s+block\b/, `must not advise block on an already-blocked run: ${blockedAdvice}`);
  assert.equal(phaseSkill(blocked), null);

  const reviewedCandidates = {
    run_id: 'case-reviewed',
    run_type: 'decision_review',
    phase: 'reviewed',
    status: 'human_review_needed',
  };
  const legacyFacts = { reviewRoute: 'candidates', candidateDisposition: 'adopt' };
  const reviewedAdvice = nextAction(reviewedCandidates, legacyFacts);
  assert.doesNotMatch(reviewedAdvice, /record candidate_disposition|advance to closed/i, `must not advise H2 at reviewed on candidates route: ${reviewedAdvice}`);
  assert.match(reviewedAdvice, /candidate|PEV-C/i);
  assert.equal(phaseSkill(reviewedCandidates, legacyFacts), 'candidate');

  // Boundary: finalize at reviewed and validated on candidates route still advise H2/deliver.
  assert.match(nextAction(reviewedCandidates, { reviewRoute: 'finalize' }), /candidate_disposition/);
  assert.equal(phaseSkill(reviewedCandidates, { reviewRoute: 'finalize' }), 'deliver');
  const validated = { ...reviewedCandidates, phase: 'validated', status: 'draft_by_agent' };
  assert.match(nextAction(validated, legacyFacts), /candidate_disposition/);
  assert.equal(phaseSkill(validated, legacyFacts), 'deliver');
});
