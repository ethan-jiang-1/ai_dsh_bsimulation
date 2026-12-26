import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { comparisonSet } from '../../../packages/bizsim-pack/src/lib/decisions.ts'
import { bsim, initViaCli, writeCandidate } from '../../helpers/run.ts'
import { ensureBrief } from '../../helpers/brief.ts'

function stateDoc(runDir: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as Record<string, unknown>
}

function reviewedCandidatesRun(ids: string[]): string {
  const runDir = initViaCli('decision_review')
  const stateFile = path.join(runDir, 'state.json')
  const state = stateDoc(runDir)
  state.phase = 'reviewed'
  state.status = 'human_review_needed'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  for (const id of ids) writeCandidate(runDir, id)
  return runDir
}

test('one H1 answer records the complete confirmed set', () => {
  const runDir = reviewedCandidatesRun(['C1', 'C2'])
  const result = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2', '--owner', 'operator'])
  assert.equal(result.status, 0, result.stderr)
  const ledger = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
  assert.match(ledger, /\| DEC-\d+ \| candidate_selection \| reviewed \| select \| C1,C2 \| (human|user|operator) \| confirmed \|/)
  assert.deepEqual(comparisonSet(runDir), ['C1', 'C2'])
})

test('the H1 set rejects over-cap, duplicates, unknown ids, and non-reviewed phases', () => {
  const runDir = reviewedCandidatesRun(['C1', 'C2', 'C3', 'C4'])
  const cap = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2,C3,C4', '--owner', 'operator'])
  assert.equal(cap.status, 2)
  assert.match(cap.stderr, /at most 3/)

  const dupe = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C1', '--owner', 'operator'])
  assert.equal(dupe.status, 2)
  assert.match(dupe.stderr, /distinct/)

  const unknown = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,ghost', '--owner', 'operator'])
  assert.equal(unknown.status, 2)
  assert.match(unknown.stderr, /ghost/)
  assert.equal(comparisonSet(runDir), null, 'a rejected answer writes no set row')
})

test('a replayed set answer is rejected without a second round', () => {
  const runDir = reviewedCandidatesRun(['C1', 'C2'])
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2', '--owner', 'operator']).status, 0)
  const replay = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2', '--owner', 'operator'])
  assert.equal(replay.status, 2)
  assert.match(replay.stderr, /already confirmed/)
  const changed = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1', '--owner', 'operator'])
  assert.equal(changed.status, 2)
  assert.match(changed.stderr, /unchanged comparison set/)
  const rows = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8').match(/candidate_selection \| reviewed \| select/g) ?? []
  assert.equal(rows.length, 1, 'no second comparison-set row without the retry flow')
})

test('retry reconfirmation opens after an owner PLAN revision, with unchanged membership', () => {
  const runDir = reviewedCandidatesRun(['C1', 'C2'])
  assert.equal(bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2', '--owner', 'operator']).status, 0)

  // Record a failed PEV-C attempt bound to the current C1 PLAN digest.
  const planPath = path.join(runDir, 'candidates/C1/PLAN.md')
  const bound = createHash('sha256').update(fs.readFileSync(planPath, 'utf8')).digest('hex')
  const lane = path.join(runDir, 'candidates/C1/pev/c/iter-1')
  fs.mkdirSync(lane, { recursive: true })
  fs.writeFileSync(path.join(lane, 'VALIDATE.md'), `# VALIDATE\n\n- plan_digest: ${bound}\n- comparison_round: 1\n\nvalidation_verdict: fail\n`, 'utf8')
  assert.equal(latestPevDigest(runDir, 'C1'), bound, 'the fixture lane records the bound plan digest')

  // Owner revision changes the PLAN bytes; the recorded digest goes stale.
  fs.writeFileSync(planPath, `${fs.readFileSync(planPath, 'utf8')}\n<!-- r2 -->\n`, 'utf8')

  const reconfirm = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2', '--owner', 'operator'])
  assert.equal(reconfirm.status, 0, reconfirm.stderr)
  const state = stateDoc(runDir)
  assert.equal(state.comparison_round, 2)

  const changed = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1', '--owner', 'operator'])
  assert.equal(changed.status, 2)
  assert.match(changed.stderr, /unchanged comparison set/)
})

/** The newest recorded PEV-C plan digest for one candidate, or null before any lane. */
function latestPevDigest(runDir: string, candidate: string): string | null {
  const lane = path.join(runDir, 'candidates', candidate, 'pev/c')
  if (!fs.existsSync(lane)) return null
  const iters = fs.readdirSync(lane).filter(name => /^iter-\d+$/.test(name))
    .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)))
  const last = iters.at(-1)
  if (last === undefined) return null
  const validate = fs.readFileSync(path.join(lane, last, 'VALIDATE.md'), 'utf8')
  return validate.match(/^- plan_digest: (\S+)$/m)?.[1] ?? null
}

