# Proposal: 2026-10-22-human-control-gates

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. H0 seeding, the original Basis Ask, and the no-candidate H2 as
> landed were rewritten by D84. The H0/H1/H2 decision rows survive. See
> [STATUS.md](../STATUS.md).


## Why

The phase names exist, but the human control does not: `advance --to framed` has
no gate, `advance --to simulated` computes `basis_digest` with no human row, and a
`review_route` is not required before `closed` or `candidates`. Decision options
are free text, so a typo or a `stop` can look like progress. The H0 frame is
partial in `RUN.md`; there is no durable authority for success measures, fixed
constraints, or decision preferences.

## What Changes

- Add `frame/GOAL.md` as the H0 authority (objective, intended outcome, success
  measures `SM-*`, fixed constraints `FC-*`, decision preferences `DP-*`, decision
  owner, non-goals, risk posture); `RUN.md` links to it.
- Add `frame_run` at `intake` (`confirm|revise|stop`) and a `frame` gate;
  `advance --to framed` requires a confirmed frame.
- Add `basis_authorize` at `basis` (`approve|revise|stop`) with a `--digest`
  note; an `authorize` gate at `simulated` requires an `approve` row whose digest
  equals the current `basisDigest`.
- Add a `review` gate and target checks: `review_route` at `reviewed`
  (`finalize|candidates|stop`); `closed` needs a matching route, `candidates`
  needs `decision_review`; `stop` stays reviewed.
- Make the three decision types finite-option and phase-bound; an unknown option
  or wrong phase fails without a row. `--digest` is valid only for an `approve`
  authorization.
- Bump the run contract to v3; legacy runs skip the new gates.
- 明确不做：no `frame_ref` Basis binding (change 2), no candidate options (I4),
  no rerun command (I8), no second graph or state field.

## Capabilities

### New Capabilities

- none: `run-protocol` owns phases, decisions, and HITL.

### Modified Capabilities

- `run-protocol`: the H0 frame, pre-simulation authorization, the review route,
  and finite decision options.

## Impact

- Owner files: `src/lib/ledger.mjs`, `gates/frame.mjs` (new),
  `gates/authorize.mjs` (new), `gates/review.mjs` (new), `check.mjs`,
  `scripts/bsim/commands/{ledger,lifecycle}.mjs`, `frame/GOAL.md` template,
  `RUN.md`, the intake/basis/synthesize/deliver skills, run manual/NODES,
  design/guides, tests.
- Compatibility: new runs are v3; v0–v2 runs are legacy and skip the new gates;
  the old gates still run. No migration.
- Acceptance: each checkpoint has a negative test; `pnpm verify`, `pnpm test`,
  `pnpm openspec:check` stay green.

## Decomposition

- source_issue: `2026-10-22-h0-h1-decision-frame`
- change_count: 2
- why_this_many: the frame/authorization/review gates are `run-protocol`; the
  Basis `frame_ref` binding is `simulation-basis`; each can land alone.
- not_split_because: a frame without a gate has no enforcement; a binding without
  the frame has a dangling reference.
- landing_order: 1/2 human-control-gates; 2/2 frame-basis-binding

## Change Focus

- primary owner: `run-protocol`
- seam: protocol
- bounded question: can a run reach simulation or close without a human frame,
  a human Basis authorization, or a human review route?
- adjacent contracts: `simulation-basis` (change 2), the Lead skills, `RUN.md`.
- evidence seam: `tests/lib/human-control.test.mjs`, `tests/cli/lifecycle.test.mjs`.
- not in scope: the `frame_ref` column, candidate options, rerun, a frame digest,
  a second graph.
- triggered policies: none: no policy file applies; this is the `run-protocol`
  HITL contract.

## Approval

- approver: user (direct instruction)
- date: 2026-10-23
- decision: approved
- conditions: follow the issue scope and `_backlog/methods/issues-to-openspec.md`;
  no vendor edits; keep the single state writer.

## Routing

- level: L2
- owner files: `packages/bizsim-pack/src/lib/ledger.mjs`,
  `packages/bizsim-pack/src/lib/gates/`, `packages/bizsim-pack/scripts/bsim/`,
  the run templates, the Lead skills, `docs/`.
- single home: `openspec/specs/run-protocol/spec.md`
- discovery entry: `_backlog/issues/2026-10-22-h0-h1-decision-frame.md`
- earliest capture layer: a keyless test in `tests/lib/human-control.test.mjs`
