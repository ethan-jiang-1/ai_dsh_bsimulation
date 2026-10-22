import { allowFlags, optionalText, requireDir, requireText, statusOf } from '../args.mjs';
import { appendDecision, appendFeedback } from '../../../src/lib/ledger.mjs';
import { attachSession, traceFacts, traceRun, writeTrace } from '../../../src/lib/trace.mjs';

export const decide = {
  usage: 'bsim decide <runDir> --type <frame_run|review_route|candidate_selection|candidate_disposition> --option <option> [--candidate <id>] [--owner human|operator] [--note <text>]',
  run({ positional, flags }) {
    allowFlags(flags, ['type', 'option', 'candidate', 'owner', 'note']);
    const id = appendDecision(requireDir(positional[1]), {
      type: requireText(flags, 'type'),
      option: requireText(flags, 'option'),
      candidate: optionalText(flags, 'candidate', 'none'),
      owner: optionalText(flags, 'owner', 'human'),
      note: optionalText(flags, 'note', ''),
    });
    process.stdout.write(`${id}\n`);
    return 0;
  },
};

export const session = {
  usage: 'bsim session <runDir> --id <sessionId>',
  run({ positional, flags }) {
    allowFlags(flags, ['id']);
    const state = attachSession(requireDir(positional[1]), requireText(flags, 'id'));
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`);
    return 0;
  },
};

export const feedback = {
  usage: 'bsim feedback <runDir> --text <text> [--source human|system] [--disposition <state>] [--evidence <ref>]',
  run({ positional, flags }) {
    allowFlags(flags, ['text', 'source', 'disposition', 'evidence']);
    const row = appendFeedback(requireDir(positional[1]), {
      source: optionalText(flags, 'source', 'human'),
      text: requireText(flags, 'text'),
      disposition: optionalText(flags, 'disposition', 'pending'),
      evidence: optionalText(flags, 'evidence', ''),
    });
    process.stdout.write(row);
    return 0;
  },
};

export const trace = {
  usage: 'bsim trace <runDir> [--write] [--json]',
  run({ positional, flags }) {
    allowFlags(flags, ['write', 'json']);
    const runDir = requireDir(positional[1]);
    if (flags.write) {
      process.stdout.write(`wrote ${writeTrace(runDir)}\n`);
    } else if (flags.json) {
      process.stdout.write(`${JSON.stringify(traceFacts(runDir), null, 2)}\n`);
    } else {
      process.stdout.write(`${traceRun(runDir)}\n`);
    }
    return 0;
  },
};
