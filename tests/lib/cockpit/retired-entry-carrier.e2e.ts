import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { at } from '../../helpers/paths.ts'
import { discoverSpecFiles } from '../../../checks/gates/lib.ts'
import { EN } from '../../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'

/**
 * The retirement fact has one owner (the live registration and its dictionary);
 * this guard derives the documented labels from that dictionary and scans the
 * tracked tree instead of a hand-written carrier list. History and the intent
 * ledger may name the retired entry; a live carrier may not.
 *
 * Three files must name the token to assert its absence: this suite,
 * `tests/contracts/cockpit-client.spec.ts` (the documented-tabs test), and
 * `probes/e2e/journey.ts` (the empty-state hint check). A spec requirement may
 * quote it in a negative rule; every other spec line is scanned.
 *
 * This is an e2e suite because it runs `git ls-files`; a spec suite may not
 * start a child process.
 */
const RETIRED = new RegExp(['新', '建推演'].join('') + '|New simulation')
const EXCLUDED = (rel: string) => rel.startsWith('_backlog/')
  || rel.startsWith('openspec/changes/')
  || rel.startsWith('openspec/specs/')
  || rel.startsWith('openspec/rejected/')
  || rel === 'packages/bizsim-pack/CHANGELOG.md'
  || rel === 'tests/lib/cockpit/retired-entry-carrier.e2e.ts'
  || rel === 'tests/contracts/cockpit-client.spec.ts'
  || rel === 'tests/contracts/cockpit-client-store.spec.ts'
  || rel === 'probes/e2e/journey.ts'

test('the retired entry has no live carrier', () => {
  const workspaceSpec = fs.readFileSync(at('openspec/specs/cockpit/workspace-ui/spec.md'), 'utf8')
  const decisionSpec = fs.readFileSync(at('openspec/specs/cockpit/decision-ui/spec.md'), 'utf8')
  const liveSpec = fs.readFileSync(at('openspec/specs/cockpit/live-ui/spec.md'), 'utf8')
  const specText = [workspaceSpec, decisionSpec, liveSpec].join('\n')
  const clientReadme = fs.readFileSync(at('packages/bizsim-pack/src/client/README.md'), 'utf8')
  const design = fs.readFileSync(at('docs/architecture/cockpit.md'), 'utf8')

  // The documented labels come from the dictionary, not a second copy.
  const labels = ['tab.guide', 'cases.title', 'process.title', 'settings.title'].map(key => EN[key] ?? '')
  const docs = [specText, clientReadme, design].join('\n')
  for (const label of labels) {
    assert.ok(docs.includes(label), `the documented tabs omit the dictionary label "${label}"`)
  }

  // A spec requirement may quote the retired entry in a negative rule; the
  // Purpose must not, and together the split cockpit UI specs must name all four
  // live tabs. When an active OpenSpec change carries a cockpit UI delta, specs/
  // is updated at archive time, so allow active deltas until archive syncs Purpose.
  const purposeOf = (text: string): string => text.slice(text.indexOf('## Purpose'), text.indexOf('## Requirements'))
  const purpose = [workspaceSpec, decisionSpec, liveSpec].map(purposeOf).join('\n')
  assert.doesNotMatch(purpose, RETIRED, 'the spec Purpose names the retired entry')
  const uiCaps = ['cockpit/workspace-ui', 'cockpit/live-ui', 'cockpit/decision-ui']
  const activeUiDeltas = fs.existsSync(at('openspec/changes'))
    ? fs.readdirSync(at('openspec/changes'), { withFileTypes: true })
      .filter(d => d.isDirectory() && d.name !== 'archive')
      .flatMap(d => uiCaps.map(cap => at(`openspec/changes/${d.name}/specs/${cap}/spec.md`)))
      .filter(f => fs.existsSync(f))
      .map(f => fs.readFileSync(f, 'utf8'))
    : []
  const purposeAndActiveDelta = [purpose, ...activeUiDeltas].join('\n')
  const purposeLabels = ['tab.guide', 'cases.title', 'process.title', 'settings.title'].map(key => EN[key] ?? '')
  for (const label of purposeLabels) {
    assert.ok(purposeAndActiveDelta.includes(label), `the spec Purpose omits the live tab "${label}"`)
  }

  const trackedFiles = execFileSync('git', ['ls-files'], { cwd: at('.'), encoding: 'utf8' })
    .split('\n').filter(Boolean)

  // Specs are scanned too; only the one-entry requirement may quote the retired
  // entry (a negative rule). Any other spec carrier is a live-carrier defect.
  const oneEntry = '### Requirement: Case session binding, viewer retirement, and new-case entry stay isolated'
  for (const { capability, file } of discoverSpecFiles(at('openspec/specs'))) {
    const rel = `openspec/specs/${capability}/spec.md`
    const text = fs.readFileSync(file, 'utf8')
    if (!RETIRED.test(text)) continue
    assert.equal(rel, 'openspec/specs/cockpit/workspace-ui/spec.md', `${rel} names the retired entry`)
    const start = text.indexOf(oneEntry)
    const next = text.indexOf('\n### Requirement:', start + oneEntry.length)
    const rest = text.slice(0, start) + (next < 0 ? '' : text.slice(next))
    assert.doesNotMatch(rest, RETIRED, 'the retired entry appears outside the one-entry requirement')
  }

  const tracked = trackedFiles.filter(rel => !EXCLUDED(rel))
  const hits = tracked.filter((rel) => {
    try {
      return RETIRED.test(fs.readFileSync(at(rel), 'utf8'))
    } catch {
      return false
    }
  })
  assert.deepEqual(hits, [], `retired entry in live carriers: ${hits.join(', ')}`)

  const casesRow = clientReadme.split('\n').find(line => line.includes('`cases/`'))
  assert.ok(casesRow, 'the client module table has a cases/ row')
  assert.doesNotMatch(casesRow, /create form/i, 'the module table describes a create form')

  const retiredProse = new RegExp(
    [
      String.raw`\bnew-simulation\s+(?:screen|route|form|page|entry|first screen)\b`,
      String.raw`\bfour\s+(?:right-sidebar\s+|sidebar\s+)?tabs\b`,
      String.raw`\*\*BizSim Cockpit\*\*\s*\/\s*\*\*(?:案件|Cases)\*\*\s*\/\s*\*\*(?:过程|Run process)\*\*`,
    ].join('|'),
    'i',
  )
  const liveCarriers = tracked.filter(rel => !rel.startsWith('openspec/rejected/'))
  const proseHits = liveCarriers.filter((rel) => {
    try {
      return retiredProse.test(fs.readFileSync(at(rel), 'utf8'))
    } catch {
      return false
    }
  })
  assert.deepEqual(proseHits, [], `retired four-tab or new-simulation prose in live carriers: ${proseHits.join(', ')}`)
})
