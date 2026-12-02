import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { oracleProblems } from '../../../probes/e2e/consistency.mjs';
import { BP } from '../../helpers/paths.mjs';

function makeRun(name, runType = 'decision_review') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-oracle-'));
  const runDir = path.join(root, 'runs', name);
  initRun({ runDir, bpPath: BP, runType });
  const file = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, `${JSON.stringify({ ...state, phase: 'reviewed', status: 'human_review_needed' }, null, 2)}\n`, 'utf8');
  return { runDir, state: { ...state, phase: 'reviewed', status: 'human_review_needed' } };
}

// The oracle is the checker for the projection-authority family: it must ask the
// writer whether the offered decision would be accepted, not keep a status
// whitelist of its own (BUG-354).
test('the oracle flags a projection that offers a decision the writer refuses', () => {
  const { runDir, state } = makeRun('case-oracle-superseded');
  const superseded = { ...state, status: 'superseded', phase: 'intake' };
  const problems = oracleProblems(runDir, superseded, {
    run: { id: superseded.run_id },
    readiness: { state: 'brief' },
    ask: { hitl: { type: 'frame_run', phase: 'intake', options: 'confirm|revise|stop' } },
    process: { refusals: [] },
  });
  assert.ok(
    problems.some((problem) => /writer refuses every option/.test(problem)),
    `oracle passed a decision the writer refuses: ${JSON.stringify(problems)}`,
  );
});

test('the oracle does not invent a rule about legacy briefs', () => {
  const { runDir, state } = makeRun('case-oracle-legacy');
  // A legacy brief is a readiness label, not a writer decision: the CLI accepts
  // `review_route` here, so offering it is correct.
  const problems = oracleProblems(runDir, state, {
    run: { id: state.run_id },
    readiness: { state: 'legacy' },
    ask: { hitl: { type: 'review_route', phase: 'reviewed', options: 'finalize|candidates|stop' } },
    process: { refusals: [] },
  });
  assert.deepEqual(problems, [], `oracle wrongfully rejected an acceptable legacy ask: ${JSON.stringify(problems)}`);
});
