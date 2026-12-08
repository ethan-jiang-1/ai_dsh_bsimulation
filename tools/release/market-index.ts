#!/usr/bin/env node
/**
 * Build a format-1 DSH plugin market index for one published version.
 *
 * The index is metadata only: DSH translates each listed version back into an
 * install spec (`name@version` for npm). Generation therefore happens after the
 * publish, and the `engines.dsh` value is copied from the manifest unchanged —
 * a version without one cannot be listed at all.
 *
 *   tsx tools/release/market-index.ts --published-at <unix> [--out <file>] [--registry <url>]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { repoRoot } from '../../checks/gates/lib.ts'
import { errorMessageOf } from '../lib/errors.ts'
import { readJson } from '../lib/json.ts'

const MARKET = {
  title: { en: 'BizSim DSH plugins', zh: 'BizSim DSH 插件' },
  description: { en: 'DSH-native business-plan simulation', zh: 'DSH 原生的商业计划推演' },
  categories: {
    business: { title: { en: 'Business planning', zh: '商业计划' } },
  },
  labels: {
    'dsh-plugin': { title: { en: 'DSH plugin', zh: 'DSH 插件' } },
    simulation: { title: { en: 'Simulation', zh: '推演' } },
  },
  sortKeys: {
    published: { title: { en: 'Published', zh: '发布时间' }, order: 'desc' },
  },
}

/** A bilingual field; `zh` is present only when it says something different from `en`. */
export type Localized = { en: string; zh?: string }

/** One localized label in the market chrome (titles, categories, sort keys). */
export type LocalizedText = { en: string; zh: string }

/** The pack's `package.json` as the index reads it. */
export interface PackManifestForIndex {
  name: string
  version: string
  description?: string | undefined
  homepage?: string | undefined
  keywords?: string[] | undefined
  author?: string | { name?: string } | undefined
  repository?: { url?: string; directory?: string } | undefined
  /** `node` is carried by the real manifest but never read here; `dsh` is the value the index copies. */
  engines?: { node?: string | undefined; dsh?: string | undefined } | undefined
}

/** One locale file's `meta` block. */
export interface LocaleMeta { meta?: { title?: string; description?: string } }

/** One plugin row of the market index, exactly as the pinned host's validator reads it. */
export interface MarketPlugin {
  name: string
  title: Localized
  description?: Localized
  icon?: string
  homepage?: string
  author?: string
  repository?: { url: string; directory?: string }
  metadata: { category: MarketCategory; labels: MarketLabel[]; keywords: string[]; sortKeys: { published: number } }
  'dist-tags': { latest: string }
  versions: Array<{ version: string; publishTimestamp: number; source: { type: string; registry?: string }; engines: { dsh: string } }>
}

/** The market chrome keys this pack declares: one category, two labels. */
export type MarketCategory = 'business'
export type MarketLabel = 'dsh-plugin' | 'simulation'

/** The format-1 market index document. */
export interface MarketIndex {
  format: 1
  title: LocalizedText
  description: LocalizedText
  metadata: {
    categories: Record<MarketCategory, { title: LocalizedText }>
    labels: Record<MarketLabel, { title: LocalizedText }>
    sortKeys: { published: { title: LocalizedText; order: string } }
  }
  plugins: MarketPlugin[]
}

export interface MarketIndexInput {
  manifest: PackManifestForIndex
  /** Locale metadata (`meta.title` / `meta.description`) per language. */
  locales?: { en?: LocaleMeta; zh?: LocaleMeta } | undefined
  /** Unix seconds the version was published; validated at runtime (R-030), so an absent or fractional value reaches the check. */
  publishedAt?: number | undefined
  /** Registry the version lives on, when not the default. */
  registry?: string | undefined
  icon?: string | undefined
}

/** The two JSON shapes this command reads: the pack manifest and one locale file. */
const asPackManifest = (value: unknown): PackManifestForIndex => value as PackManifestForIndex
const asLocaleMeta = (value: unknown): LocaleMeta => value as LocaleMeta

/** An inline icon reference, the form the index uses to avoid an extra request. */
export function inlineIcon(file: string | null | undefined, type = 'image/svg+xml'): string | undefined {
  if (!file || !fs.existsSync(file)) return undefined
  const bytes = fs.readFileSync(file)
  if (bytes.length > 32 * 1024) return undefined
  return `data:${type};base64,${bytes.toString('base64')}`
}

