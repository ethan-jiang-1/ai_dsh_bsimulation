import fs from 'node:fs';
import path from 'node:path';
import { initRun } from '../lib/init.mjs';
import { assertWorkspace } from '../../scripts/bsim/workspace.mjs';
import { readSetup } from '../../scripts/bsim/env.mjs';

/** A manager-supplied BP stays small enough to read and quote. */
export const MAX_BP_BYTES = 1024 * 1024;
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,40}$/;
const RUN_TYPES = ['quick_review', 'stress_test', 'decision_review'];

function defaultSlug(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

/** True when the marker's recorded creator process is still alive. */
function markerOwnerAlive(markerPath) {
  let pid = Number.NaN;
  try {
    pid = Number.parseInt(fs.readFileSync(markerPath, 'utf8').trim(), 10);
  } catch {
    return false;
  }
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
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
export function createCase({ question, slug, bpText, runType = 'decision_review', workspace = null } = {}, deps = {}) {
  const initRunFn = deps.initRun ?? initRun;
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
  let root;
  if (workspace !== null && workspace !== undefined) {
    if (typeof workspace !== 'string' || workspace.trim() === '') throw new Error('workspace must be a directory path');
    const rawHome = (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim();
    const resolved = assertWorkspace(path.resolve(workspace), { home: rawHome === '' ? undefined : path.resolve(rawHome) });
    root = path.join(resolved, 'runs');
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    const gitignore = path.join(root, '.gitignore');
    if (!fs.existsSync(gitignore)) fs.writeFileSync(gitignore, '*\n', { encoding: 'utf8', mode: 0o600 });
  } else {
    root = resolveCaseRoot();
  }
  if (!root) throw new Error('no workspace configured; pass workspace, run bsim setup --workspace first, or set BSIM_CASES');
  fs.mkdirSync(root, { recursive: true });
  const runDir = path.join(root, `case-${finalSlug}`);

  // Single-point claim: the marker file is created atomically (wx) BEFORE the
  // directory, so there is no window between "claimed" and "visible". A live
  // creator's marker rejects a concurrent loser outright regardless of load
  // (pid liveness, not wall clock). A dead creator's marker, or no marker at
  // all (pre-marker residue), allows reclaiming an empty, stateless directory.
  // A directory with files is a committed case and is never touched.
  const claimMarker = path.join(root, `.new-${finalSlug}.claim`);
  try {
    fs.writeFileSync(claimMarker, `${process.pid}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    if (markerOwnerAlive(claimMarker)) {
      throw new Error(`case already exists: ${runDir}`);
    }
  }
  // Renew a reclaimed marker so a further loser sees a live owner.
  fs.writeFileSync(claimMarker, `${process.pid}\n`, { encoding: 'utf8', mode: 0o600 });
  let claimed = false;
  try {
    fs.mkdirSync(runDir, { recursive: false });
    claimed = true;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const residue = fs.readdirSync(runDir);
    if (residue.length > 0) throw new Error(`case already exists: ${runDir}`);
    claimed = true;
  }

  const staging = fs.mkdtempSync(path.join(root, `.new-`));
  const bpPath = path.join(staging, 'BP.md');
  fs.writeFileSync(bpPath, bpText, { encoding: 'utf8', mode: 0o600 });
  let created = false;
  try {
    initRunFn({ runDir, bpPath, runType, question });
    created = true;
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
    // Ownership-safe cleanup: this request removes only its own reservation.
    // A non-empty directory is a committed case from another request (or real
    // data) and is never deleted here.
    if (!created && claimed && fs.existsSync(runDir) && fs.readdirSync(runDir).length === 0) {
      fs.rmdirSync(runDir);
    }
    fs.rmSync(claimMarker, { force: true });
  }
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  return { casePath: runDir, runId: state.run_id, slug: finalSlug };
}
