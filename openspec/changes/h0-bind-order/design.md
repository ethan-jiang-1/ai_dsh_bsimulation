# Design

## Context

`attachSession` proves a session belongs to a run by requiring
`summary.workingDirectory === run`. A fresh session created on the project
workspace has only `session.cwd`; the working directory changes when the Lead
uses DSH's `working_directory` tool. The `start` skill's step 6 called
`bsim session` before any such change, so the prescribed command failed. The
client cannot bind first: it waits for `state.session_id`, which only
`bsim session` writes.

## Goals / Non-Goals

- Goal: the H0 creation sequence works from a fresh session without reading
  source or inventing a recovery path.
- Goal: the session working directory is the run before the bind, so the
  trace/publish proof remains meaningful.
- Non-goal: accepting a workspace-cwd session with no working-directory change
  (that would weaken the proof for every existing run).
- Non-goal: changing the client bind predicate or adding a second session field.

## Decisions

1. **The Lead sets the working directory with the public tool.** The live run
   used the `working_directory` tool; the skill now names that step and places it
   before `bsim session`. This is the same public service `enterSession` uses.
2. **The bind command runs from the run or names it.** `bsim session <run>` from
   the project still works after the cwd change; `./bin/bsim session .` from the
   run is the shorter form the live model used.
3. **`attachSession` is unchanged.** It still refuses a session without the
   working-directory proof; the skill now satisfies the proof instead of
   bypassing it.
4. **The client bind is unchanged.** It still finds the run by
   `state.session_id`; the Lead records that id after the cwd change.

## Alternatives

- **Relax `attachSession` for fresh runs**: would let a workspace session claim
  a run without the cwd proof, weakening trace/publish evidence for every caller.
- **Let the client bind first by run path**: the client does not know the run
  path before `state.session_id`; a new pre-bind marker would be a second source.
- **Keep the recovery to source-reading**: not a product procedure; a weaker
  model stops at intake.

## Risks / Trade-offs

- **Switching cwd before the frame**: subsequent skill steps use the run path or
  `./bin/bsim`; the live run completed framed after the switch.
- **A model that skips the working-directory tool**: still fails at
  `bsim session`; the skill now names the step explicitly. The failure is
  visible, not silent.
- **The client bind happens after the session id**: unchanged from D119.

## Migration Plan

- No data migration. Existing runs/sessions keep their recorded working
  directories.
- A fresh H0 created after the skill change sets the cwd before the bind; no
  state/schema change.
