import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { exists, git } from './lib.mjs';
import { tagManifestProblems } from '../release/tag-manifest.mjs';

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const VERSION_TAG = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * One fact, three carriers: the pack version is canonical, the root mirrors
 * it, and every version-like tag names exactly that version (no `v` prefix).
 * Pure: the caller supplies the versions and tag data.
 */
export function releaseViolations({ rootVersion, packVersion, tags = [] }) {
  const errors = [];
  const warnings = [];

  if (!SEMVER.test(String(rootVersion ?? ''))) {
    errors.push(`root package.json version is not semver: ${rootVersion}`);
  }
  if (!SEMVER.test(String(packVersion ?? ''))) {
    errors.push(`pack package.json version is not semver: ${packVersion}`);
  }
  if (rootVersion !== packVersion) {
    errors.push(`root ${rootVersion} != pack ${packVersion}; the root mirrors the publish unit`);
  }

  for (const tag of tags) {
    if (!VERSION_TAG.test(tag.name)) continue;
    if (tag.name.startsWith('v')) {
      errors.push(`tag ${tag.name}: drop the v prefix (use ${tag.name.slice(1)})`);
    }
    const expected = tag.name.replace(/^v/, '');
    if (tag.rootVersion !== expected) {
      errors.push(`tag ${tag.name}: root version ${tag.rootVersion ?? '(missing)'} != ${expected}`);
    }
    if (tag.packVersion !== expected) {
      errors.push(`tag ${tag.name}: pack version ${tag.packVersion ?? '(missing)'} != ${expected}`);
    }
    if (tag.annotated === false) {
      warnings.push(`tag ${tag.name}: lightweight tag; release tags should be annotated`);
    }
  }

  return { errors, warnings };
}

/**
 * The generated `_dist/安装手册.md` is the one tracked handoff file. Its
 * version/tarball rows and DSH baseline must match the package and vendor pin;
 * the date is informational.
 */
