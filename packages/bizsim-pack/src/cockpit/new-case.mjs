import fs from 'node:fs';
import path from 'node:path';
import { initRun } from '../lib/init.mjs';
import { resolveDeliveryLanguage } from '../lib/run-settings.mjs';
import { assertWorkspace } from '../lib/workspace.mjs';
import { packRoot } from '../lib/paths.mjs';
import {
  assertCaseSlug,
  assertRunType,
  defaultCaseSlug,
  ensureRunsDir,
} from '../lib/case-create.mjs';

/** A manager-supplied BP stays small enough to read and quote. */
export const MAX_BP_BYTES = 1024 * 1024;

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
 * Create one case from manager input and initialize it through `initRun`.
 * Host-only: the client never writes the case. On any failure the partially
 * created directory and the temporary BP are removed.
 * @param {{ question?: string, slug?: string, bpText?: string, runType?: string, language?: string, workspace?: string | null }} [options]
 * @param {{ initRun?: Function }} [deps]
 */
export function createCase({ question, slug, bpText, runType = 'decision_review', language = undefined, workspace = null } = {}, deps = {}) {
  const initRunFn = deps.initRun ?? initRun;
  // The question's shape is validated before `ensureRunsDir` writes anything:
  // a refused create leaves a fresh workspace unchanged (the CLI does the same
  // pre-validation for `bsim init`).
  if (typeof question !== 'string' || question.trim() === '' || /[\r\n]/.test(question)) {
    throw new Error('question must be a non-empty single line');
  }
  if (typeof bpText !== 'string' || bpText.trim() === '') {
    throw new Error('missing BP text');
  }
  if (Buffer.byteLength(bpText, 'utf8') > MAX_BP_BYTES) {
    throw new Error(`BP is larger than ${MAX_BP_BYTES} bytes`);
  }
  assertRunType(runType);
  const finalSlug = (slug === undefined || slug === null || String(slug).trim() === '') ? defaultCaseSlug() : String(slug).trim();
  assertCaseSlug(finalSlug);
  if (typeof workspace !== 'string' || workspace.trim() === '') {
    throw new Error('workspace is required; pass the user project directory');
  }
  const rawHome = (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim();
  const resolved = assertWorkspace(path.resolve(workspace), {
    packRoot: packRoot(),
    home: rawHome === '' ? undefined : path.resolve(rawHome),
  });
  // Same resolver as `bsim init`: an explicit value, then the interface locale
  // the cockpit recorded, then zh; no model-supplied guess.
  const delivery = resolveDeliveryLanguage({ workspace: resolved, explicit: language });
  const root = ensureRunsDir(resolved);
  const runDir = path.join(root, `case-${finalSlug}`);

  // Single-point claim: the marker file is created atomically (wx) BEFORE the
  // directory, so there is no window between "claimed" and "visible". A live
  // creator's marker rejects a concurrent loser outright regardless of load
  // (pid liveness, not wall clock). A dead creator's marker, or no marker at
  // all (pre-marker residue), allows reclaiming an empty, stateless directory.
  // A directory with files is a committed case and is never touched.
  const claimMarker = path.join(root, `.new-${finalSlug}.claim`);
  let ownsMarker = false;
  let claimed = false;
  let staging = null;
  try {
    try {
      fs.writeFileSync(claimMarker, `${process.pid}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      ownsMarker = true;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (markerOwnerAlive(claimMarker)) {
        throw new Error(`case already exists: ${runDir}`);
      }
      // Reclaim a dead creator's marker so a further loser sees a live owner.
      fs.rmSync(claimMarker, { force: true });
      fs.writeFileSync(claimMarker, `${process.pid}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      ownsMarker = true;
    }
    try {
      fs.mkdirSync(runDir, { recursive: false });
      claimed = true;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const residue = fs.readdirSync(runDir);
      if (residue.length > 0) throw new Error(`case already exists: ${runDir}`);
      claimed = true;
    }

    staging = fs.mkdtempSync(path.join(root, `.new-`));
    const bpPath = path.join(staging, 'BP.md');
    fs.writeFileSync(bpPath, bpText, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    let created = false;
    try {
      initRunFn({ runDir, bpPath, runType, language: delivery.language, languageSource: delivery.source, question });
      created = true;
    } finally {
      fs.rmSync(staging, { recursive: true, force: true });
      staging = null;
      // Ownership-safe cleanup: this request removes only its own empty
      // reservation. A non-empty directory is a committed case (or real data)
      // and is never deleted here.
      if (!created && claimed && fs.existsSync(runDir) && fs.readdirSync(runDir).length === 0) {
        fs.rmdirSync(runDir);
      }
    }
  } finally {
    if (staging) fs.rmSync(staging, { recursive: true, force: true });
    // Remove only this request's reservation. A live creator's marker throws
    // before `ownsMarker` is set, so a concurrent loser cannot steal it.
    if (ownsMarker) fs.rmSync(claimMarker, { force: true });
  }
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  return { casePath: runDir, runId: state.run_id, slug: finalSlug };
}
