import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { at } from '../helpers/paths.mjs'

const PATCH = at('packages/bizsim-pack/cordis.patch.yml')
const CLIENT = at('packages/bizsim-pack/lib/client.js')

/** Built Node half of upstream agent-preset-registry; the Config the bundle row validates against. */
const UPSTREAM_PRESET_REGISTRY = at('vendor/dsh/packages/preset/agent-preset-registry/lib/index.js')

interface BundleEntry {
  id?: string
  name?: string
  disabled?: boolean
  config?: {
    default?: string
    [key: string]: unknown
  }
  entries?: BundleEntry[]
}

interface YamlLoader {
  load: (raw: string, opts?: { schema?: unknown }) => unknown
}

interface IncludeModule {
  applyEntryPatches: (
    base: BundleEntry[],
    patches: BundleEntry[],
    warn: (message: string, ...args: unknown[]) => void,
  ) => BundleEntry[]
  entryListSchema: unknown
}

interface PresetRegistryModule {
  AgentPresetRegistry?: {
    Config?: {
      dict?: {
        default: { meta: { required?: boolean } }
        selectedDefault: { meta: { volatile?: boolean } }
        [key: string]: unknown
      }
    }
  }
}

const req = createRequire(at('package.json'))

function flattenEntries(entries: readonly BundleEntry[], out: BundleEntry[] = []): BundleEntry[] {
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue
    out.push(entry)
    if (Array.isArray(entry.entries)) flattenEntries(entry.entries, out)
  }
  return out
}

async function composeWebBundleWithPack(extraPatches: BundleEntry[] = []): Promise<{ entries: BundleEntry[]; warnings: string[] }> {
  const yaml = req(req.resolve('js-yaml', { paths: [at('.'), at('vendor/dsh')] })) as YamlLoader
  const { applyEntryPatches, entryListSchema } = (await import(at('vendor/dsh/vendor/include/lib/index.js'))) as IncludeModule
  const readPatches = (relPath: string): BundleEntry[] => {
    const parsed = yaml.load(fs.readFileSync(at(relPath), 'utf8'), { schema: entryListSchema })
    return Array.isArray(parsed) ? (parsed as BundleEntry[]) : []
  }
  const warnings: string[] = []
  const patches: BundleEntry[] = [
    ...readPatches('vendor/dsh/packages/bundle/base/cordis.patch.yml'),
    ...readPatches('vendor/dsh/packages/bundle/web-app/cordis.patch.yml'),
    ...readPatches('packages/bizsim-pack/cordis.patch.yml'),
    ...readPatches('packages/bizsim-pack/presets/lead/preset.patch.yml'),
    ...readPatches('packages/bizsim-pack/presets/analyst/preset.patch.yml'),
    ...readPatches('packages/bizsim-pack/presets/critic/preset.patch.yml'),
    ...readPatches('packages/bizsim-pack/presets/panelist/preset.patch.yml'),
    ...readPatches('packages/bizsim-pack/presets/validator/preset.patch.yml'),
    ...extraPatches,
  ]
  const entries = applyEntryPatches([], patches, (message, ...args) => {
    warnings.push(`${message} ${args.map(String).join(' ')}`.trim())
  })
  return { entries, warnings }
}

test('the bundle defaults agent preset to lead and disables ui-agent-preset while user overrides win', async () => {
  const patch = fs.readFileSync(PATCH, 'utf8')
  assert.match(
    patch,
    /^- id: agent-preset-registry\n  name: '@deepseek-ai\/dsh-agent-preset-registry'\n  config:\n    default: lead$/m,
    'cordis.patch.yml must set default: lead through agent-preset-registry Config; a profile or user preference wins',
  )
  const registryBlock = patch.split(/^- id: agent-preset-registry\n/m)[1]?.split(/\n(?=\S)/)[0]
  assert.ok(registryBlock, 'agent-preset-registry override block must exist')
  assert.doesNotMatch(registryBlock, /disabled/, 'agent-preset-registry must remain enabled')

  const { entries, warnings } = await composeWebBundleWithPack()
  assert.deepEqual(warnings, [], `unexpected patch warnings: ${warnings.join('; ')}`)
  const byId = new Map<string, BundleEntry>(
    flattenEntries(entries).filter((e): e is BundleEntry & { id: string } => typeof e.id === 'string').map(e => [e.id, e]),
  )

  assert.equal(byId.get('agent-preset-registry')?.config?.default, 'lead')
  assert.equal(byId.get('ui-agent-preset')?.disabled, true, 'ui-agent-preset must be disabled by default')

  // All internal BizSim presets + lead must stay mounted in the composed registry.
  for (const presetId of ['preset-lead', 'preset-analyst', 'preset-critic', 'preset-panelist', 'preset-validator']) {
    assert.ok(byId.get(presetId), `preset row ${presetId} must stay registered for orchestration`)
  }

  // User profile patch or Settings override wins cleanly over bundle defaults.
  const overridden = await composeWebBundleWithPack([
    { id: 'agent-preset-registry', name: '@deepseek-ai/dsh-agent-preset-registry', config: { default: 'standard' } },
    { id: 'ui-agent-preset', disabled: false },
  ])
  assert.deepEqual(overridden.warnings, [])
  const overriddenById = new Map<string, BundleEntry>(
    flattenEntries(overridden.entries).filter((e): e is BundleEntry & { id: string } => typeof e.id === 'string').map(e => [e.id, e]),
  )
  assert.equal(overriddenById.get('agent-preset-registry')?.config?.default, 'standard')
  assert.equal(overriddenById.get('ui-agent-preset')?.disabled, false)
})

test('the pack client never mutates selectedDefault or writes profile preset patches', () => {
  const source = fs.readFileSync(CLIENT, 'utf8')
  assert.doesNotMatch(source, /selectedDefault/, 'Settings owns selectedDefault; the pack client must not write it')
})

test('upstream AgentPresetRegistry Config keeps the wholesale row override safe', async () => {
  const { AgentPresetRegistry } = (await import(UPSTREAM_PRESET_REGISTRY)) as PresetRegistryModule
  const Config = AgentPresetRegistry?.Config
  assert.ok(Config && Config.dict && typeof Config.dict === 'object', 'expected Schemastery object Config on upstream AgentPresetRegistry')
  assert.deepEqual(
    Object.keys(Config.dict),
    ['default', 'selectedDefault'],
    'upstream AgentPresetRegistry.Config gained, renamed, or reordered fields; review cordis.patch.yml override',
  )
  assert.equal(Config.dict.default.meta.required, true, 'default must be required')
  assert.equal(Config.dict.selectedDefault.meta.volatile, true, 'selectedDefault must stay volatile so Settings overrides bundle default')
})
