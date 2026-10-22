import fs from 'node:fs';
import path from 'node:path';
import { exists, has, read } from '../md.mjs';

export function checkPev(runDir) {
  const errors = [];
  const lanes = [path.join(runDir, 'pev/a')];
  const candidatesRoot = path.join(runDir, 'candidates');
  if (exists(candidatesRoot)) {
    for (const entry of fs.readdirSync(candidatesRoot)) {
      const candidateDir = path.join(candidatesRoot, entry);
      if (!fs.statSync(candidateDir).isDirectory()) continue;
      const lane = path.join(candidateDir, 'pev/c');
      if (exists(lane)) lanes.push(lane);
    }
  }
  let checked = 0;
  for (const lane of lanes) {
    if (!exists(lane)) continue;
    const iters = fs.readdirSync(lane).filter((entry) => entry.startsWith('iter-'));
    if (iters.length === 0) continue;
    checked += 1;
    const iter = path.join(lane, iters.sort().at(-1));
    for (const file of ['PLAN.md', 'EXECUTE.md', 'VALIDATE.md', 'DISPOSITION.md']) {
      if (!exists(path.join(iter, file))) errors.push(`missing ${path.relative(runDir, path.join(iter, file))}`);
    }
    const validate = path.join(iter, 'VALIDATE.md');
    if (exists(validate)) {
      const text = read(validate);
      if (!has(text, 'validation_verdict')) {
        errors.push(`${path.relative(runDir, validate)} missing validation_verdict`);
      } else if (!/validation_verdict:\s*pass\b/i.test(text)) {
        errors.push(`${path.relative(runDir, validate)} validation_verdict is not pass`);
      }
    }
  }
  if (checked === 0) errors.push('no PEV lane with iter-* (expected PEV-A or PEV-C)');
  return { ok: errors.length === 0, errors };
}
