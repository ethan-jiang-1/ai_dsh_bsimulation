#!/usr/bin/env node
/**
 * The assembled model-visible surface: the pack's presets, skill descriptions,
 * client inject list, and the runtime composition ids, captured as one
 * reviewable JSON file.
 *
 *   tsx tools/evidence/surface.ts --home runtime/harness-home --check
 *   tsx tools/evidence/surface.ts --pack packages/bizsim-pack --stdout
 *   tsx tools/evidence/surface.ts --home runtime/harness-home --record --out runtime/reports/surface/dev.json
 *
 * `--home` reads the pack installed in that DSH home and the real
 * `dsh --profile bizsim --dump-config`; without it only the pack half is
 * available. The snapshot is keyless; a recorded model turn is a separate card
 * (it needs a credential).
 *
 * The tracked `snapshots/surface/assembled.json` has one writer:
 * `tsx checks/release/profile-smoke.ts --record-surface`, because it records
 * from a clean tarball install. This CLI records a scratch copy under
 * `runtime/` by default; pass `--out` for a deliberate destination.
 */
import fs from 'node:fs'
import { flag } from '../lib/cli-flags.ts'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DEFAULT_OUT = path.join(ROOT, 'snapshots/surface/assembled.json')

/**
 * Single source of truth for resident model-visible byte budgets enforced by
 * `surface-source`, `presets.spec.ts`, and `profile-smoke.ts` (`R-015`).
 */
export const RESIDENT_SURFACE_BUDGETS = {
  leadPatchBytes: 6200,
  totalPatchBytes: 16500,
  skillCatalogBytes: 2200,
} as const

interface Skill { name: string; description: string }
interface PresetEntry { patch: string; skills: Skill[] }
type Presets = Record<string, PresetEntry>
interface PresetSizes { patchBytes: number; skillCatalogBytes: number; skillBodyBytes: number; skills: number }
interface Sizes { presets: Record<string, PresetSizes>; totals: PresetSizes }
interface Composition { ids: string[]; rows: string[] }
interface PackManifest { name: string; version: string; dsh?: { client?: { platform?: string; inject?: string[] } } }

/** Parse one JSON file; repo-owned input, shaped by `shape`. */
function readJson<T>(file: string, shape: (value: unknown) => T): T {
  return shape(JSON.parse(fs.readFileSync(file, 'utf8')))
}

/** The pack manifest as this tool reads it; a missing `name`/`version` is a broken pack. */
const asPackManifest = (value: unknown): PackManifest => {
  const record = value as Partial<PackManifest>
  if (typeof record.name !== 'string' || typeof record.version !== 'string') {
    throw new Error('pack package.json has no name/version')
  }
  return record as PackManifest
}

/** Require the top-level shape the diff compares, so a corrupt snapshot fails loudly instead of reading as "unchanged". */
const asSurface = (value: unknown): Surface => {
  if (typeof value !== 'object' || value === null) throw new Error('surface snapshot is not an object')
  const record = value as Partial<Surface>
  for (const key of ['format', 'host', 'pack', 'client', 'presets', 'sizes'] as const) {
    if (record[key] === undefined) throw new Error(`surface snapshot has no ${key}`)
  }
  return record as Surface
}

/** Read a recorded surface snapshot (exported for the release smoke that diffs against it). */
export function readSurface(file: string): Surface {
  return readJson(file, asSurface)
}

/** The canonical assembled surface this tool records and diffs. */
export interface Surface {
  format: number
  host: { version: string | null }
  pack: { name: string; version: string }
  client: { platform: string | null; inject: string[] }
  presets: Presets
  sizes: Sizes
  composition: Composition | null
}

function normalizeText(text: string): string {
  return text.replace(/\r\n/g, '\n').split('\n').map(line => line.replace(/\s+$/, '')).join('\n').trimEnd()
}

function skillOf(packRoot: string, role: string, dir: string): Skill | null {
  const file = path.join(packRoot, 'presets', role, 'skills', dir, 'SKILL.md')
  if (!fs.existsSync(file)) return null
  const text = fs.readFileSync(file, 'utf8')
  const description = text.match(/^description:\s*(.+)$/m)?.[1]?.trim()
  if (!description) throw new Error(`${path.relative(packRoot, file)} has no description`)
  return { name: dir, description }
}