/** A web address for the source repository: no `git+`, no `.git` suffix. */
function webRepository(url: string): string {
  return url.replace(/^git\+/, '').replace(/\.git$/, '')
}

/** One localized field, falling back to the manifest's single-language value. */
function localized(primary: string, fallback: string | undefined): Localized {
  return { en: primary, ...(fallback && fallback !== primary ? { zh: fallback } : {}) }
}

/** Build the index document for one version. */
export function buildMarketIndex(
  { manifest, locales = {}, publishedAt, registry, icon }: MarketIndexInput,
): MarketIndex {
  const engines = manifest.engines?.dsh
  if (typeof engines !== 'string' || engines.trim() === '') {
    throw new Error('the pack manifest declares no engines.dsh; a market version must declare one')
  }
  // Runtime validation is the real gate (R-030); this also narrows the value for the code below.
  const assertPublishedAt = (value: number | undefined): number => {
    if (!Number.isInteger(value) || (value ?? -1) < 0) {
      throw new Error('publishedAt must be an integer Unix timestamp in seconds')
    }
    return value as number
  }
  const publishedAtSeconds = assertPublishedAt(publishedAt)
  const en: Partial<NonNullable<LocaleMeta['meta']>> = locales.en?.meta ?? {}
  const zh: Partial<NonNullable<LocaleMeta['meta']>> = locales.zh?.meta ?? {}
  const title = en.title ?? zh.title ?? manifest.name
  const description = en.description ?? zh.description ?? manifest.description ?? ''
  const repository = manifest.repository?.url
    ? {
      url: webRepository(manifest.repository.url),
      ...(manifest.repository.directory ? { directory: manifest.repository.directory } : {}),
    }
    : undefined
  const author = typeof manifest.author === 'string' ? manifest.author : manifest.author?.name
  const plugin: MarketPlugin = {
    name: manifest.name,
    title: localized(title, zh.title),
    ...(description ? { description: localized(description, zh.description) } : {}),
    ...(icon ? { icon } : {}),
    ...(manifest.homepage ? { homepage: manifest.homepage } : {}),
    ...(repository ? { repository } : {}),
    ...(author ? { author } : {}),
    metadata: {
      category: 'business',
      labels: ['dsh-plugin', 'simulation'],
      keywords: manifest.keywords ?? [],
      sortKeys: { published: publishedAtSeconds },
    },
    'dist-tags': { latest: manifest.version },
    versions: [{
      version: manifest.version,
      publishTimestamp: publishedAtSeconds,
      source: registry ? { type: 'npm', registry } : { type: 'npm' },
      engines: { dsh: engines },
    }],
  }
  return {
    format: 1,
    title: MARKET.title,
    description: MARKET.description,
    metadata: { categories: MARKET.categories, labels: MARKET.labels, sortKeys: MARKET.sortKeys },
    plugins: [plugin],
  }
}

function main(argv: string[]): number {
  const flag = (name: string): string | undefined => {
    const index = argv.indexOf(name)
    return index >= 0 ? argv[index + 1] : undefined
  }
  const root = repoRoot()
  const pack = path.join(root, 'packages/bizsim-pack')
  const publishedAt = Number(flag('--published-at'))
  if (!Number.isInteger(publishedAt)) {
    throw new Error('usage: market-index.ts --published-at <unix-seconds> [--out <file>] [--registry <url>]')
  }
  const icon = inlineIcon(path.join(pack, 'icon.svg'))
  const localeOf = (lang: 'en' | 'zh'): LocaleMeta => {
    const file = path.join(pack, 'locale', `${lang}.json`)
    return fs.existsSync(file) ? readJson(file, asLocaleMeta) : {}
  }
  const locales = { en: localeOf('en'), zh: localeOf('zh') }
  const index = buildMarketIndex({
    manifest: readJson(path.join(pack, 'package.json'), asPackManifest),
    locales,
    publishedAt,
    registry: flag('--registry'),
    icon,
  })
  const out = flag('--out') ?? path.join(root, 'market-index.json')
  const text = `${JSON.stringify(index, null, 2)}\n`
  if (out) {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true })
    fs.writeFileSync(path.resolve(out), text, 'utf8')
    process.stdout.write(`market-index: ${out}\n`)
  } else {
    process.stdout.write(text)
  }
  return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`market-index: ${errorMessageOf(error)}\n`)
    process.exitCode = 2
  }
}
