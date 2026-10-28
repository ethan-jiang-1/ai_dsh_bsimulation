import fs from 'node:fs';
import path from 'node:path';
import { initRun } from '../lib/init.mjs';
import { readSetup } from '../../scripts/bsim/env.mjs';

/** A manager-supplied BP stays small enough to read and quote. */
export const MAX_BP_BYTES = 1024 * 1024;
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,40}$/;
const RUN_TYPES = ['quick_review', 'stress_test', 'decision_review'];

function defaultSlug(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

/**
 * The configured case root: `BSIM_CASES` first, then the DSH home's setup
 * record. No fallback to `./runs` — a deployment without a configured root
 * must run `bsim setup` rather than guess.
 */
export function resolveCaseRoot(env = process.env) {
  const explicit = (env.BSIM_CASES || '').trim();
  if (explicit) return path.resolve(explicit);
  const home = (env.BSIM_HOME || env.DSH_HOME || '').trim();
  if (!home) return null;
  const record = readSetup(path.resolve(home));
  return record && typeof record.casesRoot === 'string' && record.casesRoot.trim()
    ? path.resolve(record.casesRoot)
    : null;
}

/**
 * Create one case from manager input and initialize it through `initRun`.
 * Host-only: the client never writes the case. On any failure the partially
 * created directory and the temporary BP are removed.
 */
export function createCase({ question, slug, bpText, runType = 'decision_review' } = {}) {
  if (typeof question !== 'string' || question.trim() === '') {
    throw new Error('missing decision question');
  }
  if (typeof bpText !== 'string' || bpText.trim() === '') {
    throw new Error('missing BP text');
  }
  if (Buffer.byteLength(bpText, 'utf8') > MAX_BP_BYTES) {
    throw new Error(`BP is larger than ${MAX_BP_BYTES} bytes`);
  }
  if (!RUN_TYPES.includes(runType)) {
    throw new Error(`run type must be ${RUN_TYPES.join('|')}`);
  }
  const finalSlug = (slug === undefined || slug === null || String(slug).trim() === '') ? defaultSlug() : String(slug).trim();
  if (!SLUG_PATTERN.test(finalSlug)) {
    throw new Error('slug must match [a-z0-9][a-z0-9-]{0,40}');
  }
  const root = resolveCaseRoot();
  if (!root) throw new Error('no case root configured; run bsim setup first (or set BSIM_CASES)');
  fs.mkdirSync(root, { recursive: true });
  const runDir = path.join(root, `case-${finalSlug}`);
  if (fs.existsSync(runDir)) throw new Error(`case already exists: ${runDir}`);

  const staging = fs.mkdtempSync(path.join(root, '.new-'));
  const bpPath = path.join(staging, 'BP.md');
  fs.writeFileSync(bpPath, bpText, { encoding: 'utf8', mode: 0o600 });
  let created = false;
  try {
    initRun({ runDir, bpPath, runType });
    created = true;
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
    if (!created) fs.rmSync(runDir, { recursive: true, force: true });
  }
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  return { casePath: runDir, runId: state.run_id, slug: finalSlug };
}
