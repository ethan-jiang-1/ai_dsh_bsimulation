import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { brief } from '../../packages/bizsim-pack/scripts/bsim/commands/brief.ts'
import { calc } from '../../packages/bizsim-pack/scripts/bsim/commands/calc.ts'
import { digest } from '../../packages/bizsim-pack/scripts/bsim/commands/runs.ts'
import { check } from '../../packages/bizsim-pack/scripts/bsim/commands/check.ts'
import { clean } from '../../packages/bizsim-pack/scripts/bsim/commands/clean.ts'
import { advance, status } from '../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts'
import { block, decide, session, trace } from '../../packages/bizsim-pack/scripts/bsim/commands/ledger.ts'
import { parseCommand } from '../../packages/bizsim-pack/scripts/bsim/args.ts'
import { main as cliMain } from '../../packages/bizsim-pack/scripts/bsim/cli-main.ts'
import { basisDigest } from '../../packages/bizsim-pack/src/lib/digest.ts'
import { checkSources } from '../../packages/bizsim-pack/src/lib/gates/sources.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { appendPresentReceipt, findPresentReceipt } from '../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { mutateState, mutateStateWithAudit, readState, writeCurrent } from '../../packages/bizsim-pack/src/lib/state.ts'
import { archive, purge, restore } from '../../packages/bizsim-pack/scripts/bsim/commands/archive.ts'
import { research } from '../../packages/bizsim-pack/scripts/bsim/commands/research.ts'
import { rerun } from '../../packages/bizsim-pack/scripts/bsim/commands/rerun.ts'
import { migrateCase } from '../../packages/bizsim-pack/scripts/bsim/commands/migrate.ts'
import { acceptPack } from '../../packages/bizsim-pack/scripts/bsim/commands/compat.ts'
import { exportCaseCommand, importCaseCommand } from '../../packages/bizsim-pack/scripts/bsim/commands/export.ts'
import { pack } from '../../packages/bizsim-pack/scripts/bsim/commands/pack.ts'
import { errorMessage } from '../../checks/gates/lib.ts'
import { refusalOf } from '../helpers/refusal.ts'
import { fileHashes } from '../helpers/hash.ts'
import { ensureBrief } from '../helpers/brief.ts'
import { BP, tempDir } from '../helpers/paths.ts'
import {
  confirmFrame,
  freshRun,
  syncEvidenceHeaders,
  writeAssessment,
  writeBasis,
  writeCandidate,
  writeFinal,
  writeFrame,
  writePanel,
  writePevLane,
  writeScenarios,
  reviewedViaCli,
  runCliInProcess,
  withHome,
} from '../helpers/run.ts'

/** One derived row of `scenarios/model.json` this suite reads. */
interface DerivedRow {
  inputs?: Record<string, string>
  formula_ref?: string
}

interface ScenarioModel {
  derived: [DerivedRow]
}

interface DecisionView {
  confidence_reason: string
}

test('calc names a missing dir, a missing model, and a missing formula input', () => {
  assert.throws(() => calc.run({ positional: ['calc'], flags: {} }), /missing run directory/)
  const runDir = freshRun()
  assert.throws(() => calc.run({ positional: ['calc', runDir], flags: {} }), /is missing|ENOENT|no such file/)
  writeBasis(runDir)
  writeScenarios(runDir)
  assert.equal(calc.run({ positional: ['calc', runDir], flags: {} }), 0)

  const modelFile = path.join(runDir, 'scenarios/model.json')
  const model = JSON.parse(fs.readFileSync(modelFile, 'utf8')) as ScenarioModel
  model.derived[0].inputs = { cash: 'B-999' }
  fs.writeFileSync(modelFile, `${JSON.stringify(model, null, 2)}\n`)
  assert.throws(() => calc.run({ positional: ['calc', runDir], flags: {} }), /missing or non-numeric/)

  model.derived[0].inputs = { cash: 'B-001' }
  model.derived[0].formula_ref = 'calc.nope.v1'
  fs.writeFileSync(modelFile, `${JSON.stringify(model, null, 2)}\n`)
  assert.throws(() => calc.run({ positional: ['calc', runDir], flags: {} }), /unknown formula/)
})

test('check names a missing gate and reports pass and fail', () => {
  const runDir = freshRun()
  assert.throws(() => check.run({ positional: ['check', runDir], flags: {} }), /missing --gate/)
  assert.throws(() => check.run({ positional: ['check', runDir], flags: { gate: 'nope' } }), /unknown gate/)
  assert.equal(check.run({ positional: ['check', runDir], flags: { gate: 'basis' } }), 1)
  assert.equal(check.run({ positional: ['check', runDir], flags: { gate: 'frame' } }), 1)
})

test('brief names a missing brief and supports --json', () => {
  assert.throws(() => brief.run({ positional: ['brief'], flags: {} }), /missing run directory/)
  const runDir = freshRun()
  assert.throws(() => brief.run({ positional: ['brief', runDir], flags: {} }), /DECISION\.json|missing/)
  assert.equal(brief.run({ positional: ['brief', runDir], flags: { json: true } }), 2)
  assert.throws(() => brief.run({ positional: ['brief', runDir], flags: { write: true } }), /DECISION\.json|missing/)
  assert.throws(() => brief.run({ positional: ['brief', runDir], flags: { nope: true } }), /unknown flag/)
})

test('clean names no-yes, a missing home, and a no-record home', () => {
  assert.throws(() => clean.run({ positional: [], flags: {} }), /--yes/)
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-clean-'))
  assert.equal(clean.run({ positional: [], flags: { home, yes: true } }), 0)
  assert.equal(clean.run({ positional: [], flags: { home, yes: true, json: true } }), 0)
  assert.throws(() => clean.run({ positional: [], flags: { home: path.join(home, 'missing'), yes: true } }), /not a directory/)
})

test('case commands name missing dirs, approvals, ids, and import arguments', () => {
  const runDir = freshRun()
  assert.throws(() => archive.run({ positional: ['archive', runDir], flags: {} }), /--yes/)
  assert.throws(() => restore.run({ positional: ['restore', runDir], flags: {} }), /not an archived case/)
  assert.throws(() => purge.run({ positional: ['purge', runDir], flags: {} }), /missing --id/)
  assert.throws(() => exportCaseCommand.run({ positional: ['export'], flags: {} }), /missing run directory/)
  assert.throws(() => importCaseCommand.run({ positional: ['import'], flags: {} }), /usage: bsim import/)
  const out = path.join(path.dirname(runDir), 'case-command.tar')
  assert.equal(exportCaseCommand.run({ positional: ['export', runDir], flags: { out, json: true } }), 0)
  assert.equal(fs.existsSync(out), true)
})

test('brief renders and reports a seeded v9 run', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  assert.equal(brief.run({ positional: ['brief', runDir], flags: { write: true } }), 0)
  assert.equal(brief.run({ positional: ['brief', runDir], flags: { json: true } }), 0)
  assert.equal(brief.run({ positional: ['brief', runDir], flags: {} }), 0)
})



test('clean requires --yes and refuses the global home', () => {
  assert.throws(() => clean.run({ positional: [], flags: {} }), /--yes/)
  assert.throws(() => clean.run({ positional: [], flags: { home: path.join(os.homedir(), '.dsh'), yes: true } }), /global DSH home/)
})

test('export defaults the archive path and archive/restore round-trips', () => {
  const runDir = freshRun()
  assert.equal(exportCaseCommand.run({ positional: ['export', runDir], flags: {} }), 0)
  const out = path.join(path.dirname(runDir), `${path.basename(runDir)}.tar`)
  assert.equal(fs.existsSync(out), true)

  const archived = archive.run({ positional: ['archive', runDir], flags: { yes: true, json: true } })
  assert.equal(archived, 0)
  const archivedDir = fs.readdirSync(path.join(path.dirname(runDir), '.archive'))[0] ?? ''
  const target = path.join(path.dirname(runDir), '.archive', archivedDir)
  assert.equal(restore.run({ positional: ['restore', target], flags: { json: true } }), 0)
})

