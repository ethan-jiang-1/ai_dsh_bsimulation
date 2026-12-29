#!/usr/bin/env node
/**
 * Deterministic generator and freshness checker for BizSim simulation method
 * `ENGINE.md` specs -> tracked `manifests.generated.ts` (isomorphic, zero-Node,
 * zero SOP prose) and `guides.generated.ts` (Node-only modeling SOP guides).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import YAML from 'yaml'
import { listNodeSimulationMethods } from '../../packages/bizsim-pack/src/lib/methods/registry.ts'
import { listSharedSimulationMethods } from '../../packages/bizsim-pack/src/shared/methods/registry.ts'
import type { SimulationMethodManifest } from '../../packages/bizsim-pack/src/shared/methods/types.ts'
import { assertSupportedNode } from '../dev/require-node.ts'

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

/** Repo-relative directory holding per-engine `ENGINE.md` single sources of truth. */
export const METHOD_SPECS_REL = 'packages/bizsim-pack/src/methods-specs'

/** Repo-relative tracked output for lightweight browser-safe method manifests. */
export const GENERATED_MANIFESTS_REL = 'packages/bizsim-pack/src/shared/methods/manifests.generated.ts'

/** Repo-relative tracked output for Node-only modeling SOP guides. */
export const GENERATED_GUIDES_REL = 'packages/bizsim-pack/src/lib/methods/guides.generated.ts'

/** Repo-relative Lead static discovery skill checked against `ENGINE.md` specs for drift. */
export const SIM_ENGINES_SKILL_REL = 'packages/bizsim-pack/presets/lead/skills/sim-engines/SKILL.md'

const METHOD_ID_RE = /^[a-z][a-z0-9-]*$/
const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/

/** Parsed frontmatter metadata for one BizSim simulation method. */
export type ParsedEngineManifest = SimulationMethodManifest

/** Parsed `ENGINE.md` combining frontmatter metadata and Markdown SOP body. */
export interface ParsedEngineSpec {
  readonly manifest: ParsedEngineManifest
  readonly guideMarkdown: string
}

/** Verification result returned by `checkMethodManifests`. */
export interface MethodManifestCheckResult {
  readonly ok: boolean
  readonly errors: readonly string[]
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function requireNonEmptyString(rec: Record<string, unknown>, field: string, label: string): string {
  const val = rec[field]
  if (typeof val !== 'string' || val.trim() === '') {
    throw new Error(`${label}: frontmatter "${field}" must be a non-empty string`)
  }
  return val.trim()
}

function requireStringList(rec: Record<string, unknown>, field: string, label: string): string[] {
  const val = rec[field]
  if (!Array.isArray(val) || val.length === 0) {
    throw new Error(`${label}: frontmatter "${field}" must be a non-empty string list`)
  }
  const out: string[] = []
  for (let i = 0; i < val.length; i += 1) {
    const item: unknown = val[i]
    if (typeof item !== 'string' || item.trim() === '') {
      throw new Error(`${label}: frontmatter "${field}[${i}]" must be a non-empty string`)
    }
    out.push(item.trim())
  }
  return out
}

/**
 * Parse and validate one `ENGINE.md` file (YAML frontmatter + Markdown SOP body).
 * Fails closed on missing/invalid frontmatter fields or empty body.
 */
export function parseEngineMarkdown(rawText: string, fileLabel: string): ParsedEngineSpec {
  const normalized = rawText.replace(/\r\n/g, '\n')
  const match = normalized.match(FRONTMATTER_RE)
  if (!match) {
    throw new Error(`${fileLabel}: missing YAML frontmatter delimited by ---`)
  }
  const yamlBlock = match[1] ?? ''
  const body = (match[2] ?? '').trim()
  if (!body) {
    throw new Error(`${fileLabel}: Markdown SOP body after frontmatter must be non-empty`)
  }
  let parsed: unknown
  try {
    parsed = YAML.parse(yamlBlock)
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    throw new Error(`${fileLabel}: invalid YAML frontmatter (${msg})`)
  }
  if (!isPlainObject(parsed)) {
    throw new Error(`${fileLabel}: YAML frontmatter must be a mapping object`)
  }

  const id = requireNonEmptyString(parsed, 'id', fileLabel)
  if (!METHOD_ID_RE.test(id)) {
    throw new Error(`${fileLabel}: invalid kebab-case id "${id}"`)
  }
  const version = parsed.version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new Error(`${fileLabel}: frontmatter "version" must be a positive integer`)
  }
  const skillName = requireNonEmptyString(parsed, 'skill_name', fileLabel)
  if (skillName !== `sim-${id}`) {
    throw new Error(`${fileLabel}: frontmatter "skill_name" must be "sim-${id}" (got "${skillName}")`)
  }
  const status = parsed.status
  if (status !== 'core' && status !== 'experimental') {
    throw new Error(`${fileLabel}: frontmatter "status" must be "core" or "experimental" (got "${String(status)}")`)
  }
  const rawSpecimen = parsed.specimen_id
  let specimenId: string | null = null
  if (rawSpecimen !== null && rawSpecimen !== undefined) {
    if (typeof rawSpecimen !== 'string' || rawSpecimen.trim() === '') {
      throw new Error(`${fileLabel}: frontmatter "specimen_id" must be null or a non-empty string`)
    }
    specimenId = rawSpecimen.trim()
  }

