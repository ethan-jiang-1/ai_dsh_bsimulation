import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { at } from '../helpers/paths.mjs'

const PATCH = at('packages/bizsim-pack/cordis.patch.yml')

/** Built Node half of upstream ui-settings; the Config the `ui-settings` row validates against. */
const UPSTREAM_UI_SETTINGS = at('vendor/dsh/packages/client/ui-settings/lib/index.js')

interface BundleEntry {
  id?: string
  name?: string
  disabled?: boolean
  config?: {
    enabled?: boolean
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

interface UiSettingsModule {
  Config?: {
    dict?: {
      enabled: { meta: { volatile?: boolean } }
      [key: string]: unknown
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

test('the bundle defaults ui-settings enabled false and disables ui-permission while keeping ui-open-in-app and overrides', async () => {
  const patch = fs.readFileSync(PATCH, 'utf8')
  assert.match(
    patch,
    /^- id: ui-settings\n  name: '@deepseek-ai\/dsh-client-ui-settings'\n  config:\n    enabled: false$/m,
    'cordis.patch.yml must set ui-settings enabled: false as an overridable base',
  )
  assert.match(
    patch,
    /^- id: ui-permission\n  disabled: true$/m,
    'cordis.patch.yml must disable ui-permission by default',
  )

  const { entries, warnings } = await composeWebBundleWithPack()
  assert.deepEqual(warnings, [], `unexpected patch warnings: ${warnings.join('; ')}`)
  const byId = new Map<string, BundleEntry>(
    flattenEntries(entries).filter((e): e is BundleEntry & { id: string } => typeof e.id === 'string').map(e => [e.id, e]),
  )

  assert.equal(byId.get('ui-settings')?.disabled ?? false, false, 'ui-settings row must stay enabled so its volatile config projects cleanly')
  assert.equal(byId.get('ui-settings')?.config?.enabled, false)
  assert.equal(byId.get('ui-permission')?.disabled, true)
  assert.ok(byId.get('ui-open-in-app'), 'ui-open-in-app must stay mounted')
  assert.equal(byId.get('ui-open-in-app')?.disabled ?? false, false, 'ui-open-in-app must stay enabled')

  const overridden = await composeWebBundleWithPack([
    { id: 'ui-settings', name: '@deepseek-ai/dsh-client-ui-settings', config: { enabled: true } },
    { id: 'ui-permission', disabled: false },
  ])
  assert.deepEqual(overridden.warnings, [])
  const overriddenById = new Map<string, BundleEntry>(
    flattenEntries(overridden.entries).filter((e): e is BundleEntry & { id: string } => typeof e.id === 'string').map(e => [e.id, e]),
  )
  assert.equal(overriddenById.get('ui-settings')?.config?.enabled, true)
  assert.equal(overriddenById.get('ui-permission')?.disabled, false)
})

test('upstream ui-settings Config keeps volatile enabled field safe', async () => {
  const { Config } = (await import(UPSTREAM_UI_SETTINGS)) as UiSettingsModule
  assert.ok(Config && Config.dict && typeof Config.dict === 'object', 'expected Schemastery object Config on upstream ui-settings')
  assert.deepEqual(
    Object.keys(Config.dict),
    ['enabled'],
    'upstream ui-settings Config keys drifted; review cordis.patch.yml row override',
  )
  assert.equal(Config.dict.enabled.meta.volatile, true, 'enabled must stay volatile so user Settings overrides bundle default')
})