test('check reports a failed audit append without changing the gate result', () => {
  const runDir = freshRun()
  const checks = path.join(runDir, 'logs/checks.md')
  fs.rmSync(checks, { recursive: true, force: true })
  fs.mkdirSync(checks, { recursive: true })
  assert.equal(check.run({ positional: ['check', runDir], flags: { gate: 'basis' } }), 1)
})

test('brief --write refuses a legacy run without a brief', () => {
  const runDir = freshRun()
  const file = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  delete state.run_schema_version
  fs.writeFileSync(file, JSON.stringify(state, null, 2))
  fs.rmSync(path.join(runDir, 'RUN_RECORD.md'), { force: true })
  assert.throws(() => brief.run({ positional: ['brief', runDir], flags: { write: true } }), /DECISION\.json|legacy|requires/)
})

test('check prints LEGACY for a legacy brief gate', () => {
  const runDir = freshRun()
  const file = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  delete state.run_schema_version
  fs.writeFileSync(file, JSON.stringify(state, null, 2))
  fs.rmSync(path.join(runDir, 'RUN_RECORD.md'), { force: true })
  assert.equal(check.run({ positional: ['check', runDir], flags: { gate: 'brief' } }), 0)
})


test('status reports a fresh run and regenerates CURRENT', () => {
  const runDir = freshRun()
  assert.equal(status.run({ positional: ['status', runDir], flags: {} }), 0)
  assert.equal(fs.existsSync(path.join(runDir, 'CURRENT.md')), true)
})

test('a failed FINAL write leaves ASSESSMENT and DECISION.json unchanged', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  writeFinal(runDir)
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md')
  const decision = path.join(runDir, 'assessment/DECISION.json')
  const final = path.join(runDir, 'deliverables/FINAL.md')
  const decisionData = JSON.parse(fs.readFileSync(decision, 'utf8')) as DecisionView
  decisionData.confidence_reason = 'a changed reason for the failed write'
  fs.writeFileSync(decision, `${JSON.stringify(decisionData, null, 2)}\n`, 'utf8')
  const beforeAssessment = fs.readFileSync(assessment, 'utf8')
  const beforeDecision = fs.readFileSync(decision, 'utf8')
  fs.chmodSync(final, 0o444)
  try {
    assert.throws(
      () => brief.run({ positional: ['brief', runDir], flags: { write: true } }),
      /not writable|EACCES|permission/i,
    )
  } finally {
    fs.chmodSync(final, 0o644)
  }
  assert.equal(fs.readFileSync(assessment, 'utf8'), beforeAssessment)
  assert.equal(fs.readFileSync(decision, 'utf8'), beforeDecision)
})

test('brief --write refuses a symlinked target', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md')
  const outside = path.join(path.dirname(runDir), 'outside-assessment.md')
  fs.copyFileSync(assessment, outside)
  const beforeOutside = fs.readFileSync(outside, 'utf8')
  fs.rmSync(assessment)
  fs.symlinkSync(outside, assessment)
  assert.throws(
    () => brief.run({ positional: ['brief', runDir], flags: { write: true } }),
    /symlink/i,
  )
  assert.equal(fs.readFileSync(outside, 'utf8'), beforeOutside)
})

test('pack --out refuses a target inside the case', () => {
  const runDir = freshRun()
  writeAssessment(runDir)
  const stateFile = path.join(runDir, 'state.json')
  const before = fs.readFileSync(stateFile)
  assert.throws(
    () => pack.run({ positional: ['pack', runDir], flags: { out: stateFile } }),
    /inside the case/,
    'a target inside the case is refused',
  )
  assert.deepEqual(fs.readFileSync(stateFile), before, 'state.json is byte-identical')
  assert.throws(
    () => pack.run({ positional: ['pack', runDir], flags: { out: path.join(runDir, 'deliverables/FINAL.md') } }),
    /inside the case/,
    'any case file is refused, not only state.json',
  )
  const link = path.join(path.dirname(runDir), 'alias.json')
  fs.symlinkSync(stateFile, link)
  try {
    assert.throws(
      () => pack.run({ positional: ['pack', runDir], flags: { out: link } }),
      /inside the case/,
      'a link outside the case that resolves inside it is refused',
    )
    assert.deepEqual(fs.readFileSync(stateFile), before, 'the link target is untouched')
  } finally {
    fs.rmSync(link, { force: true })
  }
})

test('pack --out still writes outside the case', () => {
  const runDir = freshRun()
  writeAssessment(runDir)
  const out = path.join(path.dirname(runDir), 'nested', 'pack.md')
  assert.equal(pack.run({ positional: ['pack', runDir], flags: { out } }), 0)
  const page = fs.readFileSync(out, 'utf8')
  assert.match(page, /^# /, 'the rendered page is written')
  assert.equal(fs.lstatSync(path.dirname(out)).isDirectory(), true, 'a missing parent is created')
  assert.equal(pack.run({ positional: ['pack', runDir], flags: {} }), 0, 'the stdout mode still works')
  const symlinkTarget = path.join(path.dirname(runDir), 'pack-symlink.md')
  fs.symlinkSync(out, symlinkTarget)
  try {
    assert.throws(
      () => pack.run({ positional: ['pack', runDir], flags: { out: symlinkTarget } }),
      /symlink/i,
      'a symlinked leaf is still refused',
    )
  } finally {
    fs.rmSync(symlinkTarget, { force: true })
  }

  const outside = path.join(path.dirname(runDir), 'pack-outside-dir')
  fs.mkdirSync(outside, { recursive: true })
  const linkParent = path.join(path.dirname(runDir), 'pack-link-dir')
  fs.symlinkSync(outside, linkParent, 'dir')
  try {
    assert.throws(
      () => pack.run({ positional: ['pack', runDir], flags: { out: path.join(linkParent, 'pack.md') } }),
      /symlink/i,
      'a symlinked target parent must be refused',
    )
    assert.deepEqual(fs.readdirSync(outside), [])
  } finally {
    fs.rmSync(linkParent, { force: true })
    fs.rmSync(outside, { recursive: true, force: true })
  }
})

test('pack --json with --out honors the output and refuses an in-case target', () => {
  const runDir = freshRun()
  writeAssessment(runDir)
  const out = path.join(path.dirname(runDir), 'pack-json-out.md')
  assert.equal(pack.run({ positional: ['pack', runDir], flags: { json: true, out } }), 0)
  assert.match(fs.readFileSync(out, 'utf8'), /^# /)
  assert.throws(() => pack.run({ positional: ['pack', runDir], flags: { json: true, out: path.join(runDir, 'leak.md') } }), /inside the case/)
})

test('digest and calc name a missing artifact instead of leaking ENOENT', () => {
  const runDir = freshRun({ type: 'quick_review' })
  assert.throws(() => digest.run({ positional: ['digest', runDir], flags: {} }), /basis\/BASIS\.md is missing/)
  assert.throws(() => calc.run({ positional: ['calc', runDir], flags: {} }), /scenarios\/model\.json is missing/)
})

test('digest and calc name a directory artifact without a kernel errno', () => {
  const runDir = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(runDir, 'basis/BASIS.md'), { recursive: true })
  assert.throws(() => digest.run({ positional: ['digest', runDir], flags: {} }), /basis\/BASIS\.md is not a regular file/)
  assert.throws(() => digest.run({ positional: ['digest', runDir], flags: {} }), (error: unknown) => !/EISDIR/.test(errorMessage(error)))

  fs.mkdirSync(path.join(runDir, 'scenarios/model.json'), { recursive: true })
  assert.throws(() => calc.run({ positional: ['calc', runDir], flags: {} }), /scenarios\/model\.json is not a regular file/)
  assert.throws(() => calc.run({ positional: ['calc', runDir], flags: {} }), (error: unknown) => !/EISDIR/.test(errorMessage(error)))
})

/** A sketch-level candidate plan: the three pre-comparison tables and nothing draft-level. */
function writeSketchCandidate(runDir: string, id: string): string {
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as { iteration?: number; basis_digest?: string | null }
  const dir = path.join(runDir, 'candidates', id)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'PLAN.md'), [
    `# Candidate ${id}`,
    '',
    '- plan_level: sketch',
    `- source_iteration: ${state.iteration ?? 0}`,
    `- source_basis_digest: ${state.basis_digest ?? 'TBD'}`,
    '',
    '## Plan At A Glance',
    '',
    '| item | statement | linked D-ID or assumption |',
    '|---|---|---|',
    '| goal / decision question | thin sketch | B-001 |',
    '',
    '## Decision Basis',
    '',
    '| claim | linked D-ID / assumption | review status | evidence | plan effect | validation route |',
    '|---|---|---|---|---|---|',
    '| thin claim | D-001 | accepted | SRC-1 | base | PEV-C |',
    '',
    '## Scenario Fit',
    '',
    '| scenario | why this path fits | key assumption | trigger |',
    '|---|---|---|---|',
    '| base | as written | pricing holds | cash below zero |',
    '',
  ].join('\n'), 'utf8')
  return dir
}

