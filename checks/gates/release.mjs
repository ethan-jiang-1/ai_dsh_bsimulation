import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { exists, git } from './lib.mjs';
import { artifactManifestProblems, artifactSourceLagProblems, packDriftedPastCommit } from '../release/artifact-manifest.mjs';
import { taggedArtifactProblems } from '../release/tag-artifact.mjs';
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
export function distManualProblems({ manualPath, manifest, vendorTag, artifactPath }) {
  if (!exists(manualPath)) return ['missing _dist/安装手册.md (run `pnpm export-dist`)'];
  const text = fs.readFileSync(manualPath, 'utf8');
  const problems = [];
  if (!artifactPath || !exists(artifactPath)) {
    problems.push('missing checks/release/artifact-manifest.json (run `pnpm export-dist`)');
    return problems;
  }
  let artifact;
  try {
    artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
  } catch (error) {
    return [`checks/release/artifact-manifest.json is unreadable: ${error.message}`];
  }
  problems.push(...artifactManifestProblems({ manifest, artifact, manualText: text }));
  if (vendorTag && artifact.baseline !== vendorTag) {
    problems.push(`artifact manifest baseline says ${JSON.stringify(artifact.baseline)}, vendor/MANIFEST.json pins ${vendorTag}; rerun pnpm export-dist`);
  }
  const expected = `${manifest.name}-${manifest.version}.tgz`;
  const tarball = path.join(path.dirname(manualPath), expected);
  if (exists(tarball)) {
    const bytes = fs.readFileSync(tarball);
    const actual = crypto.createHash('sha256').update(bytes).digest('hex');
    if (actual !== artifact.sha256) {
      problems.push(`${path.basename(tarball)} hashes to ${actual}, artifact manifest says ${artifact.sha256}; rerun pnpm export-dist`);
    }
    if (bytes.length !== artifact.bytes) {
      problems.push(`${path.basename(tarball)} is ${bytes.length} bytes, artifact manifest says ${artifact.bytes}; rerun pnpm export-dist`);
    }
  }
  return problems;
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The hand-edited carriers repeat the release facts the manual generates: the
 * README install command names the tarball, CHANGELOG has a section for the
 * current version, and `docs/distribution/release.md` states the current cut. The manual is
 * generated and checked by `distManualProblems`; these carriers are edited by
 * hand, so this row is the detector that keeps them from lagging a version
 * bump. Pure: the caller supplies the texts.
 */
export function installLiteralProblems({ readmeText, changelogText, releaseDocText, manifest }) {
  const version = String(manifest?.version ?? '');
  if (!SEMVER.test(version)) {
    return ['pack package.json version is missing or not semver; the release-fact rows cannot be checked'];
  }
  const packName = String(manifest?.name ?? '');
  const problems = [];
  const tarball = new RegExp(
    `${escapeRegExp(packName)}-(\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?(?:\\+[0-9A-Za-z.-]+)?)\\.tgz`,
    'g',
  );
  const named = [...String(readmeText ?? '').matchAll(tarball)].map((match) => match[1]);
  if (named.length === 0) {
    problems.push(`README.md names no ${packName}-${version}.tgz install path; the recipient install command must name the current artifact`);
  } else {
    for (const stale of [...new Set(named)].filter((item) => item !== version)) {
      problems.push(`README.md install path names ${packName}-${stale}.tgz but the publish unit is ${version}; update the README install commands for the bump`);
    }
  }
  const heading = new RegExp(`^##\\s+${escapeRegExp(version)}(?:\\s|$)`, 'm');
  if (!heading.test(String(changelogText ?? ''))) {
    problems.push(`CHANGELOG.md has no "## ${version}" section; every cut documents itself there`);
  }
  if (!String(releaseDocText ?? '').includes(version)) {
    problems.push(`docs/distribution/release.md never mentions ${version}; its Current state section must name the working cut or the tagged release`);
  }
  return problems;
}

/**
 * The pack README ships (npm always packs a package's README.md), so its install
 * block must address the installed user: `dsh`, `dsh plugin --profile … add …`,
 * and no checkout wrapper. The checkout form belongs in the development section;
 * a published README that starts with `source tools/dev/env.sh` sends a user to a
 * file they do not have (BUG-108).
 */
export function packInstallBlockProblems({ readmeText }) {
  const text = String(readmeText ?? '');
  const install = text.split(/^##\s+/m).find((block) => /^Install\b/i.test(block.trim()));
  if (!install) return ['pack README has no "## Install" section; a published README must show the user install'];
  const problems = [];
  const checkoutForms = [
    [/\bsource\s+\.{0,2}\/?tools\/dev\//, 'source tools/dev/…'],
    [/\btools\/dev\//, 'tools/dev/…'],
    [/\bpnpm\s+(?:dsh|--dir)\b/, 'pnpm dsh / pnpm --dir'],
  ];
  for (const [pattern, label] of checkoutForms) {
    if (pattern.test(install)) {
      problems.push(`pack README install section uses the checkout form \`${label}\`; the published README must use the installed \`dsh\``);
    }
  }
  if (/dsh plugin --profile\s+\S+\s+add\s+link:/.test(install)) {
    problems.push('pack README install section shows the development `link:` form; the published README must name a tarball or registry spec');
  }
  if (!/dsh plugin --profile\s+\S+\s+add\s+(?!link:)\S+/.test(install)) {
    problems.push('pack README install section does not show `dsh plugin --profile <p> add <spec>`');
  }
  return problems;
}

/**
 * `bsim setup` never installs. Its hints must name the supported install (a
 * tarball or a registry spec) and mark the `link:` form as a development
 * checkout install; a link-only hint is the development path presented as the
 * remedy (BUG-115).
 */
export function setupHintProblems({ setupText }) {
  const text = String(setupText ?? '');
  const problems = [];
  const noRow = text.split('\n').find((line) => line.includes('is not a profile layer'));
  if (!noRow || !/dsh plugin --profile/.test(noRow) || !/\badd\b/.test(noRow)) {
    problems.push('setup.mjs no-row error does not name the supported install (`dsh plugin --profile <p> add <spec>`)');
  }
  const link = text.split('\n').find((line) => /^\s*\['link'/.test(line));
  if (!link) {
    problems.push('setup.mjs has no removed `link` hint row');
    return problems;
  }
  if (!/<tarball-or-registry>|file:<tarball>|dsh-bizsim-pack@/.test(link)) {
    problems.push('setup.mjs `link` hint names no supported user install (tarball or registry spec)');
  }
  if (!/development/i.test(link)) {
    problems.push('setup.mjs `link` hint does not mark the link form as development-only');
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

export function checkRelease(root, { skip = [] } = {}) {
  const errors = [];
  const warnings = [];
  const skipPack = Array.isArray(skip) && skip.includes('pack-artifact');

  const readVersion = (rel) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')).version;
    } catch {
      return null;
    }
  };
  const readText = (rel) => {
    try {
      return fs.readFileSync(path.join(root, rel), 'utf8');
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
    // One version, one artifact: the record at the tag and the record in the
    // working tree must name the same bytes, or a post-tag refresh gave one
    // version two tarballs.
    let taggedArtifact = null;
    try {
      taggedArtifact = JSON.parse(git(root, ['show', `${currentTag.name}:checks/release/artifact-manifest.json`]));
    } catch {
      taggedArtifact = null;
    }
    let worktreeArtifact = null;
    try {
      worktreeArtifact = JSON.parse(fs.readFileSync(path.join(root, 'checks/release/artifact-manifest.json'), 'utf8'));
    } catch {
      worktreeArtifact = null;
    }
    const identity = taggedArtifactProblems({ tag: currentTag.name, taggedArtifact, worktreeArtifact });
    errors.push(...identity.errors);
    warnings.push(...identity.warnings);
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
      artifactPath: path.join(root, 'checks/release/artifact-manifest.json'),
      manifest,
      vendorTag,
    }));
    errors.push(...installLiteralProblems({
      readmeText: readText('README.md'),
      changelogText: readText(path.join('packages', 'bizsim-pack', 'CHANGELOG.md')),
      releaseDocText: readText(path.join('docs', 'distribution', 'release.md')),
      manifest,
    }));
    // The pack README ships (npm-unconditional) and the CLI hints are user-facing:
    // both must name the supported install, not only the checkout form.
    errors.push(...packInstallBlockProblems({ readmeText: readText(path.join('packages', 'bizsim-pack', 'README.md')) }));
    errors.push(...setupHintProblems({ setupText: readText(path.join('packages', 'bizsim-pack', 'scripts', 'bsim', 'commands', 'setup.mjs')) }));
    // The clean-clone lag gate: the tracked record names its cut commit. The pack
    // is packed deterministically from its tracked source, so a source diff past
    // that cut means the recorded SHA-256 describes a stale tree — even when the
    // gitignored tarball is absent and cannot be hashed. An untagged working cut
    // is not exempt: this is the check that keeps its record honest.
    const lagArtifactPath = path.join(root, 'checks/release/artifact-manifest.json');
    if (exists(lagArtifactPath) && exists(path.join(root, '.git'))) {
      let lagArtifact = null;
      try { lagArtifact = JSON.parse(fs.readFileSync(lagArtifactPath, 'utf8')); } catch { lagArtifact = null; }
      const artifactCommit = lagArtifact?.commit;
      if (artifactCommit) {
        let drift = [];
        try {
          drift = packDriftedPastCommit(root, artifactCommit);
        } catch (error) {
          warnings.push(`cannot verify artifact cut commit ${artifactCommit}: ${String(error.stderr ?? error.message).trim()}`);
        }
        const lagTarget = skipPack ? warnings : errors;
        lagTarget.push(...artifactSourceLagProblems({ artifactCommit, packSourceChanged: drift.length > 0 }));
        for (const finding of drift) lagTarget.push(`artifact cut-commit drift: ${finding}`);
      }
    }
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