function presetsOf(packRoot: string): Presets {
  const dir = path.join(packRoot, 'presets')
  const out: Presets = {}
  for (const role of fs.readdirSync(dir).sort()) {
    const patchFile = path.join(dir, role, 'preset.patch.yml')
    if (!fs.existsSync(patchFile)) continue
    const skillsDir = path.join(dir, role, 'skills')
    const skills: Skill[] = []
    if (fs.existsSync(skillsDir)) {
      for (const name of fs.readdirSync(skillsDir).sort()) {
        const skill = skillOf(packRoot, role, name)
        if (skill) skills.push(skill)
      }
    }
    out[role] = { patch: normalizeText(fs.readFileSync(patchFile, 'utf8')), skills }
  }
  return out
}

/**
 * The resident-prompt ledger (L2 诊断 D6): bytes the model sees before it reads
 * a skill body. A preset patch carries the persona prefix and the tool rows; the
 * skill catalog is the name + description of each SKILL.md; the bodies are
 * loaded on demand. One reviewer question —"is the Lead prompt too fat?"— needs
 * a number that moves with the surface, not a prose estimate.
 */
function sizesOf(packRoot: string, presets: Presets): Sizes {
  const per: Record<string, PresetSizes> = {}
  const totals: PresetSizes = { patchBytes: 0, skillCatalogBytes: 0, skillBodyBytes: 0, skills: 0 }
  for (const [role, preset] of Object.entries(presets)) {
    const patchBytes = Buffer.byteLength(preset.patch, 'utf8')
    const skillDir = path.join(packRoot, 'presets', role, 'skills')
    let skillCatalogBytes = 0
    let skillBodyBytes = 0
    let skills = 0
    if (fs.existsSync(skillDir)) {
      for (const name of fs.readdirSync(skillDir).sort()) {
        const file = path.join(skillDir, name, 'SKILL.md')
        if (!fs.existsSync(file)) continue
        const text = fs.readFileSync(file, 'utf8')
        skillBodyBytes += Buffer.byteLength(text, 'utf8')
        const description = text.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? ''
        skillCatalogBytes += Buffer.byteLength(name + description, 'utf8')
        skills += 1
      }
    }
    per[role] = { patchBytes, skillCatalogBytes, skillBodyBytes, skills }
    totals.patchBytes += patchBytes
    totals.skillCatalogBytes += skillCatalogBytes
    totals.skillBodyBytes += skillBodyBytes
    totals.skills += skills
  }
  return { presets: per, totals }
}

/** The runtime composition fingerprint and the BizSim-owned rows. */
function compositionOf(configText: string | null): Composition | null {
  if (!configText) return null
  const lines = normalizeText(configText).split('\n')
  const ids: string[] = []
  const rows: string[] = []
  let current: { id: string; lines: string[] } | null = null
  const flush = (): void => {
    if (!current) return
    const id = current.id
    if (/^(preset-|bizsim-)/.test(id)) rows.push(current.lines.join('\n'))
  }
  for (const line of lines) {
    const match = /^- id:\s*(\S+)\s*$/.exec(line)
    if (match) {
      flush()
      const id = match[1] ?? ''
      current = { id, lines: [line] }
      ids.push(id)
    } else if (current) {
      current.lines.push(line)
    }
  }
  flush()
  return { ids, rows: rows.sort() }
}

/** Build the canonical surface. */
export function surfaceOf(
  { packRoot, configText = null, hostVersion = null }: { packRoot: string; configText?: string | null; hostVersion?: string | null },
): Surface {
  const pkg = readJson(path.join(packRoot, 'package.json'), asPackManifest)
  const presets = presetsOf(packRoot)
  return {
    format: 1,
    host: { version: hostVersion ?? null },
    pack: { name: pkg.name, version: pkg.version },
    client: {
      platform: pkg.dsh?.client?.platform ?? null,
      inject: [...(pkg.dsh?.client?.inject ?? [])].sort(),
    },
    presets,
    sizes: sizesOf(packRoot, presets),
    composition: compositionOf(configText),
  }
}

