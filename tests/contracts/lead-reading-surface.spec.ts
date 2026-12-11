import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { at } from '../helpers/paths.ts'

// BUG-710: a recorded Lead turn read the installed pack's own implementation ~59 times to learn what
// each gate enforces. The contract is the Lead's reading surface (agent/orchestration: "The Lead reads and
// searches only the workspace, the attachment store, and human-given paths"). The boundary lives once, in
// the case manual's reading rule (every bound-case turn), and the phase contract names the designed
// alternative. This suite proves the shipped carriers say so; it says nothing about whether a model obeys
// — that needs live trajectories, which are not collected here.
const MANUAL = at('packages/bizsim-pack/scaffold/AGENTS.md')
const PHASES = at('packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md')
const LEAD_SKILLS = at('packages/bizsim-pack/presets/lead/skills')

const read = (file: string): string => fs.readFileSync(file, 'utf8')

test("the case manual keeps the Lead's reads inside the case and the phase contract names the gate message as the field source", () => {
  // 1. The manual (injected every turn) bounds reads to the case: the pack's code is out.
  const manual = read(MANUAL)
  const startHere = manual.indexOf('## Start here')
  const invariants = manual.indexOf('## Invariants')
  assert.ok(startHere >= 0 && invariants > startHere, 'the case manual has a Start-here section followed by Invariants')
  const steps = manual.slice(startHere, invariants)
  const ruleStart = steps.indexOf('\n3. ')
  const ruleEnd = steps.indexOf('\n4. ')
  assert.ok(ruleStart >= 0 && ruleEnd > ruleStart, 'Start-here step 3 (the reading rule) is missing')
  const rule = steps.slice(ruleStart, ruleEnd)
  assert.match(rule, /Read only (?:the files that skill names|what the skill names)/, 'the case-tree boundary must stay')
  assert.match(rule, /Do not scan the tree/, 'the no-scan rule must stay')
  assert.match(rule, /not the pack'?s code/, "the manual must place the installed pack's code outside the reading surface")

  // 2. The phase contract says what the code is for and where a field contract is stated instead.
  // The installed pack ships `lib/` and `scripts/`; `src/` is repository-only and
  // must not appear in a shipped document (the packed-doc gate enforces that).
  const phases = read(PHASES)
  assert.match(phases, /pack'?s code is not a reading surface/i, 'reference/PHASES.md must state the boundary as a phase rule')
  for (const dir of ['`lib/`', '`scripts/`']) {
    assert.ok(phases.includes(dir), `reference/PHASES.md must name the installed pack code directory ${dir}`)
  }
  assert.match(phases, /gate's `check`\s+message names what it rejects/, 'the phase contract must point a rejected field at the gate message')

  // 3. Boundary: executing the CLI from the pack path stays allowed; no Lead skill points at any other pack code path.
  const start = read(`${LEAD_SKILLS}/start/SKILL.md`)
  assert.match(start, /scripts\/bsim\/cli\.mjs/, 'the start skill still executes the pre-case CLI from the installed pack')
  const packCodePath = /(?:lib|src|scripts)\/[A-Za-z0-9_./-]+/g
  for (const name of fs.readdirSync(LEAD_SKILLS)) {
    const skill = read(`${LEAD_SKILLS}/${name}/SKILL.md`)
    const offending = [...skill.matchAll(packCodePath)].map(match => match[0]).filter(path => path !== 'scripts/bsim/cli.mjs')
    assert.deepEqual(offending, [], `lead/skills/${name} points the model at the pack implementation: ${offending.join(', ')}`)
  }
})
