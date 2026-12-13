#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { COMMANDS } from '../../packages/bizsim-pack/scripts/bsim/cli-main.ts'
import { GATES } from '../../packages/bizsim-pack/src/lib/check.ts'
import { listSharedSimulationMethods } from '../../packages/bizsim-pack/src/shared/methods/registry.ts'
import { DEFAULT_SIMULATION_METHOD } from '../../packages/bizsim-pack/src/shared/methods/types.ts'
import { SHARED_FORMULAS, SHARED_METRIC_LABELS } from '../../packages/bizsim-pack/src/shared/what-if.ts'
import { assertSupportedNode } from '../dev/require-node.ts'

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

/** Repo-relative output path for the source-generated extension catalog. */
export const EXTENSION_CATALOG_REL = 'docs/reference/extension-catalog.generated.md'

export interface PresetCatalogEntry {
  readonly role: string
  readonly patchBytes: number
  readonly skills: readonly string[]
}

export interface ClientSlotCatalogEntry {
  readonly kind: string
  readonly target: string
  readonly source: string
}

export interface ExtensionCatalogCheckResult {
  readonly ok: boolean
  readonly expected: string
  readonly actual: string | null
  readonly reason: string | null
}

function collectRolePresets(root: string): PresetCatalogEntry[] {
  const presetsDir = path.join(root, 'packages/bizsim-pack/presets')
  if (!fs.existsSync(presetsDir)) return []
  const roles = fs.readdirSync(presetsDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
    .map(entry => entry.name)
    .sort()
  return roles.map((role) => {
    const patchPath = path.join(presetsDir, role, 'preset.patch.yml')
    const patchBytes = fs.existsSync(patchPath) ? Buffer.byteLength(fs.readFileSync(patchPath, 'utf8'), 'utf8') : 0
    const skillsDir = path.join(presetsDir, role, 'skills')
    const skills = fs.existsSync(skillsDir)
      ? fs.readdirSync(skillsDir, { withFileTypes: true })
        .filter(entry => entry.isDirectory() && fs.existsSync(path.join(skillsDir, entry.name, 'SKILL.md')))
        .map(entry => entry.name)
        .sort()
      : []
    return { role, patchBytes, skills }
  })
}

function scanMatches(text: string, re: RegExp, kind: string, source: string, out: ClientSlotCatalogEntry[]): void {
  for (const match of text.matchAll(re)) {
    const target = match[1]
    if (target) out.push({ kind, target, source })
  }
}

function collectClientSlots(root: string): ClientSlotCatalogEntry[] {
  const sources = [
    'packages/bizsim-pack/src/client/registration.tsx',
    'packages/bizsim-pack/src/client/expert/tool-views.tsx',
    'packages/bizsim-pack/src/client/contract/enhancements.tsx',
  ]
  const raw: ClientSlotCatalogEntry[] = []
  for (const rel of sources) {
    const abs = path.join(root, rel)
    if (!fs.existsSync(abs)) continue
    const text = fs.readFileSync(abs, 'utf8')
    scanMatches(text, /\bctx\.slots\.inject\(\s*'([^']+)'/g, 'slot', rel, raw)
    scanMatches(text, /\bcommandUi\.register\(\s*\{\s*name:\s*'([^']+)'/g, 'command', rel, raw)
    scanMatches(text, /\bshortcuts\.register\(\s*\{\s*id:\s*'([^']+)'/g, 'shortcut', rel, raw)
    if (text.includes('ctx.sidebarRightTabs.register(')) {
      raw.push({ kind: 'sidebar-tab', target: 'bizsim', source: rel })
    }
  }
  const seen = new Set<string>()
  return raw
    .filter((item) => {
      const key = `${item.kind}:${item.target}:${item.source}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.target.localeCompare(b.target) || a.source.localeCompare(b.source))
}

function renderPresetSection(presets: readonly PresetCatalogEntry[]): string[] {
  const lines = [
    '## Role Presets & On-Demand Skills',
    '',
    '| Role | `preset.patch.yml` (bytes) | On-demand skills |',
    '|---|---|---|',
  ]
  for (const preset of presets) {
    const skillsCell = preset.skills.length > 0 ? preset.skills.map(s => `\`${s}\``).join(', ') : '—'
    lines.push(`| \`${preset.role}\` | ${preset.patchBytes} | ${skillsCell} |`)
  }
  lines.push('')
  return lines
}

function renderFormulaSection(): string[] {
  const lines = [
    '## Closed Formulas (`packages/bizsim-pack/src/shared/what-if.ts`)',
    '',
    '| Formula ID | Parameters | Unit | Decimals | Default label |',
    '|---|---|---|---|---|',
  ]
  for (const id of Object.keys(SHARED_FORMULAS).sort()) {
    const def = SHARED_FORMULAS[id]
    if (!def) continue
    const params = def.params.map(p => `\`${p}\``).join(', ')
    const label = SHARED_METRIC_LABELS[id] ?? id
    lines.push(`| \`${id}\` | ${params} | \`${def.unit}\` | ${def.decimals} | ${label} |`)
  }
  lines.push('')
  return lines
}

function renderMethodsSection(): string[] {
  const lines = [
    '## Simulation Methods',
    '',
    '| Method ID | Version | Status | Shared engine | Host / CLI engine | Formulas |',
    '|---|---|---|---|---|---|',
  ]
  for (const method of listSharedSimulationMethods()) {
    const status = method.id === DEFAULT_SIMULATION_METHOD ? 'active (default)' : 'active'
    const formulas = method.formulaIds.length > 0 ? method.formulaIds.map(id => `\`${id}\``).join(', ') : '—'
    lines.push(
      `| \`${method.id}\` | v${method.version} | ${status} | \`${method.sharedEnginePath}\` | \`${method.hostEnginePath}\` | ${formulas} |`,
    )
  }
  lines.push('')
  return lines
}

function renderGatesSection(): string[] {
  const named = GATES.filter(name => name !== 'all' && name !== 'full')
  const aliases = GATES.filter(name => name === 'all' || name === 'full')
  return [
    '## Product Run Gates (`bsim check`)',
    '',
    '- Named gates (`GATES`): ' + named.map(g => `\`${g}\``).join(', '),
    '- Composite aliases: ' + aliases.map(g => `\`${g}\``).join(', '),
    '',
  ]
}

function renderCliVerbsSection(): string[] {
  const lines = [
    '## CLI Verbs (`bsim`)',
    '',
    '| Verb | Subcommands | Positional max |',
    '|---|---|---|',
  ]
  for (const verb of Object.keys(COMMANDS).sort()) {
    const cmd = COMMANDS[verb]
    if (!cmd) continue
    const subs = cmd.subcommands ? Object.keys(cmd.subcommands).sort().map(s => `\`${s}\``).join(', ') : '—'
    lines.push(`| \`${verb}\` | ${subs} | ${cmd.positionalMax ?? 0} |`)
  }
  lines.push('')
  return lines
}

function renderClientSlotsSection(slots: readonly ClientSlotCatalogEntry[]): string[] {
  const lines = [
    '## Cockpit Client Registrations',
    '',
    '| Kind | Target / ID | Source |',
    '|---|---|---|',
  ]
  for (const entry of slots) {
    lines.push(`| \`${entry.kind}\` | \`${entry.target}\` | \`${entry.source}\` |`)
  }
  lines.push('')
  return lines
}

/**
 * Render the complete Markdown content of `docs/reference/extension-catalog.generated.md` from live sources.
 * @param root - Repository root directory.
 * @returns Normalized Markdown text ending with a newline.
 */
export function renderExtensionCatalog(root: string = DEFAULT_ROOT): string {
  const presets = collectRolePresets(root)
  const slots = collectClientSlots(root)
  const parts = [
    '# Extension Catalog (Generated)',
    '',
    '> Read when: you need the live, source-generated inventory of BizSim presets, skills, closed formulas, product gates, CLI verbs, and Cockpit client slots.',
    '',
    '<!-- Generated by `pnpm catalog:gen` (`tools/build/extension-catalog.ts`). Do not hand-edit. -->',
    '',
    ...renderPresetSection(presets),
    ...renderFormulaSection(),
    ...renderMethodsSection(),
    ...renderGatesSection(),
    ...renderCliVerbsSection(),
    ...renderClientSlotsSection(slots),
    '## See also',
    '',
    '- [Customization architecture](../engineering/customization-architecture.md)',
    '- [Plugin authoring](../engineering/plugin-authoring.md)',
    '- [Documentation index](../README.md)',
  ]
  return `${parts.join('\n')}\n`
}

/**
 * Compare the on-disk generated catalog against `renderExtensionCatalog(root)`.
 * @param root - Repository root directory.
 * @returns Verification result indicating whether the catalog matches live sources.
 */
export function checkExtensionCatalog(root: string = DEFAULT_ROOT): ExtensionCatalogCheckResult {
  const expected = renderExtensionCatalog(root)
  const target = path.join(root, EXTENSION_CATALOG_REL)
  if (!fs.existsSync(target)) {
    return { ok: false, expected, actual: null, reason: `missing ${EXTENSION_CATALOG_REL}; run \`pnpm catalog:gen\`` }
  }
  const actual = fs.readFileSync(target, 'utf8')
  if (actual !== expected) {
    return { ok: false, expected, actual, reason: `${EXTENSION_CATALOG_REL} drifted from live source; run \`pnpm catalog:gen\`` }
  }
  return { ok: true, expected, actual, reason: null }
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
if (isMain) {
  assertSupportedNode()
  const args = process.argv.slice(2)
  const checkOnly = args.includes('--check')
  const unknown = args.filter(arg => arg !== '--check' && arg !== '--')
  if (unknown.length > 0) {
    process.stderr.write(`extension-catalog: unknown argument(s): ${unknown.join(', ')}\n`)
    process.exitCode = 2
  } else if (checkOnly) {
    const res = checkExtensionCatalog(DEFAULT_ROOT)
    if (!res.ok) {
      process.stderr.write(`extension-catalog: FAIL (${res.reason ?? 'drift detected'})\n`)
      process.exitCode = 1
    } else {
      process.stdout.write(`extension-catalog: PASS (${EXTENSION_CATALOG_REL})\n`)
    }
  } else {
    const out = renderExtensionCatalog(DEFAULT_ROOT)
    fs.mkdirSync(path.dirname(path.join(DEFAULT_ROOT, EXTENSION_CATALOG_REL)), { recursive: true })
    fs.writeFileSync(path.join(DEFAULT_ROOT, EXTENSION_CATALOG_REL), out, 'utf8')
    process.stdout.write(`wrote ${EXTENSION_CATALOG_REL}\n`)
  }
}
