import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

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
  const operations = read('packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md')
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
  const operations = read('packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md')
  assert.match(operations, /`candidate_selection` is `select\|build_alternatives\|revise` at `reviewed` and at\n  `candidates`/)
})

test('the synthesize skill restricts the candidate route to decision_review', () => {
  const skill = read('packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md')
  assert.match(skill, /`candidates` is legal only for `decision_review`/)
  assert.match(skill, /offer `finalize\|stop`/)
})