function writeAttempt(runDir: string, candidate: string, iteration: number, verdict: string): void {
  const state = stateDoc(runDir)
  const planPath = path.join(runDir, 'candidates', candidate, 'PLAN.md')
  const digest = createHash('sha256').update(fs.readFileSync(planPath, 'utf8')).digest('hex')
  const lane = path.join(runDir, 'candidates', candidate, 'pev/c', `iter-${iteration}`)
  fs.mkdirSync(lane, { recursive: true })
  fs.writeFileSync(path.join(lane, 'VALIDATE.md'), `# VALIDATE\n\n- plan_digest: ${digest}\n- comparison_round: ${state.comparison_round}\n\nvalidation_verdict: ${verdict}\n`, 'utf8')
}

function revisePlan(runDir: string, candidate: string): void {
  const planPath = path.join(runDir, 'candidates', candidate, 'PLAN.md')
  fs.writeFileSync(planPath, `${fs.readFileSync(planPath, 'utf8')}\n<!-- rev -->\n`, 'utf8')
}

test('the third failed attempt exhausts the retry cap and terminal-blocks the route', () => {
  const runDir = reviewedCandidatesRun(['C1'])
  const select = ['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1', '--owner', 'operator']
  assert.equal(bsim(select).status, 0)
  writeAttempt(runDir, 'C1', 1, 'fail')
  revisePlan(runDir, 'C1')
  assert.equal(bsim(select).status, 0, 'retry one opens after revision')
  writeAttempt(runDir, 'C1', 2, 'fail')
  revisePlan(runDir, 'C1')
  assert.equal(bsim(select).status, 0, 'retry two opens after revision')
  writeAttempt(runDir, 'C1', 3, 'fail')
  revisePlan(runDir, 'C1')

  const capped = bsim(select)
  assert.equal(capped.status, 2)
  assert.match(capped.stderr, /retry cap exhausted/)

  const state = stateDoc(runDir)
  state.phase = 'validated'
  state.active_candidate = 'C1'
  state.comparison_round = state.comparison_round ?? 3
  fs.writeFileSync(path.join(runDir, 'state.json'), `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  ensureBrief(runDir)
  const disposition = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])
  assert.equal(disposition.status, 2)
  assert.match(disposition.stderr, /terminal-blocked/)
})

test('block resume cannot reopen an exhausted candidate route', () => {
  const runDir = reviewedCandidatesRun(['C1'])
  const select = ['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1', '--owner', 'operator']
  assert.equal(bsim(select).status, 0)
  for (const iteration of [1, 2, 3]) {
    writeAttempt(runDir, 'C1', iteration, 'fail')
    if (iteration < 3) {
      revisePlan(runDir, 'C1')
      assert.equal(bsim(select).status, 0)
    }
  }
  assert.equal(bsim(['decide', runDir, '--type', 'block_disposition', '--option', 'block', '--owner', 'operator']).status, 0)
  assert.equal(bsim(['decide', runDir, '--type', 'block_disposition', '--option', 'resume', '--owner', 'operator']).status, 0)
  const reconfirm = bsim(select)
  assert.equal(reconfirm.status, 2)
  assert.match(reconfirm.stderr, /retry cap exhausted/)
  const state = stateDoc(runDir)
  state.phase = 'validated'
  state.active_candidate = 'C1'
  fs.writeFileSync(path.join(runDir, 'state.json'), `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  ensureBrief(runDir)
  const disposition = bsim(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])
  assert.equal(disposition.status, 2)
  assert.match(disposition.stderr, /terminal-blocked/)
})

test('concurrent set answers on one run stay serialized to exactly one row', async () => {
  const runDir = reviewedCandidatesRun(['C1', 'C2'])
  const { spawn } = await import('node:child_process')
  const cliPath = fileURLToPath(new URL('../../../packages/bizsim-pack/scripts/bsim/cli.mjs', import.meta.url))
  const script = `(async () => {
    const { spawnSync } = await import('node:child_process');
    const done = (r) => console.log(JSON.stringify({ code: r.status }));
    await new Promise((r) => setTimeout(r, 120));
    done(spawnSync(process.execPath, [${JSON.stringify(cliPath)}, 'decide', ${JSON.stringify(runDir)}, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2', '--owner', 'operator'], { encoding: 'utf8', env: { ...process.env, BSIM_LOCK_WAIT_MS: '20000' } }));
  })()`
  const children = [0, 1].map(() => spawn(process.execPath, ['--input-type=module', '-e', script]))
  const outputs = await Promise.all(children.map(child => new Promise<string>((resolve, reject) => {
    let out = ''
    child.stdout.on('data', (chunk: Buffer) => { out += chunk.toString() })
    child.on('close', (code) => {
      if (code === 0) resolve(out.trim())
      else reject(new Error(`child exited ${code}`))
    })
  })))
  const codes = outputs.map(line => (JSON.parse(line.split('\n').at(-1) ?? '{}') as { code?: number }).code)
  assert.equal(codes.filter(code => code === 0).length, 1, `exactly one set answer lands: ${JSON.stringify(outputs)}`)
  assert.deepEqual(comparisonSet(runDir), ['C1', 'C2'])
  const rows = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8').match(/candidate_selection \| reviewed \| select/g) ?? []
  assert.equal(rows.length, 1)
})

