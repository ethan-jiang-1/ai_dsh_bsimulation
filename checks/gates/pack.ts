import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseDocument } from 'yaml'
import { collectVendorExperimentalPackages, errorMessage, errorStderrOrMessage, exists, rangeIncludesVersion, spawnCommandAsync, toRootPackageName } from './lib.ts'
import { readPlatformModules } from '../../tools/build/client.ts'
import { verifyPackFreshness } from '../../tools/build/pack.ts'
import { resolveBundledSpecimen } from '../../packages/bizsim-pack/src/cockpit/specimen.ts'
import { ARTIFACT_SCHEMA_REGISTRY, checkArtifactSchemaRegistryIntegrity } from '../../packages/bizsim-pack/src/shared/artifact-schemas.ts'
import { RUN_SCHEMA_VERSION } from '../../packages/bizsim-pack/src/lib/state.ts'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const BUILD_CLIENT_SCRIPT = path.join(REPO_ROOT, 'tools/build/client.ts')

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val))
}

function isRegularFile(p: string): boolean {
  try {
    const stat = fs.lstatSync(p)
    return !stat.isSymbolicLink() && stat.isFile()
  } catch {
    return false
  }
}

function isDirectory(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory()
  } catch {
    return false
  }
}

function readJsonObject(
  p: string,
  label: string,
  errors: string[],
  missingMessage = `missing ${label}`,
): Record<string, unknown> | null {
  if (!isRegularFile(p)) {
    errors.push(missingMessage)
    return null
  }
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(p, 'utf8'))
    if (!isPlainObject(parsed)) {
      errors.push(`${label} must be a JSON object`)
      return null
    }
    return parsed
  } catch (err) {
    errors.push(`invalid JSON in ${label}: ${errorMessage(err)}`)
    return null
  }
}

const DEP_SECTIONS = ['dependencies', 'optionalDependencies', 'devDependencies', 'peerDependencies'] as const
const RETIRED_AGENT_TEAM_RE = /^@deepseek-ai\/dsh-experimental-.*agent-team/
/** The vendor bundles a `--from-default-profile web` profile composes. */
const VENDOR_WEB_BUNDLES = ['base', 'web-app'] as const

/**
 * Parse one loader patch with the host's own YAML dialect: YAML 1.2 core plus
 * `!!js` scalars (see `vendor/dsh/vendor/include/src/index.ts` `parseEntryYaml`).
 * The gate reads the same structure the host reads; it does not re-implement YAML.
 */
function parsePatchValue(patchText: string): unknown {
  const document = parseDocument(patchText, {
    schema: 'core',
    customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (source: string) => ({ __jsExpr: source }) }],
  })
  const [problem] = [...document.errors, ...document.warnings]
  if (problem) throw new Error(problem.message)
  if (document.contents === null) throw new Error('patch must be a top-level YAML array (got an empty document)')
  const value: unknown = document.toJS()
  if (!Array.isArray(value)) throw new Error('patch must be a top-level YAML array')
  return value
}

interface PatchRow {
  /** The row's string `id`, when it declares one. */
  id: string
  /** Root-array rows replace an existing entry; `insert:` rows declare new entries. */
  topLevel: boolean
  /** `null` means the row carries no `config` field (so it cannot replace one). */
  configKeys: readonly string[] | null
}

/**
 * Every loader row a patch declares or replaces. A row is an object with a
 * string `id` in the top-level array or in an `insert:` list. Entries with an
 * `id` under `config` (for example a preset's `config.plugins`) are data, not rows.
 */
function collectPatchRows(value: readonly unknown[]): PatchRow[] {
  const rows: PatchRow[] = []
  const visit = (items: readonly unknown[], topLevel: boolean): void => {
    for (const item of items) {
      if (!isPlainObject(item)) continue
      if (typeof item.id === 'string' && item.id !== '') {
        rows.push({
          id: item.id,
          topLevel,
          configKeys: Object.hasOwn(item, 'config')
            ? (isPlainObject(item.config) ? Object.keys(item.config) : [])
            : null,
        })
      }
      if (Array.isArray(item.insert)) visit(item.insert, false)
    }
  }
  visit(value, true)
  return rows
}