  return {
    manifest: {
      id,
      version,
      skill_name: skillName,
      status,
      title_zh: requireNonEmptyString(parsed, 'title_zh', fileLabel),
      title_en: requireNonEmptyString(parsed, 'title_en', fileLabel),
      boss_question_zh: requireNonEmptyString(parsed, 'boss_question_zh', fileLabel),
      boss_question_en: requireNonEmptyString(parsed, 'boss_question_en', fileLabel),
      artifact_file: requireNonEmptyString(parsed, 'artifact_file', fileLabel),
      schema_tag: requireNonEmptyString(parsed, 'schema_tag', fileLabel),
      specimen_id: specimenId,
      use_when: requireStringList(parsed, 'use_when', fileLabel),
      avoid_when: requireStringList(parsed, 'avoid_when', fileLabel),
      required_anchors: requireStringList(parsed, 'required_anchors', fileLabel),
      key_formulas: requireStringList(parsed, 'key_formulas', fileLabel),
    },
    guideMarkdown: body,
  }
}

function lstatOrNull(filePath: string): fs.Stats | null {
  try {
    return fs.lstatSync(filePath)
  } catch {
    return null
  }
}

function sortedUnique(items: readonly string[]): string[] {
  return [...new Set(items)].sort((a, b) => a.localeCompare(b))
}

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, idx) => v === b[idx])
}

/**
 * Collect, parse, and cross-validate all `ENGINE.md` specs under `root` against the
 * live registered shared and Node simulation method registries.
 */
