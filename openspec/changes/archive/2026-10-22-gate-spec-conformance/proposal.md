# Proposal: gate-spec-conformance

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. The “base plus alternative is always required” rule no longer
> holds; the scenario model now allows a base-only reason. The open-gaps and
> top-strengths fixes survive. See [STATUS.md](../STATUS.md).


## Why

The specs and the gates disagree in four places. `decision-brief` requires an
“open gaps” section in FINAL but `checkFinal` omits it; `expert-panel` requires
top strengths and must-answer questions but `checkPanel` omits both keys;
`scenario-model` says “the scenario gate fails” but no scenario gate exists and
`reviewed` never checks the scenario model; `50-run-state` says `closed`
requires a `present` record, which nothing verifies.

The first three are conformance gaps: the templates and the real fixture runs
already carry the fields, and the specs already require the behavior. The
`present` record is a sequencing decision (present happens after `publish`), so
it is deferred to its own change.

## What Changes

- `checkFinal`: require the `Open gaps` section (already in the template and
  `runs/sample-1/FINAL.md`).
- `checkPanel`: require `top_strengths` and `must_answer` (already in the
  verdict template and every real verdict).
- Add a `scenario` gate: `## Driver Tree` rows need a formula and a `B-*`
  input ref; `## Scenario Matrix` needs a `base` row plus one alternative, each
  with a trigger and a human owner.
- Add `scenario` to the `reviewed` gate set for every run type; a blank
  scenario template blocks H1.
- 明确不做：no change to numeric correctness beyond formula/ref presence, no
  `present` enforcement, no panel averaging, no new capability.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `run-protocol`: `reviewed` now also requires the `scenario` gate.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/check.mjs`,
  `packages/bizsim-pack/workspace/NODES.md`,
  `packages/bizsim-pack/workspace/AGENTS.md`, `docs/design/50-run-state.md`.
- Compatibility: a run at `simulated` with a blank or incomplete scenario model
  can no longer advance; the error names `scenario`. Existing runs that already
  have filled tables (`sample-1`, `sample-2`) still pass.
- Acceptance: red tests for FINAL/panel/scenario failures and passes; the gate
  matrix updated; `pnpm verify`, `pnpm test`, `openspec validate --strict`.

## Decomposition

- source_issue: `_backlog/issues/2026-10-22-gate-spec-conformance.md`
- change_count: 1
- why_this_many: one conformance seam (the artifact gates catch up to the
  specs). Only `run-protocol` needs a delta because the reviewed gate set
  changes; FINAL, panel, and scenario checks implement text that already exists.
- not_split_because: splitting FINAL/panel/scenario would create three tiny
  changes around one acceptance seam. `present` is the only independent piece
  and is deferred.
- landing_order: 1/1

## Change Focus

- primary owner: `run-protocol`
- seam: gate | protocol
- bounded question: which already-specified artifact rules must a run actually
  pass before H1, and which gate names enforce them?
- adjacent contracts: `decision-brief`, `expert-panel`, `scenario-model`,
  `bsim check`, run manual
- evidence seam: `tests/lib/scenario.test.mjs`,
  `tests/lib/artifact-gates.test.mjs`, `tests/cli.test.mjs`
- not in scope: `present` record, numeric verification, base-only scenarios
- triggered policies: evidence-and-claims; simple-reliable-control

## Approval

- approver: user instruction (2026-10-22, "推进优化")
- date: 2026-10-22
- decision: approved
- conditions: enforce existing specs, do not narrow them; `present` stays a
  separate change; no waiver flag

## Routing

- level: L2
- owner files: `check.mjs`, run manual, `NODES.md`, `docs/design/50-run-state.md`
- single home: `checkScenario` in `check.mjs`; `phaseGates` only names it
- discovery entry: `bsim advance` error names `scenario`
- earliest capture layer: unit test of each artifact gate
