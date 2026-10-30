import fs from 'node:fs';
import path from 'node:path';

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
    ? `- source_iteration: ${state.iteration}\n- plan_digest: TBD\n- validated_by: validator\n- source_set: PLAN.md`
    : `- source_iteration: ${state.iteration}\n- source_basis_digest: ${state.basis_digest ?? 'TBD'}`;
  for (const name of ['PLAN.md', 'EXECUTE.md', 'DISPOSITION.md']) {
    fs.writeFileSync(path.join(lane, name), name === 'PLAN.md' ? `# PLAN\n\n${headers}\n` : `# ${name}\n`, 'utf8');
  }
  fs.writeFileSync(path.join(lane, 'VALIDATE.md'), `# VALIDATE\n\n${headers}\n\nvalidation_verdict: ${verdict}\n`, 'utf8');
}
