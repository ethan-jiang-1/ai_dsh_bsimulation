import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { exists, git, readJson } from './lib.mjs';

const SUBMODULE_ENV_VARS = [
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR',
  'GIT_PREFIX',
];

/** Run git inside vendor/dsh without inheriting superproject hook env vars (e.g. GIT_INDEX_FILE=.git/index). */
function submoduleGit(cwd, args) {
  const env = { ...process.env };
  for (const key of SUBMODULE_ENV_VARS) delete env[key];
  return execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export function checkVendor(root) {
  const errors = [];
  const manifestPath = path.join(root, 'vendor/MANIFEST.json');
  if (!exists(manifestPath)) return { ok: false, errors: ['missing vendor/MANIFEST.json'] };
  const manifest = readJson(manifestPath);
  for (const key of ['mode', 'path', 'url', 'tag', 'commit', 'reviewedUpgradeGuides']) {
    if (!(key in manifest)) errors.push(`vendor/MANIFEST.json missing ${key}`);
  }
  if (manifest.mode !== 'submodule') errors.push(`vendor mode must be submodule, got ${manifest.mode}`);
  if (manifest.tag !== 'dsh-v0.2.1-rc.5') errors.push(`unexpected vendor tag: ${manifest.tag}`);
  const validGuides = Array.isArray(manifest.reviewedUpgradeGuides)
    && manifest.reviewedUpgradeGuides.every((entry) => typeof entry === 'string' && entry.trim() !== '')
    && new Set(manifest.reviewedUpgradeGuides).size === manifest.reviewedUpgradeGuides.length;
  if ('reviewedUpgradeGuides' in manifest && !validGuides) {
    errors.push('vendor/MANIFEST.json#reviewedUpgradeGuides must be an array of unique non-empty strings');
  }

  const modules = path.join(root, '.gitmodules');
  if (!exists(modules)) {
    errors.push('missing .gitmodules (vendor/dsh must be a submodule)');
  } else {
    const text = fs.readFileSync(modules, 'utf8');
    if (!text.includes('path = vendor/dsh')) errors.push('.gitmodules missing path = vendor/dsh');
    if (!text.includes(manifest.url)) errors.push('.gitmodules URL does not match MANIFEST.json');
  }

  try {
    const staged = git(root, ['ls-files', '--stage', '--', 'vendor/dsh']);
    const gitlink = /^160000 ([a-f0-9]{40}) 0\tvendor\/dsh$/m.exec(staged);
    if (!gitlink) {
      errors.push('vendor/dsh is not a gitlink (expected mode 160000)');
    } else if (gitlink[1] !== manifest.commit) {
      errors.push(`staged vendor/dsh gitlink ${gitlink[1]} != MANIFEST commit ${manifest.commit}`);
    }
  } catch (error) {
    errors.push(`git ls-files vendor/dsh failed: ${error.message}`);
  }

  if (!exists(path.join(root, 'vendor/dsh/packages'))) {
    errors.push('vendor/dsh is not initialized; run git submodule update --init --recursive');
  } else {
    try {
      const head = submoduleGit(path.join(root, 'vendor/dsh'), ['rev-parse', 'HEAD']);
      if (head !== manifest.commit) errors.push(`submodule HEAD ${head} != MANIFEST commit ${manifest.commit}`);
    } catch (error) {
      errors.push(`submodule HEAD check failed: ${error.message}`);
    }

    if (exists(path.join(root, 'vendor/dsh/.git'))) {
      try {
        const originUrl = submoduleGit(path.join(root, 'vendor/dsh'), ['remote', 'get-url', 'origin']);
        if (originUrl !== manifest.url) {
          errors.push(`vendor/dsh remote origin ${originUrl} != MANIFEST url ${manifest.url} (vendor/dsh may only sync cleanly with upstream)`);
        }
      } catch (error) {
        errors.push(`submodule remote origin check failed: ${error.message}`);
      }
    }

    try {
      const dirty = submoduleGit(path.join(root, 'vendor/dsh'), ['status', '--porcelain', '--untracked-files=normal']);
      if (dirty) {
        const preview = dirty.split('\n').slice(0, 5).join('; ');
        errors.push(`vendor/dsh worktree is dirty (vendor/dsh is strictly read-only; revert all changes inside vendor/dsh): ${preview}`);
      }
    } catch (error) {
      errors.push(`submodule status check failed: ${error.message}`);
    }

    const upgradeDir = path.join(root, 'vendor/dsh/docs/upgrade-guide');
    let upgradeStat = null;
    try {
      upgradeStat = fs.statSync(upgradeDir);
    } catch {
      upgradeStat = null;
    }
    if (!upgradeStat?.isDirectory()) {
      errors.push('missing vendor/dsh/docs/upgrade-guide directory');
    } else if (validGuides) {
      const reviewed = new Set(manifest.reviewedUpgradeGuides);
      const onDisk = fs.readdirSync(upgradeDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
        .map((entry) => entry.name)
        .sort();
      for (const guide of onDisk) {
        if (!reviewed.has(guide)) {
          errors.push(`vendor/dsh/docs/upgrade-guide/${guide} is not listed in vendor/MANIFEST.json#reviewedUpgradeGuides; review upstream breaking changes before bumping vendor`);
        }
      }
      const diskSet = new Set(onDisk);
      for (const guide of reviewed) {
        if (!diskSet.has(guide)) {
          errors.push(`vendor/MANIFEST.json#reviewedUpgradeGuides lists ${guide}, which is absent from vendor/dsh/docs/upgrade-guide`);
        }
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
