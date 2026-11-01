# Design

## Context

Change 1 moved the session to the project workspace and bound the run. The path
and evidence layers still have the old model: `runs.mjs` has a private resolver
that prefers `BSIM_CASES` and `casesRoot`; `new-case.mjs` falls back to the same
legacy root; `start.mjs` swallows resolution errors; `trace.mjs` and
`run-gates` require `session.cwd == run`; the profile smoke creates a case with
`--data` and positional `init`. The result is a product whose page uses the new
identity while its CLI and `pnpm verify` still certify the old one.

## Goals / Non-Goals

- Goal: one resolver for `list/index/doctor/start`, with the same order and the
  same fail-closed message.
- Goal: no legacy `BSIM_CASES`/`--data`/`casesRoot` path; removed flags fail
  with the replacement command.
- Goal: trace provenance = project workspace header + run working directory;
  cwd-is-run is a legacy error.
- Goal: release smoke exercises the new model, not the old one.
- Non-goal: profile install read-back, README/manual/data card/pack rename
  (change 3); run protocol/gate/PEV semantics beyond the trace requirement.

## Decisions

1. **One resolver**: `scripts/bsim/workspace.mjs#resolveTarget` is used by
   `list/index/doctor/start`. The private `resolveCasesRoot` in `runs.mjs` is
   deleted. The order is explicit flag → `BSIM_WORKSPACE` → setup record
   `workspace.path` → nearest ancestor whose `runs/` qualifies → fail.
2. **Legacy flags are errors, not aliases**: `BSIM_CASES` and `--data` produce
   "removed in 0.3.0; use --workspace"; a recorded `casesRoot` is reported and
   not used. This is a breaking release, approved by the user.
3. **Create route**: `createCase` throws when `workspace` is missing; the route
   returns 400. No default root, no `BSIM_CASES`.
4. **Trace provenance**: read the `session` event `cwd` (workspace) and the
   `working-directory/change` `cwd` (run). Accept only when both match; reject
   cwd-is-run with a migration message. `state.session_id` is still written only
   by `bsim session`.
5. **Start**: add `--home`; resolution failures are printed; an explicit
   `--workspace` failure is fatal, a record/env failure only warns and the page
   can ask.
6. **Release smoke**: use `bsim setup --workspace` and
   `init --workspace`; keep a small `removed-flags` test for the old path.

## Alternatives

- **Keep `BSIM_CASES` as a read-only alias**: preserves a second discovery
  contract and the old data model. Rejected by the user's "no compatibility".
- **Keep `resolveCasesRoot` and add a flag**: three resolvers remain. Rejected.
- **Accept both cwd=run and workspace+working-dir in the trace gate**: the gate
  would pass sessions the new model cannot reproduce; rejected. A legacy error
  is clearer.
- **Let `start` fail without a workspace**: contradicts the page onboarding
  contract; rejected.

## Risks / Trade-offs

- [Old run sets become unreadable] → `bsim adopt` is the one-way copy tool;
  `BSIM_CASES` gives an actionable error.
- [Working-directory event absent in a short session] → the gate fails with a
  diagnostic; the session can be re-run or the log inspected; no fake provenance.
- [Release smoke is slower] → it already boots a profile; the workspace flag
  does not add a second boot.
- [Docs still mention old flags] → change 3 sweeps docs; this change updates the
  code-coupled pages and `spec-trace`.

## Migration Plan

- 0.3.0 breaking: remove the old flags; old runs are copied with `bsim adopt`
  or left in place. No in-place migration.
- Rollback: restore the previous CLI resolver and trace gate; the workspace data
  plane does not change.
