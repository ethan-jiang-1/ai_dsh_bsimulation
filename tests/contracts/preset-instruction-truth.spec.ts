import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { deriveGateHints } from '../../packages/bizsim-pack/src/lib/gate-hints.ts'

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
const read = (rel: string): string => fs.readFileSync(path.join(root, rel), 'utf8')

test('the Lead persona offers only the H1 options review_route accepts', () => {
  const preset = read('packages/bizsim-pack/presets/lead/preset.patch.yml')
  assert.ok(preset.includes('finalize/candidates/stop'))
  assert.ok(!preset.includes('candidates/rerun/stop'))
})

test('every method named by the method library is a shipped skill', () => {
  const library = read('packages/bizsim-pack/scaffold/templates/run/reference/method-library.md')
  const methods = [...library.matchAll(/^\| `([a-z-]+)` \|/gm)].map(match => match[1]).filter(Boolean) as string[]
  assert.ok(methods.length >= 8)
  const skills = new Set(fs.readdirSync(path.join(root, 'packages/bizsim-pack/presets')).flatMap((preset) => {
    const dir = path.join(root, 'packages/bizsim-pack/presets', preset, 'skills')
    return fs.existsSync(dir) ? fs.readdirSync(dir) : []
  }))
  const missing = methods.filter(method => !skills.has(method))
  assert.deepEqual(missing, [], `methods without a skill: ${missing.join(', ')}`)
})

test('the intake skill documents an approvable research plan', () => {
  const skill = read('packages/bizsim-pack/presets/lead/skills/intake/SKILL.md')
  assert.ok(skill.includes('plan_id'))
  assert.ok(skill.includes('status: "draft"'))
  assert.ok(skill.includes('bsim research plan'))
  assert.ok(skill.includes('bsim research approve'))
})

test('the stress_test roster carries the validator child its gates require', () => {
  const operations = read('packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-HITL.md')
  const row = /^\| `stress_test` \| (.+) \|$/m.exec(operations)?.[1] ?? ''
  assert.match(row, /validator/)
})

test('the basis skill states the closed materiality and use_mode enums', () => {
  const skill = read('packages/bizsim-pack/presets/lead/skills/basis/SKILL.md')
  for (const value of ['decision_critical', 'scenario_material', 'supporting', 'base', 'scenario', 'sensitivity', 'blocked']) {
    assert.ok(skill.includes(value), `basis skill names ${value}`)
  }
})

test('the PEV-C lane uses the fixed validator tool', () => {
  const lane = read('packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/README.md')
  assert.ok(lane.includes('fixed `validator` tool'))
  assert.ok(!lane.includes('`agent_preset: validator`'))
})

test('candidate_selection is legal at reviewed and candidates', () => {
  const operations = read('packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-STATE.md')
  assert.match(operations, /`candidate_selection` is `select\|build_alternatives\|revise` at `reviewed` and at\n  `candidates`/)
})

test('the synthesize skill restricts the candidate route to decision_review', () => {
  const skill = read('packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md')
  assert.match(skill, /`candidates` is legal only for `decision_review`/)
  assert.match(skill, /offer `finalize\|stop`/)
})

test('deriveGateHints plan default names candidates/C*/PLAN.md and every default hint matches a real case artifact', () => {
  const planHints = deriveGateHints('plan', ['generic plan error'])
  assert.equal(planHints[0]?.file, 'candidates/C*/PLAN.md')
  const gates = ['frame', 'basis', 'sources', 'brief', 'scenario', 'final', 'plan', 'authorize', 'review', 'pev', 'assessment', 'panel', 'structure', 'trace', 'record', 'pack'] as const
  for (const gate of gates) {
    const hints = deriveGateHints(gate, [`generic ${gate} error`])
    assert.ok(hints.length > 0, `expected default hint for gate ${gate}`)
    for (const hint of hints) {
      assert.ok(!hint.file.includes('CANDIDATE.md'), `gate ${gate} must never point to nonexistent CANDIDATE.md`)
    }
  }
})

