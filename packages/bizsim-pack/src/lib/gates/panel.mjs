import fs from 'node:fs';
import path from 'node:path';
import { exists, read } from '../md.mjs';

const VERDICT_KEYS = ['verdict', 'confidence', 'top_strengths', 'top_risks', 'must_answer', 'kill_criteria', 'basis_refs'];

export function checkPanel(runDir) {
  const errors = [];
  for (const rel of ['panel/RUBRIC.md', 'panel/brief.md', 'panel/PANEL.md']) {
    if (!exists(path.join(runDir, rel))) errors.push(`missing ${rel}`);
  }
  const dir = path.join(runDir, 'panel/verdicts');
  if (!exists(dir)) {
    errors.push('missing panel/verdicts/');
  } else {
    const files = fs.readdirSync(dir).filter((file) => file.endsWith('.json'));
    if (files.length < 3) errors.push(`panel needs >=3 verdicts, found ${files.length}`);
    for (const file of files) {
      try {
        const verdict = JSON.parse(read(path.join(dir, file)));
        for (const key of VERDICT_KEYS) {
          if (!(key in verdict)) errors.push(`${file} missing ${key}`);
        }
      } catch (error) {
        errors.push(`${file}: ${error.message}`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
