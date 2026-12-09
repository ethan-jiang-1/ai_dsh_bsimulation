import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { at } from '../helpers/paths.ts'
import { surfaceDiff } from '../../tools/evidence/surface.ts'
import { surfaceSourceProblems } from '../../checks/gates/surface-source.ts'

const SNAPSHOT = at('snapshots/surface/assembled.json')

interface PresetSizeLedger {
  patchBytes: number
  skillCatalogBytes: number
  skillBodyBytes: number
  skills: number
}

interface SurfaceSnapshot {
  format: number
  host: { version: string | null }
  pack: { name: string; version: string }
  client: { platform: string | null; inject: string[] }
  presets: Record<string, { patch: string; skills: Array<{ name: string; description: string }> }>
  sizes: {
    presets: Record<string, PresetSizeLedger>
    totals: PresetSizeLedger
  }
  composition: { ids: string[]; rows: string[] } | null
}

function read(): SurfaceSnapshot {
  return JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')) as SurfaceSnapshot
}

test('the recorded surface matches the pack the tarball ships', () => {
  // One comparison, shared with the `surface-source` gate: this spec and the
  // commit tier must not be able to disagree about what "changed".
  assert.deepEqual(surfaceSourceProblems(at('.')), [])
})

test('the prompt byte ledger is one number per preset and adds up', () => {
  const { sizes } = read()
  assert.ok(sizes.totals.patchBytes > 0, 'the snapshot carries prompt byte totals')
  const sum = (key: keyof PresetSizeLedger): number => Object.values(sizes.presets).reduce((total, preset) => total + preset[key], 0)
  assert.equal(sizes.totals.patchBytes, sum('patchBytes'))
  assert.equal(sizes.totals.skillCatalogBytes, sum('skillCatalogBytes'))
  assert.equal(sizes.totals.skillBodyBytes, sum('skillBodyBytes'))
  assert.equal(sizes.totals.skills, sum('skills'))
  for (const [role, preset] of Object.entries(sizes.presets)) {
    assert.ok(preset.patchBytes > 0, `${role} has a patch`)
    assert.ok(preset.skills === 0 || preset.skillCatalogBytes > 0, `${role} skills are catalogued`)
  }
})

test('the recorded composition is the clean install, not an empty shell', () => {
  const snapshot = read()
  assert.ok(snapshot.host.version, 'the host version is pinned in the snapshot')
  assert.ok(snapshot.composition && snapshot.composition.ids.length > 100, 'the dump-config rows are part of the surface')
  for (const id of ['preset-lead', 'preset-analyst', 'preset-critic', 'preset-panelist', 'preset-validator', 'bizsim-hitl-answerer']) {
    assert.ok(snapshot.composition.ids.includes(id), `composition lost ${id}`)
  }
})

test('the diff names the part that moved, so a review is not a wall of JSON', () => {
  const snapshot = read()
  const changedSkill = structuredClone(snapshot)
  const leadSkill = changedSkill.presets.lead?.skills[0]
  assert.ok(leadSkill, 'snapshot must carry lead skill')
  leadSkill.description = 'Use a different instruction.'
  assert.match(surfaceDiff(snapshot, changedSkill).join('\n'), /preset lead: skill catalog changed/)

  const changedPatch = structuredClone(snapshot)
  const analystPreset = changedPatch.presets.analyst
  assert.ok(analystPreset, 'snapshot must carry analyst preset')
  analystPreset.patch += '\n# moved\n'
  assert.match(surfaceDiff(snapshot, changedPatch).join('\n'), /preset analyst: patch text changed/)

  const changedRows = structuredClone(snapshot)
  assert.ok(changedRows.composition, 'snapshot must carry composition')
  changedRows.composition.ids.push('tool-unexpected')
  assert.match(surfaceDiff(snapshot, changedRows).join('\n'), /runtime composition changed/)

  assert.deepEqual(surfaceDiff(snapshot, read()), [])
})
