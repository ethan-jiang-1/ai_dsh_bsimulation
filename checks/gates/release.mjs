import fs from 'node:fs';
import path from 'node:path';
import { exists, git } from './lib.mjs';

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
  return {
    ok: result.errors.length === 0,
    errors: [...errors, ...result.errors],
    warnings: [...warnings, ...result.warnings],
  };
}
