import path from 'node:path'
import { exists } from './lib.ts'

export function checkWorkspace(root: string): { ok: boolean; errors: string[] } {
  const errors: string[] = []
  const ws = path.join(root, 'packages/bizsim-pack/scaffold')
  for (const rel of ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-patterns.md'] as const) {
    if (!exists(path.join(ws, rel))) errors.push(`missing scaffold/${rel}`)
  }
  const tpl = path.join(ws, 'templates/run')
  const required = [
    'README.md',
    'RUN.md',
    'RUN_RECORD.md',
    'frame/GOAL.md',
    'state.json',
    'CURRENT.md',
    'reference/PHASES.md',
    'reference/OWNERS.md',
    'reference/EVIDENCE.md',
    'reference/OPERATIONS.md',
    'reference/method-library.md',
    'reference/question-patterns.md',
    'input/BP.md',
    'decisions/DECISIONS.md',
    'logs/checks.md',
    'journal.md',
    'human/FEEDBACK.md',
    'human/ANSWERS.example.json',
    'panel/verdict.template.json',
    'pev/a/PLAN.template.md',
    'pev/a/EXECUTE.template.md',
    'pev/a/VALIDATE.template.md',
    'pev/a/DISPOSITION.template.md',
    'candidates/CANDIDATE.template.md',
    'deliverables/FINAL.template.md',
    'work/market.template.md',
    'work/finance.template.md',
    'work/ops.template.md',
    'work/red-team.template.md',
  ]
  for (const rel of required) if (!exists(path.join(tpl, rel))) errors.push(`missing run template ${rel}`)
  for (const rel of [
    'basis/BASIS.md',
    'basis/basis.json',
    'basis/sources.json',
    'scenarios/SCENARIOS.md',
    'scenarios/model.json',
    'scenarios/timeseries.json',
    'scenarios/funnel-cohort.json',
    'scenarios/inventory-wc.json',
    'scenarios/pricing-mix.json',
    'assessment/ASSESSMENT.md',
    'assessment/DECISIONS.md',
    'panel/RUBRIC.md',
    'panel/brief.md',
    'research/RESEARCH_PLAN.md',
    'research/plan.json',
    'research/RESULTS.md',
    'research/results.json',
  ]) {
    if (exists(path.join(tpl, rel))) errors.push(`run template must not pre-create ${rel}`)
  }
  if (exists(path.join(tpl, 'deliverables/FINAL.md'))) errors.push('run template must not contain FINAL.md')
  return { ok: errors.length === 0, errors }
}
