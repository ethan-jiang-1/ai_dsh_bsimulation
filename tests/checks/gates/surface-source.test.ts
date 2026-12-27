import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { surfaceSourceProblems } from '../../../checks/gates/surface-source.ts'
import { surfaceOf } from '../../../tools/evidence/surface.ts'
import { DECISION_TYPES } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { phaseGates } from '../../../packages/bizsim-pack/src/lib/gates/phase-gates.ts'
import { decide } from '../../../packages/bizsim-pack/scripts/bsim/commands/ledger.ts'
import { at, tempRoot, write } from '../../helpers/paths.ts'

const PACK = 'packages/bizsim-pack'
const SNAPSHOT = 'snapshots/surface/assembled.json'

/** A minimal pack whose surface is real enough for `surfaceOf`. */
function writePack(root: string, { patch = '# lead\n- insert: []\n', version = '1.0.0' } = {}): void {
  write(root, `${PACK}/package.json`, JSON.stringify({
    name: 'dsh-bizsim-pack',
    version,
    dsh: { client: { platform: 'web', inject: ['@deepseek-ai/dsh-client-locale'] } },
  }))
  write(root, `${PACK}/presets/lead/preset.patch.yml`, patch)
  write(root, `${PACK}/presets/lead/skills/start/SKILL.md`, [
    '---',
    'name: start',
    'description: open a case',
    '---',
    '',
    'Body.',
    '',
  ].join('\n'))
}

/** Record the snapshot the way the release smoke does: from the real surface. */
function record(root: string): void {
  const surface = surfaceOf({ packRoot: path.join(root, PACK) })
  write(root, SNAPSHOT, `${JSON.stringify(surface, null, 2)}\n`)
}

test('a freshly recorded snapshot has no surface-source problems', () => {
  const root = tempRoot()
  writePack(root)
  record(root)
  assert.deepEqual(surfaceSourceProblems(root), [])
})

test('a preset edit without a re-record names the preset and the record command', () => {
  const root = tempRoot()
  writePack(root)
  record(root)
  write(root, `${PACK}/presets/lead/preset.patch.yml`, '# lead changed\n- insert: []\n')
  const problems = surfaceSourceProblems(root)
  assert.match(problems.join('\n'), /preset lead: patch text changed/)
  assert.match(problems.join('\n'), /--record-surface/)
})

test('a skill description edit is a catalog change, not a silent pass', () => {
  const root = tempRoot()
  writePack(root)
  record(root)
  write(root, `${PACK}/presets/lead/skills/start/SKILL.md`, [
    '---',
    'name: start',
    'description: open a case differently',
    '---',
    '',
    'Body.',
    '',
  ].join('\n'))
  assert.match(surfaceSourceProblems(root).join('\n'), /preset lead: skill catalog changed/)
})

test('a version bump is a pack change', () => {
  const root = tempRoot()
  writePack(root)
  record(root)
  writePack(root, { version: '2.0.0' })
  assert.match(surfaceSourceProblems(root).join('\n'), /pack changed/)
})

test('a missing snapshot fails and says how to produce it', () => {
  const root = tempRoot()
  writePack(root)
  const problems = surfaceSourceProblems(root)
  assert.equal(problems.length, 1)
  assert.match(problems[0] ?? '', /missing/)
  assert.match(problems[0] ?? '', /profile-smoke\.ts --record-surface/)
})

test('a corrupt snapshot fails loudly instead of reading as unchanged', () => {
  const root = tempRoot()
  writePack(root)
  write(root, SNAPSHOT, '{')
  assert.match(surfaceSourceProblems(root).join('\n'), /unreadable/)
})

test('a snapshot whose byte ledger moved is not ignored', () => {
  const root = tempRoot()
  writePack(root)
  record(root)
  const file = path.join(root, SNAPSHOT)
  const snapshot = JSON.parse(fs.readFileSync(file, 'utf8')) as { sizes: { totals: { patchBytes: number } } }
  snapshot.sizes.totals.patchBytes += 1
  fs.writeFileSync(file, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')
  assert.match(surfaceSourceProblems(root).join('\n'), /prompt byte ledger changed/)
})

// BUG-1061 regression
test('validator preset/skill name validated_by, decide usage matches DECISION_TYPES, and reference docs match phase-gates and multi-member PEV-C', () => {
  const validatorPatch = fs.readFileSync(at('packages/bizsim-pack/presets/validator/preset.patch.yml'), 'utf8')
  const pevSkill = fs.readFileSync(at('packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md'), 'utf8')
  assert.match(validatorPatch, /validated_by:\s*validator/)
  assert.match(pevSkill, /validated_by:\s*validator/)

  for (const type of DECISION_TYPES) {
    assert.ok(decide.usage.includes(type), `decide.usage must include ${type}`)
  }

  const evidence = fs.readFileSync(at('packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md'), 'utf8')
  assert.match(evidence, /confirmed comparison set/)
  assert.doesNotMatch(evidence, /checks only `active_candidate`/)

  const startSkill = fs.readFileSync(at('packages/bizsim-pack/presets/lead/skills/start/SKILL.md'), 'utf8')
  assert.doesNotMatch(startSkill, /stop option \(recommended first\)/i)
  assert.match(startSkill, /Confirm option \(recommended first\)/i)

  const phasesDoc = fs.readFileSync(at('packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md'), 'utf8')
  for (const target of ['reviewed', 'closed'] as const) {
    for (const gate of phaseGates('quick_review', target)) {
      assert.match(phasesDoc, new RegExp(`\`${gate}\``), `PHASES.md must mention ${gate} for ${target}`)
    }
  }
})

test('surface-source enforces byte ceilings and KV-Cache prefix redlines (Pass -> Fail -> Pass)', () => {
  const root = tempRoot()
  writePack(root)
  record(root)
  assert.deepEqual(surfaceSourceProblems(root), [])

  // Fail: unbudgeted surface file over 4096B threshold
  const extraRel = `${PACK}/scaffold/templates/run/reference/EXTRA.md`
  write(root, extraRel, `${'a'.repeat(4200)}\n`)
  const overBudget = surfaceSourceProblems(root)
  assert.match(overBudget.join('\n'), /surface budget:.*EXTRA\.md/)

  // Fail: volatile runtime expression + literal ISO timestamp + template var + AGENTS.md > 100 lines
  write(root, extraRel, 'Use Date.now() and 2026-12-26T20:04:26Z and {{timestamp}}.\n')
  write(root, 'AGENTS.md', `${Array.from({ length: 105 }, (_, i) => `line ${i}`).join('\n')}\n`)
  const kvRisks = surfaceSourceProblems(root).join('\n')
  assert.match(kvRisks, /volatile-runtime-expression/)
  assert.match(kvRisks, /static-iso-timestamp/)
  assert.match(kvRisks, /volatile-prefix-variable/)
  assert.match(kvRisks, /root-agents-line-budget/)

  // Fail: split COMMUNICATION/OPERATIONS files no longer carry inflated hotspot ceilings
  const commRel = `${PACK}/scaffold/templates/run/reference/COMMUNICATION.md`
  write(root, commRel, `${'c'.repeat(4200)}\n`)
  assert.match(surfaceSourceProblems(root).join('\n'), /surface budget:.*COMMUNICATION\.md/)

  // Pass again once fixed
  fs.rmSync(path.join(root, extraRel))
  fs.rmSync(path.join(root, commRel))
  write(root, 'AGENTS.md', '# Agents\n\nShort.\n')
  assert.deepEqual(surfaceSourceProblems(root), [])
})
