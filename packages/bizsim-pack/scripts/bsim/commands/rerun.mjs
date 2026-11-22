import fs from 'node:fs';
import path from 'node:path';
import { requireDir, requireText, statusOf, validateFlags } from '../args.mjs';
import { assertAgentPack } from '../../../src/lib/gates/agent-pack.mjs';
import { appendCheckLog, appendJournal } from '../../../src/lib/ledger.mjs';
import { templateDir } from '../../../src/lib/paths.mjs';
import { mutateState, readState, withLock } from '../../../src/lib/state.mjs';

const ARCHIVE_DIRS = ['assessment', 'candidates', 'pev', 'panel', 'work', 'scenarios', 'deliverables', 'decisions'];

export const rerun = {
  usage: 'bsim rerun <runDir> --reason <text>',
  positionalMax: 1,
  flags: {
    reason: { type: 'string' },
  },
  run({ positional, flags }) {
    validateFlags(flags, rerun.flags);
    const runDir = requireDir(positional[1]);
    const reason = requireText(flags, 'reason');
    assertAgentPack(runDir);
    return withLock(runDir, () => {
      const state = readState(runDir);
      if (!Number.isInteger(state.run_schema_version) || state.run_schema_version < 4) {
        throw new Error('rerun requires a v4+ run; start a new run for a legacy bundle');
      }
      if (!['simulated', 'reviewed', 'validated'].includes(state.phase)) {
        throw new Error(`rerun is allowed at simulated|reviewed|validated (current: ${state.phase})`);
      }
      if (state.status === 'blocked' || state.status === 'superseded') {
        throw new Error(`cannot rerun a ${state.status} run; resolve the control state first`);
      }
      const old = state.iteration;
      const history = path.join(runDir, 'history', `iter-${old}`);
      fs.mkdirSync(history, { recursive: true });
      for (const name of ARCHIVE_DIRS) {
        const source = path.join(runDir, name);
        if (!fs.existsSync(source)) continue;
        fs.renameSync(source, path.join(history, name));
      }
      for (const name of ARCHIVE_DIRS) {
        const source = path.join(templateDir(), name);
        if (!fs.existsSync(source)) continue;
        fs.cpSync(source, path.join(runDir, name), { recursive: true, force: true });
      }
      const next = mutateState(runDir, (draft) => {
        draft.iteration = old + 1;
        draft.phase = 'basis';
        draft.status = 'draft_by_agent';
        draft.basis_digest = null;
        draft.active_candidate = null;
        draft.active_decision = null;
        // A new iteration starts a new comparison; the old round never carries over.
        draft.comparison_round = 0;
      });
      appendJournal(runDir, 'lead', `Rerun from iteration ${old}: ${reason}`);
      appendCheckLog(runDir, `rerun:iter-${old}`, true, `reason=${reason}; archived history/iter-${old}`);
      process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`);
      return 0;
    });
  },
};
