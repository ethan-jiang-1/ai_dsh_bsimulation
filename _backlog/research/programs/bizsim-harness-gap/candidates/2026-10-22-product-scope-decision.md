# Issue: Decide the product lifecycle beyond the decision brief

> Research candidate (2026-10-23). Not an issue yet; see the
> [program README](../README.md). Promote with `git mv` after review.

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Decision | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

The current goal is a BP → governed simulation → panel → decision brief. That is
coherent, but it is silent on three product questions:

1. **Advisory mode** — should a small question get a direct answer without a run
   bundle, or is every answer a governed run?
2. **Execution / retro** — after FINAL, does the product track adoption,
   execution, and outcomes, or stop at the brief?
3. **Non-BP input** — is a decision question plus context (no full BP) a later
   product mode, or a non-goal?

The old Harness had a separate advisory/documentation response, `assessment_only`
/ `sketch_to_plan` / `plan_finalization`, and a reserved `execution_retro` type.
The archived blueprint chose BP-first and stopped at FINAL for v1. That was a
good v1 call; the question is whether it is still the right v2 goal.

Expected: a recorded product decision, not a feature by accident. The decision
must name the lifecycle, the trigger for revisiting it, and what is explicitly
out of scope.

## 当前情况

- `README.md` defines BP → simulation → panel → decision brief; non-goals:
  forecast, automatic decision, Monte Carlo, audit/legal/tax.
- `openspec/specs/` has no advisory mode and no post-FINAL execution/retro.
- `state.json` closes at `closed`; `publish` proves presentation, not adoption or
  outcomes.
- `docs/guides/61-run-playbook.md` ends at publish; there is no “what happens
  after the brief” route.
- The old evidence is
  `<old-harness>/START_HERE.md` (a documentation question
  stays a documentation response unless harness work is separately invoked),
  `charter/RUN_STATE_SCHEMA.md` (`assessment_only`/`sketch_to_plan`/
  `plan_finalization`/`execution_retro`), and the archived blueprint §1.2/§1.3.
- The [project-goals](../project-goals.md) research note already maps the
  missing goal candidates.

## 未决问题

- Advisory mode: a one-paragraph answer with no run, or a `quick_review` with a
  minimal bundle? The former is cheaper but creates a second output class.
- Execution/retro: is this the same product with a new run type, or a separate
  “track the plan” product? The old `execution_retro` was reserved and never
  implemented; do not copy a reserved enum as if it were a capability.
- Decision follow-up: does `publish` need an adoption/outcome record, or is that
  part of execution/retro?
- Non-BP input: a `GOAL + inputs` mode is the old product; adopting it changes
  the BP-first identity. Keep BP-first until a real user asks otherwise.
- What is the smallest experiment? A 1-page advisory answer on a real question,
  or a 1-page “after FINAL” follow-up, not a full lifecycle build.

## 下一步

No change yet. Write the decision in this card and `docs/decisions.md`; if a
mode is adopted, create one change at a time:

- advisory: a `quick_answer` skill/entry and a no-bundle output contract;
- execution/retro: a new run type + after-FINAL artifact, not a state flag;
- non-BP: a `GOAL + inputs` input mode, only with a real consumer.

## 方案与取舍

- **A. Brief only (status quo):** smallest, clearest; advisory is explicitly
  out of scope. Do not build execution tracking.
- **B. Brief + advisory:** a light answer route for small questions, with no
  Basis/panel/PEV. Risk: two quality bars and a second output class.
- **C. Brief + execution/retro:** the full decision lifecycle. Risk: scope
  explosion, a new state machine, and a new data model.
- **D. B now, C later:** plausible, but only if advisory does not weaken the
  governed route.
- The old project's execution/retro was reserved, not proven. Do not treat a
  reserved enum as evidence that the capability is worth building.

## 验收标准

- A decision is recorded in `docs/decisions.md` with A/B/C/D and a rationale.
- The chosen mode has a named entry, output, and non-goal; the others are
  explicitly out of scope.
- A trigger is recorded in `_backlog/triggers.md` for the next mode.
- No code lands before the decision; if a mode is chosen, it gets its own change
  with a red test.

## Change map

- change_count: 0
- changes: none
- why_this_many: product-scope decision first; implementation only after a mode
  is chosen
- not_split_because: n/a
- landing_order: n/a (decision first)

## 落地关联

- change: none