export function collectEngineSpecs(root: string = DEFAULT_ROOT): {
  readonly specs: readonly ParsedEngineSpec[]
  readonly errors: readonly string[]
} {
  const errors: string[] = []
  const specsDir = path.join(root, METHOD_SPECS_REL)
  const dirStat = lstatOrNull(specsDir)
  if (!dirStat) {
    return { specs: [], errors: [`method-manifests: missing ${METHOD_SPECS_REL}/`] }
  }
  if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
    return { specs: [], errors: [`method-manifests: ${METHOD_SPECS_REL}/ must be a regular directory (symlinks refused)`] }
  }

  const sharedById = new Map(listSharedSimulationMethods().map(m => [m.id, m]))
  const nodeById = new Map(listNodeSimulationMethods().map(m => [m.id, m]))
  const foundDirs = new Set<string>()
  const specs: ParsedEngineSpec[] = []

  for (const entry of fs.readdirSync(specsDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const entryPath = path.join(specsDir, entry.name)
    const entryStat = lstatOrNull(entryPath)
    if (!entryStat) continue
    if (entryStat.isSymbolicLink()) {
      errors.push(`method-manifests: symlinked engine spec directory refused (${METHOD_SPECS_REL}/${entry.name})`)
      continue
    }
    if (!entryStat.isDirectory()) continue
    foundDirs.add(entry.name)

    const engineFile = path.join(entryPath, 'ENGINE.md')
    const relLabel = `${METHOD_SPECS_REL}/${entry.name}/ENGINE.md`
    const fileStat = lstatOrNull(engineFile)
    if (!fileStat) {
      errors.push(`method-manifests: missing ${relLabel}`)
      continue
    }
    if (fileStat.isSymbolicLink() || !fileStat.isFile()) {
      errors.push(`method-manifests: symlinked or non-file spec refused (${relLabel})`)
      continue
    }

    let spec: ParsedEngineSpec
    try {
      spec = parseEngineMarkdown(fs.readFileSync(engineFile, 'utf8'), relLabel)
    } catch (error) {
      errors.push(`method-manifests: ${error instanceof Error ? error.message : String(error)}`)
      continue
    }

    if (spec.manifest.id !== entry.name) {
      errors.push(`method-manifests: ${relLabel} frontmatter id "${spec.manifest.id}" != directory "${entry.name}"`)
      continue
    }
    const shared = sharedById.get(spec.manifest.id)
    const node = nodeById.get(spec.manifest.id)
    if (!shared || !node) {
      errors.push(`method-manifests: orphan ${relLabel} for unregistered method "${spec.manifest.id}"`)
      continue
    }
    if (spec.manifest.version !== shared.version || spec.manifest.version !== node.version) {
      errors.push(
        `method-manifests: ${relLabel} version ${spec.manifest.version} != registered v${shared.version}/v${node.version}`,
      )
    }
    if (spec.manifest.artifact_file !== node.artifactFile) {
      errors.push(
        `method-manifests: ${relLabel} artifact_file "${spec.manifest.artifact_file}" != Node "${node.artifactFile}"`,
      )
    }
    if (spec.manifest.schema_tag !== node.schemaTag) {
      errors.push(
        `method-manifests: ${relLabel} schema_tag "${spec.manifest.schema_tag}" != Node "${node.schemaTag}"`,
      )
    }
    const declaredFormulas = sortedUnique(spec.manifest.key_formulas)
    if (declaredFormulas.length !== spec.manifest.key_formulas.length) {
      errors.push(`method-manifests: ${relLabel} key_formulas contains duplicate formula IDs`)
    }
    const registeredFormulas = sortedUnique(shared.formulaIds)
    if (!arraysEqual(declaredFormulas, registeredFormulas)) {
      errors.push(
        `method-manifests: ${relLabel} key_formulas mismatch with SharedSimulationMethod.formulaIds `
        + `([${declaredFormulas.join(', ')}] != [${registeredFormulas.join(', ')}])`,
      )
    }
    if (spec.manifest.specimen_id !== null) {
      const specimenState = path.join(root, 'packages/bizsim-pack/specimens', spec.manifest.specimen_id, 'state.json')
      const specimenStat = lstatOrNull(specimenState)
      if (!specimenStat || specimenStat.isSymbolicLink() || !specimenStat.isFile()) {
        errors.push(`method-manifests: ${relLabel} specimen_id "${spec.manifest.specimen_id}" does not exist in specimens/`)
      }
    }
    specs.push(spec)
  }

  for (const id of [...sharedById.keys()].sort((a, b) => a.localeCompare(b))) {
    if (!foundDirs.has(id)) {
      errors.push(`method-manifests: missing ${METHOD_SPECS_REL}/${id}/ENGINE.md for registered method "${id}"`)
    }
  }

  specs.sort((a, b) => a.manifest.id.localeCompare(b.manifest.id))
  return { specs, errors }
}

function tsString(value: string): string {
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
  return `'${escaped}'`
}

function tsStringArray(values: readonly string[], indent: string): string {
  if (values.length === 0) return '[]'
  return `[\n${values.map(v => `${indent}  ${tsString(v)},`).join('\n')}\n${indent}]`
}

