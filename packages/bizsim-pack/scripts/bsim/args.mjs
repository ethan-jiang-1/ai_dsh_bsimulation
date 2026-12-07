import path from 'node:path';

function allowedList(schema) {
  return Object.entries(schema)
    .filter(([, spec]) => spec.type !== 'removed')
    .map(([key]) => `--${key}`)
    .join(', ') || 'none';
}

function unknownFlagsError(unknown, schema) {
  return new Error(`unknown flag(s): ${unknown.map((key) => `--${key}`).join(', ')}; allowed: ${allowedList(schema)}`);
}

function missingValueError(key, spec) {
  return new Error(spec.missingMessage ?? `missing --${key} <value>`);
}

/**
 * Parse command argv (after the command/subcommand name) against its declared
 * flag schema. Every registered command owns its boolean, valued, and removed
 * flags here — no global boolean list can drift from a command definition.
 * @param {readonly string[]} argv
 * @param {Readonly<Record<string, any>>} [schema]
 * @returns {{ positional: string[], flags: Record<string, string | boolean | undefined> }}
 */
export function parseCommand(argv, schema = {}) {
  /** @type {string[]} */
  const positional = [];
  /** @type {Record<string, string | boolean | undefined>} */
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const key = arg.slice(2);
    if (!Object.hasOwn(schema, key)) {
      throw unknownFlagsError([key], schema);
    }
    const spec = schema[key];
    if (spec.type === 'removed') {
      throw new Error(spec.message);
    }
    if (spec.type === 'boolean') {
      flags[key] = true;
      continue;
    }
    const next = argv[i + 1];
    const isKnownFlag = next !== undefined && next.startsWith('--') && Object.hasOwn(schema, next.slice(2));
    if (next === undefined || next.trim() === '' || isKnownFlag) {
      throw missingValueError(key, spec);
    }
    flags[key] = next;
    i += 1;
  }
  return { positional, flags };
}

/**
 * Validate a flags object against the command's declared schema. Enforces the
 * same contract for direct `command.run({ positional, flags })` callers.
 */
export function validateFlags(flags = {}, schema = {}) {
  const unknown = Object.keys(flags).filter((key) => !Object.hasOwn(schema, key));
  if (unknown.length > 0) throw unknownFlagsError(unknown, schema);
  for (const [key, value] of Object.entries(flags)) {
    if (value === undefined) continue;
    const spec = schema[key];
    if (spec.type === 'removed') throw new Error(spec.message);
    if (spec.type === 'boolean') {
      if (typeof value !== 'boolean') throw new Error(`--${key} takes no value`);
      continue;
    }
    if (typeof value === 'boolean') throw missingValueError(key, spec);
    if (typeof value === 'number') {
      if (!spec.allowNumber) throw missingValueError(key, spec);
      continue;
    }
    if (typeof value !== 'string' || value.trim() === '') {
      throw missingValueError(key, spec);
    }
  }
  return flags;
}

/**
 * Reject a positional argument the command does not take. A misplaced target
 * (for example `bsim clean <home>`) must be an error: dropping it would let the
 * command act on its ambient default instead of the path the caller named.
 */
export function assertPositionalLimit(commandName, positional, max) {
  const taken = positional.length - 1;
  if (Number.isInteger(max) && taken > max) {
    const extra = positional.slice(1 + max);
    throw new Error(
      `unexpected argument for bsim ${commandName}: ${extra.join(' ')}`
      + `${max === 0 ? ' (the command takes no positional argument)' : ` (takes ${max})`}`,
    );
  }
  return positional;
}

export function requireDir(arg) {
  if (!arg) throw new Error('missing run directory');
  return path.resolve(arg);
}

/** A flag that must carry a non-empty string value. */
export function requireText(flags, name, missingMessage) {
  const value = flags[name];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(missingMessage ?? `missing --${name} <value>`);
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
