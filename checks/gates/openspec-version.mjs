import { execFileSync } from 'node:child_process';

export function checkOpenSpecVersion(root) {
  const errors = [];
  const warnings = [];
  try {
    const out = execFileSync('openspec', ['--version'], { cwd: root, encoding: 'utf8' }).trim();
    if (!out.startsWith('1.14.')) warnings.push(`openspec version ${out} (expected 1.14.x)`);
  } catch {
    warnings.push('openspec CLI not found; OpenSpec version check skipped');
  }
  return { ok: errors.length === 0, errors, warnings };
}
