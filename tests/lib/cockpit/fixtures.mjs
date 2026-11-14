import fs from 'node:fs';
import path from 'node:path';

/** One confirmed candidate whose PEV-C lanes record three failed attempts. */
export function writeExhaustedCandidate(runDir) {
  fs.mkdirSync(path.join(runDir, 'candidates/C1'), { recursive: true });
  fs.writeFileSync(path.join(runDir, 'candidates/C1/PLAN.md'), '# PLAN\n', 'utf8');
  fs.mkdirSync(path.join(runDir, 'decisions'), { recursive: true });
  fs.writeFileSync(
    path.join(runDir, 'decisions/DECISIONS.md'),
    [
      '| decision_id | type | node | option | candidate_id | owner | status | note |',
      '|---|---|---|---|---|---|---|---|',
      '| DEC-001 | candidate_selection | reviewed | select | C1 | user | confirmed | |',
      '',
    ].join('\n'),
    'utf8',
  );
  for (const iteration of [1, 2, 3]) {
    const lane = path.join(runDir, `candidates/C1/pev/c/iter-${iteration}`);
    fs.mkdirSync(lane, { recursive: true });
    fs.writeFileSync(path.join(lane, 'VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: fail\n', 'utf8');
  }
}
