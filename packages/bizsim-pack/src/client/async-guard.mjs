// Client module: async-guard.js.

// One latest-wins/generation controller for the client's four async surfaces
// (`useProjection`, `useProcess`, `useCases`, `settings`). A surface owns one
// generation counter (a reset bumps it) and each entry owns one sequence counter
// (a request bumps it). A token is current only while both still match, so a
// stale response, a late failure, or a response from before a reset never writes
// state.

export function createGeneration() {
  return { value: 0 };
}

export function bump(generation) {
  generation.value += 1;
}

export function begin(seq, generation) {
  seq.value += 1;
  return { seq: seq.value, generation: generation.value };
}

export function isCurrent(seq, generation, token) {
  return token !== null
    && token.seq === seq.value
    && token.generation === generation.value;
}
