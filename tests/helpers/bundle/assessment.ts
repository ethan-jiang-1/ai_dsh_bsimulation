import fs from 'node:fs'
import path from 'node:path'
import { ensureBrief } from '../brief.ts'
import { readStateDoc } from './state-doc.ts'

/**
 * Write ASSESSMENT.md and DECISIONS.md in `runDir`.
 * @param {string} runDir
 * @param {string[][]} [rows]
 * @returns {void}
 */
export function writeAssessment(runDir: string, rows: string[][] = [defaultDecisionRow()]): void {
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true })
  const state = readStateDoc(runDir)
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
  )
  const header = [
    '| D-ID | claim / judgment | basis_refs | evidence_refs | confidence | impact | status | reviewer | plan_effect |',
    '|---|---|---|---|---|---|---|---|---|',
  ]
  fs.writeFileSync(
    path.join(runDir, 'assessment/DECISIONS.md'),
    ['# Decision register (D-*)', '', ...header, ...rows.map(row => `| ${row.join(' | ')} |`), ''].join('\n'),
    'utf8',
  )
  if (Number.isInteger(state.run_schema_version) && (state.run_schema_version ?? 0) >= 9) ensureBrief(runDir)
}

/**
 * @param {string} [id]
 * @returns {string[]}
 */
export function defaultDecisionRow(id = 'D-001') {
  return [id, 'Seat pricing holds at 120', 'B-001', 'SRC-1', 'medium', 'high', 'accepted', 'human:founder', 'base']
}

export const SCENARIOS = `# Scenarios

## Driver Tree

| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |
|---|---|---|---|---|---|---|
| D1 | D2 x 10 | B-001 | 100 | EUR | month 1-12 | none |

## Derived Metrics

| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |
|---|---|---|---|---|---|---|
| M1 | cash / burn | calc.runway.v1 | B-001 | 1 | months | month 1-12 |

## Scenario Matrix

| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |
|---|---|---|---|---|---|---|---|
| base | plan as written | D1 | M1=1 months | none | cash < 0 | founder |  |
| upside | expansion | D1 | qualitative expansion upside | seats | 12 seats measured | founder |  |

## Notes
`

/**
 * Write SCENARIOS.md and scenarios/model.json in `runDir`.
 * @param {string} runDir
 * @returns {void}
 */
export function writeScenarios(runDir: string): void {
  fs.mkdirSync(path.join(runDir, 'scenarios'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), SCENARIOS, 'utf8')
  fs.writeFileSync(
    path.join(runDir, 'scenarios/model.json'),
    `${JSON.stringify({
      schema_version: 1,
      drivers: [],
      scenarios: [
        { id: 'base', outputs: { M1: 1 }, deltas: { M1: 0 } },
        { id: 'upside', uncomputed_reason: 'Qualitative seat expansion upside outside closed runway formula' },
      ],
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
  )
}
