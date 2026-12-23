import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { errorMessage, exists, formatScalar, git, readJson } from './lib.ts'

const SUBMODULE_ENV_VARS = [
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR',
  'GIT_PREFIX',
] as const

interface VendorManifestShape {
  mode?: unknown
  path?: unknown
  url?: unknown
  tag?: unknown
  commit?: unknown
  reviewedUpgradeGuides?: unknown
}

function submoduleGit(cwd: string, args: readonly string[]): string {
  const blocked = new Set<string>(SUBMODULE_ENV_VARS)
  const env: NodeJS.ProcessEnv = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !blocked.has(key)),
  )
  return execFileSync('git', [...args], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

export function checkVendor(root: string): { ok: boolean; errors: string[] } {
  const errors: string[] = []
  const manifestPath = path.join(root, 'vendor/MANIFEST.json')
  if (!exists(manifestPath)) return { ok: false, errors: ['missing vendor/MANIFEST.json'] }
  const manifest = readJson(manifestPath) as VendorManifestShape
  for (const key of ['mode', 'path', 'url', 'tag', 'commit', 'reviewedUpgradeGuides'] as const) {
    if (!(key in manifest)) errors.push(`vendor/MANIFEST.json missing ${key}`)
  }
  const modeStr = formatScalar(manifest.mode, '(missing)')
  const tagStr = formatScalar(manifest.tag, '(missing)')
  const commitStr = typeof manifest.commit === 'string' ? manifest.commit : ''
  const urlStr = typeof manifest.url === 'string' ? manifest.url : ''

  if (manifest.mode !== 'submodule') errors.push(`vendor mode must be submodule, got ${modeStr}`)
  if (manifest.tag !== 'dsh-v0.3.0-rc.4') errors.push(`unexpected vendor tag: ${tagStr}`)
  const guidesList = Array.isArray(manifest.reviewedUpgradeGuides)
    ? manifest.reviewedUpgradeGuides.filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '')
    : null
  const validGuides = guidesList !== null
    && Array.isArray(manifest.reviewedUpgradeGuides)
    && guidesList.length === manifest.reviewedUpgradeGuides.length
    && new Set(guidesList).size === guidesList.length
  if ('reviewedUpgradeGuides' in manifest && !validGuides) {
    errors.push('vendor/MANIFEST.json#reviewedUpgradeGuides must be an array of unique non-empty strings')
  }

  const modules = path.join(root, '.gitmodules')
  if (!exists(modules)) {
    errors.push('missing .gitmodules (vendor/dsh must be a submodule)')
  } else {
    const text = fs.readFileSync(modules, 'utf8')
    const sections: Array<{ path?: string | undefined; url?: string | undefined }> = []
    let current: { path?: string | undefined; url?: string | undefined } | null = null
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (!line || line.startsWith('#') || line.startsWith(';')) continue
      if (line.startsWith('[')) {
        if (/^\[submodule\s+"[^"]+"\]$/.test(line)) {
          current = {}
          sections.push(current)
        } else {
          current = null
        }
        continue
      }
      if (!current) continue
      const pathMatch = /^path\s*=\s*(.+)$/.exec(line)
      if (pathMatch) current.path = pathMatch[1]?.trim()
      const urlMatch = /^url\s*=\s*(.+)$/.exec(line)
      if (urlMatch) current.url = urlMatch[1]?.trim()
    }
    const vendorSection = sections.find(section => section.path === 'vendor/dsh')
    if (!vendorSection) errors.push('.gitmodules missing path = vendor/dsh')
    if (!urlStr || vendorSection?.url !== urlStr) errors.push('.gitmodules URL does not match MANIFEST.json')
  }

  try {
    const staged = git(root, ['ls-files', '--stage', '--', 'vendor/dsh'])
    const gitlink = /^160000 ([a-f0-9]{40}) 0\tvendor\/dsh$/m.exec(staged)
    if (!gitlink) {
      errors.push('vendor/dsh is not a gitlink (expected mode 160000)')
    } else if (gitlink[1] !== commitStr) {
      errors.push(`staged vendor/dsh gitlink ${gitlink[1] ?? '(missing)'} != MANIFEST commit ${commitStr}`)
    }
  } catch (error) {
    errors.push(`git ls-files vendor/dsh failed: ${errorMessage(error)}`)
  }

  if (!exists(path.join(root, 'vendor/dsh/packages'))) {
    errors.push('vendor/dsh is not initialized; run git submodule update --init --recursive')
  } else {
    try {
      const head = submoduleGit(path.join(root, 'vendor/dsh'), ['rev-parse', 'HEAD'])
      if (head !== commitStr) errors.push(`submodule HEAD ${head} != MANIFEST commit ${commitStr}`)
    } catch (error) {
      errors.push(`submodule HEAD check failed: ${errorMessage(error)}`)
    }

    if (exists(path.join(root, 'vendor/dsh/.git'))) {
      try {
        const originUrl = submoduleGit(path.join(root, 'vendor/dsh'), ['remote', 'get-url', 'origin'])
        if (originUrl !== urlStr) {
          errors.push(`vendor/dsh remote origin ${originUrl} != MANIFEST url ${urlStr} (vendor/dsh may only sync cleanly with upstream)`)
        }
      } catch (error) {
        errors.push(`submodule remote origin check failed: ${errorMessage(error)}`)
      }
    }

    try {
      const dirty = submoduleGit(path.join(root, 'vendor/dsh'), ['status', '--porcelain', '--untracked-files=normal'])
      if (dirty) {
        const preview = dirty.split('\n').slice(0, 5).join('; ')
        errors.push(`vendor/dsh worktree is dirty (vendor/dsh is strictly read-only; revert all changes inside vendor/dsh): ${preview}`)
      }
    } catch (error) {
      errors.push(`submodule status check failed: ${errorMessage(error)}`)
    }

    const upgradeDir = path.join(root, 'vendor/dsh/docs/upgrade-guide')
    let upgradeStat: fs.Stats | null = null
    try {
      upgradeStat = fs.statSync(upgradeDir)
    } catch {
      upgradeStat = null
    }
    if (!upgradeStat?.isDirectory()) {
      errors.push('missing vendor/dsh/docs/upgrade-guide directory')
    } else if (validGuides) {
      const reviewed = new Set(guidesList)
      const onDisk = fs.readdirSync(upgradeDir, { withFileTypes: true })
        .filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
        .map(entry => entry.name)
        .sort()
      for (const guide of onDisk) {
        if (!reviewed.has(guide)) {
          errors.push(
            `vendor/dsh/docs/upgrade-guide/${guide} is not listed in vendor/MANIFEST.json#reviewedUpgradeGuides; `
            + 'review upstream breaking changes before bumping vendor',
          )
        }
      }
      const diskSet = new Set(onDisk)
      for (const guide of reviewed) {
        if (!diskSet.has(guide)) {
          errors.push(`vendor/MANIFEST.json#reviewedUpgradeGuides lists ${guide}, which is absent from vendor/dsh/docs/upgrade-guide`)
        }
      }
    }
  }
  return { ok: errors.length === 0, errors }
}
