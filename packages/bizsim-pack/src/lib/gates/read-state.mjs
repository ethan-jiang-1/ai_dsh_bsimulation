import { readState } from '../state.mjs';

/** One state read for the gates: `{ state }` or a gate-shaped `{ error }`. */
export function readRunState(runDir) {
  try {
    return { state: readState(runDir) };
  } catch (error) {
    return { error: `state: ${error.message}` };
  }
}
