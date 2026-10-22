import { requireDir, statusOf } from '../args.mjs';
import { appendDecision, appendFeedback } from '../../../src/lib/ledger.mjs';
import { attachSession, traceRun, writeTrace } from '../../../src/lib/trace.mjs';

export const decide = {
  usage: 'bsim decide <runDir> --type <frame_run|review_route|candidate_selection|candidate_disposition> --option <option> [--candidate <id>] [--owner human|operator] [--note <text>]',
  run({ positional, flags }) {
    const id = appendDecision(requireDir(positional[1]), {
      type: flags.type,
      option: flags.option,
      candidate: flags.candidate ?? 'none',
      owner: flags.owner ?? 'human',
      note: flags.note ?? '',
    });
    process.stdout.write(`${id}\n`);
    return 0;
  },
};

export const session = {
  usage: 'bsim session <runDir> --id <sessionId>',
  run({ positional, flags }) {
    const state = attachSession(requireDir(positional[1]), flags.id);
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`);
    return 0;
  },
};

export const feedback = {
  usage: 'bsim feedback <runDir> --text <text> [--source human|system] [--disposition <state>] [--evidence <ref>]',
  run({ positional, flags }) {
    const row = appendFeedback(requireDir(positional[1]), {
      source: flags.source ?? 'human',
      text: flags.text,
      disposition: flags.disposition ?? 'pending',
      evidence: flags.evidence ?? '',
    });
    process.stdout.write(row);
    return 0;
  },
};

export const trace = {
  usage: 'bsim trace <runDir> [--write]',
  run({ positional, flags }) {
    const runDir = requireDir(positional[1]);
    if (flags.write) {
      process.stdout.write(`wrote ${writeTrace(runDir)}\n`);
    } else {
      process.stdout.write(`${traceRun(runDir)}\n`);
    }
    return 0;
  },
};
