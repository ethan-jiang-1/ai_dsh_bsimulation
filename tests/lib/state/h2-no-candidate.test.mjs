import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bsim, initViaCli } from '../../helpers/run.mjs';

test('a decision_review finalize H2 adopt records candidate none', () => {
  const runDir = initViaCli('decision_review');
  const stateFile = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  state.phase = 'reviewed';
  state.status = 'human_review_needed';
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8');

  const h1 = bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'human']);
  assert.equal(h1.status, 0, h1.stderr);
  const h2 = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'human']);
  assert.equal(h2.status, 0, h2.stderr);

  const ledger = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8');
  assert.match(ledger, /\| DEC-\d+ \| candidate_disposition \| reviewed \| adopt \| none \| (human|user) \| confirmed \|/);
});
