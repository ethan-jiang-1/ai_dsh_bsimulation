import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  DERIVED_SETTINGS_VALUES,
  EVIDENCE_VALUES,
  OUTPUT_VALUES,
  PACE_VALUES,
  POSTURE_MAP,
  RunSettingsError,
  postureFromSettings,
  readRunSettings,
  runSettingsPath,
  validateRunSettingsInput,
  writeRunSettings,
} from '../../../packages/bizsim-pack/src/lib/run-settings.ts'
import { RUN_TYPES } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { POSTURE_VALUES } from '../../../packages/bizsim-pack/src/lib/posture.ts'
import { at, tempDir } from '../../helpers/paths.ts'

function tempWorkspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-run-settings-'))
  return { root, workspace: path.join(root, 'project') }
}

test('every settings option resolves to one posture value or a declared derivation', () => {
  const values: Record<'pace' | 'evidence' | 'output', readonly string[]> = {
    pace: PACE_VALUES,
    evidence: EVIDENCE_VALUES,
    output: OUTPUT_VALUES,
  }
  for (const field of Object.keys(values) as Array<keyof typeof values>) {
    assert.deepEqual(
      Object.keys(POSTURE_MAP[field]).sort(),
      [...values[field]].sort(),
      `${field} settings and mapping keys must agree`,
    )
    for (const value of values[field]) {
      const target = POSTURE_MAP[field][value]
      if ((DERIVED_SETTINGS_VALUES as readonly string[]).includes(value)) {
        assert.equal(target, null, `${field}:${value} must be derived, not copied`)
        continue
      }
      if (typeof target !== 'string') assert.fail(`${field}:${value} needs a legal target`)
      if (field === 'pace') assert.ok((RUN_TYPES as readonly string[]).includes(target), `${field}:${value} -> ${target} is not a run type`)
      else assert.ok((POSTURE_VALUES[field] ?? []).includes(target), `${field}:${value} -> ${target} is not a posture value`)
    }
  }
  assert.ok(EVIDENCE_VALUES.includes('named_human'), 'named_human must be reachable from the settings')
  assert.equal(POSTURE_MAP.evidence.named_human, 'named_human')
})

test('a custom requirement keeps its text in the note, never the value column', () => {
  const mapped = postureFromSettings({
    pace: 'custom',
    pace_text: 'two days',
    evidence: 'custom',
    evidence_text: 'three customer calls',
    output: 'custom',
    output_text: 'one page',
  })
  assert.equal(mapped.run_type, null)
  assert.equal(mapped.evidence, null)
  assert.equal(mapped.output, null)
  assert.equal(mapped.notes.pace, 'two days')
  assert.equal(mapped.notes.evidence, 'three customer calls')
  assert.equal(mapped.notes.output, 'one page')
  assert.deepEqual(mapped.derived, { pace: true, evidence: true, output: true })
})

test('auto derives and the enum values copy through', () => {
  const empty = postureFromSettings({})
  assert.deepEqual([empty.run_type, empty.evidence, empty.output], [null, null, null])
  assert.equal(postureFromSettings({ pace: 'fast' }).run_type, 'quick_review')
  assert.equal(postureFromSettings({ evidence: 'named_human' }).evidence, 'named_human')
  assert.equal(postureFromSettings({ output: 'board_memo' }).output, 'board_memo')
})

test('an empty custom is refused for every group', () => {
  for (const field of ['pace', 'evidence', 'output']) {
    assert.throws(
      () => validateRunSettingsInput({ [field]: 'custom', [`${field}_text`]: '   ' }),
      error => error instanceof RunSettingsError
        && error.code === 'custom-requires-text'
        && error.field === field,
      `${field} must be refused when custom has no text`,
    )
  }
  assert.doesNotThrow(() => validateRunSettingsInput({ pace: 'custom', pace_text: 'two days' }))
  assert.doesNotThrow(() => validateRunSettingsInput({ pace: 'auto', pace_text: '' }))
})

