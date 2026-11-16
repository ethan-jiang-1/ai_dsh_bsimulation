#!/usr/bin/env node
/**
 * Build a format-1 DSH plugin market index for one published version.
 *
 * The index is metadata only: DSH translates each listed version back into an
 * install spec (`name@version` for npm). Generation therefore happens after the
 * publish, and the `engines.dsh` value is copied from the manifest unchanged —
 * a version without one cannot be listed at all.
 *
 *   node tools/release/market-index.mjs --published-at <unix> [--out <file>] [--registry <url>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repoRoot } from '../../checks/gates/lib.mjs';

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
};

/** An inline icon reference, the form the index uses to avoid an extra request. */
export function inlineIcon(file, type = 'image/svg+xml') {
  if (!file || !fs.existsSync(file)) return undefined;
  const bytes = fs.readFileSync(file);
  if (bytes.length > 32 * 1024) return undefined;
  return `data:${type};base64,${bytes.toString('base64')}`;
}

/** A web address for the source repository: no `git+`, no `.git` suffix. */
function webRepository(url) {
  const plain = String(url).replace(/^git\+/, '').replace(/\.git$/, '');
  return plain;
}

/** One localized field, falling back to the manifest's single-language value. */
function localized(primary, fallback) {
  return { en: primary, ...(fallback && fallback !== primary ? { zh: fallback } : {}) };
}

/**
 * Build the index document for one version.
 * @param {object} input
 * @param {object} input.manifest the pack's package.json
 * @param {{en?: object, zh?: object}} input.locales locale metadata (`meta.title`/`meta.description`)
 * @param {number} input.publishedAt Unix seconds the version was published
 * @param {string} [input.registry] registry the version lives on, when not the default
 */
export function buildMarketIndex({ manifest, locales = {}, publishedAt, registry, icon }) {
  const engines = manifest?.engines?.dsh;
  if (typeof engines !== 'string' || engines.trim() === '') {
    throw new Error('the pack manifest declares no engines.dsh; a market version must declare one');
  }
  if (!Number.isInteger(publishedAt) || publishedAt < 0) {
    throw new Error('publishedAt must be an integer Unix timestamp in seconds');
  }
  const en = locales.en?.meta ?? {};
  const zh = locales.zh?.meta ?? {};
  const title = en.title ?? zh.title ?? manifest.name;
  const description = en.description ?? zh.description ?? manifest.description ?? '';
  const repository = manifest?.repository?.url
    ? {
        url: webRepository(manifest.repository.url),
        ...(manifest.repository.directory ? { directory: manifest.repository.directory } : {}),
      }
    : undefined;
  const author = typeof manifest.author === 'string' ? manifest.author : manifest.author?.name;
  const plugin = {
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
      sortKeys: { published: publishedAt },
    },
    'dist-tags': { latest: manifest.version },
    versions: [{
      version: manifest.version,
      publishTimestamp: publishedAt,
      source: registry ? { type: 'npm', registry } : { type: 'npm' },
      engines: { dsh: engines },
    }],
  };
  return {
    format: 1,
    title: MARKET.title,
    description: MARKET.description,
    metadata: { categories: MARKET.categories, labels: MARKET.labels, sortKeys: MARKET.sortKeys },
    plugins: [plugin],
  };
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function main(argv) {
  const flag = (name) => {
    const index = argv.indexOf(name);
    return index >= 0 ? argv[index + 1] : undefined;
  };
  const root = repoRoot();
  const pack = path.join(root, 'packages/bizsim-pack');
  const publishedAt = Number(flag('--published-at'));
  if (!Number.isInteger(publishedAt)) {
    throw new Error('usage: market-index.mjs --published-at <unix-seconds> [--out <file>] [--registry <url>]');
  }
  const icon = inlineIcon(path.join(pack, 'icon.svg'));
  const locales = Object.fromEntries(['en', 'zh'].map((lang) => {
    const file = path.join(pack, 'locale', `${lang}.json`);
    return [lang, fs.existsSync(file) ? readJson(file) : {}];
  }));
  const index = buildMarketIndex({
    manifest: readJson(path.join(pack, 'package.json')),
    locales,
    publishedAt,
    registry: flag('--registry'),
    icon,
  });
  const out = flag('--out') ?? path.join(root, 'market-index.json');
  const text = `${JSON.stringify(index, null, 2)}\n`;
  if (out) {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(path.resolve(out), text, 'utf8');
    process.stdout.write(`market-index: ${out}\n`);
  } else {
    process.stdout.write(text);
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`market-index: ${error.message}\n`);
    process.exitCode = 2;
  }
}
