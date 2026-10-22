import { requireDir, statusOf } from '../args.mjs';
import { basisDigest } from '../../../src/lib/digest.mjs';
import { initRun } from '../../../src/lib/init.mjs';
import { appendCheckLog } from '../../../src/lib/ledger.mjs';
import { publishRun } from '../../../src/lib/publish.mjs';
import { PHASES, isTransitionAllowed, readState, writeCurrent, writeStateAtomic } from '../../../src/lib/state.mjs';
import { phaseGates, runGates } from '../../../src/lib/check.mjs';

export const init = {
  usage: 'bsim init <runDir> --bp <path> --type <quick_review|stress_test|decision_review>',
  run({ positional, flags }) {
    const state = initRun({ runDir: requireDir(positional[1]), bpPath: flags.bp, runType: flags.type });
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`);
    return 0;
  },
};

export const status = {
  usage: 'bsim status <runDir>',
  run({ positional }) {
    const runDir = requireDir(positional[1]);
    const state = readState(runDir);
    writeCurrent(runDir, state);
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`);
    return 0;
  },
};

export const advance = {
  usage: 'bsim advance <runDir> --to <phase>',
  run({ positional, flags }) {
    const runDir = requireDir(positional[1]);
    const state = readState(runDir);
    const target = flags.to;
    if (!PHASES.includes(target)) throw new Error(`unknown phase: ${target}`);
    if (!isTransitionAllowed(state.phase, target)) {
      throw new Error(`illegal transition: ${state.phase} -> ${target}`);
    }
    const gates = phaseGates(state.run_type, target);
    if (gates.length > 0) {
      const result = runGates(runDir, gates);
      if (!result.ok) {
        const failed = result.parts.filter((part) => !part.ok).map((part) => part.name).join(',');
        appendCheckLog(runDir, `advance:${target}`, false, `failed ${failed}: ${result.errors.join('; ')}`);
        throw new Error(`gates failed [${failed}]: ${result.errors.join('; ')}`);
      }
    }
    const next = { ...state, phase: target, status: target === 'reviewed' ? 'human_review_needed' : 'draft_by_agent' };
    if (target === 'simulated') next.basis_digest = basisDigest(runDir);
    next.updated_at = new Date().toISOString();
    next.revision = state.revision + 1;
    writeStateAtomic(runDir, next);
    writeCurrent(runDir, next);
    appendCheckLog(runDir, `advance:${target}`, true, gates.length ? `gates ${gates.join('+')} PASS` : 'no gate');
    process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`);
    return 0;
  },
};

export const publish = {
  usage: 'bsim publish <runDir>',
  run({ positional }) {
    const state = publishRun(requireDir(positional[1]));
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`);
    return 0;
  },
};
