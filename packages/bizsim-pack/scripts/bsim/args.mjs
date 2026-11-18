import path from 'node:path';

/** Flags that never carry a value; a valueless form must not eat a positional. */
export const BOOLEAN_FLAGS = new Set([
  'move', 'yes', 'json', 'force', 'create', 'allow-global', 'no-port', 'no-history',
  'authorize-candidates', 'dry-run', 'legacy-rows', 'orphans', 'write', 'no-open',
  'install', 'link', 'from-tarball', 'profile-mode', 'confine-workspace', 'data',
]);

export function parse(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (BOOLEAN_FLAGS.has(key) || !next || next.startsWith('--')) {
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

export function requireDir(arg) {
  if (!arg) throw new Error('missing run directory');
  return path.resolve(arg);
}

/** A flag that must carry a value; `--flag` at the end parses as `true`. */
export function requireText(flags, name) {
  const value = flags[name];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`missing --${name} <value>`);
  }
  return value;
}

export function optionalText(flags, name, fallback) {
  const value = flags[name];
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`missing --${name} <value>`);
  }
  return value;
}

/** Reject typos instead of silently ignoring an unknown flag. */
export function allowFlags(flags, allowed) {
  const unknown = Object.keys(flags).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw new Error(`unknown flag(s): ${unknown.map((key) => `--${key}`).join(', ')}; allowed: ${allowed.map((key) => `--${key}`).join(', ') || 'none'}`);
  }
}

export function statusOf(state) {
  return {
    run_id: state.run_id,
    run_type: state.run_type,
    language: state.language ?? 'zh',
    phase: state.phase,
    status: state.status,
    run_schema_version: state.run_schema_version ?? null,
    agent_pack: state.agent_pack ?? null,
    pack_accept: state.pack_accept ?? null,
    iteration: state.iteration,
    revision: state.revision,
    active_decision: state.active_decision,
    active_candidate: state.active_candidate,
    session_id: state.session_id,
  };
}