/** A reviewed `decision_review` case built through the in-process CLI handlers. */
function reviewedDecisionCase(): string {
  const runDir = freshRun({ type: 'decision_review' })
  writeBasis(runDir)
  writeAssessment(runDir)
  writeScenarios(runDir)
  confirmFrame(runDir)
  advance.run({ positional: ['advance', runDir], flags: { to: 'framed' } })
  advance.run({ positional: ['advance', runDir], flags: { to: 'basis' } })
  decide.run({
    positional: ['decide', runDir, '--owner', 'operator'],
    flags: { type: 'basis_authorize', option: 'approve', digest: basisDigest(runDir), owner: 'operator' },
  })
  advance.run({ positional: ['advance', runDir], flags: { to: 'simulated' } })
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  syncEvidenceHeaders(runDir)
  advance.run({ positional: ['advance', runDir], flags: { to: 'reviewed' } })
  return runDir
}

// BUG-736 regression
test('bsim advance --to validated refuses candidate PLAN.md with plan_level sketch and leaves state at candidates', () => {
  const runDir = reviewedDecisionCase()
  assert.equal(readState(runDir).phase, 'reviewed')

  writeSketchCandidate(runDir, 'C1')
  decide.run({ positional: ['decide', runDir, '--owner', 'operator'], flags: { type: 'review_route', option: 'candidates', owner: 'operator' } })
  decide.run({ positional: ['decide', runDir, '--owner', 'operator'], flags: { type: 'candidate_selection', option: 'select', candidate: 'C1', owner: 'operator' } })
  writePevLane(runDir, 'candidates/C1/pev/c', 1, 'pass')
  syncEvidenceHeaders(runDir)
  advance.run({ positional: ['advance', runDir], flags: { to: 'candidates' } })
  assert.equal(readState(runDir).phase, 'candidates')

  assert.throws(
    () => advance.run({ positional: ['advance', runDir], flags: { to: 'validated' } }),
    /plan_level sketch is not accepted at validated/,
    'a thin sketch plan must not reach validated',
  )
  assert.equal(readState(runDir).phase, 'candidates', 'a refused advance must leave the phase unchanged')

  // Boundary: the same candidate declared draft advances.
  writeCandidate(runDir, 'C1')
  syncEvidenceHeaders(runDir)
  advance.run({ positional: ['advance', runDir], flags: { to: 'validated' } })
  assert.equal(readState(runDir).phase, 'validated')
})

