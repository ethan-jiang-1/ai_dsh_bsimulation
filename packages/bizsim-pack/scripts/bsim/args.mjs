import path from 'node:path';

export function parse(argv) {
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

export function requireDir(arg) {
  if (!arg) throw new Error('missing run directory');
  return path.resolve(arg);
}

export function statusOf(state) {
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
