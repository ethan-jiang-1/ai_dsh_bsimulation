import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { at } from '../helpers/paths.ts'

interface BundleEntry {
  id?: string
  name?: string
  disabled?: boolean
  config?: {
    defaultWorkspace?: { directoryName?: string }
    preference?: string
    default?: string
    enabled?: boolean
    transcriptView?: string
    performanceUsage?: string
    [key: string]: unknown
  }
  entries?: BundleEntry[]
}

interface IncludeModule {
  applyEntryPatches: (
    base: BundleEntry[],
    patches: BundleEntry[],
    warn: (message: string, ...args: unknown[]) => void,
  ) => { data: BundleEntry[] }
  parseEntryYaml: (content: string) => unknown
}

async function composeWebBundleWithPack(extraPatches: BundleEntry[] = []): Promise<{ entries: BundleEntry[]; warnings: string[] }> {
  const { applyEntryPatches, parseEntryYaml } = (await import(at('vendor/dsh/vendor/include/lib/index.js'))) as IncludeModule

  const readPatches = (relPath: string): BundleEntry[] => {
    const raw = fs.readFileSync(at(relPath), 'utf8')
    const parsed = parseEntryYaml(raw)
    assert.ok(Array.isArray(parsed), `${relPath} must parse to a Cordis patch array`)
    return parsed as BundleEntry[]
  }

  const warnings: string[] = []
  const patches: BundleEntry[] = [
    ...readPatches('vendor/dsh/packages/bundle/base/cordis.patch.yml'),
    ...readPatches('vendor/dsh/packages/bundle/web-app/cordis.patch.yml'),
    ...readPatches('vendor/dsh/packages/bundle/web-app/cua.patch.yml'),
    ...readPatches('packages/bizsim-pack/cordis.patch.yml'),
    ...extraPatches,
  ]
  const entries = applyEntryPatches([], patches, (message, ...args) => {
    warnings.push(`${message} ${args.map(String).join(' ')}`.trim())
  }).data
  return { entries, warnings }
}

function flattenEntries(entries: readonly BundleEntry[], out: BundleEntry[] = []): BundleEntry[] {
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue
    out.push(entry)
    if (Array.isArray(entry.entries)) flattenEntries(entry.entries, out)
  }
  return out
}

function indexById(entries: readonly BundleEntry[]): Map<string, BundleEntry> {
  return new Map<string, BundleEntry>(
    flattenEntries(entries).filter((e): e is BundleEntry & { id: string } => typeof e.id === 'string').map(e => [e.id, e]),
  )
}

