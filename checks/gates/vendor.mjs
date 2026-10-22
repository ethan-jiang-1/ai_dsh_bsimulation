import fs from 'node:fs';
import path from 'node:path';
import { exists, git, readJson } from './lib.mjs';

export function checkVendor(root) {
  const errors = [];
  const manifestPath = path.join(root, 'vendor/MANIFEST.json');
  if (!exists(manifestPath)) return { ok: false, errors: ['missing vendor/MANIFEST.json'] };
  const manifest = readJson(manifestPath);
  for (const key of ['mode', 'path', 'url', 'tag', 'commit']) {
    if (!(key in manifest)) errors.push(`vendor/MANIFEST.json missing ${key}`);
  }
  if (manifest.mode !== 'submodule') errors.push(`vendor mode must be submodule, got ${manifest.mode}`);
  if (manifest.tag !== 'dsh-v0.2.1-rc.2') errors.push(`unexpected vendor tag: ${manifest.tag}`);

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
    if (!/^160000 [a-f0-9]{40} 0\tvendor\/dsh$/m.test(staged)) {
      errors.push('vendor/dsh is not a gitlink (expected mode 160000)');
    }
  } catch (error) {
    errors.push(`git ls-files vendor/dsh failed: ${error.message}`);
  }

  if (!exists(path.join(root, 'vendor/dsh/packages'))) {
    errors.push('vendor/dsh is not initialized; run git submodule update --init --recursive');
  } else {
    try {
      const head = git(path.join(root, 'vendor/dsh'), ['rev-parse', 'HEAD']);
      if (head !== manifest.commit) errors.push(`submodule HEAD ${head} != MANIFEST commit ${manifest.commit}`);
    } catch (error) {
      errors.push(`submodule HEAD check failed: ${error.message}`);
    }
  }
  return { ok: errors.length === 0, errors };
}
