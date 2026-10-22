#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { readState, isTransitionAllowed, PHASES, writeCurrent, writeStateAtomic } from '../../src/lib/state.mjs';
import { basisDigest } from '../../src/lib/digest.mjs';
import { initRun } from '../../src/lib/init.mjs';
import { appendCheckLog, appendDecision, appendFeedback } from '../../src/lib/ledger.mjs';
import { publishRun } from '../../src/lib/publish.mjs';
import { attachSession, traceRun, writeTrace } from '../../src/lib/trace.mjs';
import { GATES, phaseGates, runGate, runGates } from '../../src/lib/check.mjs';

const HELP = `bsim — BizSim run CLI

Usage:
  bsim init <runDir> --bp <path> --type <quick_review|stress_test|decision_review>
  bsim status <runDir>
  bsim check <runDir> --gate <${GATES.join('|')}>
  bsim advance <runDir> --to <phase>
  bsim decide <runDir> --type <frame_run|review_route|candidate_selection|candidate_disposition> --option <option> [--candidate <id>] [--owner human|operator] [--note <text>]
  bsim session <runDir> --id <sessionId>
  bsim feedback <runDir> --text <text> [--source human|system] [--disposition <state>] [--evidence <ref>]
  bsim trace <runDir> [--write]
  bsim publish <runDir>

The CLI is the only writer of state.json. Checkers are read-only.
`;

function parse(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i += 1;
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function requireDir(arg) {
  if (!arg) throw new Error('missing run directory');
  return path.resolve(arg);
}

function statusOf(state) {
  return {
    run_id: state.run_id,
    run_type: state.run_type,
    phase: state.phase,
    status: state.status,
    iteration: state.iteration,
    revision: state.revision,
    active_decision: state.active_decision,
    active_candidate: state.active_candidate,
    session_id: state.session_id,
  };
}

function main() {
  const { positional, flags } = parse(process.argv.slice(2));
  const command = positional[0];
  if (!command || command === 'help' || flags.help) {
    process.stdout.write(HELP);
    return 0;
  }

  if (command === 'init') {
    const runDir = requireDir(positional[1]);
    const state = initRun({
      runDir,
      bpPath: flags.bp,
      runType: flags.type,
    });
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`);
    return 0;
  }

  if (command === 'status') {
    const runDir = requireDir(positional[1]);
    const state = readState(runDir);
    writeCurrent(runDir, state);
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`);
    return 0;
  }

  if (command === 'check') {
    const runDir = requireDir(positional[1]);
    const gate = flags.gate ?? 'structure';
    const result = runGate(runDir, gate);
    if (result.ok) {
      process.stdout.write(`PASS ${gate}\n`);
      return 0;
    }
    process.stdout.write(`FAIL ${gate}\n`);
    for (const error of result.errors) process.stdout.write(`  - ${error}\n`);
    return 1;
  }

  if (command === 'advance') {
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
  }

  if (command === 'decide') {
    const runDir = requireDir(positional[1]);
    const id = appendDecision(runDir, {
      type: flags.type,
      option: flags.option,
      candidate: flags.candidate ?? 'none',
      owner: flags.owner ?? 'human',
      note: flags.note ?? '',
    });
    process.stdout.write(`${id}\n`);
    return 0;
  }

  if (command === 'session') {
    const runDir = requireDir(positional[1]);
    const state = attachSession(runDir, flags.id);
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`);
    return 0;
  }

  if (command === 'feedback') {
    const runDir = requireDir(positional[1]);
    const row = appendFeedback(runDir, {
      source: flags.source ?? 'human',
      text: flags.text,
      disposition: flags.disposition ?? 'pending',
      evidence: flags.evidence ?? '',
    });
    process.stdout.write(row);
    return 0;
  }

  if (command === 'trace') {
    const runDir = requireDir(positional[1]);
    if (flags.write) {
      const file = writeTrace(runDir);
      process.stdout.write(`wrote ${file}\n`);
    } else {
      process.stdout.write(`${traceRun(runDir)}\n`);
    }
    return 0;
  }

  if (command === 'publish') {
    const runDir = requireDir(positional[1]);
    const state = publishRun(runDir);
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`);
    return 0;
  }

  throw new Error(`unknown command: ${command}`);
}

try {
  const code = main();
  process.exitCode = code;
} catch (error) {
  process.stderr.write(`bsim: ${error.message}\n`);
  process.exitCode = 2;
}