test('the writer refuses an empty custom before creating the run set', () => {
  const { root, workspace } = tempWorkspace()
  try {
    assert.throws(
      () => writeRunSettings(workspace, { pace: 'custom', pace_text: ' ' }),
      /pace is custom and needs pace_text/,
    )
    assert.equal(fs.existsSync(path.join(workspace, 'runs')), false, 'a refused write creates no run set')
    assert.equal(fs.existsSync(runSettingsPath(workspace)), false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a null or invalid locale keeps the recorded interface locale', () => {
  const { root, workspace } = tempWorkspace()
  try {
    writeRunSettings(workspace, { locale: 'en' })
    writeRunSettings(workspace, { pace: 'fast', locale: null })
    assert.equal(readRunSettings(workspace).locale, 'en', 'null must not drop the recorded locale')
    assert.equal(readRunSettings(workspace).pace, 'fast')
    writeRunSettings(workspace, { pace: 'slow', locale: 'fr' })
    assert.equal(readRunSettings(workspace).locale, 'en', 'an invalid value must not drop the recorded locale')
    writeRunSettings(workspace, { locale: 'zh' })
    assert.equal(readRunSettings(workspace).locale, 'zh', 'an explicit valid locale wins')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('an over-long custom is stored in full, not truncated', () => {
  const { root, workspace } = tempWorkspace()
  try {
    const requirement = 'Require a pilot in two regions. '.repeat(24).trim()
    assert.ok(requirement.length > 500)
    const written = writeRunSettings(workspace, { pace: 'custom', pace_text: requirement })
    assert.equal(written.pace_text, requirement)
    assert.equal(readRunSettings(workspace).pace_text, requirement, 'the file must keep the whole requirement')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a locale with surrounding whitespace records the trimmed value', () => {
  const { root, workspace } = tempWorkspace()
  try {
    writeRunSettings(workspace, { locale: ' en ' })
    assert.equal(readRunSettings(workspace).locale, 'en')
    writeRunSettings(workspace, { locale: ' zh ' })
    assert.equal(readRunSettings(workspace).locale, 'zh')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a failed atomic write leaves no temporary file', () => {
  const { root, workspace } = tempWorkspace()
  try {
    fs.mkdirSync(path.join(workspace, 'runs', '_run-settings.json'), { recursive: true })
    assert.throws(() => writeRunSettings(workspace, { pace: 'fast' }))
    const leftovers = fs.readdirSync(path.join(workspace, 'runs')).filter(name => name.includes('.tmp'))
    assert.deepEqual(leftovers, [], 'a failed rename must clean its own temp file')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a legacy empty custom reads as auto without rewriting the file', () => {
  const { root, workspace } = tempWorkspace()
  try {
    fs.mkdirSync(path.join(workspace, 'runs'), { recursive: true })
    const file = runSettingsPath(workspace)
    fs.writeFileSync(file, `${JSON.stringify({ v: 1, pace: 'custom', pace_text: '', evidence: 'custom', evidence_text: 'two calls' })}\n`)
    const settings = readRunSettings(workspace)
    assert.equal(settings.pace, 'auto', 'an empty custom never named a requirement')
    assert.equal(settings.evidence, 'custom')
    assert.equal(settings.evidence_text, 'two calls')
    assert.match(fs.readFileSync(file, 'utf8'), /"pace":\s*"custom"/, 'a read does not rewrite the file')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the start skill states the mapping and the H0 error surface', () => {
  const skill = fs.readFileSync(at('packages/bizsim-pack/presets/lead/skills/start/SKILL.md'), 'utf8')
  assert.match(skill, /named_human/, 'the skill must offer named_human')
  assert.match(skill, /`custom`[\s\S]{0,200}`note`/, 'the skill must put custom text in the posture note')
  assert.match(skill, /closest legal enum/i)
  assert.match(skill, /gate frame|frame` gate/, 'the frame gate stays the backstop, named at H0')
  assert.match(skill, /On stop:[\s\S]{0,300}update_goal complete/, 'H0 stop must close the run goal')
  assert.match(skill, /H0 stopped; no case/)
})

test('the start skill sets the working directory before the bind', () => {
  const skill = fs.readFileSync(at('packages/bizsim-pack/presets/lead/skills/start/SKILL.md'), 'utf8')
  const workingDirectory = skill.indexOf('set the session working directory')
  const bind = skill.indexOf('bsim session <workspace>/runs/case-<slug>')
  assert.ok(workingDirectory > 0, 'the skill names the working-directory tool step')
  assert.ok(bind > workingDirectory, 'the bind must come after the working-directory step')
  assert.match(skill, /workspace-root\/change/, 'the skill says why the step exists')
  assert.match(skill, /bizsim_enter_case/, 'the skill names the host case-entry tool')
})

test('the start skill resolves the pre-case CLI from DSH_PROFILE_DIR without assuming PATH', () => {
  const skill = fs.readFileSync(at('packages/bizsim-pack/presets/lead/skills/start/SKILL.md'), 'utf8')
  assert.doesNotMatch(skill, /use the product `bsim` on PATH/i)
  assert.match(skill, /DSH_PROFILE_DIR/)
  assert.match(skill, /dsh-bizsim-pack\/scripts\/bsim\/cli\.mjs/)
  assert.match(skill, /\.\/bin\/bsim decide/)
  assert.match(skill, /\.\/bin\/bsim check/)
  assert.match(skill, /\.\/bin\/bsim advance/)
})

test('the settings write refuses a symlinked runs', () => {
  const { root, workspace } = tempWorkspace()
  const outside = path.join(root, 'outside')
  fs.mkdirSync(workspace)
  fs.mkdirSync(outside)
  fs.symlinkSync(outside, path.join(workspace, 'runs'), 'dir')

  assert.throws(() => writeRunSettings(workspace, { pace: 'slow' }), /symlinked runs/)
  assert.deepEqual(fs.readdirSync(outside), [], 'settings were written through the link')
})

test('an unreadable settings file is not replaced by defaults', () => {
  const { workspace } = tempWorkspace()
  fs.mkdirSync(path.join(workspace, 'runs'), { recursive: true })
  const file = path.join(workspace, 'runs', '_run-settings.json')
  fs.writeFileSync(file, '{"v":1,"pace":"slow",', 'utf8')
  const before = fs.readFileSync(file, 'utf8')

  assert.throws(
    () => readRunSettings(workspace),
    /unreadable|not valid JSON/i,
    'a present but unparsable file is a read failure, not an empty file',
  )
  assert.equal(fs.readFileSync(file, 'utf8'), before, 'a failed read must not rewrite the file')
})

test('an explicit save refuses a corrupt or non-object file and leaves disk unchanged', () => {
  const { workspace } = tempWorkspace()
  fs.mkdirSync(path.join(workspace, 'runs'), { recursive: true })
  const file = path.join(workspace, 'runs', '_run-settings.json')
  for (const corrupt of ['{"v":1,"pace":"slow",', 'null', '[]']) {
    fs.writeFileSync(file, corrupt, 'utf8')
    assert.throws(
      () => writeRunSettings(workspace, { pace: 'fast' }),
      /unreadable|not valid JSON|settings/i,
      `a corrupt/non-object settings file must fail closed: ${corrupt}`,
    )
    assert.equal(fs.readFileSync(file, 'utf8'), corrupt, 'a refused save must leave disk unchanged')
  }
})

test('a POST carrying an unknown enum value is refused and leaves the file unchanged', () => {
  const workspace = tempDir('bsim-settings-post-')
  const first = writeRunSettings(workspace, { pace: 'fast', evidence: 'bp_only', output: 'brief' })
  const before = fs.readFileSync(runSettingsPath(workspace), 'utf8')
  assert.throws(() => writeRunSettings(workspace, { ...first, pace: 'warp' }), /pace .*warp|unknown pace/i)
  assert.equal(fs.readFileSync(runSettingsPath(workspace), 'utf8'), before)
})

test('partial writeRunSettings preserves existing evidence and output fields instead of overwriting with auto', () => {
  const { root, workspace } = tempWorkspace()
  try {
    writeRunSettings(workspace, { pace: 'auto', evidence: 'internal_data', output: 'board_memo' })
    const updated = writeRunSettings(workspace, { pace: 'fast' })
    assert.equal(updated.pace, 'fast')
    assert.equal(updated.evidence, 'internal_data')
    assert.equal(updated.output, 'board_memo')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('workspace simulation_method persists cleanly, rejects custom/unknown, keeps SETTINGS_FIELDS/POSTURE_MAP untouched, and wires into init and createCase', async () => {
  const { root, workspace } = tempWorkspace()
  try {
    fs.mkdirSync(workspace, { recursive: true })
    assert.equal(readRunSettings(workspace).simulation_method, 'auto')
    assert.throws(
      () => validateRunSettingsInput({ simulation_method: 'custom' }),
      error => error instanceof RunSettingsError
        && error.code === 'invalid-settings-value'
        && error.field === 'simulation_method',
      'simulation_method must reject custom',
    )
    assert.throws(
      () => writeRunSettings(workspace, { simulation_method: 'nonexistent-engine' }),
      error => error instanceof RunSettingsError
        && error.code === 'invalid-settings-value'
        && error.field === 'simulation_method',
    )
    assert.equal(fs.existsSync(runSettingsPath(workspace)), false, 'refused simulation_method must not create settings file')

    assert.throws(
      () => writeRunSettings(workspace, { simulation_method: 'multi-period-cashflow' }),
      error => error instanceof RunSettingsError
        && error.code === 'invalid-settings-value'
        && error.field === 'simulation_method',
      'retired vertical method must be rejected on write',
    )
    const saved = writeRunSettings(workspace, { pace: 'fast', simulation_method: 'what-if' })
    assert.equal(saved.v, 1)
    assert.equal(saved.simulation_method, 'what-if')
    assert.equal(readRunSettings(workspace).simulation_method, 'what-if')
    // Partial pace update preserves simulation_method
    const updated = writeRunSettings(workspace, { pace: 'medium' })
    assert.equal(updated.simulation_method, 'what-if')
    assert.deepEqual(Object.keys(POSTURE_MAP).sort(), ['evidence', 'output', 'pace'])

    // Legacy retired simulation_method persisted on disk normalizes cleanly to 'auto' on read
    fs.writeFileSync(
      runSettingsPath(workspace),
      JSON.stringify({ v: 1, pace: 'medium', simulation_method: 'funnel-cohort' }),
      'utf8',
    )
    assert.equal(readRunSettings(workspace).simulation_method, 'auto')
    writeRunSettings(workspace, { pace: 'medium', simulation_method: 'what-if' })

    // Wire into createCase (inherits workspace simulation_method unless explicit override)
    const { createCase } = await import('../../../packages/bizsim-pack/src/cockpit/new-case.ts')
    const { readState } = await import('../../../packages/bizsim-pack/src/lib/state.ts')
    const createdAuto = createCase({
      question: 'Should we scale paid acquisition?',
      slug: 'ws-method-inherit',
      bpText: '# BP\nExploratory launch plan.',
      runType: 'quick_review',
      workspace,
    })
    assert.equal(readState(createdAuto.casePath).simulation?.method, 'what-if')

    const createdOverride = createCase({
      question: 'Should we run a pilot?',
      slug: 'ws-method-override',
      bpText: '# BP\nExploratory pilot plan.',
      runType: 'quick_review',
      simulationMethod: 'what-if',
      workspace,
    })
    assert.equal(readState(createdOverride.casePath).simulation?.method, 'what-if')

    // Wire into CLI `bsim init` when `--method` is omitted vs explicitly provided
    const { init } = await import('../../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts')
    const bpPath = path.join(root, 'bp.md')
    fs.writeFileSync(bpPath, '# BP\nExploratory expansion plan.\n', 'utf8')
    const exitInherit = init.run({
      positional: [],
      flags: { workspace, bp: bpPath, slug: 'cli-method-inherit', type: 'quick_review' },
    })
    assert.equal(exitInherit, 0)
    assert.equal(readState(path.join(workspace, 'runs', 'case-cli-method-inherit')).simulation?.method, 'what-if')

    const exitExplicit = init.run({
      positional: [],
      flags: { workspace, bp: bpPath, slug: 'cli-method-explicit', type: 'quick_review', method: 'what-if' },
    })
    assert.equal(exitExplicit, 0)
    assert.equal(readState(path.join(workspace, 'runs', 'case-cli-method-explicit')).simulation?.method, 'what-if')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