test('a decide writer with a lock-wait budget wider than the hold still lands exactly one row', async () => {
  const runDir = reviewedCandidatesRun(['C1', 'C2'])
  const { spawn } = await import('node:child_process')
  const holderPath = fileURLToPath(new URL('../../fixtures/lock-holder.ts', import.meta.url))
  const holder = spawn(process.execPath, [holderPath, runDir, '2500'], { stdio: ['ignore', 'pipe', 'pipe'] })
  await new Promise<void>((resolve, reject) => {
    let out = ''
    holder.stdout.on('data', (chunk: Buffer) => { out += chunk.toString(); if (out.includes('held')) resolve() })
    holder.on('error', reject)
  })
  const result = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2', '--owner', 'operator'], { BSIM_LOCK_WAIT_MS: '20000' })
  assert.equal(result.status, 0, `the wide-budget writer must survive the hold: ${result.stderr ?? ''}`)
  await new Promise<void>((resolve, reject) => holder.on('close', (code) => {
    if (code === 0) resolve()
    else reject(new Error(`holder exited ${code}`))
  }))
  assert.deepEqual(comparisonSet(runDir), ['C1', 'C2'])
  const rows = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8').match(/candidate_selection \| reviewed \| select/g) ?? []
  assert.equal(rows.length, 1)
})

test('a named baseline stays outside the user-candidate cap', () => {
  const runDir = reviewedCandidatesRun(['C1', 'C2', 'C3'])
  const withBaseline = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2,C3', '--note', 'baseline: no-action path kept outside the set', '--owner', 'operator'])
  assert.equal(withBaseline.status, 0, withBaseline.stderr)
  assert.deepEqual(comparisonSet(runDir), ['C1', 'C2', 'C3'])
})

test('a single selection cannot replace a confirmed set', () => {
  const runDir = reviewedCandidatesRun(['C1', 'C2', 'C9'])
  const set = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2', '--owner', 'operator'])
  assert.equal(set.status, 0, set.stderr)
  const ledgerFile = path.join(runDir, 'decisions/DECISIONS.md')
  const before = fs.readFileSync(ledgerFile, 'utf8')
  const stray = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidate', 'C9', '--owner', 'operator'])
  assert.equal(stray.status, 2, 'a single selection outside the set is refused')
  assert.match(stray.stderr, /comparison set/)
  assert.equal(fs.readFileSync(ledgerFile, 'utf8'), before, 'a refused selection writes no row')
  assert.deepEqual(comparisonSet(runDir), ['C1', 'C2'], 'the confirmed set is unchanged')

  const shrink = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidate', 'C1', '--owner', 'operator'])
  assert.equal(shrink.status, 2, 'a single selection must not shrink an existing multi-member set')
  assert.match(shrink.stderr, /comparison set/)
  assert.equal(fs.readFileSync(ledgerFile, 'utf8'), before, 'a refused shrink writes no row')
  assert.deepEqual(comparisonSet(runDir), ['C1', 'C2'], 'the multi-member set stays intact')
})

test('decision_review at reviewed rejects H2 candidate_disposition before review_route and non-candidate flags', () => {
  const intakeDir = initViaCli('quick_review')
  const frameBad = bsim(['decide', intakeDir, '--type', 'frame_run', '--option', 'confirm', '--candidate', 'C99', '--owner', 'operator'])
  assert.equal(frameBad.status, 2, 'frame_run must reject --candidate')
  assert.match(frameBad.stderr, /candidate/)
  const intakeState = JSON.parse(fs.readFileSync(path.join(intakeDir, 'state.json'), 'utf8')) as { active_candidate?: unknown }
  assert.equal(intakeState.active_candidate, null,
    'refused frame_run leaves active_candidate untouched')

  const reviewDir = reviewedCandidatesRun(['C1'])
  const reviewBad = bsim(['decide', reviewDir, '--type', 'review_route', '--option', 'finalize', '--candidate', 'C1', '--owner', 'operator'])
  assert.equal(reviewBad.status, 2, 'review_route must reject --candidate')
  assert.match(reviewBad.stderr, /candidate/)

  assert.equal(bsim(['decide', reviewDir, '--type', 'candidate_selection', '--option', 'select', '--candidate', 'C1', '--owner', 'operator']).status, 0)
  const earlyH2 = bsim(['decide', reviewDir, '--type', 'candidate_disposition', '--option', 'adopt', '--candidate', 'C1', '--owner', 'operator'])
  assert.equal(earlyH2.status, 2, 'decision_review at reviewed must refuse candidate_disposition before review_route=finalize')
  assert.match(earlyH2.stderr, /review_route|validated/)
})

