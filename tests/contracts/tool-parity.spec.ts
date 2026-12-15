import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { BIZSIM_TYPED_TOOL_NAMES } from '../../packages/bizsim-pack/src/host/typed-tools.ts'
import { at } from '../helpers/paths.ts'

interface YamlTypeApi {
  new (tag: string, opts: { kind: string; construct: (data: unknown) => string }): unknown
}

interface YamlModule {
  DEFAULT_SCHEMA: { extend: (types: readonly unknown[]) => unknown }
  Type: YamlTypeApi
  load: (raw: string, opts?: { schema?: unknown }) => unknown
}

interface PresetPluginEntry {
  name?: string
  config?: {
    applyPatch?: boolean
    toolName?: string
    maxDepth?: number
    agentPreset?: string
    fetch?: boolean
    search?: boolean
  }
}

interface PresetDefinitionRow {
  config?: {
    id?: string
    plugins?: PresetPluginEntry[]
  }
}

interface PatchRow {
  id?: string
  name?: string
  disabled?: boolean
  insert?: PresetDefinitionRow[]
}

const require = createRequire(at('vendor/dsh/package.json'))
const yaml = require('js-yaml') as YamlModule

// Strip !!js tags before YAML parsing so static preset inspection never executes code.
const JS_TAG_SCHEMA = yaml.DEFAULT_SCHEMA.extend([
  new yaml.Type('!js', { kind: 'scalar', construct: (data: unknown) => String(data) }),
  new yaml.Type('tag:yaml.org,2002:js', { kind: 'scalar', construct: (data: unknown) => String(data) }),
])

function parseYamlSafe(filePath: string): PatchRow[] {
  const raw = fs.readFileSync(filePath, 'utf8').replaceAll('!!js ', '!js ')
  const loaded = yaml.load(raw, { schema: JS_TAG_SCHEMA })
  return Array.isArray(loaded) ? (loaded as PatchRow[]) : []
}

function extractPresetPluginNames(doc: readonly PatchRow[]): {
  preset: PresetDefinitionRow
  plugins: PresetPluginEntry[]
  toolPlugins: string[]
} {
  const inserted = doc.flatMap(row => row.insert ?? [])
  assert.equal(inserted.length, 1, 'preset patch must insert exactly one agent preset')
  const preset = inserted[0]
  assert.ok(preset, 'preset patch must contain one inserted entry')
  const plugins = preset.config?.plugins ?? []
  const toolPlugins = plugins
    .filter((p): p is PresetPluginEntry & { name: string } => typeof p.name === 'string' && p.name.includes('dsh-tool-'))
    .map(p => (p.name === '@deepseek-ai/dsh-tool-subagent' ? `${p.name}:${p.config?.toolName ?? ''}` : p.name))
    .sort()
  return { preset, plugins, toolPlugins }
}

/**
 * Closed-set tool-parity contract (borrowed from DSH `tool-parity.test.ts`):
 * every BizSim role declares an exact closed set of tool plugins, so an upstream
 * DSH bump or accidental preset edit can never silently widen a worker's tools
 * or leak forbidden tools (`tool-office`, `tool-agent-team`, `tool-web` on workers).
 */
export const EXPECTED_ROLE_TOOLS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  lead: [
    '@deepseek-ai/dsh-tool-ask-user',
    '@deepseek-ai/dsh-tool-bash',
    '@deepseek-ai/dsh-tool-fs',
    '@deepseek-ai/dsh-tool-fs-search',
    '@deepseek-ai/dsh-tool-goal',
    '@deepseek-ai/dsh-tool-present',
    '@deepseek-ai/dsh-tool-skill',
    '@deepseek-ai/dsh-tool-subagent-control',
    '@deepseek-ai/dsh-tool-subagent:analyst',
    '@deepseek-ai/dsh-tool-subagent:critic',
    '@deepseek-ai/dsh-tool-subagent:panelist',
    '@deepseek-ai/dsh-tool-subagent:validator',
    '@deepseek-ai/dsh-tool-todo',
    '@deepseek-ai/dsh-tool-web',
  ],
  analyst: [
    '@deepseek-ai/dsh-tool-fs',
    '@deepseek-ai/dsh-tool-fs-search',
    '@deepseek-ai/dsh-tool-skill',
    '@deepseek-ai/dsh-tool-todo',
  ],
  critic: [
    '@deepseek-ai/dsh-tool-fs',
    '@deepseek-ai/dsh-tool-fs-search',
    '@deepseek-ai/dsh-tool-skill',
    '@deepseek-ai/dsh-tool-todo',
  ],
  panelist: [
    '@deepseek-ai/dsh-tool-fs',
    '@deepseek-ai/dsh-tool-skill',
  ],
  validator: [
    '@deepseek-ai/dsh-tool-fs',
    '@deepseek-ai/dsh-tool-skill',
  ],
})

export const EXPECTED_LEAD_HOST_TYPED_TOOLS = ['bizsim_calc', 'bizsim_check', 'bizsim_state'] as const

const FORBIDDEN_UPSTREAM_TOOLS = [
  '@deepseek-ai/dsh-tool-document',
  '@deepseek-ai/dsh-tool-agent-team',
  '@deepseek-ai/dsh-tool-worktree',
  '@deepseek-ai/dsh-tool-schedule',
  '@deepseek-ai/dsh-tool-cua',
  '@deepseek-ai/dsh-tool-plugin-manager',
  '@deepseek-ai/dsh-plugin-manager/tools',
]

