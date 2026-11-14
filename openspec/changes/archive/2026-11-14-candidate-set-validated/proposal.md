# Proposal: candidate-set-validated

## Why

A spec-supported 2–3 member comparison set clears the PEV gate at `candidates`
but can never reach `validated` or record H2. The plan gate requires a single
`state.active_candidate`, which a multi-member set deliberately does not set
(the set is the H1 fact; the slot is the legacy single-candidate path), and the
ledger's disposition guard knows only that slot. Observed defect:
[`BUG-037-candidate-set-never-validates`](../../../../_backlog/_archive/bugs/BUG-037-candidate-set-never-validates.md)
(P1). The run is stuck at `candidates` with no supported exit, contradicting
run-protocol "PEV follows the active candidate" / "Candidate decisions are
finite and name a real candidate" and run-gates' per-member PEV requirement.

## 可观察断言

- 入口: `bsim advance <run> --to validated` and `bsim decide --type candidate_disposition --option adopt --candidate C2` on a `decision_review` with a confirmed C1/C2 set.
- 看到: the advance passes `structure`, `pev`, and `plan`; the validated H2 row names the confirmed member C2.
- 反例: restore the `active_candidate` requirement in `checkPlan` (or delete the set-member branch in `appendDecision`); the new comparison-round test goes red.

## What Changes

- The plan gate validates every member of the confirmed comparison set at its
  own `candidates/<id>/PLAN.md`, and names the member on failure; it falls back
  to the single active candidate when no set is confirmed.
- `candidate_disposition` at `validated` accepts a confirmed set member (not
  only the active slot), refuses a candidate outside the set, and keeps the
  finalize/no-candidate path unchanged.
- A regression test drives the whole path: confirmed C1/C2 → per-member PEV-C →
  `advance --to validated` → H2 adopt C2.
- 明确不做：setting `active_candidate` for a multi-member set (the set stays the
  H1 fact); changing the retry cap; changing the per-member PEV gate; adding a
  state field or a second phase gate.

## Capabilities

### New Capabilities

- none: `run-gates` owns the plan gate; `run-protocol` already owns set-member H2.

### Modified Capabilities

- `run-gates`: `The current validated phase requires the candidate plan gate`
  validates each confirmed comparison-set member instead of requiring the
  single active slot.

## Impact

- Owner files: `src/lib/gates/plan.mjs`, `src/lib/ledger.mjs`,
  `tests/lib/gates/comparison-round.e2e.mjs`, `docs/spec-trace.md`.
- Compatibility: a single-candidate or legacy active-slot run is unchanged; a
  confirmed set gains the documented path. No state shape or schema change.
- Acceptance: the new e2e fails before the fix and passes after it; `pnpm test`
  and `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-037-candidate-set-never-validates`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one defect in one gate and its ledger consumer; the contract is
  the confirmed-set validated path.
- not_split_because: splitting the plan gate from the H2 acceptance would land a
  validated phase that still cannot record H2.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `run-gates` (plan gate), with `run-protocol`'s existing
  set-member disposition.
- seam: gate
- bounded question: What does the plan gate validate when the H1 answer confirms
  a multi-member set?
- adjacent contracts: run-protocol PEV/H2 and retry cap, candidate-plan levels,
  structure gate.
- evidence seam: one CLI e2e through advance and decide; the PEV gate's
  per-member aggregate already has coverage.
- not in scope: active-slot semantics, retry cap, FINAL, the UI.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checkPlan` in `src/lib/gates/plan.mjs`
- discovery entry: `bsim advance --to validated`
- earliest capture layer: gate
