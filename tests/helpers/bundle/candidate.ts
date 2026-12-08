import fs from 'node:fs'
import path from 'node:path'
import { readStateDoc } from './state-doc.ts'

/**
 * A candidate directory with a full draft-level plan and current headers.
 * @param {string} runDir
 * @param {string} [id]
 * @returns {string}
 */
export function writeCandidate(runDir: string, id = 'C1'): string {
  const state = readStateDoc(runDir)
  const dir = path.join(runDir, 'candidates', id)
  fs.mkdirSync(dir, { recursive: true })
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
  )
  return dir
}