/** Render deterministic TypeScript source for `packages/bizsim-pack/src/shared/methods/manifests.generated.ts`. */
export function renderManifestsModule(specs: readonly ParsedEngineSpec[]): string {
  const entries = specs.map(({ manifest: m }) => [
    `  ${tsString(m.id)}: {`,
    `    id: ${tsString(m.id)},`,
    `    version: ${m.version},`,
    `    skill_name: ${tsString(m.skill_name)},`,
    `    status: ${tsString(m.status)},`,
    `    title_zh: ${tsString(m.title_zh)},`,
    `    title_en: ${tsString(m.title_en)},`,
    `    boss_question_zh: ${tsString(m.boss_question_zh)},`,
    `    boss_question_en: ${tsString(m.boss_question_en)},`,
    `    artifact_file: ${tsString(m.artifact_file)},`,
    `    schema_tag: ${tsString(m.schema_tag)},`,
    `    specimen_id: ${m.specimen_id === null ? 'null' : tsString(m.specimen_id)},`,
    `    use_when: ${tsStringArray(m.use_when, '    ')},`,
    `    avoid_when: ${tsStringArray(m.avoid_when, '    ')},`,
    `    required_anchors: ${tsStringArray(m.required_anchors, '    ')},`,
    `    key_formulas: ${tsStringArray(m.key_formulas, '    ')},`,
    '  },',
  ].join('\n'))

  return [
    '/**',
    ' * Auto-generated isomorphic simulation method manifests derived from',
    ' * `packages/bizsim-pack/src/methods-specs/<id>/ENGINE.md` frontmatter.',
    ' * Do not hand-edit; run `pnpm manifests:gen`. Zero `node:*` imports; zero SOP prose.',
    ' */',
    'import type { SimulationMethodManifest } from \'./types.ts\'',
    '',
    'export type { SimulationMethodManifest }',
    '',
    '/** All registered simulation method manifests keyed by method ID. */',
    'export const SIMULATION_METHOD_MANIFESTS: Readonly<Record<string, SimulationMethodManifest>> = {',
    ...entries,
    '}',
    '',
    '/** Return one generated simulation method manifest by ID, or throw fail-closed when unknown. */',
    'export function getSimulationMethodManifest(id: string): SimulationMethodManifest {',
    '  if (!Object.hasOwn(SIMULATION_METHOD_MANIFESTS, id)) {',
    '    throw new Error(`unknown simulation method manifest: ${id}`)',
    '  }',
    '  const found = SIMULATION_METHOD_MANIFESTS[id]',
    '  if (!found) throw new Error(`unknown simulation method manifest: ${id}`)',
    '  return found',
    '}',
    '',
    '/** Return all generated simulation method manifests sorted deterministically by ID. */',
    'export function listSimulationMethodManifests(): readonly SimulationMethodManifest[] {',
    '  return Object.keys(SIMULATION_METHOD_MANIFESTS)',
    '    .sort((a, b) => a.localeCompare(b))',
    '    .map(id => getSimulationMethodManifest(id))',
    '}',
    '',
  ].join('\n')
}

/** Render deterministic TypeScript source for `packages/bizsim-pack/src/lib/methods/guides.generated.ts`. */
export function renderGuidesModule(specs: readonly ParsedEngineSpec[]): string {
  const entries = specs.map(({ manifest, guideMarkdown }) =>
    `  ${tsString(manifest.id)}: ${tsString(guideMarkdown)},`,
  )
  return [
    '/**',
    ' * Auto-generated Node-only modeling SOP guides derived from',
    ' * `packages/bizsim-pack/src/methods-specs/<id>/ENGINE.md` Markdown bodies.',
    ' * Do not hand-edit; run `pnpm manifests:gen`.',
    ' */',
    '',
    '/** Modeling SOP Markdown bodies keyed by registered simulation method ID. */',
    'export const SIMULATION_METHOD_GUIDES: Readonly<Record<string, string>> = {',
    ...entries,
    '}',
    '',
    '/** Return the modeling SOP Markdown body for one registered method, or throw fail-closed. */',
    'export function getSimulationMethodGuide(id: string): string {',
    '  if (!Object.hasOwn(SIMULATION_METHOD_GUIDES, id)) {',
    '    throw new Error(`unknown simulation method guide: ${id}`)',
    '  }',
    '  const found = SIMULATION_METHOD_GUIDES[id]',
    '  if (!found) throw new Error(`unknown simulation method guide: ${id}`)',
    '  return found',
    '}',
    '',
  ].join('\n')
}

function checkGeneratedFile(root: string, rel: string, expected: string, errors: string[]): void {
  const abs = path.join(root, rel)
  const stat = lstatOrNull(abs)
  if (!stat) {
    errors.push(`method-manifests: missing generated ${rel}; run pnpm manifests:gen`)
    return
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    errors.push(`method-manifests: symlinked or non-file output refused (${rel})`)
    return
  }
  const actual = fs.readFileSync(abs, 'utf8')
  if (actual !== expected) {
    errors.push(`method-manifests: ${rel} is stale against ENGINE.md specs; run pnpm manifests:gen`)
  }
}