/** Host packages a patch mounts by a `name:` string (structural walk, not a line regex). */
function collectPatchHostPackages(patchValue: readonly unknown[]): string[] {
  const found: string[] = []
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    if (!isPlainObject(value)) return
    if (typeof value.name === 'string' && /^@deepseek-ai\/[a-z0-9._-]+(?:\/[a-z0-9._-]+)*$/.test(value.name)) {
      found.push(toRootPackageName(value.name))
    }
    for (const child of Object.values(value)) visit(child)
  }
  visit(patchValue)
  return found
}

/**
 * Row ids a patch declares or replaces.
 * @param patchValue - one parsed bundle patch
 * @param topLevelOnly - `true` keeps only root-array rows, which replace an existing row
 */
function collectRowIds(patchValue: readonly unknown[], topLevelOnly: boolean): string[] {
  return collectPatchRows(patchValue).filter(row => !topLevelOnly || row.topLevel).map(row => row.id)
}

/**
 * Patch files one vendor bundle declares through its own manifest (`dsh.bundle.patch`,
 * a string or list). A bundle without a readable manifest falls back to its
 * `cordis.patch.yml` so partial fixtures keep their previous meaning.
 * @param root - repository root
 * @param bundle - vendor bundle directory name
 */
function vendorBundlePatchFiles(root: string, bundle: string): string[] | null {
  const dir = path.join(root, 'vendor/dsh/packages/bundle', bundle)
  const manifestPath = path.join(dir, 'package.json')
  let rels: string[] = []
  if (isRegularFile(manifestPath)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
        dsh?: { bundle?: { patch?: unknown } }
      }
      const patch = manifest.dsh?.bundle?.patch
      if (typeof patch === 'string') rels = [patch]
      else if (Array.isArray(patch)) rels = patch.filter((value): value is string => typeof value === 'string' && value.trim() !== '')
    } catch {
      rels = []
    }
  }
  if (rels.length === 0) rels = ['./cordis.patch.yml']
  const files: string[] = []
  for (const rel of rels) {
    const file = path.resolve(dir, rel)
    if (!file.startsWith(dir + path.sep) || !isRegularFile(file)) continue
    files.push(file)
  }
  return files.length > 0 ? files : null
}

/**
 * Row ids the pinned vendor web profile declares, or `null` when neither bundle
 * has a patch — a partial fixture tree, or a submodule the `vendor` gate
 * already reports. A null return skips the check rather than failing a tree that
 * never claimed a host profile.
 * @param root - repository root
 */
function vendorWebRowIds(root: string): Set<string> | null {
  const ids = new Set<string>()
  let found = false
  for (const bundle of VENDOR_WEB_BUNDLES) {
    const files = vendorBundlePatchFiles(root, bundle)
    if (files === null) continue
    found = true
    for (const file of files) {
      for (const id of collectRowIds(fs.readFileSync(file, 'utf8'), false)) ids.add(id)
    }
  }
  return found ? ids : null
}

/**
 * Extract top-level `config:` mapping keys per row `id` from a YAML patch.
 * Used to detect `- id:` wholesale `config` replacement clobbering upstream keys.
 */
function splitFlowEntries(raw: string): string[] {
  const parts: string[] = []
  let depth = 0
  let quote = ''
  let current = ''
  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index] ?? ''
    if (quote) {
      current += char
      if (char === quote && raw[index - 1] !== '\\') quote = ''
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      current += char
      continue
    }
    if (char === '{' || char === '[') depth += 1
    else if (char === '}' || char === ']') depth -= 1
    if (char === ',' && depth === 0) {
      parts.push(current)
      current = ''
      continue
    }
    current += char
  }
  if (current.trim()) parts.push(current)
  return parts
}

