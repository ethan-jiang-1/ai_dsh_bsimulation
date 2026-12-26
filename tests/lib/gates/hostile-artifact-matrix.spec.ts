import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { GATES as CHECK_GATES, runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { checkBrief } from '../../../packages/bizsim-pack/src/lib/gates/brief.ts'
import { writeCurrent } from '../../../packages/bizsim-pack/src/lib/state.ts'
import {
  syncEvidenceHeaders,
  writeAssessment,
  writeBasis,
  writeFinal,
  writeFrame,
  writePanel,
  writePevLane,
  writeScenarios,
} from '../../helpers/run.ts'
import { BP } from '../../helpers/paths.ts'
import { checkAgentPack } from '../../../packages/bizsim-pack/src/lib/gates/agent-pack.ts'
import { checkAssessment } from '../../../packages/bizsim-pack/src/lib/gates/assessment.ts'
import { checkAuthorize } from '../../../packages/bizsim-pack/src/lib/gates/authorize.ts'
import { checkBasis } from '../../../packages/bizsim-pack/src/lib/gates/basis.ts'
import { checkFinal } from '../../../packages/bizsim-pack/src/lib/gates/final.ts'
import { checkFrame } from '../../../packages/bizsim-pack/src/lib/gates/frame.ts'
import { checkPanel } from '../../../packages/bizsim-pack/src/lib/gates/panel.ts'
import { checkPev } from '../../../packages/bizsim-pack/src/lib/gates/pev.ts'
import { checkPlan } from '../../../packages/bizsim-pack/src/lib/gates/plan.ts'
import { checkRecord } from '../../../packages/bizsim-pack/src/lib/gates/record.ts'
import { checkReview } from '../../../packages/bizsim-pack/src/lib/gates/review.ts'
import { checkScenario } from '../../../packages/bizsim-pack/src/lib/gates/scenario.ts'
import { checkSources } from '../../../packages/bizsim-pack/src/lib/gates/sources.ts'
import { checkStructure } from '../../../packages/bizsim-pack/src/lib/gates/structure.ts'
import { checkTrace } from '../../../packages/bizsim-pack/src/lib/gates/trace.ts'

const tempDirs: string[] = []
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-hostile-${prefix}-`))
  tempDirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

function setState(runDir: string, patch: Record<string, unknown>): void {
  const file = path.join(runDir, 'state.json')
  const current = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  fs.writeFileSync(file, `${JSON.stringify({ ...current, ...patch }, null, 2)}\n`)
}

/** A reviewed quick_review run whose brief, final, and PEV gates pass before any hostile artifact. */
function seedHostileBase(runDir: string): void {
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  writeFrame(runDir)
  writeBasis(runDir)
  const digest = basisDigest(runDir)
  setState(runDir, { phase: 'basis', status: 'draft_by_agent', basis_digest: digest })
  writeScenarios(runDir)
  writeAssessment(runDir)
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  setState(runDir, { phase: 'reviewed', status: 'human_review_needed', basis_digest: digest })
  writeCurrent(runDir)
  appendDecision(runDir, { type: 'review_route', option: 'finalize', owner: 'operator' })
  writeFinal(runDir)
  const adopt = appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  syncEvidenceHeaders(runDir)
  const finalFile = path.join(runDir, 'deliverables/FINAL.md')
  fs.writeFileSync(
    finalFile,
    fs.readFileSync(finalFile, 'utf8').replace('## Human decision record\n', `## Human decision record\n\n- H2 decision: ${adopt}\n`),
  )
  writeCurrent(runDir)
}

type GateName = 'brief' | 'final' | 'pev' | 'all'
const GATES: readonly GateName[] = ['brief', 'final', 'pev', 'all']

interface HostileArtifact {
  readonly name: string
  readonly apply: (runDir: string) => void
  /**
   * The gates that consume this artifact, with the error text that attributes
   * the rejection to it (implies ok:false). Every other gate only has to stay
   * total: a data result, no throw, no host path.
   */
  readonly rejects: Partial<Record<GateName, RegExp>>
}

const STATE_REJECTS: Partial<Record<GateName, RegExp>> = {
  brief: /state: /,
  final: /state: /,
  pev: /state: /,
  all: /state: /,
}

