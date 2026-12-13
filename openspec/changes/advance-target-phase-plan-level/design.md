# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-736 | `bsim advance --to validated` with a selected `plan_level: sketch` candidate | exit 0, `state.phase = validated`, then `bsim check --gate plan` fails on the same tree | `tests/cli/commands.spec.ts :: bsim advance --to validated refuses candidate PLAN.md with plan_level sketch and leaves state at candidates` |

## Context

- Deterministic software plane: the phase table (`PHASE_GATES`) and the gate registry (`CHECKS`) are the single source for both `bsim check` and `bsim advance`; the plan gate is `decision_review`-only.
- `bsim advance` evaluates the target's gates inside `withLock` before committing the phase, so any gate that reads `state.json` sees the *old* phase — the plan gate's sketch rule was the only gate with that dependency.
- `bsim check --gate plan` is a standalone verdict on the committed tree and must keep its meaning.
- Checked rejected: `R-019`, `R-020` (`pnpm openspec:rejected --domain run`); no route reopens.

## Goals / Non-Goals

- Goals:
  - One evaluation context (`GateEvalOptions.targetPhase`) threaded from the transition into the gate that needs it; no global state, no second phase read.
  - `bsim check` and `bsim advance` share one plan-gate implementation.
- Non-Goals:
  - Adding `plan` to the `closed` row: `expectedGateLine` returns null for `closed`, so a closed case's compass line is not compared and the gate itself would be harmless there; the real cost is a derived-compass migration for `validated` cases (their compass advertises the `closed` transition) plus a second place that says what closing requires. `bsim check --gate all` already evaluates the plan gate at `closed`, which detects a post-validation sketch edit.
  - Re-ordering or re-scoping the gate table.

## Decisions

1. **`GateEvalOptions` lives in `check.ts`** (the evaluator's module), not in the gate: the transition owns the fact and the evaluator owns the plumbing.
2. **`checkPlan(runDir, options?)`** uses `options.targetPhase ?? readState(runDir).phase` for the sketch boundary only; every other rule reads the tree as before.
3. **`runGates(runDir, gates, version?, options?)`** passes the context to every gate; gates that do not need it ignore the parameter, so one call site cannot forget half the set.
4. **`bsim advance` passes `{ targetPhase: target }`**; `bsim check` and `runGate` pass nothing, which keeps the standalone verdict identical.

## Alternatives

- Read `state.phase` after a provisional write: rejected because the transition deliberately commits atomically and a provisional state invites a second writer.
- Add a `plan` gate to `closed` as well: rejected (see Non-Goals) — the compass comparison turns a gate addition into a migration across every existing closed case.
- Make the sketch rule unconditional (reject sketch everywhere): rejected because `candidates` is exactly where a sketch belongs (`artifacts/candidate-plan`).
- Promote to openspec/rejected/: no (no new route; the existing spec already owns the boundary)

## Risks / Trade-offs

- A gate that later wants another transition fact must also join `GateEvalOptions`; the type is small and documented so the alternative (a second `readState`) is visibly worse.
- `runGates` keeps its positional `version` parameter, so `undefined` must be passed explicitly at the advance call site; a named-object signature would be cleaner but would touch every caller.

## Migration Plan

none: no artifact or state changes; the behavior only changes for a transition that previously committed an invalid state.

## Open Questions

none
