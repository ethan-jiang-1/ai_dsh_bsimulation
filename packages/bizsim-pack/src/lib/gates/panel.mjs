import fs from 'node:fs';
import path from 'node:path';
import { exists, read } from '../md.mjs';

const VERDICT_KEYS = ['verdict', 'confidence', 'top_strengths', 'top_risks', 'must_answer', 'kill_criteria', 'basis_refs'];

/** Fields where content is the point; `kill_criteria` may honestly be empty. */
const NON_EMPTY_ARRAYS = ['top_strengths', 'top_risks', 'must_answer', 'basis_refs'];

function checkBrief(text) {
  const errors = [];
  for (const line of text.split('\n')) {
    const match = /^-\s*([^:]+):\s*$/.exec(line.trim());
    if (match) errors.push(`brief.md: unfilled field "${match[1].trim()}"`);
  }
  return errors;
}

function checkVerdict(file, verdict) {
  const errors = [];
  for (const key of VERDICT_KEYS) {
    if (!(key in verdict)) errors.push(`${file} missing ${key}`);
  }
  if (typeof verdict.verdict !== 'string' || verdict.verdict.trim() === '') {
    errors.push(`${file}: verdict is empty`);
  }
  if (typeof verdict.confidence !== 'number' || !Number.isFinite(verdict.confidence)) {
    errors.push(`${file}: confidence is not a finite number`);
  }
  for (const key of NON_EMPTY_ARRAYS) {
    if (Array.isArray(verdict[key]) && verdict[key].length === 0) {
      errors.push(`${file}: ${key} is empty`);
    }
  }
  return errors;
}

export function checkPanel(runDir) {
  const errors = [];
  for (const rel of ['panel/RUBRIC.md', 'panel/brief.md', 'panel/PANEL.md']) {
    if (!exists(path.join(runDir, rel))) errors.push(`missing ${rel}`);
  }
  const briefPath = path.join(runDir, 'panel/brief.md');
  if (exists(briefPath)) errors.push(...checkBrief(read(briefPath)));
  const dir = path.join(runDir, 'panel/verdicts');
  if (!exists(dir)) {
    errors.push('missing panel/verdicts/');
  } else {
    const files = fs.readdirSync(dir).filter((file) => file.endsWith('.json'));
    if (files.length < 3) errors.push(`panel needs >=3 verdicts, found ${files.length}`);
    for (const file of files) {
      try {
        errors.push(...checkVerdict(file, JSON.parse(read(path.join(dir, file)))));
      } catch (error) {
        errors.push(`${file}: ${error.message}`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
