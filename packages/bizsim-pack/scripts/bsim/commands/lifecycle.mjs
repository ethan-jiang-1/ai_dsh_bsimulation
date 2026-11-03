import fs from 'node:fs';
import path from 'node:path';
import { allowFlags, optionalText, requireDir, requireText, statusOf } from '../args.mjs';
import { assertAgentPack, checkAgentPack } from '../../../src/lib/gates/agent-pack.mjs';
import { basisDigest } from '../../../src/lib/digest.mjs';
import { initRun } from '../../../src/lib/init.mjs';
import { appendCheckLog, latestDecision, pendingBlockRequest } from '../../../src/lib/ledger.mjs';
import { describeManualDrift } from '../../../src/lib/manual.mjs';
import { publishRun } from '../../../src/lib/publish.mjs';
import { PHASES, isTransitionAllowed, mutateState, readState, withLock, writeCurrent } from '../../../src/lib/state.mjs';
import { phaseGates, runGates } from '../../../src/lib/check.mjs';
import { RUN_SET_MARKER, packRoot } from '../../../src/lib/paths.mjs';
import { assertWorkspace } from '../workspace.mjs';

function initSlug(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

export const init = {
  usage: 'bsim init --workspace <dir> [--slug <s>] --bp <path> --type <quick_review|stress_test|decision_review> [--question <text>]',
  run({ positional, flags }) {
    allowFlags(flags, ['workspace', 'slug', 'bp', 'type', 'question']);
    if (flags.workspace === undefined || String(flags.workspace).trim() === '') {
      throw new Error('missing --workspace <project dir>');
    }
    const home = (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim();
    const workspace = assertWorkspace(path.resolve(String(flags.workspace)), {
      packRoot: packRoot(),
      home: home === '' ? undefined : path.resolve(home),
    });
    // Validate every input before the first write: a usage typo must not leave
    // a run set (or a marker) in the user's project.
    const bpPath = path.resolve(requireText(flags, 'bp'));
    if (!fs.existsSync(bpPath) || !fs.statSync(bpPath).isFile()) throw new Error(`BP not found: ${bpPath}`);
    const runType = requireText(flags, 'type');
    if (!['quick_review', 'stress_test', 'decision_review'].includes(runType)) {
      throw new Error(`invalid run type: ${runType}; expected quick_review|stress_test|decision_review`);
    }
    const runs = path.join(workspace, 'runs');
    fs.mkdirSync(runs, { recursive: true, mode: 0o700 });
    const gitignore = path.join(runs, '.gitignore');
    if (!fs.existsSync(gitignore)) fs.writeFileSync(gitignore, '*\n', { encoding: 'utf8', mode: 0o600 });
    const marker = path.join(runs, RUN_SET_MARKER);
    if (!fs.existsSync(marker)) {
      // `packRoot()` already resolves the pack directory with `fileURLToPath`;
      // deriving it again from `import.meta.url.pathname` percent-encodes a path
      // with a space and breaks `bsim init` on a fresh run set.
      const pack = JSON.parse(fs.readFileSync(path.join(packRoot(), 'package.json'), 'utf8'));
      fs.writeFileSync(marker, `${JSON.stringify({ schema: 1, created_at: new Date().toISOString(), pack: { name: pack.name, version: pack.version } }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
    }
    const slug = optionalText(flags, 'slug', initSlug());
    if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(slug)) throw new Error('slug must match [a-z0-9][a-z0-9-]{0,40}');
    const runDir = path.join(runs, `case-${slug}`);
    if (fs.existsSync(runDir)) throw new Error(`case-${slug} already exists in ${runs}; choose another --slug`);
    const state = initRun({
      runDir,
      bpPath,
      runType,
      question: optionalText(flags, 'question', 'TBD in H0.'),
    });
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`);
    return 0;
  },
};

export const status = {
  usage: 'bsim status <runDir>',
  run({ positional, flags }) {
    allowFlags(flags, []);
    const runDir = requireDir(positional[1]);
    // Serialize with advance: a status that reads state before a commit and
    // writes CURRENT after it would publish a stale phase.
    const state = withLock(runDir, () => {
      const current = readState(runDir);
      writeCurrent(runDir, current);
      return current;
    });
    const pack = checkAgentPack(runDir);
    if (!pack.ok) {
      for (const error of pack.errors) process.stderr.write(`bsim: ${error}\n`);
    } else if (pack.note) {
      process.stderr.write(`bsim: ${pack.note}\n`);
    }
    if (state.phase !== 'closed') {
      const drift = describeManualDrift(runDir);
      if (drift) process.stderr.write(`bsim: ${drift}\n`);
    }
    const basename = path.basename(runDir);
    if (state.run_id !== basename) {
      process.stderr.write(`bsim: run directory renamed: basename ${basename}, state.run_id ${state.run_id}; no re-identification\n`);
    }
    const pending = pendingBlockRequest(runDir);
    if (pending) {
      process.stderr.write(`bsim: block requested: ${pending}; a human must record block_disposition block|resume|supersede\n`);
    }
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`);
    return 0;
  },
};

export const advance = {
  usage: 'bsim advance <runDir> --to <phase>',
  run({ positional, flags }) {
    allowFlags(flags, ['to']);
    const runDir = requireDir(positional[1]);
    const state = readState(runDir);
    assertAgentPack(runDir);
    const target = requireText(flags, 'to');
    if (!PHASES.includes(target)) throw new Error(`unknown phase: ${target}`);
    if (state.status === 'blocked') {
      const message = 'run is blocked; a human must record block_disposition resume first';
      appendCheckLog(runDir, `advance:${target}`, false, message);
      throw new Error(message);
    }
    if (state.status === 'superseded') throw new Error('run is superseded; it cannot advance');
    // Re-advancing to the current phase is allowed as an idempotent repair:
    // it re-runs the target gates and normalizes the derived status label
    // (e.g. a legacy `closed` run left at `draft_by_agent`).
    if (target !== state.phase && !isTransitionAllowed(state.phase, target)) {
      throw new Error(`illegal transition: ${state.phase} -> ${target}`);
    }
    // The explicit-H0-confirm boundary applies to every schema, including
    // legacy runs whose filtered gate set skips the frame gate.
    if (target === 'framed') {
      const decision = latestDecision(runDir, 'frame_run', ['intake']);
      if (decision?.option !== 'confirm') {
        const message = decision
          ? `latest frame_run option is ${decision.option}, not confirm`
          : 'no frame_run confirm at intake; the question stays pending';
        appendCheckLog(runDir, 'advance:framed', false, message);
        throw new Error(message);
      }
    }
    const gates = phaseGates(state.run_type, target, state.run_schema_version ?? 0);
    if (gates.length > 0) {
      const result = runGates(runDir, gates);
      if (!result.ok) {
        const failed = result.parts.filter((part) => !part.ok).map((part) => part.name).join(',');
        appendCheckLog(runDir, `advance:${target}`, false, `failed ${failed}: ${result.errors.join('; ')}`);
        throw new Error(`gates failed [${failed}]: ${result.errors.join('; ')}`);
      }
    }
    // The review gate proves a non-stop route exists; this transition check
    // proves the route matches the target and the run type.
    if (Number.isInteger(state.run_schema_version) && state.run_schema_version >= 3 && (target === 'candidates' || target === 'closed')) {
      const route = latestDecision(runDir, 'review_route', ['reviewed']);
      const fail = (message) => {
        appendCheckLog(runDir, `advance:${target}`, false, message);
        throw new Error(message);
      };
      if (target === 'candidates') {
        if (state.run_type !== 'decision_review') fail('candidates is only available for decision_review');
        if (route?.option !== 'candidates') fail(`review_route is ${route?.option ?? 'missing'}, not candidates`);
      } else if (route?.option === 'candidates') {
        if (!(state.phase === 'validated' && state.run_type === 'decision_review')) {
          fail('review_route candidates can close only after a validated decision_review');
        }
      } else if (route?.option !== 'finalize') {
        fail(`review_route is ${route?.option ?? 'missing'}, not finalize`);
      }
    }
    const next = mutateState(runDir, (draft) => {
      draft.phase = target;
      draft.status = target === 'closed' ? 'closed_unpublished' : target === 'reviewed' ? 'human_review_needed' : 'draft_by_agent';
      if (target === 'simulated') draft.basis_digest = basisDigest(runDir);
    });
    appendCheckLog(runDir, `advance:${target}`, true, gates.length ? `gates ${gates.join('+')} PASS` : 'no gate');
    process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`);
    return 0;
  },
};

export const publish = {
  usage: 'bsim publish <runDir>',
  run({ positional, flags }) {
    allowFlags(flags, []);
    const runDir = requireDir(positional[1]);
    assertAgentPack(runDir);
    const current = readState(runDir);
    if (current.status === 'blocked' || current.status === 'superseded') {
      throw new Error(`cannot publish a ${current.status} run`);
    }
    const state = publishRun(runDir);
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`);
    return 0;
  },
};
