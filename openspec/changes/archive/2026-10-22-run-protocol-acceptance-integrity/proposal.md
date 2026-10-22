# Proposal: run-protocol-acceptance-integrity

## Why

`bsim advance` evaluates one gate chosen by the target phase, so `panel`,
`structure`, and the PEV-A lane never gate a transition. A fresh `stress_test`
reached `closed` with zero panel verdicts and zero PEV iterations while
`bsim check --gate full` reported FAIL on the same bundle. Separately,
`bsim decide` writes every row as `user/confirmed`, so an operator-supplied
answer is indistinguishable from a human review.

## What Changes

- Derive the advance gate set from the run type, not from the target alone:
  `stress_test` and `decision_review` require `panel` + `pev` before `reviewed`
  and again before `closed`; `quick_review` does not; every run requires
  `structure` + `assessment` before `reviewed` and `structure` + `final` before
  `closed`.
- Evaluate the whole set; a failure leaves `state.json` unchanged and names the
  failed gates.
- Add `bsim decide --owner human|operator` (default `human`), writing
  `owner=user|operator` so the ledger cannot present an operator answer as a
  human decision.
- Rename the decisions template to “Decisions (append-only)” and document the
  flag in the run manual and `50-run-state`.
- 明确不做：no `--force`, no trace/`present` enforcement at `closed` (separate
  change), no decision-type validation, no change to `check` single-gate usage.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `run-protocol`: add the phase acceptance gate set and decision provenance.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/check.mjs`,
  `packages/bizsim-pack/scripts/bsim/cli.mjs`,
  `packages/bizsim-pack/src/lib/run.mjs`,
  `packages/bizsim-pack/workspace/AGENTS.md`,
  `packages/bizsim-pack/workspace/templates/run/decisions/DECISIONS.md`,
  `docs/design/50-run-state.md`.
- Compatibility: a `stress_test` that skipped panel/PEV-A can no longer advance;
  its state is unchanged and the error names the missing gates. Existing runs
  already past `reviewed` are re-checked at `closed`, so a regressed PEV-A
  cannot close.
- Acceptance: red CLI tests for the blocked/passing routes and provenance;
  `pnpm verify`, `pnpm test`, `openspec validate --strict`.

## Decomposition

- source_issue: `_backlog/issues/2026-10-22-acceptance-integrity.md`
- change_count: 1
- why_this_many: one capability (`run-protocol`), one acceptance seam; the gate
  set and the provenance label must land together because an unlabeled decision
  can otherwise satisfy a gate that claims human acceptance.
- not_split_because: no second capability; `present`-record enforcement and
  decision-type validation are separate behaviors.
- landing_order: 1/1

## Change Focus

- primary owner: `run-protocol`
- seam: protocol | gate
- bounded question: which gates must a run pass before it can claim `reviewed`
  or `closed`, and who supplied the recorded decision?
- adjacent contracts: `bsim check`, `bsim decide`, decisions template, run manual
- evidence seam: `tests/lib/gates.test.mjs` + `tests/cli.test.mjs`
- not in scope: trace/present enforcement, decision-type validation, `--force`
- triggered policies: human-decision-boundaries; evidence-and-claims

## Approval

- approver: user instruction (2026-10-22, "推进优化")
- date: 2026-10-22
- decision: approved
- conditions: PEV-A has no waiver (skipping it means `quick_review`); `--owner`
  defaults to `human`; existing runs are re-checked at `closed`

## Routing

- level: L2
- owner files: `check.mjs`, `cli.mjs`, `run.mjs`, run manual, decisions
  template, `docs/design/50-run-state.md`
- single home: `phaseGates` in `check.mjs`; the CLI enforces, it does not decide
- discovery entry: `bsim advance` error names the failed gates
- earliest capture layer: unit test of the gate matrix