const STATE_ARTIFACTS: readonly HostileArtifact[] = [
  {
    name: 'state.json missing',
    apply: (runDir) => {
      fs.rmSync(path.join(runDir, 'state.json'))
    },
    rejects: STATE_REJECTS,
  },
  {
    name: 'state.json empty',
    apply: (runDir) => {
      fs.writeFileSync(path.join(runDir, 'state.json'), '')
    },
    rejects: STATE_REJECTS,
  },
  {
    name: 'state.json invalid JSON',
    apply: (runDir) => {
      fs.writeFileSync(path.join(runDir, 'state.json'), '{not json')
    },
    rejects: STATE_REJECTS,
  },
  {
    name: 'state.json null',
    apply: (runDir) => {
      fs.writeFileSync(path.join(runDir, 'state.json'), 'null')
    },
    rejects: STATE_REJECTS,
  },
  {
    name: 'state.json array',
    apply: (runDir) => {
      fs.writeFileSync(path.join(runDir, 'state.json'), '[]')
    },
    rejects: STATE_REJECTS,
  },
  {
    name: 'state.json wrong phase type',
    apply: (runDir) => {
      setState(runDir, { phase: 42 })
    },
    rejects: STATE_REJECTS,
  },
  {
    name: 'state.json wrong run_type type',
    apply: (runDir) => {
      setState(runDir, { run_type: [] })
    },
    rejects: STATE_REJECTS,
  },
]

const ARTIFACT_SHAPES: readonly HostileArtifact[] = [
  {
    name: 'DECISION.json invalid JSON',
    apply: (runDir) => {
      fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), '{bad')
    },
    rejects: { brief: /DECISION\.json/, final: /DECISION\.json/, all: /DECISION\.json/ },
  },
  {
    name: 'DECISION.json null',
    apply: (runDir) => {
      fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), 'null')
    },
    rejects: { brief: /DECISION\.json/, final: /DECISION\.json/, all: /DECISION\.json/ },
  },
  {
    name: 'DECISIONS.md missing',
    apply: (runDir) => {
      fs.rmSync(path.join(runDir, 'decisions/DECISIONS.md'))
    },
    rejects: { all: /DECISIONS\.md/ },
  },
  {
    name: 'FINAL.md is a directory',
    apply: (runDir) => {
      fs.rmSync(path.join(runDir, 'deliverables/FINAL.md'), { force: true })
      fs.mkdirSync(path.join(runDir, 'deliverables/FINAL.md'), { recursive: true })
    },
    rejects: { brief: /FINAL\.md/, final: /FINAL\.md/, all: /FINAL\.md/ },
  },
  {
    name: 'ASSESSMENT.md is a directory',
    apply: (runDir) => {
      fs.rmSync(path.join(runDir, 'assessment/ASSESSMENT.md'), { force: true })
      fs.mkdirSync(path.join(runDir, 'assessment/ASSESSMENT.md'), { recursive: true })
    },
    rejects: { brief: /ASSESSMENT\.md/, all: /ASSESSMENT\.md/ },
  },
]

const HOSTILE = [...STATE_ARTIFACTS, ...ARTIFACT_SHAPES]

/**
 * One hostile artifact is fed to every gate. Every gate stays total (a data
 * result, never a throw and never a host path); the gates listed in `rejects`
 * must also return `{ok:false, errors}` naming the artifact.
 */
