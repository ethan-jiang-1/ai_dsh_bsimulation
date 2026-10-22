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
  const compat = manifest?.dsh?.compatibility?.dshReleases;
  if (!Array.isArray(compat) || !compat.includes('dsh-v0.2.1-rc.2')) {
    errors.push('dsh.compatibility.dshReleases must include dsh-v0.2.1-rc.2');
  }
  for (const key of ['@deepseek-ai/dsh-agent-preset', '@deepseek-ai/dsh-tool-subagent', '@deepseek-ai/dsh-tool-present']) {
    if (!manifest?.peerDependencies?.[key]) errors.push(`peerDependencies missing ${key}`);
  }
  const presets = path.join(pack, 'presets');
  if (!exists(presets)) {
    errors.push('presets/ missing');
  } else {
    for (const role of fs.readdirSync(presets)) {
      const dir = path.join(presets, role);
      if (!fs.statSync(dir).isDirectory()) continue;
      if (!exists(path.join(dir, 'agent.cordis.yml'))) errors.push(`preset ${role} missing agent.cordis.yml`);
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