export function checkToolParity(
  roleToolsMap: Readonly<Record<string, readonly string[]>>,
  expectedMap: Readonly<Record<string, readonly string[]>> = EXPECTED_ROLE_TOOLS,
): { ok: boolean; errors: string[] } {
  const errors: string[] = []
  const roles = Object.keys(expectedMap).sort()
  const actualRoles = Object.keys(roleToolsMap).sort()
  if (JSON.stringify(actualRoles) !== JSON.stringify(roles)) {
    errors.push(`role set mismatch: expected ${roles.join(',')}, got ${actualRoles.join(',')}`)
  }
  for (const role of roles) {
    const actual = [...(roleToolsMap[role] ?? [])].sort()
    const expected = [...(expectedMap[role] ?? [])].sort()
    for (const tool of actual) {
      if (FORBIDDEN_UPSTREAM_TOOLS.includes(tool)) {
        errors.push(`${role}: forbidden upstream tool leaked (${tool})`)
      }
      if (!expected.includes(tool)) {
        errors.push(`${role}: unexpected extra tool (${tool})`)
      }
    }
    for (const tool of expected) {
      if (!actual.includes(tool)) {
        errors.push(`${role}: missing expected tool (${tool})`)
      }
    }
  }
  return { ok: errors.length === 0, errors }
}

test('closed-set tool parity holds across all 5 BizSim presets with zero leaked DSH host tools', () => {
  const presetsDir = at('packages/bizsim-pack/presets')
  const diskRoles = fs.readdirSync(presetsDir)
    .filter(entry => fs.statSync(path.join(presetsDir, entry)).isDirectory())
    .sort()
  assert.deepEqual(diskRoles, Object.keys(EXPECTED_ROLE_TOOLS).sort())

  const roleToolsMap: Record<string, string[]> = {}
  for (const role of diskRoles) {
    const doc = parseYamlSafe(path.join(presetsDir, role, 'preset.patch.yml'))
    const { preset, plugins, toolPlugins } = extractPresetPluginNames(doc)
    assert.equal(preset.config?.id, role)
    roleToolsMap[role] = toolPlugins
    const toolFs = plugins.find(p => p.name === '@deepseek-ai/dsh-tool-fs')
    assert.equal(toolFs?.config?.applyPatch, false, `${role} must keep apply_patch off the role tool face`)

    if (role === 'lead') {
      const subagents = plugins.filter(p => p.name === '@deepseek-ai/dsh-tool-subagent')
      assert.equal(subagents.length, 4)
      for (const sub of subagents) {
        assert.equal(sub.config?.maxDepth, 1, `lead subagent ${sub.config?.toolName} must lock maxDepth=1`)
        assert.ok(
          sub.config?.agentPreset !== undefined && diskRoles.includes(sub.config.agentPreset),
          `lead subagent ${sub.config?.toolName} must target a declared preset`,
        )
      }
      const web = plugins.find(p => p.name === '@deepseek-ai/dsh-tool-web')
      assert.equal(web?.config?.fetch, true)
      assert.equal(web?.config?.search, false, 'lead web search stays opt-in/off by default')
    } else {
      assert.equal(plugins.some(p => p.name === '@deepseek-ai/dsh-tool-bash'), false, `${role} must not mount bash`)
      assert.equal(plugins.some(p => p.name === '@deepseek-ai/dsh-tool-ask-user'), false, `${role} must not mount ask-user`)
      assert.equal(plugins.some(p => p.name === '@deepseek-ai/dsh-tool-present'), false, `${role} must not mount present`)
    }
  }

  const parity = checkToolParity(roleToolsMap)
  assert.equal(parity.ok, true, `tool parity mismatch:\n${parity.errors.join('\n')}`)
})

test('cordis.patch.yml suppresses host office skills and agent-team chrome without mounting experimental tools', () => {
  const rows = parseYamlSafe(at('packages/bizsim-pack/cordis.patch.yml'))
  const byId = new Map<string, PatchRow>(rows.filter((r): r is PatchRow & { id: string } => typeof r.id === 'string').map(r => [r.id, r]))
  assert.equal(byId.get('skill-office')?.disabled, true, 'skill-office must stay disabled')
  assert.equal(byId.get('ui-agent-team')?.disabled, true, 'ui-agent-team must stay disabled')
  const inserted = rows.flatMap(r => r.insert ?? [])
  for (const row of inserted) {
    const rowName = typeof row === 'object' && row !== null && 'name' in row ? (row as { name?: unknown }).name : undefined
    const rowNameText = typeof rowName === 'string' ? rowName : ''
    assert.equal(typeof rowName === 'string' && FORBIDDEN_UPSTREAM_TOOLS.includes(rowName), false, `cordis.patch.yml must not insert ${rowNameText}`)
    assert.doesNotMatch(rowNameText, /experimental-(inspector|session-inspector|client-ui-stats)/)
  }
})

test('checkToolParity rejects an injected rogue upstream tool or widened worker surface (negative control)', () => {
  assert.deepEqual([...BIZSIM_TYPED_TOOL_NAMES].sort(), [...EXPECTED_LEAD_HOST_TYPED_TOOLS])
  for (const role of Object.keys(EXPECTED_ROLE_TOOLS)) {
    for (const pluginName of EXPECTED_ROLE_TOOLS[role] ?? []) {
      assert.equal(pluginName.includes('bizsim_'), false, `${role} yaml preset must not hardcode host typed tools`)
    }
  }
  const leaked = {
    ...EXPECTED_ROLE_TOOLS,
    analyst: [...(EXPECTED_ROLE_TOOLS.analyst ?? []), '@deepseek-ai/dsh-tool-document', '@deepseek-ai/dsh-tool-bash'],
  }
  const result = checkToolParity(leaked)
  assert.equal(result.ok, false)
  assert.ok(result.errors.some(e => e.includes('forbidden upstream tool leaked (@deepseek-ai/dsh-tool-document)')))
  assert.ok(result.errors.some(e => e.includes('unexpected extra tool (@deepseek-ai/dsh-tool-bash)')))
})