export function distManualProblems({ manualPath, manifest, vendorTag }) {
  if (!exists(manualPath)) return ['missing _dist/安装手册.md (run `pnpm export-dist`)'];
  const text = fs.readFileSync(manualPath, 'utf8');
  const version = /^\| 版本 \| `?([^`|\n]+?)`? \|$/m.exec(text)?.[1]?.trim();
  const problems = [];
  if (version !== manifest.version) {
    problems.push(`manual 版本 row says ${version ?? 'nothing'}, package.json says ${manifest.version}; rerun pnpm export-dist`);
  }
  const expected = `${manifest.name}-${manifest.version}.tgz`;
  const tarball = /^\| 安装包 \| `([^`]+)`/m.exec(text)?.[1]?.trim();
  if (tarball !== expected) {
    problems.push(`manual 安装包 row says ${tarball ?? 'nothing'}, expected ${expected}`);
  }
  const digest = /^\| SHA-256 \| `([0-9a-f]{64})`/m.exec(text)?.[1]?.trim();
  if (!digest) {
    problems.push('manual SHA-256 row is missing; rerun pnpm export-dist');
  } else {
    const artifact = path.join(path.dirname(manualPath), expected);
    if (exists(artifact)) {
      const actual = crypto.createHash('sha256').update(fs.readFileSync(artifact)).digest('hex');
      if (actual !== digest) {
        problems.push(`manual SHA-256 row says ${digest}, ${path.basename(artifact)} hashes to ${actual}; rerun pnpm export-dist`);
      }
    }
  }
  const baseline = /^\| 验证基线 \| DSH `([^`|]+)`/m.exec(text)?.[1]?.trim();
  if (!baseline) problems.push('manual 验证基线 row is missing; rerun pnpm export-dist');
  else if (vendorTag && baseline !== vendorTag) {
    problems.push(`manual 验证基线 row says ${baseline}, vendor/MANIFEST.json pins ${vendorTag}; rerun pnpm export-dist`);
  }
  return problems;
}

/**
 * The repository-root market index, when it exists, describes exactly the pack
 * in this commit: same name, same version, same engine range. An index entry is
 * a promise that the version is installable, so it is generated at publish time
 * and never hand-edited ahead of one.
 */
export function marketIndexProblems({ indexPath, manifest }) {
  if (!exists(indexPath)) return [];
  let doc;
  try {
    doc = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  } catch (error) {
    return [`market-index.json is unreadable: ${error.message}`];
  }
  const problems = [];
  if (doc.format !== 1) problems.push(`market-index.json format is ${JSON.stringify(doc.format)}, expected 1`);
  const plugin = Array.isArray(doc.plugins) ? doc.plugins.find((item) => item?.name === manifest.name) : undefined;
  if (!plugin) return [...problems, `market-index.json does not list ${manifest.name}`];
  const version = (plugin.versions ?? []).find((item) => item?.version === manifest.version);
  if (!version) {
    problems.push(`market-index.json lists no version ${manifest.version}; regenerate it with the release`);
  } else if (version.engines?.dsh !== manifest.engines?.dsh) {
    problems.push(`market-index.json version ${manifest.version} says engines.dsh ${JSON.stringify(version.engines?.dsh)}, manifest says ${JSON.stringify(manifest.engines?.dsh)}`);
  }
  return problems;
}

export function checkRelease(root) {
  const errors = [];
  const warnings = [];

  const readVersion = (rel) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')).version;
    } catch {
      return null;
    }
  };
  const rootVersion = readVersion('package.json');
  const packVersion = readVersion('packages/bizsim-pack/package.json');

  const tags = [];
  if (exists(path.join(root, '.git'))) {
    const names = git(root, ['tag', '--list']).split('\n').filter(Boolean);
    for (const name of names) {
      if (!VERSION_TAG.test(name)) continue;
      let annotated = true;
      try {
        annotated = git(root, ['cat-file', '-t', name]) === 'tag';
      } catch {
        annotated = false;
      }
      let rootAtTag = null;
      let packAtTag = null;
      try {
        rootAtTag = JSON.parse(git(root, ['show', `${name}:package.json`])).version;
      } catch {
        // missing file at that tag is reported as a mismatch
      }
      try {
        packAtTag = JSON.parse(git(root, ['show', `${name}:packages/bizsim-pack/package.json`])).version;
      } catch {
        // missing file at that tag is reported as a mismatch
      }
      tags.push({ name, annotated, rootVersion: rootAtTag, packVersion: packAtTag });
    }
  }

  const result = releaseViolations({ rootVersion, packVersion, tags });

  // A version tag is a release carrier, not just a version string: only check
  // the tag that matches the current version, so a known-bad historical tag
  // such as 0.1.0 does not keep the working tree red forever.
  const currentTag = tags.find((tag) => tag.name === String(packVersion));
  if (currentTag) {
    try {
      const taggedManifest = JSON.parse(git(root, ['show', `${currentTag.name}:packages/bizsim-pack/package.json`]));
      errors.push(...tagManifestProblems(taggedManifest, currentTag.name).map((problem) => `tag ${currentTag.name}: ${problem}`));
    } catch (error) {
      errors.push(`tag ${currentTag.name}: cannot read pack manifest: ${String(error.message).trim()}`);
    }
  }

  const manifest = (() => {
    try { return JSON.parse(fs.readFileSync(path.join(root, 'packages/bizsim-pack/package.json'), 'utf8')); }
    catch { return null; }
  })();
  const vendorTag = (() => {
    try { return JSON.parse(fs.readFileSync(path.join(root, 'vendor/MANIFEST.json'), 'utf8')).tag; }
    catch { return null; }
  })();
  if (manifest) {
    errors.push(...marketIndexProblems({ indexPath: path.join(root, 'market-index.json'), manifest }));
    errors.push(...distManualProblems({
      manualPath: path.join(root, '_dist', '安装手册.md'),
      manifest,
      vendorTag,
    }));
  }
  if (exists(path.join(root, '.git')) && exists(path.join(root, '_dist'))) {
    const tracked = git(root, ['-c', 'core.quotePath=false', 'ls-files', '_dist']).split('\n').filter(Boolean);
    for (const rel of tracked) {
      if (rel !== '_dist/安装手册.md') errors.push(`${rel}: only _dist/安装手册.md may be tracked under _dist/`);
    }
  }

  return {
    ok: errors.length === 0 && result.errors.length === 0,
    errors: [...errors, ...result.errors],
    warnings: [...warnings, ...result.warnings],
  };
}
