#!/usr/bin/env node
/**
 * Prepare the human acceptance walkthrough for the candidate-retry contract.
 *
 *   node tools/dev/acceptance-setup.ts [--slug acceptance] [--rounds 3]
 *
 * Creates a REAL case in the isolated dev environment, records a confirmed
 * comparison set, fails PEV-C enough times to exhaust the retry budget, and
 * prints exactly what a person should look at. It never starts the GUI: the
 * walkthrough is the person's turn, and this script only prepares the state.
 *
 * Exit 0 with a printed walkthrough checklist. No model call, no network.
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createCase } from '../../packages/bizsim-pack/src/cockpit/new-case.ts'
import { deriveCompass } from '../../packages/bizsim-pack/src/lib/navigation.ts'
import { buildProjection } from '../../packages/bizsim-pack/src/cockpit/projection.ts'
import { readState, mutateState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { errorMessageOf } from '../lib/errors.ts'
import { bsim, writeBasis, writeCandidate, writeFrame, writePanel, writePevLane, writeScenarios, writeAssessment } from '../../tests/helpers/run.mjs'

interface RegistryRow {
  path?: string
  title?: string
  sessionIds?: string[]
  createdAt?: string
  updatedAt?: string
}
interface RegistryDoc {
  tables?: { workspaces?: Record<string, RegistryRow> }
  global?: { workspaceIds?: string[] }
}

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
const flag = (name: string, fallback: string): string => {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback
}

const slug = flag('--slug', 'acceptance')
const workspace = process.env.BSIM_WORKSPACE ? path.resolve(process.env.BSIM_WORKSPACE) : path.join(ROOT, 'runtime/workspaces/acceptance')
fs.mkdirSync(workspace, { recursive: true })
process.env.BSIM_WORKSPACE = workspace

// Reuse a prepared case instead of failing on the second run: the walkthrough
// may be interrupted and resumed.
const existing = path.join(workspace, 'runs', `case-${slug}`)
if (fs.existsSync(path.join(existing, 'state.json'))) {
  console.log(`reusing the prepared case: ${existing}\n(delete it first to rebuild from scratch)`)
  process.exit(0)
}

const created = createCase({
  question: 'should we pilot the new pricing before the full rollout?',
  slug,
  bpText: '# BP\n\nPilot with a capped budget and a stop rule.\n',
  runType: 'decision_review',
  workspace,
})
const runDir = created.casePath

// Register the project workspace in the isolated dev home so the GUI lists its runs.
// This is the repository's own dev environment (runtime/harness-home); the
// user-level DSH profile is out of bounds for this repo.
const home = process.env.DSH_HOME ? path.resolve(process.env.DSH_HOME) : path.join(ROOT, 'runtime/harness-home')
const registry = path.join(home, 'storages/workspace.json')
if (fs.existsSync(registry)) {
  try {
    const doc = JSON.parse(fs.readFileSync(registry, 'utf8')) as RegistryDoc
    const rows = doc.tables?.workspaces ?? {}
    const already = Object.values(rows).some(row => path.resolve(row.path ?? '') === workspace)
    if (!already) {
      const id = crypto.randomBytes(16).toString('hex')
      const now = new Date().toISOString()
      rows[id] = { path: workspace, title: path.basename(workspace), sessionIds: [], createdAt: now, updatedAt: now }
      doc.global = { ...doc.global, workspaceIds: [id, ...(doc.global?.workspaceIds ?? [])] }
      fs.writeFileSync(registry, JSON.stringify(doc, null, 2), 'utf8')
      console.log(`workspace registered in ${path.relative(ROOT, registry)}`)
    }
  } catch (error) {
    console.log(`workspace registration skipped: ${errorMessageOf(error)}`)
  }
}
const statePath = path.join(runDir, 'state.json')
interface RunState { comparison_round?: number | string }
const state = (): RunState => JSON.parse(fs.readFileSync(statePath, 'utf8')) as RunState
const digestOf = (id: string): string => crypto.createHash('sha256')
  .update(fs.readFileSync(path.join(runDir, 'candidates', id, 'PLAN.md'), 'utf8')).digest('hex')

writeFrame(runDir)
bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human'])
writeBasis(runDir)
writeScenarios(runDir)
writeAssessment(runDir)
writePanel(runDir)
writePevLane(runDir, 'pev/a', 1, 'pass')
mutateState(runDir, (draft) => { draft.basis_digest = 'd'.repeat(64) })
for (const id of ['C1', 'C2']) writeCandidate(runDir, id)
mutateState(runDir, (draft) => { draft.phase = 'reviewed'; draft.status = 'human_review_needed' })

interface BsimResult { status: number; stdout: string; stderr: string }

const set = (ids: string[]): BsimResult => bsim(
  ['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', ids.join(',')],
)
const attempts: number[] = []
function attempt(id: string, iteration: number): void {
  const current = state()
  const headers = [
    `- plan_digest: ${digestOf(id)}`,
    `- comparison_round: ${current.comparison_round}`,
    '- validated_by: validator',
    '- source_set: PLAN.md',
  ].join('\n')
  const lane = path.join(runDir, 'candidates', id, 'pev/c', `iter-${iteration}`)
  fs.mkdirSync(lane, { recursive: true })
  for (const name of ['PLAN.md', 'EXECUTE.md', 'DISPOSITION.md']) {
    fs.writeFileSync(path.join(lane, name), name === 'PLAN.md' ? `# PLAN\n\n${headers}\n` : `# ${name}\n`, 'utf8')
  }
  fs.writeFileSync(path.join(lane, 'VALIDATE.md'), `# VALIDATE\n\n${headers}\n\nvalidation_verdict: fail\n`, 'utf8')
  attempts.push(iteration)
}
function revise(id: string): void {
  const file = path.join(runDir, 'candidates', id, 'PLAN.md')
  fs.writeFileSync(file, `${fs.readFileSync(file, 'utf8')}\n<!-- owner revision -->\n`, 'utf8')
}

set(['C1', 'C2'])
attempt('C1', 1)
revise('C1')
const roundTwo = set(['C1', 'C2'])
attempt('C1', 2)
revise('C1')
const roundThree = set(['C1', 'C2'])
attempt('C1', 3)
revise('C1')
const capped = set(['C1', 'C2'])

mutateState(runDir, (draft) => {
  draft.phase = 'validated'
  draft.status = 'blocked'
  draft.active_candidate = 'C1'
})

const projection = buildProjection(runDir)
const compass = deriveCompass(runDir, readState(runDir))
const hitl = projection.ask.hitl
if (!hitl) throw new Error('the acceptance projection has no HITL step')

console.log(`
Prepared case: ${runDir}
  rounds opened:    1 -> 2 (exit ${roundTwo.status}) -> 3 (exit ${roundThree.status})
  reconfirm after cap: exit ${capped.status} (${capped.stderr.trim().slice(0, 90)})
  PEV-C attempts:   ${attempts.join(', ')} (all fail)
  projection hitl:  ${hitl.type}${hitl.options ? ` [${hitl.options}]` : ' (no options)'}
  projection refusals: ${projection.process.refusals.join(' | ') || 'none'}

Walkthrough for a person (5 minutes):
  1. Open the BizSim Cases page in the GUI and find "${path.basename(runDir)}".
     Expect: the case is listed, its readiness is NOT "ready".
  2. Open the case's cockpit. Expect the next-step line to read
     "The candidate route is terminal-blocked (retry cap exhausted)..." and
     NO "adopt" button — the CLI refuses H2 here.
  3. Try to record H2 anyway:
       ./bin/bsim decide ${path.basename(runDir)} --type candidate_disposition --option adopt
     Expect: "candidate route is terminal-blocked: the retry cap is exhausted".
  4. Say whether step 1-3 matched what a manager would understand.

Compass next action currently says:
  ${compass.split('\n').find(line => /terminal-blocked/.test(line))?.trim() ?? '(missing!)'}
`)