function dsh(home: string, args: string[]): string {
  const bin = process.env.DSH_BIN ?? 'dsh'
  const result = spawnSync(bin, args, {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, DSH_HOME: home, NODE_V8_COVERAGE: '' },
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`dsh ${args.join(' ')} failed (${result.status}): ${(result.stderr || result.stdout).slice(-800)}`)
  }
  return result.stdout
}

/** A concise diff for review: which top-level part, which preset, which ids. */
export function surfaceDiff(expected: Surface, actual: Surface): string[] {
  const problems: string[] = []
  for (const key of ['format', 'host', 'pack', 'client'] as const) {
    if (JSON.stringify(expected[key]) !== JSON.stringify(actual[key])) problems.push(`${key} changed`)
  }
  if (JSON.stringify(Object.keys(expected.presets)) !== JSON.stringify(Object.keys(actual.presets))) {
    problems.push(`preset roster changed: ${Object.keys(expected.presets).join(',')} -> ${Object.keys(actual.presets).join(',')}`)
  }
  for (const [role, expectedPreset] of Object.entries(expected.presets)) {
    const actualPreset = actual.presets[role]
    if (!actualPreset) continue
    if (expectedPreset.patch !== actualPreset.patch) problems.push(`preset ${role}: patch text changed`)
    if (JSON.stringify(expectedPreset.skills) !== JSON.stringify(actualPreset.skills)) {
      problems.push(`preset ${role}: skill catalog changed`)
    }
  }
  if (JSON.stringify(expected.sizes) !== JSON.stringify(actual.sizes)) {
    problems.push('prompt byte ledger changed')
  }
  if (JSON.stringify(expected.composition) !== JSON.stringify(actual.composition)) {
    problems.push('runtime composition changed')
  }
  return problems
}

function main(): void {
  const argv = process.argv.slice(2)
  const home = flag(argv, '--home')
  const packArg = flag(argv, '--pack')
  const record = argv.includes('--record')
  const check = argv.includes('--check')
  // Recording defaults to a scratch copy: the tracked snapshot belongs to the
  // clean-tarball release smoke, not to a developer home.
  const scratch = path.join(ROOT, 'runtime/reports/surface/assembled.json')
  const out = path.resolve(flag(argv, '--out', record ? scratch : DEFAULT_OUT))
  const stdout = argv.includes('--stdout')

  const packRoot = packArg
    ? path.resolve(packArg)
    : home
      ? path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack')
      : path.join(ROOT, 'packages/bizsim-pack')
  if (!fs.existsSync(packRoot)) throw new Error(`pack not found: ${packRoot}`)

  let configText: string | null = null
  let hostVersion: string | null = null
  if (home) {
    hostVersion = dsh(home, ['--version']).trim().replace(/^dsh\s+/, '')
    configText = dsh(home, ['--profile', 'bizsim', '--dump-config'])
  }
  const surface = surfaceOf({ packRoot, configText, hostVersion })
  const text = `${JSON.stringify(surface, null, 2)}\n`

  // Writing is opt-in. A bare invocation used to rewrite the tracked snapshot,
  // so a reader who ran it to look would silently replace recorded evidence.
  if (stdout || (!record && !check)) process.stdout.write(text)
  if (record) {
    fs.mkdirSync(path.dirname(out), { recursive: true })
    fs.writeFileSync(out, text)
    process.stdout.write(`surface: wrote ${path.relative(ROOT, out)} (${Object.keys(surface.presets).length} presets, ${surface.composition?.ids.length ?? 0} rows)\n`)
    if (out !== DEFAULT_OUT) process.stdout.write('surface: tracked snapshot is recorded by checks/release/profile-smoke.ts --record-surface\n')
  }
  if (check) {
    if (!fs.existsSync(out)) {
      process.stderr.write(`surface: missing snapshot ${path.relative(ROOT, out)}; run --record\n`)
      process.exitCode = 1
      return
    }
    const problems = surfaceDiff(readJson(out, asSurface), surface)
    if (problems.length > 0) {
      process.stderr.write(`surface: drift in ${path.relative(ROOT, out)}\n${problems.map(p => `  - ${p}`).join('\n')}\n`)
      process.exitCode = 1
      return
    }
    process.stdout.write(`surface: unchanged (${Object.keys(surface.presets).length} presets, ${surface.composition?.ids.length ?? 0} rows)\n`)
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (error) {
    process.stderr.write(`surface: ${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  }
}
