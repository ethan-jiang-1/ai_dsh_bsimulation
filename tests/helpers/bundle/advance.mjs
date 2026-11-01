import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.mjs';
import { latestDecision } from '../../../packages/bizsim-pack/src/lib/ledger.mjs';
import { BP, bsim } from './env.mjs';
import { writeBasis } from './basis.mjs';
import { writeAssessment, writeScenarios } from './assessment.mjs';
import { confirmFrame } from './frame.mjs';
import { syncEvidenceHeaders } from './final.mjs';

/** Everything a `reviewed` advance needs: Basis, assessment row, scenarios. */
export function seedReviewed(runDir) {
  writeBasis(runDir);
  writeAssessment(runDir);
  writeScenarios(runDir);
}

/** Temp run bundle created through the real CLI `init` (optionally seeded). */
export function initViaCli(type = 'quick_review', { seed = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cli-'));
  const workspace = path.join(root, 'project');
  fs.mkdirSync(workspace, { recursive: true });
  const init = bsim(['init', '--workspace', workspace, '--slug', 'run', '--bp', BP, '--type', type]);
  if (init.status !== 0) throw new Error(`init failed: ${init.stderr}`);
  const runDir = path.join(workspace, 'runs', 'case-run');
  if (seed) seedReviewed(runDir);
  return runDir;
}

/** Advance through the CLI, seeding the human decisions a happy path needs. */
export function advanceViaCli(runDir, phases) {
  for (const phase of phases) {
    if (phase === 'framed') confirmFrame(runDir);
    if (phase === 'simulated') {
      const result = bsim(['decide', runDir, '--type', 'basis_authorize', '--option', 'approve', '--digest', basisDigest(runDir), '--owner', 'operator']);
      if (result.status !== 0) throw new Error(`basis_authorize: ${result.stderr}`);
    }
    if (phase === 'candidates') {
      const result = bsim(['decide', runDir, '--type', 'review_route', '--option', 'candidates', '--owner', 'operator']);
      if (result.status !== 0) throw new Error(`review_route: ${result.stderr}`);
    }
    if (phase === 'closed') {
      const route = latestDecision(runDir, 'review_route', ['reviewed']);
      const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
      const candidateClose = route?.option === 'candidates' && state.phase === 'validated' && state.run_type === 'decision_review';
      if (!candidateClose) {
        const result = bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator']);
        if (result.status !== 0) throw new Error(`review_route: ${result.stderr}`);
      }
    }
    syncEvidenceHeaders(runDir);
    const result = bsim(['advance', runDir, '--to', phase]);
    if (result.status !== 0) throw new Error(`${phase}: ${result.stderr}`);
  }
  return runDir;
}
