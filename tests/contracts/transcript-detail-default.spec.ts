import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { at } from '../helpers/paths.mjs'

const PATCH = at('packages/bizsim-pack/cordis.patch.yml')
const CLIENT = at('packages/bizsim-pack/lib/client.js')

/** Built Node half of the upstream Chat plugin; the Config the `ui-chat` profile row validates against. */
const UPSTREAM_UI_CHAT = at('vendor/dsh/packages/client/ui-chat/lib/index.js')

test('the bundle sets a compact work-details base that a profile or user preference overrides', () => {
  const patch = fs.readFileSync(PATCH, 'utf8')
  assert.match(
    patch,
    /^- id: ui-chat\n  name: '@deepseek-ai\/dsh-client-ui-chat'\n  config:\n    transcriptView: compact\n    performanceUsage: compact$/m,
    'the bundle must set compact transcriptView and performanceUsage through the ui-chat row Config; a profile or user preference wins',
  )
  const row = patch.split(/^- id: ui-chat\n/m)[1]?.split(/\n(?=\S)/)[0]
  assert.ok(row, 'the ui-chat override block must exist')
  assert.doesNotMatch(row, /disabled/, 'the base is a default; the row must stay enabled')
})

test('the pack client never writes the work-details preference', () => {
  const source = fs.readFileSync(CLIENT, 'utf8')
  assert.doesNotMatch(source, /setTranscriptView|transcriptView\s*[:=]|setPerformanceUsage|performanceUsage\s*[:=]/, 'the settings row owns ui-chat preferences; the plugin must not write them')
})

interface SchemasteryField {
  meta: {
    volatile?: boolean
    default?: unknown
  }
}

interface SchemasteryObject {
  dict: Record<string, SchemasteryField>
}

test('upstream ui-chat Config keeps the wholesale row override safe', async () => {
  const { Config } = (await import(UPSTREAM_UI_CHAT)) as { Config?: SchemasteryObject }
  assert.ok(Config && typeof Config.dict === 'object', 'expected Schemastery object Config on the upstream ui-chat Node half')
  assert.deepEqual(
    Object.keys(Config.dict),
    ['transcriptView', 'collapseTiming', 'foldedReplies', 'performanceUsage', 'linkOpening'],
    'upstream ui-chat Config gained, renamed, or reordered fields; review the wholesale - id: ui-chat override in cordis.patch.yml',
  )
  for (const [key, field] of Object.entries(Config.dict)) {
    assert.equal(field.meta.volatile, true, `${key} must stay volatile so the Settings row can override the bundle base`)
  }
  assert.equal(Config.dict.transcriptView?.meta.default, undefined, 'transcriptView has no schema default; the bundle base is the only non-user value')
  assert.deepEqual(
    {
      collapseTiming: Config.dict.collapseTiming?.meta.default,
      foldedReplies: Config.dict.foldedReplies?.meta.default,
      performanceUsage: Config.dict.performanceUsage?.meta.default,
      linkOpening: Config.dict.linkOpening?.meta.default,
    },
    { collapseTiming: 'completion', foldedReplies: 'all', performanceUsage: 'detailed', linkOpening: 'sidebar' },
    'the four fields the bundle does not set must keep schema defaults equal to the host Web defaults; otherwise the wholesale override drops them',
  )
})
