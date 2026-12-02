import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { deriveCompass, nextAction, phaseSkill } from '../../../packages/bizsim-pack/src/lib/navigation.mjs';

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

  // Boundary: a closed+blocked run accepts no block_disposition options at all.
  const closedBlocked = { ...blocked, phase: 'closed' };
  assert.equal(nextAction(closedBlocked), 'Terminal; no further action.');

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

  // Verify deriveCompass / reviewedGate on a reviewed candidates-route run with legacy H2 row.
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-nav-spec-'));
  try {
    fs.mkdirSync(path.join(runDir, 'decisions'), { recursive: true });
    fs.writeFileSync(
      path.join(runDir, 'decisions/DECISIONS.md'),
      [
        '| decision_id | type | node | option | candidate_id | owner | status | note |',
        '|---|---|---|---|---|---|---|---|',
        '| DEC-001 | review_route | reviewed | candidates | none | user | confirmed | |',
        '| DEC-002 | candidate_disposition | reviewed | adopt | none | user | confirmed | legacy |',
        '',
      ].join('\n'),
      'utf8',
    );
    const compass = deriveCompass(runDir, {
      ...reviewedCandidates,
      iteration: 1,
      run_schema_version: 11,
      active_decision: 'DEC-002',
      active_candidate: null,
      language: 'zh',
    });
    assert.match(compass, /- Gate: candidates: `review`/, `reviewedGate must not route candidates+legacy-H2 to closed:\n${compass}`);
    assert.doesNotMatch(compass, /- Gate: closed:/);
  } finally {
    fs.rmSync(runDir, { recursive: true, force: true });
  }

  // Boundary: finalize at reviewed and validated on candidates route still advise H2/deliver.
  assert.match(nextAction(reviewedCandidates, { reviewRoute: 'finalize' }), /candidate_disposition/);
  assert.equal(phaseSkill(reviewedCandidates, { reviewRoute: 'finalize' }), 'deliver');
  const validated = { ...reviewedCandidates, phase: 'validated', status: 'draft_by_agent' };
  assert.match(nextAction(validated, legacyFacts), /candidate_disposition/);
  assert.equal(phaseSkill(validated, legacyFacts), 'deliver');
});