test('bizsim cordis.patch.yml composes over real upstream DSH base + web-app bundles with zero unmatched row ids', async () => {
  const { entries, warnings } = await composeWebBundleWithPack()
  assert.deepEqual(
    warnings,
    [],
    `packages/bizsim-pack/cordis.patch.yml contains unmatched patch target(s) against upstream DSH bundles: ${warnings.join('; ')}`,
  )

  const byId = indexById(entries)

  // 1. Pack host row is inserted with isolated defaultWorkspace config.
  const hostRow = byId.get('bizsim-hitl-answerer')
  assert.ok(hostRow, 'bizsim-hitl-answerer row must exist in composed web profile')
  assert.equal(hostRow.name, 'dsh-bizsim-pack')
  assert.equal(hostRow.disabled, undefined)
  assert.equal(hostRow.config?.defaultWorkspace?.directoryName, 'default-bsim-workspace')

  // 2. Chinese locale base, Lead agent-preset base, and code-work-view off base are applied onto upstream rows.
  const localeRow = byId.get('locale')
  assert.ok(localeRow, 'upstream locale row must exist')
  assert.equal(localeRow.config?.preference, 'zh')
  const presetRow = byId.get('agent-preset-registry')
  assert.ok(presetRow, 'upstream agent-preset-registry row must exist')
  assert.equal(presetRow.config?.default, 'lead')
  const uiSettingsRow = byId.get('ui-settings')
  assert.ok(uiSettingsRow, 'upstream ui-settings row must exist')
  assert.equal(uiSettingsRow.config?.enabled, false)
  const uiCuaRow = byId.get('ui-cua')
  assert.ok(uiCuaRow, 'upstream ui-cua row must exist')
  assert.equal(uiCuaRow.config?.enabled, false, 'ui-cua must default off')
  assert.notEqual(uiCuaRow.disabled, true, 'ui-cua must stay mounted for a user override')

  // 3. Exact non-BizSim Web UI chrome rows are disabled in the composed bundle.
  const expectedDisabledChrome = [
    'ui-agent-preset',
    'ui-permission',
    'ui-plugin-manager',
    'ui-schedule',
    'entry-customization',
    'ui-sidebar-terminal',
    'ui-trajectory',
    'ui-goal',
    'ui-plan',
    'ui-jobs',
    'ui-cordis',
    'ui-workflow-run',
    'ui-skill',
    'session-log-download',
    'command-feedback',
    'ui-message-feedback',
    'ui-settings-shell',
    'ui-settings-agent-loop',
    'ui-settings-subagent',
    'ui-settings-web-search',
    'ui-shortcuts',
    'ui-settings-session-log',
    'ui-sidebar-files',
    'ui-agent-team',
    'ui-brand-official',
    'skill-office',
  ]
  for (const id of expectedDisabledChrome) {
    const row = byId.get(id)
    assert.ok(row, `expected upstream DSH chrome row "${id}" to exist`)
    assert.equal(row.disabled, true, `chrome row "${id}" must be disabled by bizsim-pack`)
  }
  // D2: follow DSH 0.2.2 default-off fs-observation-policy without counter-overriding it.
  assert.equal(byId.get('fs-observation-policy')?.disabled, true, 'fs-observation-policy must stay at DSH 0.2.2 default disabled: true')

  // 4. Core BizSim-required host tools, runtime engines, and workspace/session surfaces remain enabled.
  for (const requiredId of [
    'session',
    'llm',
    'storage',
    'permission',
    'goal',
    'goal-round-driver',
    'shortcuts',
    'ui-workspace',
    'ui-sidebar-right',
    'ui-conversation',
    'ui-deliverables',
    'ui-open-in-app',
    'ui-sidebar-documentpreview',
    'ui-user-questions',
    'ui-subagent',
  ]) {
    const row = byId.get(requiredId)
    assert.ok(row, `upstream row "${requiredId}" must exist`)
    assert.notEqual(row.disabled, true, `required DSH row "${requiredId}" must never be disabled`)
  }
})

test('a user profile patch can selectively re-enable any hidden chrome row over bizsim-pack', async () => {
  const { entries, warnings } = await composeWebBundleWithPack([
    { id: 'ui-schedule', disabled: false },
    { id: 'locale', name: '@deepseek-ai/dsh-client-locale', config: { preference: 'en' } },
  ])
  assert.deepEqual(warnings, [])
  const byId = indexById(entries)
  assert.equal(byId.get('ui-schedule')?.disabled, false)
  assert.equal(byId.get('ui-plugin-manager')?.disabled, true)
  assert.equal(byId.get('locale')?.config?.preference, 'en')
})

test('the composed BizSim profile hides every non-business chrome row, ui-trajectory included, and a user patch re-enables it', async () => {
  const { entries, warnings } = await composeWebBundleWithPack()
  assert.deepEqual(warnings, [])
  const byId = indexById(entries)

  // The purified host chrome class: 23 pure UI / developer chrome rows hidden
  // from business readers while preserving every execution engine and delivery surface.
  const hiddenChrome = [
    'ui-agent-preset',
    'ui-permission',
    'ui-plugin-manager',
    'ui-schedule',
    'entry-customization',
    'ui-sidebar-terminal',
    'ui-trajectory',
    'ui-goal',
    'ui-plan',
    'ui-jobs',
    'ui-cordis',
    'ui-workflow-run',
    'ui-skill',
    'session-log-download',
    'command-feedback',
    'ui-message-feedback',
    'ui-settings-shell',
    'ui-settings-agent-loop',
    'ui-settings-subagent',
    'ui-settings-web-search',
    'ui-shortcuts',
    'ui-settings-session-log',
    'ui-sidebar-files',
    'ui-agent-team',
    'ui-brand-official',
    'skill-office',
  ]
  for (const id of hiddenChrome) {
    const row = byId.get(id)
    assert.ok(row, `expected upstream DSH chrome row "${id}" to exist`)
    assert.equal(row.disabled, true, `chrome row "${id}" must be disabled by bizsim-pack`)
  }

  // The business surfaces and execution engines stay on.
  for (const id of [
    'ui-conversation',
    'ui-sidebar',
    'ui-sidebar-right',
    'ui-workspace',
    'permission',
    'goal',
    'goal-round-driver',
    'shortcuts',
    'ui-deliverables',
    'ui-open-in-app',
    'ui-sidebar-documentpreview',
    'ui-user-questions',
    'ui-subagent',
  ]) {
    const row = byId.get(id)
    assert.ok(row, `upstream row "${id}" must exist`)
    assert.notEqual(row.disabled, true, `business surface "${id}" must stay enabled`)
  }

  // Boundary: a user profile patch re-enables any hidden row — the pack hides
  // the row, it never removes the host's ability to install it.
  const userPatched = await composeWebBundleWithPack([
    { id: 'ui-trajectory', disabled: false },
    { id: 'ui-sidebar-files', disabled: false },
    { id: 'ui-goal', disabled: false },
    { id: 'skill-office', disabled: false },
    { id: 'ui-agent-team', disabled: false },
    { id: 'ui-brand-official', disabled: false },
  ])
  assert.deepEqual(userPatched.warnings, [])
  const userById = indexById(userPatched.entries)
  assert.equal(userById.get('ui-trajectory')?.disabled, false, 'a user patch must be able to re-enable the tab')
  assert.equal(userById.get('ui-sidebar-files')?.disabled, false, 'a user patch must be able to re-enable ui-sidebar-files')
  assert.equal(userById.get('ui-goal')?.disabled, false, 'a user patch must be able to re-enable ui-goal')
  assert.equal(userById.get('skill-office')?.disabled, false, 'a user patch must be able to re-enable skill-office')
  assert.equal(userById.get('ui-agent-team')?.disabled, false, 'a user patch must be able to re-enable ui-agent-team')
  assert.equal(userById.get('ui-brand-official')?.disabled, false, 'a user patch must be able to re-enable ui-brand-official')
  assert.equal(userById.get('ui-plugin-manager')?.disabled, true, 'the other hidden rows stay hidden')
  assert.equal(userById.get('ui-skill')?.disabled, true, 'unpatched newly hidden rows stay hidden')
})

