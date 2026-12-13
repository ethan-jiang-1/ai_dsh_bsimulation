# Proposal: advance-target-phase-plan-level

## Why

A candidate `PLAN.md` may declare `plan_level: sketch` — a pre-comparison convenience with only three tables. The spec says a sketch is not accepted at `validated`, and `bsim check --gate plan` enforces that by reading the committed phase. `bsim advance --to validated` runs the same gate inside the transition, before the phase is committed, so the gate still reads `candidates`, admits the sketch, and the phase then becomes `validated` (BUG-736). The run is left in a state its own gate rejects, and `advance --to closed` can then close a case on a thin plan.

## 可观察断言

- 入口: `bsim advance <run> --to validated` on a `decision_review` case whose selected candidate declares `plan_level: sketch`.
- 看到: the command fails naming the sketch boundary, `state.phase` stays `candidates`, and re-declaring the same plan `draft` (with its tables) advances normally.
- 反例: reverting the target-phase argument makes the named regression pass a sketch plan into `validated` again.

## What Changes

- `checkPlan` accepts an optional evaluation context and judges the sketch boundary against the phase the transition enters (`GateEvalOptions.targetPhase`), falling back to the committed phase for a standalone `bsim check`.
- `runGates` / `evaluateGate` thread the optional context; `bsim advance` passes `{ targetPhase: target }`; `bsim check` passes nothing, so its behavior is unchanged.
- 明确不做: no `plan` gate on the `closed` row of `PHASE_GATES` (a closed case's compass line is not compared, so the cost is a derived-compass migration for `validated` cases plus a second statement of what closing requires; `--gate all` already detects a post-validation sketch); no change to `candidate-plan` table requirements; no edit to `vendor/dsh`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/plan.ts`, `packages/bizsim-pack/src/lib/check.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`
- Compatibility: `bsim check --gate plan` keeps judging the committed phase; `candidates` and `draft`/`candidate` plans still advance; a non-`decision_review` run still reports `not_applicable`.
- Acceptance: `tests/cli/commands.spec.ts` (`bsim advance --to validated refuses candidate PLAN.md with plan_level sketch ...`) + the gate/run suites + `pnpm backlog:prove-red BUG-736`.

## Decomposition

- source_issue: `BUG-736-sketch-plan-bypasses-advance-to-validated-and-closed`
- change_count: 1
- this_change: `advance-target-phase-plan-level`
- carried_issues: none
- why_this_many: one contract (the plan gate's validated boundary) and one owner (`gates/plan.ts`); the closed-path symptom is downstream of the same bypass.
- not_split_because: the target-phase argument is the single mechanism; splitting would leave one caller using stale state.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/plan.ts`
- seam: gate
- bounded question: does the plan gate judge the phase the transition enters, without changing what a standalone `bsim check` decides?
- adjacent contracts: `artifacts/candidate-plan` levels, `run/gates` advance acceptance, `run/lifecycle` phase graph
- evidence seam: in-process real CLI handler (`tests/cli/commands.spec.ts`, `.spec` lane, no spawn)
- not in scope: the `closed` row, the candidate-plan table matrix, the CURRENT compass
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/plan.ts`
- discovery entry: `bsim advance --to validated`
- earliest capture layer: in-process CLI handler (`tests/cli/commands.spec.ts`)
