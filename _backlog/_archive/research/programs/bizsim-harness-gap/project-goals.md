---
topic: bizsim-harness-gap
intent: product goal gaps and lifecycle decisions
---

# Project goals — what are we actually building?

> Status: research; the current goal statement is in [README](../../../../../README.md)
> and the archived blueprint §2.

## Current goal

> A DSH-native plugin that turns a business plan (BP) into a governed what-if
> simulation, an independent expert panel, and a decision brief. Humans keep the
> business decision.

Run types: `quick_review`, `stress_test`, `decision_review`.
Non-goals (v1): forecast, automatic decision, Monte Carlo, audit/legal/tax
opinion.

That goal is coherent. The question is whether it is **complete** for the next
stage, not whether it is wrong.

## The old goal, for contrast

The old Harness was not BP-specific. Its input was an immutable `INPUTS`
revision + a v2 `GOAL` (objective, intended outcome, success measures, fixed
constraints, flexible dimensions, decision preferences, decision owner) +
optional knowledge + a run question. It supported assessment, plan sketch,
candidate, PEV, plan finalization, and a reserved execution/retro type.

The archived blueprint deliberately changed that to BP-first and dropped the
multi-project/execution layer. That was a good v1 call. The gaps below are the
places where the new goal may now be too narrow.

## Goal hierarchy (proposed)

**North star:** an evidence-bound decision simulation that a human can defend
after the fact — not a prediction, not an auto-decision.

| Layer | Outcome | Evidence |
|---|---|---|
| Evidence | every material claim has a source, readiness, and limit | source ledger, Basis, D-ID |
| Control | a human owns frame, authorization, review, and adoption | H0/H1/H2, hard stop |
| Method | scenarios and plans are computed, comparable, and falsifiable | driver tree, calculator, candidate minimum |
| Delivery | FINAL is a source-mapped terminal artifact, not a pretty report | FINAL outcome/source map |
| Continuity | a run can be found, resumed, and compared without archaeology | run record/index, project baseline decision |
| Observation | a real page turn and its session log are inspectable | e2e probe + trace |

## Missing goal candidates

| Candidate goal | Is it missing? | Verdict |
|---|---|---|
| **Advisory mode** — answer a small question without creating a governed run | The old `START_HERE` explicitly keeps a documentation/advisory response separate from harness work; current always starts a run | **Decision**: add a light advisory response, or state “no advisory mode” as a non-goal |
| **Execution / retro** — after FINAL, track adoption, execution, and outcomes | Current stops at FINAL; old `plan_finalization` and reserved `execution_retro` show the lifecycle | **Decision**: v2 product bet, not a harness patch; huge scope |
| **Multi-run / project baseline** — same BP, second question, diff a corrected BP | Flat `runs/<slug>`; two runs on the same BP are unrelated | **Decision**: [project baseline](../../../issues/2026-10-22-project-baseline-decision.md); trigger T-006 |
| **Knowledge / public research** — fill gaps with local knowledge or a bounded public batch | No source ledger; web tools ungoverned | **Candidate**: source ledger + bounded research |
| **User profile / engagement posture** — language, density, evidence presentation | None; the run manual is one voice | **Watch**: presentation-only, not business meaning |
| **Decision follow-up** — record what the human adopted and what happened next | `publish` proves presentation, not adoption/outcome | **Decision**: part of execution/retro; do not fake it with a status field |
| **Non-BP input** — a decision question + context without a full BP | BP is a first-class input | **Non-goal for v1**; keep BP-first, revisit only with a real user |
| **Distribution / install** — npm publish, clean profile install | Source-mode pack; L2 evidence exists but no release smoke | **Later**: existing README open item; not a harness gap |
| **Portfolio / multi-BP** — compare plans across a portfolio | Neither old nor current supports it | **Non-goal**: a different product |

## What is not missing

Do not re-open these; they are already in the goal and landed:

- BP intake, Basis, scenarios, expert panel, red team, PEV, FINAL;
- H0/H1/H2 human checkpoints (enforcement is an issue, the checkpoint
  concept is not);
- evidence classes and L0–L4 evaluation;
- trace, feedback, manual drift, real page e2e;
- four non-goals: no forecast, no auto decision, no Monte Carlo, no
  audit/legal/tax opinion.

## Recommended goal statement (for discussion)

> A DSH-native, evidence-bound decision simulation. It turns a BP (and later a
> decision question plus context) into a defensible brief, can be continued and
> compared, and records what it refused to claim. It does not predict, decide,
> execute, or replace audit/legal/tax advice.

If execution/retro is adopted, the last sentence changes; do not adopt it by
accident. That is a product decision, not a cleanup.

## Decisions to make

1. Is advisory mode a product mode or an explicit non-goal?
2. Does the product stop at FINAL, or continue to adoption/execution/retro?
3. Is a light project baseline worth building before T-006 fires?
4. Is non-BP input still a non-goal after the first real users?

Use [product scope](../../../issues/2026-10-22-product-scope-decision.md) to record the answers in `docs/decisions.md` and, if they change a contract, in a
change `design.md`. Do not let the goal drift by adding features one issue at a
time.

## See also

- [Inventory](inventory.md)
- [Borrowings](borrowings.md)
- [Project baseline issue](../../../issues/2026-10-22-project-baseline-decision.md)