test('the composed BizSim profile defaults the ui-chat work-details mode to compact and a user patch overrides it', async () => {
  const { entries, warnings } = await composeWebBundleWithPack()
  assert.deepEqual(warnings, [])
  const byId = indexById(entries)

  // R-059 (platform/host-boundary): like the locale base, the bundle declares the business-reader default
  // through the ui-chat row Config; the row itself stays enabled.
  const chat = byId.get('ui-chat')
  assert.ok(chat, 'upstream ui-chat row must exist')
  assert.equal(chat.name, '@deepseek-ai/dsh-client-ui-chat')
  assert.equal(chat.config?.transcriptView, 'compact', 'ui-chat work-details base must be compact')
  assert.equal(chat.config?.performanceUsage, 'compact', 'ui-chat performance-usage base must be compact')
  assert.notEqual(chat.disabled, true, 'ui-chat must stay enabled')
  assert.deepEqual(
    Object.keys(chat.config ?? {}),
    ['transcriptView', 'performanceUsage'],
    'the bundle sets only transcriptView and performanceUsage; the other preferences keep their schema defaults',
  )

  // Boundary: a user profile patch (where the Settings row writes) wins over
  // the bundle base for any of the transcriptView or performanceUsage modes.
  for (const mode of ['standard', 'detailed', 'verbose']) {
    const userPatched = await composeWebBundleWithPack([
      { id: 'ui-chat', name: '@deepseek-ai/dsh-client-ui-chat', config: { transcriptView: mode, performanceUsage: 'detailed' } },
    ])
    assert.deepEqual(userPatched.warnings, [])
    const userById = indexById(userPatched.entries)
    assert.equal(userById.get('ui-chat')?.config?.transcriptView, mode, `a user patch choosing ${mode} must win over the bundle base`)
    assert.equal(userById.get('ui-chat')?.config?.performanceUsage, 'detailed', 'a user patch choosing detailed performanceUsage must win')
  }
})

test('the composed BizSim profile keeps Computer Use off by default and a user patch can enable it', async () => {
  const { entries, warnings } = await composeWebBundleWithPack()
  assert.deepEqual(warnings, [])
  const cua = indexById(entries).get('ui-cua')
  assert.ok(cua, 'upstream ui-cua row must exist')
  assert.equal(cua.config?.enabled, false, 'ui-cua must default off on DSH 0.3.0-rc.4')
  assert.notEqual(cua.disabled, true, 'ui-cua must stay enabled so a user profile can turn it on')

  const enabled = await composeWebBundleWithPack([{ id: 'ui-cua', config: { enabled: true } }])
  assert.deepEqual(enabled.warnings, [])
  assert.equal(indexById(enabled.entries).get('ui-cua')?.config?.enabled, true, 'a user profile patch must be able to enable Computer Use')
})