function assertHostileGateResult(result: { ok: boolean; errors: readonly string[] }, runDir: string): void {
  assert.equal(typeof result.ok, 'boolean')
  assert.ok(Array.isArray(result.errors), 'errors must be an array')
  for (const error of result.errors) assert.equal(typeof error, 'string')
  const text = result.errors.join('; ')
  assert.equal(text.includes(runDir), false, `gate error leaks the run dir: ${text}`)
  assert.equal(text.includes(os.tmpdir()), false, `gate error leaks the temp root: ${text}`)
  assert.doesNotMatch(text, /\/(?:Users|home|private|var|tmp)\//, `gate error leaks an absolute path: ${text}`)
}

test('hostile-artifact matrix baseline: the seeded reviewed case passes brief, final, and PEV', () => {
  const root = tempDir('baseline')
  const runDir = path.join(root, 'case')
  seedHostileBase(runDir)
  for (const gate of ['brief', 'final', 'pev'] as const) {
    const result = runGate(runDir, gate)
    assert.equal(result.ok, true, `${gate} must be green before any hostile artifact: ${result.errors.join('; ')}`)
    assertHostileGateResult(result, runDir)
  }
  // `all` also carries frame/authorize/trace baseline failures for this short
  // review case; it is still expected to be total and host-path free.
  assertHostileGateResult(runGate(runDir, 'all'), runDir)
})

test('hostile-artifact matrix: one bad artifact is fed to brief, final, PEV, and runGate all without a throw or a host path', () => {
  const root = tempDir('matrix')
  const base = path.join(root, 'base')
  seedHostileBase(base)
  for (const artifact of HOSTILE) {
    for (const gate of GATES) {
      const runDir = path.join(root, artifact.name.replaceAll(/[^a-z0-9]+/gi, '-'), gate)
      fs.cpSync(base, runDir, { recursive: true })
      artifact.apply(runDir)
      let result: ReturnType<typeof runGate> | undefined
      assert.doesNotThrow(() => {
        result = runGate(runDir, gate)
      }, `${artifact.name} / ${gate}: the gate must not throw`)
      assert.ok(result, `${artifact.name} / ${gate}: the gate must return a result`)
      assertHostileGateResult(result, runDir)
      const expected = artifact.rejects[gate]
      if (expected) {
        assert.equal(result.ok, false, `${artifact.name} / ${gate}: the gate must reject the hostile artifact`)
        assert.match(result.errors.join('; '), expected, `${artifact.name} / ${gate}: the error must name the artifact`)
      }
    }
  }
})

test('state.json missing is rejected without leaking the run dir', () => {
  const root = tempDir('state-missing')
  const runDir = path.join(root, 'case')
  seedHostileBase(runDir)
  fs.rmSync(path.join(runDir, 'state.json'))
  for (const gate of ['brief', 'final', 'pev', 'all'] as const) {
    let result: ReturnType<typeof runGate> | undefined
    assert.doesNotThrow(() => {
      result = runGate(runDir, gate)
    }, `${gate}: a missing state must be data, not a throw`)
    assert.ok(result)
    assert.equal(result.ok, false)
    const text = result.errors.join('; ')
    assert.match(text, /state: /)
    assert.match(text, /state\.json is missing/)
    assert.equal(text.includes(runDir), false, `${gate} leaks the run dir: ${text}`)
    assert.equal(text.includes(os.tmpdir()), false, `${gate} leaks the temp root: ${text}`)
  }
})

test('checkBrief returns data when ASSESSMENT.md is a directory', () => {
  const root = tempDir('checkbrief-dir')
  const runDir = path.join(root, 'case')
  seedHostileBase(runDir)
  fs.rmSync(path.join(runDir, 'assessment/ASSESSMENT.md'), { force: true })
  fs.mkdirSync(path.join(runDir, 'assessment/ASSESSMENT.md'), { recursive: true })
  let result: ReturnType<typeof checkBrief> | undefined
  assert.doesNotThrow(() => {
    result = checkBrief(runDir)
  }, 'the gate function itself must stay total')
  assert.ok(result)
  assert.equal(result.ok, false)
  assert.match(result.errors.join('; '), /is a directory, not a regular file/)
})

const DIRECT_GATES: ReadonlyArray<[string, (runDir: string) => { ok: boolean; errors: readonly string[] }]> = [
  ['pack', checkAgentPack],
  ['assessment', checkAssessment],
  ['authorize', checkAuthorize],
  ['basis', checkBasis],
  ['brief', checkBrief],
  ['final', checkFinal],
  ['frame', checkFrame],
  ['panel', checkPanel],
  ['pev', checkPev],
  ['plan', checkPlan],
  ['record', checkRecord],
  ['review', checkReview],
  ['scenario', checkScenario],
  ['sources', checkSources],
  ['structure', checkStructure],
  ['trace', checkTrace],
]

const SWEEP_SHAPES: readonly HostileArtifact[] = [
  {
    name: 'assessment/DECISIONS.md is a directory',
    apply: (runDir) => {
      const file = path.join(runDir, 'assessment/DECISIONS.md')
      fs.rmSync(file, { force: true })
      fs.mkdirSync(file, { recursive: true })
    },
    rejects: {},
  },
  {
    name: 'decisions/DECISIONS.md is a directory',
    apply: (runDir) => {
      const file = path.join(runDir, 'decisions/DECISIONS.md')
      fs.rmSync(file, { force: true })
      fs.mkdirSync(file, { recursive: true })
    },
    rejects: {},
  },
]

test('direct gate functions stay total on the hostile artifacts', () => {
  const root = tempDir('direct')
  const base = path.join(root, 'base')
  seedHostileBase(base)
  for (const artifact of [...HOSTILE, ...SWEEP_SHAPES]) {
    for (const [name, gate] of DIRECT_GATES) {
      const runDir = path.join(root, artifact.name.replaceAll(/[^a-z0-9]+/gi, '-'), name)
      fs.cpSync(base, runDir, { recursive: true })
      artifact.apply(runDir)
      let result: { ok: boolean; errors: readonly string[] } | undefined
      assert.doesNotThrow(() => {
        result = gate(runDir)
      }, `${artifact.name} / ${name}: the gate function must not throw`)
      assert.ok(result)
      assert.equal(typeof result.ok, 'boolean')
      assert.ok(Array.isArray(result.errors))
      const text = result.errors.join('; ')
      assert.equal(text.includes(runDir), false, `${artifact.name} / ${name}: the gate error leaks the run dir`)
      assert.equal(text.includes(os.tmpdir()), false, `${artifact.name} / ${name}: the gate error leaks the temp root`)
    }
  }
  assert.deepEqual(
    DIRECT_GATES.map(([name]) => name).sort(),
    CHECK_GATES.filter(name => name !== 'all' && name !== 'full').sort(),
    'every gate in GATES must be covered by the direct-gate sweep',
  )
})

test('unreadable deliverables directory is a contained gate error', (ctx) => {
  if (process.platform === 'win32') return ctx.skip('POSIX permissions only')
  if (typeof process.getuid === 'function' && process.getuid() === 0) return ctx.skip('root ignores directory modes')
  const root = tempDir('deliverables-unreadable')
  const runDir = path.join(root, 'case')
  seedHostileBase(runDir)
  const deliverables = path.join(runDir, 'deliverables')
  fs.chmodSync(deliverables, 0o000)
  try {
    for (const gate of ['structure', 'brief', 'final', 'all', 'full', 'structure/brief/final'] as const) {
      let result: ReturnType<typeof runGate> | undefined
      assert.doesNotThrow(() => {
        result = runGate(runDir, gate)
      }, `${gate}: an unreadable deliverables directory must be data, not a throw`)
      assert.ok(result, `${gate}: the gate must return a result`)
      assert.equal(result.ok, false, `${gate}: the unreadable artifact must reject the gate`)
      assertHostileGateResult(result, runDir)
      const text = result.errors.join('; ')
      assert.match(text, /deliverables\/FINAL\.md/, `${gate}: the error must name the artifact`)
      assert.match(text, /unreadable/, `${gate}: the error must classify the artifact as unreadable`)
      assert.doesNotMatch(text, /EACCES|lstat|gate crashed:/, `${gate}: no errno, lstat, or crash prefix`)
    }
  } finally {
    fs.chmodSync(deliverables, 0o755)
  }
})

test('an unreadable basis directory is reported as unreadable, not missing', (ctx) => {
  if (process.platform === 'win32') return ctx.skip('POSIX permissions only')
  if (typeof process.getuid === 'function' && process.getuid() === 0) return ctx.skip('root ignores directory modes')
  const root = tempDir('basis-unreadable')
  const runDir = path.join(root, 'case')
  seedHostileBase(runDir)
  const basis = path.join(runDir, 'basis')
  fs.chmodSync(basis, 0o000)
  try {
    let result: ReturnType<typeof runGate> | undefined
    assert.doesNotThrow(() => {
      result = runGate(runDir, 'all')
    }, 'an unreadable basis directory must be data, not a throw')
    assert.ok(result)
    assert.equal(result.ok, false)
    assertHostileGateResult(result, runDir)
    const text = result.errors.join('; ')
    const basisErrors = result.errors.filter(error => error.startsWith('basis: '))
    assert.ok(basisErrors.length > 0, 'the basis gate must report the unreadable directory')
    assert.ok(basisErrors.some(error => /unreadable/.test(error)), `basis must be reported as unreadable: ${basisErrors.join('; ')}`)
    assert.doesNotMatch(text, /missing basis\/BASIS\.md/, 'an unreadable directory is not a missing artifact')
    assert.match(text, /basis\/BASIS\.md/, 'the error must name the artifact')
    assert.doesNotMatch(text, /EACCES|lstat|gate crashed:/, 'no errno, lstat, or crash prefix')
  } finally {
    fs.chmodSync(basis, 0o755)
  }

  // Boundary: a genuinely missing artifact keeps its missing notice.
  fs.rmSync(path.join(basis, 'BASIS.md'))
  const missing = runGate(runDir, 'basis')
  assert.match(missing.errors.join('; '), /missing basis\/BASIS\.md/)
})
