import fs from 'node:fs'
import path from 'node:path'
import { readStateDoc } from './state-doc.ts'

/**
 * Write panel artifacts in `runDir`.
 * @param {string} runDir
 * @param {number[]} [verdicts]
 * @returns {void}
 */
export function writePanel(runDir: string, verdicts: number[] = [0, 1, 2]): void {
  fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true })
  const runId = readStateDoc(runDir).run_id
  fs.writeFileSync(
    path.join(runDir, 'panel/RUBRIC.md'),
    '# Panel rubric\n\n| criterion | weight | what good looks like |\n|---|---|---|\n| evidence | 0.4 | cites B-* |\n',
    'utf8',
  )
  fs.writeFileSync(path.join(runDir, 'panel/PANEL.md'), '# PANEL\n\nConsensus: conditional.\nDissent: ops.\nConditions: pilot below 10% churn.\nUnanswered: who owns renewal?\n', 'utf8')
  // A valid panel includes a filled brief; the init scaffold is blank by
  // design and must not pass the panel gate.
  fs.writeFileSync(
    path.join(runDir, 'panel/brief.md'),
    [
      '# Panel brief (frozen)',
      '',
      `- Run: ${runId}`,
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
  )
  for (const lens of ['cfo', 'cmo', 'ops', 'cdo', 'legal'].slice(0, verdicts.length)) {
    fs.writeFileSync(
      path.join(runDir, `panel/verdicts/${lens}.json`),
      JSON.stringify({
        lens,
        verdict: 'conditional',
        confidence: 3,
        top_strengths: [`${lens} strength`],
        top_risks: [`${lens} risk`],
        must_answer: [`${lens} question`],
        kill_criteria: [`${lens} kill`],
        basis_refs: ['B-001'],
      }),
      'utf8',
    )
  }
}

/**
 * Write a PEV lane iteration in `runDir`.
 * @param {string} runDir
 * @param {string} laneRel
 * @param {number} iteration
 * @param {'pass' | 'fail'} verdict
 * @returns {void}
 */
export function writePevLane(runDir: string, laneRel: string, iteration: number | string, verdict: string): void {
  const lane = path.join(runDir, laneRel, `iter-${iteration}`)
  fs.mkdirSync(lane, { recursive: true })
  const state = readStateDoc(runDir)
  const candidate = laneRel.startsWith('candidates/')
  const headers = candidate
    ? `- source_iteration: ${state.iteration}\n- plan_digest: TBD\n- validated_by: validator\n- source_set: PLAN.md`
    : `- source_iteration: ${state.iteration}\n- source_basis_digest: ${state.basis_digest ?? 'TBD'}\n- validated_by: validator`
  const plan = `# PLAN\n\n${headers}\n\n## Hooks\n\n| hook_id | check | required evidence | pass condition |\n|---|---|---|---|\n| H-001 | artifact exists | the validated artifact | non-empty |\n`
  const hookResult = verdict === 'pass' ? 'pass' : 'fail'
  const validate = `# VALIDATE\n\n${headers}\n\nvalidation_verdict: ${verdict}\n\n## Hook results\n\n| hook_id | result | evidence |\n|---|---|---|\n| H-001 | ${hookResult} | basis/basis.json B-001 verified via bsim check |\n\n## Findings\n\n| finding_id | severity | basis_refs | required_action |\n|---|---|---|---|\n`
  const disposition = `# DISPOSITION\n\n## Disposition\n\n| finding_id | disposition | reason | landing |\n|---|---|---|---|\n\n## Next\n\n- ${verdict === 'pass' ? 'advance' : 'repair or escalate; block on exhaustion'}\n`
  fs.writeFileSync(path.join(lane, 'PLAN.md'), plan, 'utf8')
  fs.writeFileSync(path.join(lane, 'EXECUTE.md'), '# EXECUTE\n', 'utf8')
  fs.writeFileSync(path.join(lane, 'VALIDATE.md'), validate, 'utf8')
  fs.writeFileSync(path.join(lane, 'DISPOSITION.md'), disposition, 'utf8')
}
