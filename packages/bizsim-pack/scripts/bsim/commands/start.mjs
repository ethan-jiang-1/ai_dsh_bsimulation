import { spawn } from 'node:child_process';
import { optionalText, validateFlags } from '../args.mjs';
import {
  DEFAULT_PORT,
  DEFAULT_PROFILE,
  agentTeamOwnerConflict,
  dshInvocation,
  profileBundles,
  readSetup,
  resolveHome,
} from '../env.mjs';
import { resolveTarget } from '../workspace.mjs';

export const start = {
  usage: 'bsim start [--workspace <dir>] [--home <dir>] [--profile <name>] [--port <n>] [--dsh <path>] [--dry-run]',
  positionalMax: 0,
  flags: {
    workspace: { type: 'string', role: 'workspace' },
    home: { type: 'string' },
    profile: { type: 'string' },
    port: { type: 'string', allowNumber: true, missingMessage: '--port must be a TCP port' },
    dsh: { type: 'string' },
    'dry-run': { type: 'boolean' },
  },
  run({ flags }) {
    validateFlags(flags, start.flags);
    const profile = optionalText(flags, 'profile', DEFAULT_PROFILE);
    const port = flags.port === undefined ? DEFAULT_PORT : Number(flags.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--port must be a TCP port');
    if ((process.env.BSIM_CASES || '').trim() !== '') {
      throw new Error('BSIM_CASES was removed in 0.3.0; pass --workspace <project directory>');
    }
    const home = resolveHome(flags);
    let workspace = null;
    try {
      workspace = resolveTarget({
        explicit: typeof flags.workspace === 'string' ? flags.workspace : null,
        env: process.env.BSIM_WORKSPACE ?? null,
        record: readSetup(home, profile)?.workspace?.path ?? null,
      }).workspace ?? null;
    } catch (error) {
      if (flags.workspace !== undefined) throw error;
      process.stderr.write(`bsim: ${error.message}\n`);
    }
    // Refuse to launch a profile that carries both owners of the Agent Teams
    // rows. `doctor` and `setup` already say this, but a user who installed the
    // two bundles from the Plugins page never runs either before starting.
    if (agentTeamOwnerConflict(profileBundles(home, profile))) {
      throw new Error(`profile ${profile} selects both dsh-bizsim-pack and ${'@deepseek-ai/dsh-experimental-agent-team-profile'}; remove one bundle before starting, or run bsim doctor`);
    }
    const invocation = dshInvocation(flags);
    const args = [...invocation.args, '--profile', profile, '--port', String(port), '--no-open'];
    // The selected home must reach the child; otherwise dsh falls back to the
    // ambient/global home and boots a profile that the user did not select.
    const env = { ...process.env, DSH_HOME: home, ...(workspace ? { BSIM_WORKSPACE: workspace } : {}) };
    if (flags['dry-run'] === true) {
      process.stdout.write(`${JSON.stringify({ file: invocation.file, args, home, workspace, profile, port }, null, 2)}\n`);
      return 0;
    }
    const child = spawn(invocation.file, args, { stdio: 'inherit', env });
    for (const signal of /** @type {Array<'SIGINT' | 'SIGTERM'>} */ (['SIGINT', 'SIGTERM'])) {
      process.on(signal, () => {
        try {
          child.kill(signal);
        } catch {
          /* the child may have exited already */
        }
      });
    }
    child.on('exit', (code, signal) => {
      process.exitCode = signal ? 128 : (code ?? 0);
    });
    return new Promise((resolve) => {
      child.on('close', (code, signal) => resolve(signal ? 128 : (code ?? 0)));
    });
  },
};