test('shipped skill carriers name real validator lanes and the sources schema without the answer-file lure', () => {
  const intake = read('packages/bizsim-pack/presets/lead/skills/intake/SKILL.md')
  assert.doesNotMatch(intake, /human\/ANSWERS\.json/, 'intake must not name the protected answer file')
  const validator = read('packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md')
  assert.match(validator, /pev\/a\/iter-<n>\/PLAN\.md/)
  assert.match(validator, /candidates\/<id>\/pev\/c\/iter-<n>\/PLAN\.md/)
  const validatorPreset = read('packages/bizsim-pack/presets/validator/preset.patch.yml')
  assert.match(validatorPreset, /pev\/a\/iter-<n>\/PLAN\.md/)
  assert.match(validatorPreset, /candidates\/<id>\/pev\/c\/iter-<n>\/PLAN\.md/)
  assert.match(validator, /pev\/a\/iter-<n>\/VALIDATE\.md/)
  assert.match(validator, /candidates\/<id>\/pev\/c\/iter-<n>\/VALIDATE\.md/)
  const basis = read('packages/bizsim-pack/presets/lead/skills/basis/SKILL.md')
  assert.match(basis, /"schema":\s*1/)
  assert.match(basis, /## Coverage` when `input\/materials\/manifest\.json` reports gaps/)
  assert.match(basis, /then run `\.\/bin\/bsim basis <run> --seed-sources`/)
  assert.match(basis, /basis\/BASIS\.md/)
})

test('deriveGateHints names the top-level schema key for a sources.json schema error', () => {
  const hints = deriveGateHints('sources', ['basis/sources.json schema must be 1'])
  assert.ok(hints.some(hint => hint.file === 'basis/sources.json' && /schema/i.test(hint.section_or_key)))
})

test('shipped skills, method-library, simulate/PEV order, critic inputs, and journal ownership stay mutually consistent', () => {
  const library = read('packages/bizsim-pack/scaffold/templates/run/reference/method-library.md')
  assert.match(library, /^\| `domain-analysis` \|/m, 'method-library must list domain-analysis')
  assert.match(library, /^\| `sim-engines` \|/m, 'method-library must list sim-engines')

  const simulate = read('packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md')
  const synthesize = read('packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md')
  assert.match(simulate, /draft `assessment\/ASSESSMENT\.md`(?:\s*\(from `assessment\/ASSESSMENT\.template\.md`\))? and `assessment\/DECISIONS\.md` before/i, 'simulate must draft assessment before PEV-A validation')
  assert.match(synthesize, /finalize.*drafted.*assessment|existing draft/i, 'synthesize must align with finalizing drafted assessment')
  assert.doesNotMatch(synthesize, /Copy `assessment\/ASSESSMENT\.template\.md`/i, 'synthesize must not instruct copying the blank template over the drafted assessment')

  const criticPreset = read('packages/bizsim-pack/presets/critic/preset.patch.yml')
  const redTeam = read('packages/bizsim-pack/presets/critic/skills/red-team/SKILL.md')
  assert.match(criticPreset, /assessment\/.*panel\/.*(?:已起草|若已有|when (?:already )?drafted|if present)|(?:若已有|已起草).*assessment\/.*panel\//i)
  assert.match(redTeam, /`assessment\/`.*(?:if present|when already drafted)|`panel\/`.*(?:if present|when already drafted)/i)

  const journal = read('packages/bizsim-pack/scaffold/templates/run/journal.md')
  const owners = read('packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md')
  assert.doesNotMatch(journal, /newest on top|prepended|at the top|any role/i)
  assert.match(journal, /Lead.*bsim|bsim.*Lead/i)
  assert.match(journal, /\bbottom\b/i)
  assert.doesNotMatch(owners, /\| `journal\.md` \| any role/i)
  assert.match(owners, /\| `journal\.md` \|[^\n]*bsim journal[^\n]*write-protected/i)
  assert.doesNotMatch(owners, /\| `journal\.md` \|[^\n]*\bLead\b/i)

  const start = read('packages/bizsim-pack/presets/lead/skills/start/SKILL.md')
  const intake = read('packages/bizsim-pack/presets/lead/skills/intake/SKILL.md')
  assert.ok(start.includes('--authorize-candidates'), 'start skill must mention --authorize-candidates')
  assert.match(intake, /kickoff briefing|开场交底/i, 'intake skill must align with kickoff briefing')
  assert.match(intake, /确认问题.*"Frame"|"Frame".*确认问题/, 'intake skill must align plain-language H0 header')
})

test('Lead sim-engines encodes unified causal what-if engine discovery, pocket-ledger triage, and degradation', () => {
  assert.equal(
    fs.existsSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/multi-period-cashflow/SKILL.md')),
    false,
    'single-engine multi-period-cashflow skill must be retired',
  )
  const simEngines = read('packages/bizsim-pack/presets/lead/skills/sim-engines/SKILL.md')
  assert.ok(Buffer.byteLength(simEngines, 'utf8') <= 4096, 'sim-engines/SKILL.md must stay <= 4096 B')
  assert.match(simEngines, /bizsim_methods/)
  assert.ok(simEngines.includes('what-if'), 'sim-engines/SKILL.md must document sole what-if engine')
  for (const retired of ['multi-period-cashflow', 'funnel-cohort', 'inventory-working-capital', 'pricing-channel-mix']) {
    assert.equal(simEngines.includes(retired), false, `sim-engines/SKILL.md must not advertise retired engine ${retired}`)
  }

  const start = read('packages/bizsim-pack/presets/lead/skills/start/SKILL.md')
  assert.ok(Buffer.byteLength(start, 'utf8') <= 6270, `start/SKILL.md exceeds 6270 B (${Buffer.byteLength(start, 'utf8')})`)
  assert.match(start, /bizsim_methods/)
  assert.match(start, /pocket[- ]ledger|口袋账单/i)
  assert.match(start, /non-input|非输入/i)
  assert.match(start, /reverse[-_ ]breakeven|倒推保本/i)

  const basis = read('packages/bizsim-pack/presets/lead/skills/basis/SKILL.md')
  assert.ok(Buffer.byteLength(basis, 'utf8') <= 4096, `basis/SKILL.md exceeds 4096 B (${Buffer.byteLength(basis, 'utf8')})`)
  assert.match(basis, /method_set|method set/)
  assert.match(basis, /human_now:\s*verify against reverse_breakeven threshold/)
  assert.match(basis, /reference_only/)
  assert.match(basis, /green\/yellow\/red|绿\/黄\/红/i)

  const simulate = read('packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md')
  assert.ok(Buffer.byteLength(simulate, 'utf8') <= 4096, `simulate/SKILL.md exceeds 4096 B (${Buffer.byteLength(simulate, 'utf8')})`)
  assert.match(simulate, /sim-engines/)
  assert.match(simulate, /bizsim_methods/)
})
