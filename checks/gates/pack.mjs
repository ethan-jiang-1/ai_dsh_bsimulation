import fs from 'node:fs';
import path from 'node:path';
import { exists, readJson } from './lib.mjs';

export function checkPack(root) {
  const errors = [];
  const pack = path.join(root, 'packages/bizsim-pack');
  const manifestPath = path.join(pack, 'package.json');
  if (!exists(manifestPath)) return { ok: false, errors: ['missing packages/bizsim-pack/package.json'] };
  const manifest = readJson(manifestPath);
  const patches = manifest?.dsh?.bundle?.patch;
  if (!Array.isArray(patches) || patches.length === 0) errors.push('dsh.bundle.patch missing or empty');
  for (const rel of patches ?? []) {
    if (!exists(path.join(pack, rel))) errors.push(`bundle patch missing: ${rel}`);
  }
  if (manifest?.dsh?.compatibility) {
    errors.push('dsh.compatibility is not a host field; declare engines.dsh instead');
  }
  const hostTag = exists(path.join(root, 'vendor/MANIFEST.json'))
    ? readJson(path.join(root, 'vendor/MANIFEST.json')).tag
    : 'dsh-v0.2.1-rc.2';
  const hostVersion = String(hostTag).replace(/^dsh-v/, '');
  if (typeof manifest?.engines?.dsh !== 'string' || !manifest.engines.dsh.includes(hostVersion)) {
    errors.push(`engines.dsh must include the pinned host ${hostVersion}`);
  }
  if (typeof manifest?.engines?.dsh === 'string' && /<\s*\d/.test(manifest.engines.dsh)) {
    errors.push(`engines.dsh must be a floor with no upper bound (got ${JSON.stringify(manifest.engines.dsh)})`);
  }
  if (typeof manifest?.license !== 'string' || manifest.license.trim() === '') errors.push('license missing');
  if (typeof manifest?.repository?.url !== 'string' || manifest.repository.url.trim() === '') errors.push('repository.url missing');
  if (manifest?.bin !== undefined) errors.push('bin is not allowed: the data CLI is a pack script, not a package bin');
  for (const rel of ['presets/**', 'scaffold/**', 'scripts/**', 'src/**', 'cordis.patch.yml', 'LICENSE', 'icon.svg', 'locale/*.json']) {
    if (!Array.isArray(manifest?.files) || !manifest.files.includes(rel)) errors.push(`files missing ${rel}`);
  }
  if (manifest?.icon !== './icon.svg' || !exists(path.join(pack, 'icon.svg'))) errors.push('icon.svg missing or manifest.icon is not ./icon.svg');
  if (!manifest?.exports?.['./locale/*.json']) errors.push('exports[\'./locale/*.json\'] missing');
  for (const locale of ['en', 'zh']) {
    const file = path.join(pack, 'locale', `${locale}.json`);
    if (!exists(file)) { errors.push(`locale/${locale}.json missing`); continue; }
    const data = readJson(file);
    if (typeof data?.meta?.title !== 'string' || data.meta.title.trim() === '') errors.push(`locale/${locale}.json meta.title missing`);
    if (typeof data?.meta?.description !== 'string' || data.meta.description.trim() === '') errors.push(`locale/${locale}.json meta.description missing`);
  }
  for (const key of ['@deepseek-ai/dsh-agent-preset', '@deepseek-ai/dsh-tool-subagent', '@deepseek-ai/dsh-tool-present']) {
    if (!manifest?.peerDependencies?.[key]) errors.push(`peerDependencies missing ${key}`);
  }
  // A common installer entry: npm and older resolvers read `main`, the host reads `exports`.
  if (typeof manifest?.main !== 'string' || manifest.main.trim() === '') errors.push('manifest main missing');
  const presets = path.join(pack, 'presets');
  if (!exists(presets)) {
    errors.push('presets/ missing');
  } else {
    for (const role of fs.readdirSync(presets)) {
      const dir = path.join(presets, role);
      if (!fs.statSync(dir).isDirectory()) continue;
      if (!exists(path.join(dir, 'preset.patch.yml'))) errors.push(`preset ${role} missing preset.patch.yml`);
      const skills = path.join(dir, 'skills');
      if (!exists(skills)) {
        errors.push(`preset ${role} missing skills/`);
        continue;
      }
      const skillDirs = fs.readdirSync(skills).filter((name) => fs.statSync(path.join(skills, name)).isDirectory());
      if (skillDirs.length === 0) errors.push(`preset ${role} has no skill`);
      for (const skill of skillDirs) {
        const file = path.join(skills, skill, 'SKILL.md');
        if (!exists(file)) {
          errors.push(`preset ${role} skill ${skill} missing SKILL.md`);
          continue;
        }
        const text = fs.readFileSync(file, 'utf8');
        if (!text.startsWith('---\n') || !new RegExp(`^name:\\s*${skill}$`, 'm').test(text)) {
          errors.push(`${role}/${skill}/SKILL.md frontmatter name mismatch`);
        }
        if (!/^description:\s*Use /m.test(text)) {
          errors.push(`${role}/${skill}/SKILL.md description must start with "Use "`);
        }
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
