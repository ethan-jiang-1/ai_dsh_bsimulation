import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { errorMessage, errorStderrOrMessage, exists } from './lib.ts'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const BUILD_CLIENT_SCRIPT = path.join(REPO_ROOT, 'tools/build/client.mjs')
const FALLBACK_PLATFORM_MODULES = [
  'react', 'react/jsx-runtime', 'react-dom', 'react-dom/client', '@deepseek-ai/cordis',
  'zod', '@tanstack/react-virtual',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-dockkit',
]

function readPlatformModules(root: string): Set<string> {
  const candidates = [
    path.join(root, 'vendor/dsh/packages/client/web/src/platform.ts'),
    path.join(REPO_ROOT, 'vendor/dsh/packages/client/web/src/platform.ts'),
  ]
  for (const file of candidates) {
    if (!isRegularFile(file)) continue
    const text = fs.readFileSync(file, 'utf8')
    const block = /export const PLATFORM_MODULES\s*=\s*\[([\s\S]*?)\]/m.exec(text)?.[1]
    if (!block) continue
    const parsed = [...block.matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1] ?? '').filter(Boolean)
    if (parsed.length > 0) return new Set(parsed)
  }
  return new Set(FALLBACK_PLATFORM_MODULES)
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val))
}

function isRegularFile(p: string): boolean {
  try {
    return fs.statSync(p).isFile()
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

export function checkPack(root: string): { ok: boolean; errors: string[] } {
  const errors: string[] = []
  const pack = path.join(root, 'packages/bizsim-pack')
  const manifestPath = path.join(pack, 'package.json')
  const manifest = readJsonObject(manifestPath, 'packages/bizsim-pack/package.json', errors)
  if (!manifest) return { ok: false, errors }

  const toRootPkg = (spec: string): string => {
    const parts = spec.split('/')
    return spec.startsWith('@') && parts.length >= 2 ? `${parts[0] ?? ''}/${parts[1] ?? ''}` : spec
  }

  const dshField = isPlainObject(manifest.dsh) ? manifest.dsh : undefined
  const bundleField = dshField && isPlainObject(dshField.bundle) ? dshField.bundle : undefined
  const patches = bundleField?.patch
  if (!Array.isArray(patches) || patches.length === 0) {
    errors.push('dsh.bundle.patch missing or empty')
  }
  const mountedHostPkgs = new Set<string>()
  for (const rel of Array.isArray(patches) ? patches : []) {
    if (typeof rel !== 'string' || rel.trim() === '') {
      errors.push('dsh.bundle.patch entries must be non-empty strings')
      continue
    }
    const patchPath = path.join(pack, rel)
    if (!isRegularFile(patchPath)) {
      errors.push(`bundle patch missing: ${rel}`)
      continue
    }
    for (const line of fs.readFileSync(patchPath, 'utf8').split('\n')) {
      if (/^\s*#/.test(line)) continue
      const match = /\bname:\s*['"]?(@deepseek-ai\/[a-z0-9-]+(?:\/[a-z0-9-]+)*)['"]?/.exec(line)
      if (!match?.[1]) continue
      mountedHostPkgs.add(toRootPkg(match[1]))
    }
  }

  if (dshField?.compatibility) {
    errors.push('dsh.compatibility is not a host field; declare engines.dsh instead')
  }

  const vendorManifestPath = path.join(root, 'vendor/MANIFEST.json')
  let hostTag = 'dsh-v0.2.2-rc.5'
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
  if (typeof dshRange !== 'string' || !dshRange.includes(hostVersion)) {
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

  for (const sectionName of ['dependencies', 'devDependencies', 'peerDependencies'] as const) {
    const sec = isPlainObject(manifest[sectionName]) ? manifest[sectionName] : {}
    for (const pkg of Object.keys(sec).sort()) {
      if (/^@deepseek-ai\/dsh-experimental-.*agent-team/.test(pkg)) {
        errors.push(`pack ${sectionName} retains retired ${pkg}`)
      }
    }
  }

  if (!isPlainObject(manifest.peerDependencies)) {
    errors.push('peerDependencies must be an object')
  }
  const peers = isPlainObject(manifest.peerDependencies) ? manifest.peerDependencies : {}
  for (const pkg of [...mountedHostPkgs].sort()) {
    const range = peers[pkg]
    if (typeof range !== 'string' || range.trim() === '') {
      errors.push(`peerDependencies missing ${pkg}`)
    } else if (!range.includes(hostVersion)) {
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
  if (isRegularFile(clientEntry) && isRegularFile(clientBundle)) {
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

  const rootManifestPath = path.join(root, 'package.json')
  const rootPkg = readJsonObject(rootManifestPath, 'package.json', errors)
  if (rootPkg) {
    if (!isPlainObject(rootPkg.devDependencies)) {
      errors.push('root package.json devDependencies must be an object')
    }
    const rootDevDeps = isPlainObject(rootPkg.devDependencies) ? rootPkg.devDependencies : {}
    for (const sectionName of ['dependencies', 'devDependencies', 'peerDependencies'] as const) {
      const sec = isPlainObject(rootPkg[sectionName]) ? rootPkg[sectionName] : {}
      for (const pkg of Object.keys(sec).sort()) {
        if (/^@deepseek-ai\/dsh-experimental-.*agent-team/.test(pkg)) {
          errors.push(`root ${sectionName} retains retired ${pkg}`)
        }
      }
    }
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
  return { ok: errors.length === 0, errors }
}