function checkSimEnginesSkill(root: string, specs: readonly ParsedEngineSpec[], errors: string[]): void {
  const abs = path.join(root, SIM_ENGINES_SKILL_REL)
  const dirStat = lstatOrNull(path.dirname(abs))
  if (!dirStat) {
    errors.push(`method-manifests: missing ${SIM_ENGINES_SKILL_REL}`)
    return
  }
  if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
    errors.push(`method-manifests: symlinked or non-directory Lead skill root refused (${path.posix.dirname(SIM_ENGINES_SKILL_REL)})`)
    return
  }
  const stat = lstatOrNull(abs)
  if (!stat) {
    errors.push(`method-manifests: missing ${SIM_ENGINES_SKILL_REL}`)
    return
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    errors.push(`method-manifests: symlinked or non-file Lead skill refused (${SIM_ENGINES_SKILL_REL})`)
    return
  }
  let text: string
  try {
    text = fs.readFileSync(abs, 'utf8')
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    errors.push(`method-manifests: unreadable ${SIM_ENGINES_SKILL_REL} (${msg})`)
    return
  }
  if (!text.includes('bizsim_methods')) {
    errors.push(`method-manifests: ${SIM_ENGINES_SKILL_REL} must guide bizsim_methods discovery`)
  }
  for (const { manifest } of specs) {
    if (!text.includes(manifest.id)) {
      errors.push(`method-manifests: ${SIM_ENGINES_SKILL_REL} omits registered method "${manifest.id}"`)
    }
    if (!text.includes(manifest.artifact_file)) {
      errors.push(`method-manifests: ${SIM_ENGINES_SKILL_REL} omits artifact_file "${manifest.artifact_file}" for "${manifest.id}"`)
    }
  }
}

/** Validate `ENGINE.md` specs and verify byte-exact freshness of generated `.ts` modules and Lead `sim-engines` skill. */
export function checkMethodManifests(root: string = DEFAULT_ROOT): MethodManifestCheckResult {
  const { specs, errors: specErrors } = collectEngineSpecs(root)
  const errors = [...specErrors]
  if (errors.length === 0) {
    checkGeneratedFile(root, GENERATED_MANIFESTS_REL, renderManifestsModule(specs), errors)
    checkGeneratedFile(root, GENERATED_GUIDES_REL, renderGuidesModule(specs), errors)
    checkSimEnginesSkill(root, specs, errors)
  }
  return { ok: errors.length === 0, errors }
}

/** Generate and write both `manifests.generated.ts` and `guides.generated.ts` cleanly. */
export function writeMethodManifests(root: string = DEFAULT_ROOT): { readonly count: number } {
  const { specs, errors } = collectEngineSpecs(root)
  if (errors.length > 0) {
    throw new Error(`method-manifests validation failed:\n- ${errors.join('\n- ')}`)
  }
  const manifestsPath = path.join(root, GENERATED_MANIFESTS_REL)
  const guidesPath = path.join(root, GENERATED_GUIDES_REL)
  fs.mkdirSync(path.dirname(manifestsPath), { recursive: true })
  fs.mkdirSync(path.dirname(guidesPath), { recursive: true })
  fs.writeFileSync(manifestsPath, renderManifestsModule(specs), 'utf8')
  fs.writeFileSync(guidesPath, renderGuidesModule(specs), 'utf8')
  return { count: specs.length }
}

function parseCliArgs(argv: readonly string[]): { readonly check: boolean; readonly root: string } {
  let check = false
  let root = DEFAULT_ROOT
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--') continue
    if (arg === '--check') {
      check = true
      continue
    }
    if (arg === '--root') {
      const next = argv[i + 1]
      if (!next || next.startsWith('--')) throw new Error('method-manifests: --root requires a directory path')
      root = path.resolve(next)
      i += 1
      continue
    }
    throw new Error(`method-manifests: unknown argument ${arg}`)
  }
  return { check, root }
}

function main(): number {
  assertSupportedNode()
  const { check, root } = parseCliArgs(process.argv.slice(2))
  if (check) {
    const res = checkMethodManifests(root)
    if (!res.ok) {
      for (const err of res.errors) process.stderr.write(`${err}\n`)
      return 1
    }
    process.stdout.write(`method-manifests: OK (${GENERATED_MANIFESTS_REL}, ${GENERATED_GUIDES_REL})\n`)
    return 0
  }
  const { count } = writeMethodManifests(root)
  process.stdout.write(`method-manifests: wrote ${count} method manifest(s) -> ${GENERATED_MANIFESTS_REL} + ${GENERATED_GUIDES_REL}\n`)
  return 0
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = main()
}