function flowEntryKey(entry: string): { key: string; value: string } | null {
  let quote = ''
  let depth = 0
  for (let index = 0; index < entry.length; index += 1) {
    const char = entry[index] ?? ''
    if (quote) {
      if (char === quote && entry[index - 1] !== '\\') quote = ''
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (char === '{' || char === '[') depth += 1
    else if (char === '}' || char === ']') depth -= 1
    if (char === ':' && depth === 0) {
      const key = entry.slice(0, index).trim().replace(/^['"]|['"]$/g, '')
      if (!/^[A-Za-z0-9_.-]+$/.test(key)) return null
      return { key, value: entry.slice(index + 1).trim() }
    }
  }
  return null
}

/** Keys of a flow-style mapping body (`{ a: 1, b: { c: 2 } }` → a, b). */
function flowMapKeys(body: string): string[] {
  const keys: string[] = []
  for (const entry of splitFlowEntries(body)) {
    const parsed = flowEntryKey(entry)
    if (parsed) keys.push(parsed.key)
  }
  return keys
}

const blockScalarHead = (line: string): boolean =>
  BLOCK_SCALAR_HEADER_RE.test(line) || /^-\s*[|>](?:[+-]\d*|\d+[+-]?)?\s*(?:#.*)?$/.test(line)

/**
 * A `- id:` entry is a row only when its list parent is a top-level `- insert:`
 * group or it is top-level itself; a `- id:` inside a `config.plugins` list is
 * data, not a row. The nearest lower-indent line tells the two apart: a list
 * continuation follows a `- ` item, a nested value follows a mapping key.
 */
function isRowLevelEntry(lines: readonly string[], index: number, indent: number): boolean {
  for (let k = index - 1; k >= 0; k -= 1) {
    const line = lines[k] ?? ''
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue
    if (line.length - line.trimStart().length < indent) return /^\s*-\s/.test(line)
  }
  return true
}

function collectRowConfigKeys(patchText: string, topLevelOnly: boolean): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>()
  const lines = patchText.split(/\r?\n/)
  const rowPattern = topLevelOnly ? TOP_LEVEL_ROW_ID_RE : ROW_ID_RE
  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i] ?? ''
    const match = rowPattern.exec(rawLine)
    if (!match?.[1]) {
      // Flow-style row: `- { id: session-query-sqlite, config: { path: ':memory:' } }`
      if (topLevelOnly ? !/^-\s*\{/.test(rawLine) : !/^\s*-\s*\{/.test(rawLine)) continue
      const flowIndent = rawLine.length - rawLine.trimStart().length
      if (!topLevelOnly && !isRowLevelEntry(lines, i, flowIndent)) continue
      const inner = rawLine.trim().replace(/^-\s*\{/, '').replace(/\}\s*(?:#.*)?$/, '')
      let flowId = ''
      let flowHasConfig = false
      const flowKeys = new Set<string>()
      for (const entry of splitFlowEntries(inner)) {
        const parsed = flowEntryKey(entry)
        if (!parsed) continue
        if (parsed.key === 'id') flowId = parsed.value.trim().replace(/^['"]|['"]$/g, '')
        if (parsed.key === 'config') {
          flowHasConfig = true
        }
        if (parsed.key === 'config' && parsed.value.startsWith('{') && parsed.value.endsWith('}')) {
          for (const key of flowMapKeys(parsed.value.slice(1, -1))) flowKeys.add(key)
        }
      }
      if (flowId && flowHasConfig) result.set(flowId, flowKeys)
      continue
    }
    const id = match[1]
    const rowIndent = rawLine.length - rawLine.trimStart().length
    if (!topLevelOnly && !isRowLevelEntry(lines, i, rowIndent)) continue
    let configIndent: number | null = null
    let keyIndent: number | null = null
    let scalarIndent: number | null = null
    let sawConfig = false
    const keys = new Set<string>()
    for (let j = i + 1; j < lines.length; j += 1) {
      const line = lines[j] ?? ''
      const trimmed = line.trim()
      if (trimmed === '' || trimmed.startsWith('#')) continue
      const indent = line.length - line.trimStart().length
      if (indent <= rowIndent) break
      if (scalarIndent !== null) {
        if (indent > scalarIndent) continue
        scalarIndent = null
      }
      if (configIndent === null) {
        if (blockScalarHead(trimmed)) {
          scalarIndent = indent
          continue
        }
        const cfg = /^(['"]?)config\1\s*:\s*(.*)$/.exec(trimmed)
        if (!cfg) continue
        sawConfig = true
        const rest = (cfg[2] ?? '').replace(/\s+#.*$/, '').trim()
        if (rest === '') {
          configIndent = indent
          continue
        }
        if (rest.startsWith('{')) {
          const end = rest.lastIndexOf('}')
          for (const key of flowMapKeys(rest.slice(1, end >= 0 ? end : undefined))) keys.add(key)
          break
        }
        continue
      }
      if (indent <= configIndent) break
      if (trimmed.startsWith('-')) {
        if (keyIndent === null) {
          // the config value itself is a list, not a mapping
          keys.clear()
          break
        }
        // A list-valued field inside a mapping config (e.g. preset-standard
        // plugins); its entries may be indented at key level (zero-indent list).
        continue
      }
      if (keyIndent === null) keyIndent = indent
      if (indent === keyIndent) {
        const km = /^['"]?([A-Za-z0-9_.-]+)['"]?\s*:/.exec(trimmed)
        if (km?.[1]) keys.add(km[1])
      }
      if (blockScalarHead(trimmed)) scalarIndent = indent
    }
    // Rows apply in order: the last row that carries a `config` wins. A row
    // without a `config` field leaves the previous row's config untouched (the
    // host only replaces config when the patch actually carries it). A carried
    // empty config still replaces, so an empty key set is a real clobber.
    if (sawConfig) result.set(id, keys)
  }
  return result
}

function vendorWebRowConfigKeys(root: string): Map<string, Set<string>> {
  const merged = new Map<string, Set<string>>()
  for (const bundle of VENDOR_WEB_BUNDLES) {
    const files = vendorBundlePatchFiles(root, bundle)
    if (files === null) continue
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8')
      for (const [id, keys] of collectRowConfigKeys(text, false)) {
        const set = merged.get(id) ?? new Set<string>()
        for (const k of keys) set.add(k)
        merged.set(id, set)
      }
    }
  }
  return merged
}

/**
 * Reject a `- id:` row a pack patch replaces when the pinned host no longer
 * declares it, or when a `- id:` `config:` block would wholesale-clobber an
 * upstream `config:` key (`vendor/dsh` replaces `config` wholesale, never deep-merges).
 * @param packDir - the pack directory
 * @param bundlePatches - `dsh.bundle.patch` entries, relative to the pack
 * @param root - repository root
 * @param errors - collector for gate errors
 */
function checkPatchRowIds(
  packDir: string,
  bundlePatches: readonly string[],
  root: string,
  errors: string[],
): void {
  const vendorRows = vendorWebRowIds(root)
  if (!vendorRows) {
    if (isDirectory(path.join(root, 'vendor/dsh/packages/bundle'))) {
      errors.push('vendor/dsh/packages/bundle exists but no web bundle patch files could be parsed (refusing fail-open skip)')
    }
    return
  }
  const vendorConfigs = vendorWebRowConfigKeys(root)
  for (const rel of bundlePatches) {
    const patchPath = path.join(packDir, rel)
    if (!isRegularFile(patchPath)) continue
    const text = fs.readFileSync(patchPath, 'utf8')
    for (const id of collectRowIds(text, true)) {
      if (vendorRows.has(id)) continue
      errors.push(
        `bundle patch ${rel} replaces row "${id}" that the pinned web profile `
        + `(${VENDOR_WEB_BUNDLES.join(' + ')}) does not declare; the row is a silent no-op `
        + '(drop it or re-target it to the row the host now ships)',
      )
    }
    for (const [id, packKeys] of collectRowConfigKeys(text, true)) {
      const upstreamKeys = vendorConfigs.get(id)
      if (!upstreamKeys) continue
      const dropped = [...upstreamKeys].filter(k => !packKeys.has(k)).sort()
      if (dropped.length > 0) {
        errors.push(
          `bundle patch ${rel} replaces row "${id}" config wholesale and drops upstream key(s) ${dropped.join(', ')} `
          + '(Cordis `- id:` does not deep-merge config; preserve every upstream key explicitly)',
        )
      }
    }
  }
}

function checkManifestDependenciesForForbidden(
  manifest: Record<string, unknown>,
  label: 'pack' | 'root',
  experimentalSet: ReadonlySet<string>,
  errors: string[],
): void {
  for (const sectionName of DEP_SECTIONS) {
    const sec = isPlainObject(manifest[sectionName]) ? manifest[sectionName] : {}
    for (const pkg of Object.keys(sec).sort()) {
      if (RETIRED_AGENT_TEAM_RE.test(pkg)) {
        errors.push(`${label} ${sectionName} retains retired ${pkg}`)
      }
      if (experimentalSet.has(toRootPackageName(pkg))) {
        errors.push(`${label} ${sectionName} forbids experimental package ${pkg}`)
      }
    }
  }
}

function checkExperimentalList(
  specs: readonly string[],
  fieldLabel: string,
  experimentalSet: ReadonlySet<string>,
  errors: string[],
): void {
  for (const pkg of specs) {
    if (experimentalSet.has(pkg)) {
      errors.push(`${fieldLabel} forbids experimental package ${pkg}`)
    }
  }
}

function checkPackStatic(root: string): {
  errors: string[]
  checkClientBundle: boolean
  earlyReturn: boolean
} {
  const errors: string[] = []
  const experimental = collectVendorExperimentalPackages(root)
  errors.push(...experimental.errors)
  const experimentalSet = new Set(experimental.packages)
  const pack = path.join(root, 'packages/bizsim-pack')
  const manifestPath = path.join(pack, 'package.json')
  const manifest = readJsonObject(manifestPath, 'packages/bizsim-pack/package.json', errors)
  if (!manifest) return { errors, checkClientBundle: false, earlyReturn: true }

  const toRootPkg = toRootPackageName

  const dshField = isPlainObject(manifest.dsh) ? manifest.dsh : undefined
  const bundleField = dshField && isPlainObject(dshField.bundle) ? dshField.bundle : undefined
  const patches = bundleField?.patch
  if (!Array.isArray(patches) || patches.length === 0) {
    errors.push('dsh.bundle.patch missing or empty')
  }
  const mountedHostPkgs = new Set<string>()
  const patchRels: string[] = []
  for (const rel of Array.isArray(patches) ? patches : []) {
    if (typeof rel !== 'string' || rel.trim() === '') {
      errors.push('dsh.bundle.patch entries must be non-empty strings')
      continue
    }
    patchRels.push(rel)
    const patchPath = path.join(pack, rel)
    if (!isRegularFile(patchPath)) {
      errors.push(`bundle patch missing: ${rel}`)
      continue
    }
    for (const pkg of collectPatchHostPackages(fs.readFileSync(patchPath, 'utf8'))) {
      mountedHostPkgs.add(pkg)
      if (RETIRED_AGENT_TEAM_RE.test(pkg)) {
        errors.push(`bundle patch ${rel} retains retired ${pkg}`)
      }
      if (experimentalSet.has(pkg)) {
        errors.push(`bundle patch ${rel} mounts forbidden experimental package ${pkg}`)
      }
    }
  }

  checkPatchRowIds(pack, patchRels, root, errors)

  if (dshField?.compatibility) {
    errors.push('dsh.compatibility is not a host field; declare engines.dsh instead')
  }

  const vendorManifestPath = path.join(root, 'vendor/MANIFEST.json')
  let hostTag = 'dsh-v0.3.0-rc.4'
  if (exists(vendorManifestPath)) {
    const vendorData = readJsonObject(vendorManifestPath, 'vendor/MANIFEST.json', errors)
    if (vendorData) {
      if (typeof vendorData.tag === 'string' && vendorData.tag.trim() !== '') {
        hostTag = vendorData.tag
      } else {
        errors.push('vendor/MANIFEST.json tag missing')
      }
    }
  }
  const hostVersion = hostTag.replace(/^dsh-v/, '')
  const enginesField = isPlainObject(manifest.engines) ? manifest.engines : undefined
  const dshRange = enginesField?.dsh
  if (typeof dshRange !== 'string' || !rangeIncludesVersion(dshRange, hostVersion)) {
    errors.push(`engines.dsh must include the pinned host ${hostVersion}`)
  }
  if (typeof dshRange === 'string' && !/<\s*\d/.test(dshRange)) {
    errors.push(`engines.dsh must declare a tested upper bound (got ${JSON.stringify(dshRange)})`)
  }
  if (typeof manifest.license !== 'string' || manifest.license.trim() === '') errors.push('license missing')
  const repoField = isPlainObject(manifest.repository) ? manifest.repository : undefined
  if (typeof repoField?.url !== 'string' || repoField.url.trim() === '') errors.push('repository.url missing')
  if (manifest.bin !== undefined) errors.push('bin is not allowed: the data CLI is a pack script, not a package bin')
  const requiredFiles = [
    'presets/**',
    'scaffold/**',
    'specimens/**',
    'scripts/bsim/cli.mjs',
    'lib/index.js',
    'lib/bsim-cli.js',
    'lib/client.js',
    'lib/types/**/*.d.ts',
    'cordis.patch.yml',
    'LICENSE',
    'icon.svg',
    'locale/*.json',
  ]
  for (const rel of requiredFiles) {
    if (!Array.isArray(manifest.files) || !manifest.files.includes(rel)) errors.push(`files missing ${rel}`)
  }
  const exportsField = isPlainObject(manifest.exports) ? manifest.exports : undefined
  const rootExport = exportsField?.['.']
  if (!isPlainObject(rootExport)
    || rootExport.types !== './lib/types/src/index.d.ts'
    || rootExport.default !== './lib/index.js') {
    errors.push("exports['.'] must be { types: \"./lib/types/src/index.d.ts\", default: \"./lib/index.js\" }")
  }
  if (exportsField?.['./client'] !== './lib/client.js') errors.push("exports['./client'] must be ./lib/client.js")
  if (manifest.icon !== './icon.svg' || !isRegularFile(path.join(pack, 'icon.svg'))) {
    errors.push('icon.svg missing or manifest.icon is not ./icon.svg')
  }
  if (!exportsField?.['./locale/*.json']) errors.push("exports['./locale/*.json'] missing")
  for (const locale of ['en', 'zh'] as const) {
    const file = path.join(pack, 'locale', `${locale}.json`)
    const data = readJsonObject(file, `locale/${locale}.json`, errors, `locale/${locale}.json missing`)
    if (!data) continue
    const meta = isPlainObject(data.meta) ? data.meta : undefined
    if (typeof meta?.title !== 'string' || meta.title.trim() === '') errors.push(`locale/${locale}.json meta.title missing`)
    if (typeof meta?.description !== 'string' || meta.description.trim() === '') errors.push(`locale/${locale}.json meta.description missing`)
  }

  checkManifestDependenciesForForbidden(manifest, 'pack', experimentalSet, errors)

  if (!isPlainObject(manifest.peerDependencies)) {
    errors.push('peerDependencies must be an object')
  }
  const peers = isPlainObject(manifest.peerDependencies) ? manifest.peerDependencies : {}
  for (const pkg of [...mountedHostPkgs].sort()) {
    const range = peers[pkg]
    if (typeof range !== 'string' || range.trim() === '') {
      errors.push(`peerDependencies missing ${pkg}`)
    } else if (!rangeIncludesVersion(range, hostVersion)) {
      errors.push(`peerDependencies[${pkg}] (${range}) must include pinned host ${hostVersion}`)
    }
  }
  for (const pkg of Object.keys(peers).sort()) {
    const range = peers[pkg]
    if (typeof range !== 'string' || range.trim() === '') {
      errors.push(`peerDependencies[${pkg}] must be a non-empty version range string`)
    }
    if (!pkg.startsWith('@deepseek-ai/') || !mountedHostPkgs.has(pkg)) {
      errors.push(`peerDependencies declares unmounted ${pkg}`)
    }
  }

  const clientField = dshField && isPlainObject(dshField.client) ? dshField.client : undefined
  const rawInject = clientField?.inject
  const validInject = Array.isArray(rawInject)
    && rawInject.length > 0
    && rawInject.every((entry): entry is string => typeof entry === 'string' && entry.trim() !== '')
  if (!validInject) {
    errors.push('dsh.client.inject must be a non-empty array of non-empty strings')
  }
  const clientInject = validInject ? rawInject.map(toRootPkg) : []
  checkExperimentalList(clientInject, 'dsh.client.inject', experimentalSet, errors)

  const rawExternal = clientField?.external
  let clientExternal: string[] = []
  if (rawExternal !== undefined) {
    const validExternal = Array.isArray(rawExternal)
      && rawExternal.every((entry): entry is string => typeof entry === 'string' && entry.trim() !== '')
    if (!validExternal) {
      errors.push('dsh.client.external must be an array of non-empty strings')
    } else {
      const seenExternal = new Set<string>()
      const platformModules = readPlatformModules(root)
      for (const spec of rawExternal) {
        if (seenExternal.has(spec)) {
          errors.push(`dsh.client.external duplicates ${spec}`)
        }
        seenExternal.add(spec)
        if (platformModules.has(spec)) {
          errors.push(`dsh.client.external repeats baseline PLATFORM_MODULES entry ${spec}; remove the explicit declaration`)
        }
      }
      clientExternal = rawExternal.map(toRootPkg)
      checkExperimentalList(clientExternal, 'dsh.client.external', experimentalSet, errors)
    }
  }

  const legacyClientBundle = path.join(pack, 'client/client.js')
  if (fs.existsSync(legacyClientBundle)) {
    errors.push('legacy client/client.js must not remain; client bundle lives at lib/client.js')
  }

  const clientEntry = path.join(pack, 'src/client/index.ts')
  const clientBundle = path.join(pack, 'lib/client.js')
  const hostBundle = path.join(pack, 'lib/index.js')
  const cliBundle = path.join(pack, 'lib/bsim-cli.js')
  const hostTypes = path.join(pack, 'lib/types/src/index.d.ts')
  if (!isRegularFile(clientEntry)) {
    errors.push('src/client/index.ts missing')
  }
  for (const [abs, rel] of [
    [hostBundle, 'lib/index.js'],
    [cliBundle, 'lib/bsim-cli.js'],
    [clientBundle, 'lib/client.js'],
    [hostTypes, 'lib/types/src/index.d.ts'],
  ] as const) {
    if (!isRegularFile(abs)) errors.push(`${rel} missing; run pnpm build:pack`)
  }
  const libDir = path.join(pack, 'lib')
  if (isDirectory(libDir)) {
    const allowedJs = new Set(['index.js', 'bsim-cli.js', 'client.js'])
    for (const entry of fs.readdirSync(libDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.js') && !allowedJs.has(entry.name)) {
        errors.push(`unexpected JS chunk in lib/: ${entry.name}`)
      }
    }
  }
  if (isRegularFile(hostBundle) && /\bexport\s+default\b/.test(fs.readFileSync(hostBundle, 'utf8'))) {
    errors.push('lib/index.js must not contain a default export')
  }
  if (isRegularFile(hostBundle) && isRegularFile(cliBundle) && isRegularFile(clientBundle) && isRegularFile(hostTypes)) {
    errors.push(...verifyPackFreshness(pack))
  }
  const checkClientBundle = isRegularFile(clientEntry) && isRegularFile(clientBundle)

  const rootManifestPath = path.join(root, 'package.json')
  const rootPkg = readJsonObject(rootManifestPath, 'package.json', errors)
  if (rootPkg) {
    if (!isPlainObject(rootPkg.devDependencies)) {
      errors.push('root package.json devDependencies must be an object')
    }
    const rootDevDeps = isPlainObject(rootPkg.devDependencies) ? rootPkg.devDependencies : {}
    checkManifestDependenciesForForbidden(rootPkg, 'root', experimentalSet, errors)
    const mirrored = new Set([
      ...Object.keys(peers),
      ...clientInject,
      ...clientExternal.filter(pkg => pkg.startsWith('@deepseek-ai/')),
      '@deepseek-ai/dsh-client-ui-primitives',
    ])
    for (const pkg of [...mirrored].sort()) {
      if (rootDevDeps[pkg] !== 'workspace:*') {
        errors.push(`root devDependencies missing workspace mirror for ${pkg}`)
      }
    }
  }

  if (manifest.main !== './lib/index.js') errors.push('manifest main must be ./lib/index.js')
  if (manifest.types !== './lib/types/src/index.d.ts') errors.push('manifest types must be ./lib/types/src/index.d.ts')
  const presets = path.join(pack, 'presets')
  if (!isDirectory(presets)) {
    errors.push('presets/ missing')
  } else {
    for (const role of fs.readdirSync(presets)) {
      const dir = path.join(presets, role)
      if (!isDirectory(dir)) continue
      if (!isRegularFile(path.join(dir, 'preset.patch.yml'))) errors.push(`preset ${role} missing preset.patch.yml`)
      const skills = path.join(dir, 'skills')
      if (!isDirectory(skills)) {
        errors.push(`preset ${role} missing skills/`)
        continue
      }
      const skillDirs = fs.readdirSync(skills).filter(name => isDirectory(path.join(skills, name)))
      if (skillDirs.length === 0) errors.push(`preset ${role} has no skill`)
      for (const skill of skillDirs) {
        const file = path.join(skills, skill, 'SKILL.md')
        if (!isRegularFile(file)) {
          errors.push(`preset ${role} skill ${skill} missing SKILL.md`)
          continue
        }
        const text = fs.readFileSync(file, 'utf8')
        if (!text.startsWith('---\n') || !new RegExp(`^name:\\s*${skill}$`, 'm').test(text)) {
          errors.push(`${role}/${skill}/SKILL.md frontmatter name mismatch`)
        }
        if (!/^description:\s*Use /m.test(text)) {
          errors.push(`${role}/${skill}/SKILL.md description must start with "Use "`)
        }
      }
    }
  }
  for (const err of checkArtifactSchemaRegistryIntegrity()) {
    errors.push(`artifact-schemas: ${err}`)
  }
  for (const spec of ARTIFACT_SCHEMA_REGISTRY) {
    if (spec.templateRel && !isRegularFile(path.join(pack, spec.templateRel))) {
      errors.push(`artifact-schemas: ${spec.id} templateRel missing: ${spec.templateRel}`)
    }
  }
  checkBundledSpecimens(pack, errors)
  return { errors, checkClientBundle, earlyReturn: false }
}

function checkBundledSpecimens(pack: string, errors: string[]): void {
  const specimensRoot = path.join(pack, 'specimens')
  let rootStat: fs.Stats
  try {
    rootStat = fs.lstatSync(specimensRoot)
  } catch (err) {
    errors.push(`specimens/ missing or unreadable: ${errorMessage(err)}`)
    return
  }
  if (rootStat.isSymbolicLink()) {
    errors.push('specimens/ must not be a symlink')
    return
  }
  if (!rootStat.isDirectory()) {
    errors.push('specimens/ must be a directory')
    return
  }
  let entries: string[]
  try {
    entries = fs.readdirSync(specimensRoot, { withFileTypes: true })
      .filter(entry => !entry.name.startsWith('.') && (entry.isDirectory() || entry.isSymbolicLink()))
      .map(entry => entry.name)
      .sort()
  } catch (err) {
    errors.push(`specimens/ unreadable: ${errorMessage(err)}`)
    return
  }
  if (entries.length === 0) {
    errors.push('specimens/ has no bundled specimen')
    return
  }
  for (const id of entries) {
    const res = resolveBundledSpecimen(id, { specimensRoot })
    if (!res.ok) {
      errors.push(`specimen ${id}: ${res.error}`)
      continue
    }
    if (res.state.run_schema_version !== RUN_SCHEMA_VERSION) {
      errors.push(
        `specimen ${id} run_schema_version is ${String(res.state.run_schema_version)}, expected current RUN_SCHEMA_VERSION (${RUN_SCHEMA_VERSION})`,
      )
    }
    if (res.state.basis_digest_version !== 3) {
      errors.push(`specimen ${id} basis_digest_version is ${String(res.state.basis_digest_version)}, expected 3`)
    }
    if (res.state.active_decision !== null && !/^DEC-\d+$/.test(res.state.active_decision)) {
      errors.push(`specimen ${id} active_decision must be null or DEC-*, got ${res.state.active_decision}`)
    }
  }
}

export function checkPack(root: string): { ok: boolean; errors: string[] } {
  const { errors, checkClientBundle, earlyReturn } = checkPackStatic(root)
  if (earlyReturn) return { ok: false, errors }
  if (checkClientBundle) {
    try {
      execFileSync(process.execPath, [BUILD_CLIENT_SCRIPT, '--check', '--root', root], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      errors.push(errorStderrOrMessage(error) || 'lib/client.js freshness check failed')
    }
  }
  return { ok: errors.length === 0, errors }
}

/** Asynchronous twin of {@link checkPack} so client freshness check overlaps with other gates. */
export async function checkPackAsync(root: string): Promise<{ ok: boolean; errors: string[] }> {
  const { errors, checkClientBundle, earlyReturn } = checkPackStatic(root)
  if (earlyReturn) return { ok: false, errors }
  if (checkClientBundle) {
    const res = await spawnCommandAsync(
      process.execPath,
      [BUILD_CLIENT_SCRIPT, '--check', '--root', root],
      { cwd: root, env: { ...process.env, NODE_V8_COVERAGE: '' } },
    )
    if (res.error || res.status !== 0) {
      errors.push(res.stderr.trim() || res.stdout.trim() || res.error?.message || 'lib/client.js freshness check failed')
    }
  }
  return { ok: errors.length === 0, errors }
}