// BUG-737 regression
test('bsim rerun preserves H0 frame confirmation for --gate frame/--gate all and keeps DEC-* IDs monotonic across iterations', () => {
  const runDir = reviewedDecisionCase()
  const decisionIds = (): number[] => {
    const ledger = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
    return [...ledger.matchAll(/\bDEC-(\d+)\b/g)].map(match => Number(match[1] ?? 0))
  }
  const historyIds = (): number[] => {
    const root = path.join(runDir, 'history')
    if (!fs.existsSync(root)) return []
    return fs.readdirSync(root)
      .filter(name => name.startsWith('iter-'))
      .flatMap((name) => {
        const ledger = path.join(root, name, 'decisions/DECISIONS.md')
        if (!fs.existsSync(ledger)) return []
        return [...fs.readFileSync(ledger, 'utf8').matchAll(/\bDEC-(\d+)\b/g)].map(match => Number(match[1] ?? 0))
      })
  }
  assert.equal(check.run({ positional: ['check', runDir], flags: { gate: 'frame' } }), 0, 'the case starts frame-green')
  const beforeMax = Math.max(...decisionIds())

  rerun.run({ positional: ['rerun', runDir], flags: { reason: 'updated burn' } })
  assert.equal(readState(runDir).phase, 'basis')

  // H0 provenance belongs to the whole case, not to one iteration: the
  // confirmed frame row travels forward, and the archived ledger keeps the
  // per-iteration rows as history.
  assert.equal(check.run({ positional: ['check', runDir], flags: { gate: 'frame' } }), 0, 'rerun must preserve the H0 frame confirmation')
  const liveLedger = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
  assert.match(liveLedger, /\| frame_run \| intake \| confirm \|/, 'the confirmed H0 frame row is carried forward')
  assert.ok(historyIds().includes(beforeMax), 'the archived iteration keeps its ledger as history')
  // `--gate all` may fail other gates at basis, but never for a missing frame.
  const allErrors = ((): string => {
    try {
      check.run({ positional: ['check', runDir], flags: { gate: 'all' } })
      return ''
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
  })()
  assert.doesNotMatch(allErrors, /frame/, `--gate all must not report a frame failure after a rerun: ${allErrors}`)

  decide.run({
    positional: ['decide', runDir, '--owner', 'operator'],
    flags: { type: 'basis_authorize', option: 'approve', digest: basisDigest(runDir), owner: 'operator' },
  })
  const afterMax = Math.max(...decisionIds())
  assert.ok(
    afterMax > Math.max(beforeMax, ...historyIds()),
    `a new decision must issue an id greater than every prior one (got DEC-${afterMax} after DEC-${beforeMax})`,
  )

  // A malformed archived ledger still protects its ids from reuse.
  const brokenRun = reviewedDecisionCase()
  rerun.run({ positional: ['rerun', brokenRun], flags: { reason: 'grammar probe' } })
  const archived = path.join(brokenRun, 'history/iter-0/decisions/DECISIONS.md')
  fs.appendFileSync(archived, '| DEC-900 | basis_authorize | basis | approve | none | operator | confirmed | dup |\n| DEC-900 | dup |')
  decide.run({
    positional: ['decide', brokenRun, '--owner', 'operator'],
    flags: { type: 'basis_authorize', option: 'approve', digest: basisDigest(brokenRun), owner: 'operator' },
  })
  const brokenIds = [...fs.readFileSync(path.join(brokenRun, 'decisions/DECISIONS.md'), 'utf8').matchAll(/\bDEC-(\d+)\b/g)]
    .map(match => Number(match[1] ?? 0))
  assert.ok(
    Math.max(...brokenIds) > 900,
    `an unparseable archived ledger still protects its highest id (issued DEC-${Math.max(...brokenIds)})`,
  )
})

// BUG-740 regression
test('bsim decide adopt fails closed on missing DECISION.json at v12 and rejects non-object conditions without TypeError', () => {
  const runDir = reviewedDecisionCase()
  ensureBrief(runDir)
  decide.run({ positional: ['decide', runDir, '--owner', 'operator'], flags: { type: 'review_route', option: 'finalize', owner: 'operator' } })
  const briefFile = path.join(runDir, 'assessment/DECISION.json')
  const writeBrief = (conditions: unknown[]): void => {
    const brief = JSON.parse(fs.readFileSync(briefFile, 'utf8')) as {
      call?: Record<string, unknown>
      instrument?: { validation?: Record<string, unknown> }
    }
    brief.call = { ...(brief.call ?? {}), recommendation: 'conditional_go' }
    brief.instrument = { validation: { conditions } }
    fs.writeFileSync(briefFile, `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
  }
  const adopt = (): unknown => decide.run({
    positional: ['decide', runDir, '--owner', 'operator'],
    flags: { type: 'candidate_disposition', option: 'adopt', owner: 'operator' },
  })

  // Control: an unsatisfied critical guard blocks adoption.
  writeBrief([{ id: 'C-1', severity: 'critical', status: 'pending', text: 'funding proof received' }])
  assert.throws(adopt, /critical guard unsatisfied/, 'an unsatisfied critical guard must block adoption')

  // A non-object condition is malformed input, not a TypeError.
  writeBrief([null])
  const ledgerBefore = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
  assert.throws(
    adopt,
    (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      return /conditions must contain objects/.test(message) && !/Cannot read properties/.test(message)
    },
    'a null condition must be named, never a raw TypeError',
  )

  // A present non-array container is malformed, not an empty guard list.
  const brief = JSON.parse(fs.readFileSync(briefFile, 'utf8')) as {
    call?: Record<string, unknown>
    instrument?: { validation?: Record<string, unknown> }
  }
  brief.call = { ...(brief.call ?? {}), recommendation: 'conditional_go' }
  brief.instrument = { validation: { conditions: { id: 'C-1', severity: 'critical', status: 'pending' } } }
  fs.writeFileSync(briefFile, `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
  assert.throws(adopt, /conditions must be an array/, 'a non-array guard container must fail closed')

  // A current-schema case at reviewed must carry its brief: absence is not a legacy pass.
  assert.equal(fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8'), ledgerBefore, 'a refused adopt records nothing')
  fs.rmSync(briefFile)
  assert.throws(adopt, /assessment\/DECISION\.json/, 'a missing current-schema brief must fail closed')
})

// BUG-745 regression
test('bsim brief --write preflight rejects directory-swapped deliverables/FINAL.md and assessment/ASSESSMENT.md atomically', () => {
  const runDir = reviewedDecisionCase()
  ensureBrief(runDir)
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md')
  const final = path.join(runDir, 'deliverables/FINAL.md')
  const decision = path.join(runDir, 'assessment/DECISION.json')
  if (!fs.existsSync(final)) writeFinal(runDir)
  const documentSnapshot = (): string[] => [assessment, decision].map(file => fs.readFileSync(file, 'utf8'))
  const before = documentSnapshot()

  // A directory where FINAL.md belongs is a preflight failure, not an absent file.
  const finalBody = fs.readFileSync(final, 'utf8')
  fs.rmSync(final)
  fs.mkdirSync(final)
  try {
    assert.throws(
      () => brief.run({ positional: ['brief', runDir], flags: { write: true } }),
      /deliverables\/FINAL\.md (?:is not a regular file|is a directory, not a regular file)/,
      'a directory-swapped FINAL.md must fail the preflight',
    )
    assert.deepEqual(documentSnapshot(), before, 'a refused write leaves the documents unchanged')
    assert.ok(fs.lstatSync(final).isDirectory(), 'the refusal leaves the swapped entry alone')
  } finally {
    fs.rmSync(final, { recursive: true, force: true })
    fs.writeFileSync(final, finalBody, 'utf8')
  }

  // A directory where ASSESSMENT.md belongs fails the same preflight, by relative path.
  const assessmentBody = fs.readFileSync(assessment, 'utf8')
  fs.rmSync(assessment)
  fs.mkdirSync(assessment)
  try {
    assert.throws(
      () => brief.run({ positional: ['brief', runDir], flags: { write: true } }),
      (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        return /assessment\/ASSESSMENT\.md is a directory, not a regular file/.test(message) && !message.includes(runDir)
      },
      'a directory-swapped ASSESSMENT.md must fail the preflight without leaking the host path',
    )
    assert.equal(fs.readFileSync(decision, 'utf8'), before[1], 'the brief is untouched on refusal')
  } finally {
    fs.rmSync(assessment, { recursive: true, force: true })
    fs.writeFileSync(assessment, assessmentBody, 'utf8')
  }

  // Boundary: the writable regular files still commit.
  assert.equal(brief.run({ positional: ['brief', runDir], flags: { write: true } }), 0)
})

// BUG-746 regression
test('bsim migrate-case updates panel/brief.md Run identity so migrated reviewed case passes --gate panel', () => {
  const source = reviewedDecisionCase()
  writePanel(source)
  assert.equal(check.run({ positional: ['check', source], flags: { gate: 'panel' } }), 0, 'the source panel passes')
  const target = path.join(path.dirname(source), 'case-migrated')
  const sourceBefore = fileHashes(source)
  migrateCase.run({ positional: ['migrate-case', source, target], flags: {} })
  const migratedBrief = fs.readFileSync(path.join(target, 'panel/brief.md'), 'utf8')
  assert.match(migratedBrief, /^- Run: case-migrated$/m, 'the migrated brief names the new run id')
  assert.equal(check.run({ positional: ['check', target], flags: { gate: 'panel' } }), 0, 'the migrated panel passes')
  // The source keeps its own identity, bytes, and modes.
  assert.deepEqual(fileHashes(source), sourceBefore, 'migrate-case never writes the source')
  assert.match(fs.readFileSync(path.join(source, 'panel/brief.md'), 'utf8'), /^- Run: case-run$/m)

  // Boundary: a case without a panel brief migrates and does not gain one.
  const plain = reviewedDecisionCase()
  fs.rmSync(path.join(plain, 'panel/brief.md'), { force: true })
  const plainTarget = path.join(path.dirname(plain), 'case-plain')
  migrateCase.run({ positional: ['migrate-case', plain, plainTarget], flags: {} })
  assert.equal(fs.existsSync(path.join(plainTarget, 'panel/brief.md')), false, 'no brief is invented')
  assert.equal(fs.existsSync(path.join(plainTarget, 'state.json')), true)

  // Boundary: a lower-case label is a legal binding and is rewritten too.
  const lower = reviewedDecisionCase()
  writePanel(lower)
  const lowerBrief = path.join(lower, 'panel/brief.md')
  fs.writeFileSync(lowerBrief, fs.readFileSync(lowerBrief, 'utf8').replace('- Run:', '- run:'), 'utf8')
  const lowerTarget = path.join(path.dirname(lower), 'case-lower')
  migrateCase.run({ positional: ['migrate-case', lower, lowerTarget], flags: {} })
  assert.match(fs.readFileSync(path.join(lowerTarget, 'panel/brief.md'), 'utf8'), /^- run: case-lower$/m)
  assert.equal(check.run({ positional: ['check', lowerTarget], flags: { gate: 'panel' } }), 0, 'a lower-case binding still passes')
})

// BUG-749 regression
test('bsim rerun keeps a confirmed research_approve row (or resets the plan to draft) so web egress stays consistent', () => {
  const runDir = freshRun({ type: 'decision_review' })
  writeBasis(runDir)
  confirmFrame(runDir)
  const goalPath = path.join(runDir, 'frame/GOAL.md')
  fs.writeFileSync(goalPath, fs.readFileSync(goalPath, 'utf8').replace('| evidence | bp_only |', '| evidence | public_research |'), 'utf8')
  advance.run({ positional: ['advance', runDir], flags: { to: 'framed' } })
  advance.run({ positional: ['advance', runDir], flags: { to: 'basis' } })
  const planFile = path.join(runDir, 'research/plan.json')
  fs.mkdirSync(path.dirname(planFile), { recursive: true })
  fs.writeFileSync(planFile, JSON.stringify({
    schema: 1,
    plan_id: 'RP-1',
    gap_basis_refs: ['B-001'],
    purpose: 'does the market hold?',
    urls: [{ url: 'https://example.com/pricing', purpose: 'pricing fact' }],
    limits: { max_requests: 1, timeout_ms: 10000 },
    output_handling: 'metadata and hash only',
    status: 'draft',
  }, null, 2))
  assert.equal(research.run({ positional: ['research', 'plan', runDir], flags: { file: planFile } }), 0)
  assert.equal(research.run({ positional: ['research', 'approve', runDir], flags: { plan: 'RP-1', owner: 'operator' } }), 0)
  const approvedPlan = JSON.parse(fs.readFileSync(planFile, 'utf8')) as { status?: string; approved_by?: string | null }
  assert.equal(approvedPlan.status, 'approved', 'the plan is approved before rerun')
  // Rerun is a later-phase operation; the fixture only needs the control state.
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as { phase: string }
  state.phase = 'reviewed'
  fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)

  rerun.run({ positional: ['rerun', runDir], flags: { reason: 'next round' } })

  const ledger = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
  const plan = JSON.parse(fs.readFileSync(planFile, 'utf8')) as { status?: string; approved_by?: string | null }
  const ledgerHasApproval = /\|\s*DEC-\d+\s*\|\s*research_approve\s*\|[^\n]*\|\s*approve\s*\|/.test(ledger)
  const planIsApproved = plan.status === 'approved' && typeof plan.approved_by === 'string'
  // Consistency: either both say approved, or neither does (the plan is re-approvable).
  assert.equal(
    ledgerHasApproval,
    planIsApproved,
    `plan and ledger must agree after rerun (ledger=${String(ledgerHasApproval)}, plan=${String(planIsApproved)})`,
  )
  if (!ledgerHasApproval) {
    assert.equal(plan.status, 'draft', 'a reset plan is re-approvable')
    assert.equal(plan.approved_by, null)
    assert.equal(research.run({ positional: ['research', 'approve', runDir], flags: { plan: 'RP-1', owner: 'operator' } }), 0, 'the operator can re-approve')
  }
})

// BUG-764 regression
test('migrate-case rewrites every panel-brief run label the panel gate accepts', () => {
  // The rewriter accepted only `- Run:` while the gate's grammar is any bullet,
  // either colon, and spaces inside the label, so a legal pre-migration case
  // failed `--gate panel` after migration (BUG-764).
  for (const spelling of ['* Run：', '* run :']) {
    const source = reviewedDecisionCase()
    writePanel(source)
    const brief = path.join(source, 'panel/brief.md')
    fs.writeFileSync(brief, fs.readFileSync(brief, 'utf8').replace('- Run:', spelling), 'utf8')
    assert.equal(check.run({ positional: ['check', source], flags: { gate: 'panel' } }), 0, `the source passes with ${spelling}`)
    const target = path.join(path.dirname(source), 'case-mig-grammar')
    migrateCase.run({ positional: ['migrate-case', source, target], flags: {} })
    assert.equal(
      check.run({ positional: ['check', target], flags: { gate: 'panel' } }),
      0,
      `the migrated copy still passes with ${spelling}`,
    )
  }
})

// BUG-780 regression
test('a failed audit append never reports a transition that committed', () => {
  // `advance` commits the phase and the compass, then appends its audit row; when
  // the append failed the command exited 2 with the transition already applied and
  // no way to retry to success (BUG-780).
  const runDir = freshRun({ type: 'quick_review' })
  confirmFrame(runDir)
  assert.equal(advance.run({ positional: ['advance', runDir], flags: { to: 'framed' } }), 0, 'the fixture reaches framed')
  const phaseBefore = readState(runDir).phase
  assert.equal(phaseBefore, 'framed')
  const log = path.join(runDir, 'logs/checks.md')
  fs.rmSync(log, { force: true })
  fs.mkdirSync(log)

  assert.throws(() => advance.run({ positional: ['advance', runDir], flags: { to: 'basis' } }))
  assert.equal(readState(runDir).phase, phaseBefore, 'a failed audit append leaves the phase untouched')
})

// BUG-768 regression
test('a decide whose compass derivation fails leaves no decision row and no state change', () => {
  // `appendDecision` wrote the ledger row before the state commit, so a decide the
  // command reported as failed was still honored by the next `advance` (BUG-768).
  const runDir = freshRun({ type: 'decision_review' })
  confirmFrame(runDir)
  const before = readState(runDir)
  const goal = path.join(runDir, 'frame/GOAL.md')
  fs.rmSync(goal, { force: true })
  fs.mkdirSync(goal)

  assert.throws(() => decide.run({ positional: ['decide', runDir, '--owner', 'operator'], flags: { type: 'frame_run', option: 'confirm' } }))
  const rows = fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8')
  assert.doesNotMatch(rows, /^\| DEC-002 /m, 'no decision row survives a failed commit')
  assert.deepEqual(readState(runDir), before, 'state is untouched')
})

// BUG-773 regression
test('session refuses a pack-mismatched case before writing state', () => {
  // `bsim session` reached `attachSession` without `assertAgentPack`, so a case
  // whose pack does not match still accepted a session link (BUG-773).
  const runDir = freshRun({ type: 'decision_review' })
  const stateFile = path.join(runDir, 'state.json')
  const doc = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
  const pack = (doc.agent_pack ?? {}) as Record<string, unknown>
  doc.agent_pack = { ...pack, version: '0.0.1' }
  fs.writeFileSync(stateFile, JSON.stringify(doc, null, 2))

  const home = fs.mkdtempSync(path.join(path.dirname(runDir), 'home-773-'))
  const id = 'session-x-0773'
  const dir = path.join(home, 'sessions', '--group--', id)
  fs.mkdirSync(dir, { recursive: true })
  const workspace = path.dirname(path.dirname(runDir))
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${JSON.stringify({ type: 'session', id, cwd: workspace, workingDirectory: runDir, agentPreset: 'lead' })}\n${JSON.stringify({ type: 'working-directory/change', data: { cwd: runDir } })}\n`, 'utf8')

  assert.throws(
    () => withHome(home, () => session.run({ positional: ['session', runDir], flags: { id } })),
    /agent pack/i,
  )
  assert.equal(
    (JSON.parse(fs.readFileSync(stateFile, 'utf8')) as { session_id?: unknown }).session_id ?? null,
    null,
    'no session is written',
  )
})

// BUG-779 regression
test('research plan refuses terminal or blocked cases', () => {
  // `plan` only took the lock and wrote the plan; `approve`/`record`/`accept` all
  // bound themselves to a phase, so a closed/published/blocked case had its
  // artifact set rewritten (BUG-779).
  const plan = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-plan-779-')), 'plan.json')
  fs.writeFileSync(plan, `${JSON.stringify({
    schema: 1,
    plan_id: 'RP-1',
    gap_basis_refs: ['B-001'],
    purpose: 'resolve the pricing gap',
    urls: [{ url: 'https://example.test/a', purpose: 'pricing fact' }],
    limits: { max_requests: 1, timeout_ms: 10000 },
    output_handling: 'metadata and hash only',
    status: 'draft',
  }, null, 2)}\n`, 'utf8')

  for (const status of ['blocked', 'superseded'] as const) {
    const runDir = freshRun({ type: 'decision_review' })
    mutateState(runDir, (state) => { state.status = status })
    const target = path.join(runDir, 'research/plan.json')
    const before = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null
    assert.throws(
      () => research.run({ positional: ['research', 'plan', runDir], flags: { file: plan } }),
      `${status}: a terminal case refuses the write`,
    )
    const after = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null
    assert.equal(after, before, `${status}: the artifact is not rewritten`)
  }
})

// BUG-780 regression: the transition and its audit row are one commit
test('a transition and its audit row are one commit', () => {
  // `advance` used to mutate and then append, so a failed append left a committed
  // transition (and an append-first order left a PASS row for one that failed).
  // The single commit writes neither or both (BUG-780).
  const runDir = freshRun({ type: 'quick_review' })
  const log = path.join(runDir, 'logs/checks.md')
  const before = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''
  const phase = readState(runDir).phase

  assert.throws(
    () => mutateStateWithAudit(
      runDir,
      (draft) => { draft.phase = 'framed' },
      { expect: () => false, staleMessage: 'stale snapshot', append: { file: 'logs/checks.md', text: '| x | advance:framed | PASS | y |\n' } },
    ),
    /stale snapshot/,
  )
  assert.equal(readState(runDir).phase, phase, 'no phase change')
  assert.equal(fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '', before, 'no audit row')

  mutateStateWithAudit(runDir, (draft) => { draft.phase = 'framed' }, { append: { file: 'logs/checks.md', text: '| x | advance:framed | PASS | y |\n' } })
  assert.equal(readState(runDir).phase, 'framed')
  assert.match(fs.readFileSync(log, 'utf8'), /advance:framed \| PASS/)
})

// BUG-768 regression
test('a decide refused by a broken GOAL.md leaves no decision row', () => {
  // The ledger row was appended before the state commit, so a decide the command
  // reported as failed was still honored by the next advance (BUG-768).
  const runDir = freshRun({ type: 'decision_review' })
  confirmFrame(runDir)
  const before = readState(runDir)
  const goal = path.join(runDir, 'frame/GOAL.md')
  fs.rmSync(goal, { force: true })
  fs.mkdirSync(goal)

  assert.throws(() => decide.run({ positional: ['decide', runDir, '--owner', 'operator'], flags: { type: 'frame_run', option: 'confirm' } }))
  assert.doesNotMatch(fs.readFileSync(path.join(runDir, 'decisions/DECISIONS.md'), 'utf8'), /^\| DEC-002 /m)
  assert.deepEqual(readState(runDir), before)
})

test('a decide whose CURRENT.md is a directory leaves no decision row', () => {
  // The card's second mechanism: `CURRENT.md` replaced by a directory.
  const runDir = freshRun({ type: 'decision_review' })
  confirmFrame(runDir)
  const current = path.join(runDir, 'CURRENT.md')
  fs.rmSync(current, { force: true })
  fs.mkdirSync(current)
  const rows = path.join(runDir, 'decisions/DECISIONS.md')
  const before = fs.readFileSync(rows, 'utf8')

  assert.throws(() => decide.run({ positional: ['decide', runDir, '--owner', 'operator'], flags: { type: 'frame_run', option: 'confirm' } }))
  assert.equal(fs.readFileSync(rows, 'utf8'), before)
})

// BUG-786 regression
test('a research plan whose derived Markdown write fails leaves no plan.json', () => {
  // `writePlan` committed plan.json and then the derived RESEARCH_PLAN.md, so a
  // failed second write left a machine view the human view never saw, and the
  // retry could never reach success (BUG-786).
  const runDir = freshRun()
  const researchDir = path.join(runDir, 'research')
  fs.mkdirSync(researchDir, { recursive: true })
  const markdown = path.join(researchDir, 'RESEARCH_PLAN.md')
  fs.mkdirSync(markdown)
  const planFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-plan-')), 'plan.json')
  fs.writeFileSync(planFile, `${JSON.stringify({
    schema: 1,
    plan_id: 'RP-1',
    gap_basis_refs: ['B-001'],
    purpose: 'one plan, two views',
    urls: [{ url: 'https://example.test/a', purpose: 'fixture' }],
    limits: {},
    output_handling: 'cite only',
    status: 'draft',
  })}\n`, 'utf8')

  const refused = refusalOf(() => research.run({ positional: ['research', 'plan', runDir], flags: { file: planFile } }))
  assert.equal(fs.existsSync(path.join(researchDir, 'plan.json')), false, 'no machine view survives the failed derived write')
  assert.ok(fs.lstatSync(markdown).isDirectory(), 'the refusal leaves the swapped entry alone')
  assert.match(refused.message, /G20: cannot commit research\/RESEARCH_PLAN\.md: it is not a regular file/)
})

// BUG-784 regression
test('a research approve whose plan write fails leaves no decision row', () => {
  // `research approve` committed the research_approve decision and then the plan
  // mirror, so a failed plan write recorded an approval the plan never got, and
  // the retry appended a second DEC row (BUG-784).
  const runDir = freshRun()
  const planFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-plan-')), 'plan.json')
  fs.writeFileSync(planFile, `${JSON.stringify({
    schema: 1,
    plan_id: 'RP-1',
    gap_basis_refs: ['B-001'],
    purpose: 'one decision, one plan',
    urls: [{ url: 'https://example.test/a', purpose: 'fixture' }],
    limits: {},
    output_handling: 'cite only',
    status: 'draft',
  })}\n`, 'utf8')
  void research.run({ positional: ['research', 'plan', runDir], flags: { file: planFile } })
  const ledger = path.join(runDir, 'decisions/DECISIONS.md')
  const ledgerBefore = fs.readFileSync(ledger, 'utf8')
  const stateBefore = readState(runDir)
  const markdown = path.join(runDir, 'research/RESEARCH_PLAN.md')
  fs.rmSync(markdown)
  fs.mkdirSync(markdown)

  assert.throws(
    () => research.run({ positional: ['research', 'approve', runDir], flags: { plan: 'RP-1', owner: 'operator' } }),
    /G20: cannot commit research\/RESEARCH_PLAN\.md: it is not a regular file/,
  )
  assert.equal(fs.readFileSync(ledger, 'utf8'), ledgerBefore, 'no decision row survives the failed plan write')
  assert.equal(readState(runDir).revision, stateBefore.revision, 'state is untouched')
  const plan = JSON.parse(fs.readFileSync(path.join(runDir, 'research/plan.json'), 'utf8')) as { status?: string; approved_by?: string | null }
  assert.equal(plan.status, 'draft', 'the plan stays a draft')
  assert.ok(!plan.approved_by, 'the plan records no approver')
})

// BUG-782 regression
test('a rerun whose audit append fails leaves no rotation and no state change', () => {
  // `rerun` rotated the iteration and committed the state, then failed its
  // journal/check rows; the retry was refused by the phase guard (BUG-782).
  const runDir = reviewedDecisionCase()
  const before = readState(runDir)
  const log = path.join(runDir, 'logs/checks.md')
  fs.rmSync(log, { force: true })
  fs.mkdirSync(log)

  const refused = refusalOf(() => rerun.run({ positional: ['rerun', runDir], flags: { reason: 'probe' } }))
  assert.deepEqual(readState(runDir), before, 'no iteration, phase, or revision change')
  assert.equal(fs.existsSync(path.join(runDir, 'history/iter-0')), false, 'no rotation survives')
  assert.match(refused.message, /G20: cannot commit logs\/checks\.md: it is not a regular file/)
})

// BUG-783 regression
test('a block_disposition whose state commit fails leaves no feedback answer', () => {
  // `decide --type block_disposition` wrote the answer row before the decision
  // transaction, so a failed decision left a recorded answer and cleared the
  // pending block (BUG-783).
  const runDir = reviewedDecisionCase()
  block.run({ positional: ['block', runDir], flags: { reason: 'probe' } })
  const feedback = path.join(runDir, 'human/FEEDBACK.md')
  const before = fs.readFileSync(feedback, 'utf8')
  const current = path.join(runDir, 'CURRENT.md')
  fs.rmSync(current)
  fs.mkdirSync(current)

  assert.throws(
    () => decide.run({ positional: ['decide', runDir, '--owner', 'operator'], flags: { type: 'block_disposition', option: 'block', owner: 'operator' } }),
    /G20: cannot commit CURRENT\.md: it is not a regular file/,
  )
  assert.equal(fs.readFileSync(feedback, 'utf8'), before, 'no answer row for a decision that did not commit')
  assert.notEqual(readState(runDir).status, 'blocked')
  assert.equal(fs.existsSync(path.join(runDir, 'decisions/DECISIONS.md')), true)
})

// BUG-790 regression
test('a block whose journal append fails leaves no request behind', () => {
  // `bsim block` wrote the request row and then the journal; a failed journal
  // left the request and the retry wrote a second one (BUG-790).
  const runDir = freshRun()
  const journal = path.join(runDir, 'journal.md')
  fs.rmSync(journal, { force: true })
  fs.mkdirSync(journal)

  assert.throws(
    () => block.run({ positional: ['block', runDir], flags: { reason: 'probe' } }),
    /G20: cannot commit journal\.md: it is not a regular file/,
  )
  const feedback = path.join(runDir, 'human/FEEDBACK.md')
  const text = fs.existsSync(feedback) ? fs.readFileSync(feedback, 'utf8') : ''
  assert.doesNotMatch(text, /BLOCK REQUEST: probe/, 'no request row without its journal entry')
  assert.ok(fs.lstatSync(journal).isDirectory(), 'the refusal leaves the swapped entry alone')
})

// BUG-791 regression
test('a close whose trace freeze fails leaves the run unclosed at reviewed', () => {
  // `advance --to closed` committed the close and then failed the frozen summary,
  // breaking "a closed run keeps a frozen trace summary" with no command that
  // rebuilds it (BUG-791).
  const runDir = reviewedViaCli('quick_review')
  const home = path.join(path.dirname(runDir), 'home')
  const workspace = path.dirname(path.dirname(runDir))
  const sid = 'session-close-0001'
  const dir = path.join(home, 'sessions', '--close--', sid)
  fs.mkdirSync(dir, { recursive: true })
  const events = [
    { type: 'session', id: sid, agentPreset: 'lead', cwd: workspace },
    { type: 'working-directory/change', data: { cwd: runDir } },
    { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: 'Lead.' }] } } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }] } } },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] } } },
    { type: 'turn/end' },
  ]
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  withHome(home, () => session.run({ positional: ['session', runDir], flags: { id: sid } }))
  decide.run({ positional: ['decide', runDir, '--owner', 'operator'], flags: { type: 'review_route', option: 'finalize', owner: 'operator' } })
  decide.run({ positional: ['decide', runDir, '--owner', 'operator'], flags: { type: 'candidate_disposition', option: 'adopt', owner: 'operator' } })
  writeFinal(runDir)
  const summary = path.join(runDir, 'logs/session-summary.json')
  fs.rmSync(summary, { force: true })
  fs.mkdirSync(summary)

  const refused = withHome(home, () => refusalOf(() => advance.run({ positional: ['advance', runDir], flags: { to: 'closed' } })))
  assert.equal(readState(runDir).phase, 'reviewed', 'the close did not commit')
  assert.equal(readState(runDir).status, 'human_review_needed')
  assert.match(refused.message, /G20: cannot commit logs\/session-summary\.json: it is not a regular file/)
})

// BUG-781..792 class asset: a command's second write is not a second commit
test('one command, one commit: a failed second write leaves the case byte-identical', () => {
  // The per-card regressions pin each command's own artifacts. This table pins
  // the class: whatever the command would have written second, the case on disk
  // is byte-identical to the world before it.
  const planFile = (): string => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-plan-')), 'plan.json')
    fs.writeFileSync(file, `${JSON.stringify({
      schema: 1,
      plan_id: 'RP-1',
      gap_basis_refs: ['B-001'],
      purpose: 'one command, one commit',
      urls: [{ url: 'https://example.test/a', purpose: 'fixture' }],
      limits: {},
      output_handling: 'cite only',
      status: 'draft',
    })}\n`, 'utf8')
    return file
  }
  const studyRun = (): string => {
    const runDir = freshRun({ type: 'decision_review' })
    writeBasis(runDir)
    confirmFrame(runDir)
    const goalPath = path.join(runDir, 'frame/GOAL.md')
    fs.writeFileSync(goalPath, fs.readFileSync(goalPath, 'utf8').replace('| evidence | bp_only |', '| evidence | public_research |'), 'utf8')
    advance.run({ positional: ['advance', runDir], flags: { to: 'framed' } })
    advance.run({ positional: ['advance', runDir], flags: { to: 'basis' } })
    void research.run({ positional: ['research', 'plan', runDir], flags: { file: planFile() } })
    void research.run({ positional: ['research', 'approve', runDir], flags: { plan: 'RP-1', owner: 'operator' } })
    return runDir
  }
  const sessionHome = (runDir: string, sid: string): string => {
    const home = path.join(path.dirname(runDir), 'home')
    const dir = path.join(home, 'sessions', '--matrix--', sid)
    fs.mkdirSync(dir, { recursive: true })
    const events = [
      { type: 'session', id: sid, agentPreset: 'lead', cwd: path.dirname(path.dirname(runDir)) },
      { type: 'working-directory/change', data: { cwd: runDir } },
      { type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: 'Lead.' }] } } },
      { type: 'turn/end' },
    ]
    fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
    return home
  }

  interface Cell {
    name: string
    build: () => { runDir: string; home?: string }
    sink: string
    run: (runDir: string, home?: string) => unknown
  }
  const cells: Cell[] = [
    { name: 'block', build: () => ({ runDir: freshRun() }), sink: 'journal.md', run: runDir => block.run({ positional: ['block', runDir], flags: { reason: 'probe' } }) },
    {
      name: 'accept-pack',
      build: () => {
        const runDir = freshRun()
        mutateState(runDir, (state) => {
          ;(state.agent_pack as { behaviorDigest: string | null }).behaviorDigest = 'b'.repeat(64)
        })
        return { runDir }
      },
      sink: 'logs/checks.md',
      run: runDir => acceptPack.run({ positional: ['accept-pack', runDir], flags: {} }),
    },
    { name: 'research plan', build: () => ({ runDir: freshRun() }), sink: 'research/RESEARCH_PLAN.md', run: runDir => research.run({ positional: ['research', 'plan', runDir], flags: { file: planFile() } }) },
    {
      name: 'research record',
      build: () => ({ runDir: studyRun() }),
      sink: 'basis/BASIS.md',
      run: runDir => research.run({ positional: ['research', 'record', runDir], flags: {
        url: 'https://example.test/a', sha256: 'a'.repeat(64), 'retrieved-at': '2026-12-14T00:00:00.000Z',
        license: 'CC-BY', freshness: 'fresh', quality: 'primary',
      } }),
    },
    {
      name: 'session',
      build: () => {
        const runDir = freshRun()
        return { runDir, home: sessionHome(runDir, 'session-matrix-0001') }
      },
      sink: 'journal.md',
      run: (runDir, home) => withHome(home, () => session.run({ positional: ['session', runDir], flags: { id: 'session-matrix-0001' } })),
    },
  ]

  for (const cell of cells) {
    const { runDir, home } = cell.build()
    const sink = path.join(runDir, cell.sink)
    fs.rmSync(sink, { recursive: true, force: true })
    fs.mkdirSync(sink)
    const before = fileHashes(runDir)
    assert.throws(() => cell.run(runDir, home), `${cell.name} must refuse a broken write target`)
    assert.deepEqual(fileHashes(runDir), before, `${cell.name}: every artifact is byte-identical after the failed write`)
    assert.ok(fs.lstatSync(sink).isDirectory(), `${cell.name}: the refusal leaves the swapped entry alone`)
  }
})

// BUG-1007 regression
test('trace --events/--write and brief --write honor --json or reject it explicitly', () => {
  const runDir = freshRun()
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  mutateState(runDir, (s) => { s.phase = 'reviewed'; s.status = 'human_review_needed' })
  ensureBrief(runDir)

  const captured: string[] = []
  const origWrite = process.stdout.write.bind(process.stdout)
  process.stdout.write = (chunk: string | Uint8Array) => {
    captured.push(String(chunk))
    return true
  }
  try {
    captured.length = 0
    assert.equal(trace.run({ positional: ['trace', runDir], flags: { events: true, json: true } }), 0)
    const ev = JSON.parse(captured.join('')) as { events?: unknown[] }
    assert.ok(Array.isArray(ev.events))

    captured.length = 0
    assert.equal(trace.run({ positional: ['trace', runDir], flags: { write: true, json: true } }), 0)
    const wr = JSON.parse(captured.join('')) as { wrote?: string }
    assert.equal(typeof wr.wrote, 'string')

    captured.length = 0
    assert.equal(brief.run({ positional: ['brief', runDir], flags: { write: true, json: true } }), 0)
    const br = JSON.parse(captured.join('')) as { ok?: boolean; digest?: string }
    assert.equal(br.ok, true)
    assert.match(br.digest ?? '', /^[a-f0-9]{64}$/)
  } finally {
    process.stdout.write = origWrite
  }
})

// BUG-1015 regression
test('parseCommand rejects duplicate flags and handles --, --flag=val, and unknown flag before --help', async () => {
  assert.throws(
    () => parseCommand(['--out', 'safe.tar', '--out', 'evil.tar'], { out: { type: 'string' } }),
    /duplicate flag/i,
  )
  const afterDashDash = parseCommand(['--', 'foo'], { out: { type: 'string' } })
  assert.deepEqual(afterDashDash.positional, ['foo'])
  const eqParsed = parseCommand(['--out=a.tar'], { out: { type: 'string' } })
  assert.equal(eqParsed.flags.out, 'a.tar')

  const origErr = process.stderr.write.bind(process.stderr)
  process.stderr.write = () => true
  try {
    await assert.rejects(() => cliMain(['status', '--unknown-flag', '--help']), /unknown flag/i)
  } finally {
    process.stderr.write = origErr
  }
})

function seedReviewedRerunCase(runDir: string): void {
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Should we launch?' })
  writeFrame(runDir)
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  mutateState(runDir, (s) => { s.phase = 'basis'; s.status = 'draft_by_agent'; s.basis_digest = digest })
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  mutateState(runDir, (s) => { s.phase = 'reviewed'; s.status = 'human_review_needed'; s.basis_digest = digest; s.session_id = 'session-seq' })
  writeFinal(runDir)
  writeCurrent(runDir)
  appendPresentReceipt(runDir, { schema: 1, session_id: 'session-seq', path: 'deliverables/FINAL.md', seq: 7, call_id: null, turn: null, presented_at: new Date().toISOString(), pack: null })
}

test('rerun rolls back failed invalidation writes and rejects symlinked basis/basis.json', () => {
  const root = tempDir('bsim-rerun-tx-')
  const runDir = path.join(root, 'ws', 'runs', 'case-rerun-tx')
  seedReviewedRerunCase(runDir)
  const marker = path.join(runDir, 'logs/present.invalidated.json')
  fs.mkdirSync(marker, { recursive: true })
  const before = readState(runDir)
  const beforeHashes = fileHashes(runDir)
  assert.throws(() => rerun.run({ positional: ['rerun', runDir], flags: { reason: 'revise' } }), /present\.invalidated|not a regular file/i)
  const after = readState(runDir)
  assert.equal(after.phase, before.phase)
  assert.equal(after.iteration, before.iteration)
  assert.equal(after.revision, before.revision)
  assert.deepEqual(fileHashes(runDir), beforeHashes)
  assert.equal(fs.existsSync(path.join(runDir, 'history', `iter-${before.iteration}`)), false)
  assert.equal(findPresentReceipt(runDir, 'session-seq', 'deliverables/FINAL.md')?.seq, 7)

  fs.rmdirSync(marker)
  assert.equal(rerun.run({ positional: ['rerun', runDir], flags: { reason: 'revise' } }), 0)
  assert.equal(readState(runDir).phase, 'basis')
  assert.equal(readState(runDir).iteration, before.iteration + 1)
  assert.ok(fs.existsSync(path.join(runDir, 'history', `iter-${before.iteration}`, 'basis/basis.json')))
  assert.ok(fs.existsSync(path.join(runDir, 'history', `iter-${before.iteration}`, 'basis/sources.json')))
  assert.equal(findPresentReceipt(runDir, 'session-seq', 'deliverables/FINAL.md'), null)

  const symDir = path.join(root, 'ws', 'runs', 'case-rerun-sym')
  seedReviewedRerunCase(symDir)
  const outside = path.join(root, 'outside-basis.json')
  fs.copyFileSync(path.join(symDir, 'basis/basis.json'), outside)
  fs.rmSync(path.join(symDir, 'basis/basis.json'))
  fs.symlinkSync(outside, path.join(symDir, 'basis/basis.json'))
  const symBefore = readState(symDir)
  assert.throws(() => rerun.run({ positional: ['rerun', symDir], flags: { reason: 'symlink check' } }), /symlink|G18|outside/i)
  assert.equal(readState(symDir).iteration, symBefore.iteration)
  assert.equal(fs.existsSync(path.join(symDir, 'history', `iter-${symBefore.iteration}`)), false)
})

test('research record round-trips special URLs (backtick, backslash, comment markers, CRLF) through checkSources', async () => {
  for (const [url, license] of [
    ['https://example.com/a`b', 'MIT`x'],
    ['https://example.com/a\\b', 'MIT'],
    ['https://example.com/a<!--b', 'MIT'],
    ['https://example.com/a-->b', 'MIT'],
    ['https://example.com/a\nb', 'MIT'],
    ['https://example.com/a\rb', 'MIT'],
  ] as const) {
    const root = tempDir('bsim-research-rt-')
    const runDir = path.join(root, 'case')
    initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
    writeFrame(runDir, { evidence: 'public_research' })
    writeBasis(runDir)
    mutateState(runDir, (s) => { s.phase = 'basis'; s.status = 'draft_by_agent' })
    const planFile = path.join(root, 'plan.json')
    fs.writeFileSync(planFile, JSON.stringify({
      schema: 1, plan_id: 'P1', gap_basis_refs: ['B-1'], purpose: 'api',
      urls: [{ url, purpose: 'data' }], limits: { max_pages: 1 }, output_handling: 'summarize in basis/sources.json', status: 'draft',
    }))
    await research.run({ positional: ['research', 'plan', runDir], flags: { file: planFile } })
    await research.run({ positional: ['research', 'approve', runDir], flags: { plan: 'P1', owner: 'operator' } })
    await research.run({
      positional: ['research', 'record', runDir],
      flags: { url, sha256: 'b'.repeat(64), 'retrieved-at': '2026-12-01T00:00:00Z', license, freshness: 'current', quality: 'high' },
    })
    const sources = checkSources(runDir)
    assert.equal(sources.ok, true, `${JSON.stringify(url)}: ${sources.errors.join('; ')}`)
    const ledger = JSON.parse(fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8')) as { sources: Array<{ source_id: string; locator: string }> }
    assert.equal(ledger.sources.find(s => s.source_id === 'SRC-2')?.locator, url)
  }
})

test('bsim brief --write --json emits structured JSON and exits 2 on failure', async () => {
  const result = await runCliInProcess(['brief', freshRun(), '--write', '--json'])
  assert.equal(result.status, 2)
  const parsed = JSON.parse(result.stdout) as { errors?: unknown[] }
  assert.ok(Array.isArray(parsed.errors) && parsed.errors.length > 0)
})
