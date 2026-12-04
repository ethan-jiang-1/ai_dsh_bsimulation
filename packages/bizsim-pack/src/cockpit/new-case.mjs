import path from 'node:path';
import { initRun } from '../lib/init.mjs';
import { resolveDeliveryLanguage } from '../lib/run-settings.mjs';
import { isDshDefaultWorkspace } from '../host/default-workspace.mjs';
import { assertWorkspace } from '../lib/workspace.mjs';
import { packRoot } from '../lib/paths.mjs';
import { readState } from '../lib/state.mjs';
import {
  assertCaseSlug,
  assertRunType,
  defaultCaseSlug,
  ensureRunsDir,
  runWithNewCaseReservation,
} from '../lib/case-create.mjs';

/** A manager-supplied BP stays small enough to read and quote. */
export const MAX_BP_BYTES = 1024 * 1024;

/**
 * Create one case from manager input and initialize it through `initRun`.
 * Host-only: the client never writes the case. On any failure the partially
 * created directory and the temporary BP are removed.
 * @param {{ question?: string, slug?: string, bpText?: string, runType?: string, language?: string, workspace?: string | null, home?: string | null }} [options]
 * @param {{ initRun?: Function }} [deps]
 */
export function createCase({ question, slug, bpText, runType = 'decision_review', language = undefined, workspace = null, home = undefined } = {}, deps = {}) {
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
  const trimmedWorkspace = workspace.trim();
  if (!path.isAbsolute(trimmedWorkspace)) {
    throw new Error('workspace must be an absolute path');
  }
  const explicitHome = typeof home === 'string' && home.trim() !== '' ? home.trim() : '';
  const rawHome = explicitHome || (process.env.DSH_HOME || process.env.BSIM_HOME || '').trim();
  const resolvedHome = rawHome === '' ? undefined : path.resolve(rawHome);
  if (isDshDefaultWorkspace(trimmedWorkspace, resolvedHome)) {
    throw Object.assign(
      new Error('DSH default workspace does not store BizSim cases; switch to a BizSim workspace first'),
      { code: 'dsh-default-workspace' },
    );
  }
  const resolved = assertWorkspace(path.resolve(trimmedWorkspace), {
    packRoot: packRoot(),
    home: resolvedHome,
  });
  // Same resolver as `bsim init`: an explicit value, then the interface locale
  // the cockpit recorded, then zh; no model-supplied guess.
  const delivery = resolveDeliveryLanguage({ workspace: resolved, explicit: language });
  const root = ensureRunsDir(resolved);
  const runDir = runWithNewCaseReservation(root, finalSlug, bpText, ({ runDir: reservedDir, bpPath }) => {
    initRunFn({
      runDir: reservedDir,
      bpPath,
      runType,
      language: delivery.language,
      languageSource: delivery.source,
      question,
    });
  });
  const state = readState(runDir);
  return { casePath: runDir, runId: state.run_id, slug: finalSlug };
}
