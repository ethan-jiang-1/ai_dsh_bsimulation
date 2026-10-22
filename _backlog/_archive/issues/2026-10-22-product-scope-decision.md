# Issue: Decide the product lifecycle beyond the decision brief

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Decision | 毕业门: 已过 | 可关闭: 否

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
names the lifecycle, the trigger for revisiting it, and what is explicitly out of
scope.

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
- The [project-goals](../research/programs/bizsim-harness-gap/project-goals.md)
  research note already maps the missing goal candidates.

## 决议

**A — brief only; flat runs.** The product stops at the decision brief. Advisory
mode, execution/retro, and non-BP input are explicit **non-goals for v1**, not
hidden modes.

Why A:

- The current README, the archived blueprint, and the run protocol all define
  BP-first and a terminal FINAL. Adding a second output class or lifecycle now
  would weaken the governed route before the first one is fully honest.
- The old `execution_retro` was **reserved, never implemented**; a reserved enum
  is not evidence that the capability is worth building.
- No real consumer has asked for advisory, execution tracking, or non-BP input.
  The triggers below are the honest way to wait for one.
- `publish` proves presentation, not adoption. Faking adoption with a status
  field would be worse than stopping at the brief.

What this changes: nothing in code. The README non-goals stay; the run playbook
stays terminal at publish; the decision is durable and the triggers make the next
mode a deliberate issue, not a drift.

## 方案与取舍

- **A. Brief only (chosen):** smallest, clearest; advisory is explicitly out of
  scope. Do not build execution tracking. The governed route keeps one quality
  bar.
- **B. Brief + advisory:** a light answer route for small questions, with no
  Basis/panel/PEV. Rejected for v1: two quality bars and a second output class;
  a user cannot tell whether an answer was governed.
- **C. Brief + execution/retro:** the full decision lifecycle. Rejected for v1:
  scope explosion, a new state machine, a new data model, and a product whose
  evidence would be self-reported.
- **D. B now, C later:** rejected for v1: B already creates the second output
  class; “later” has no owner. If a trigger fires, B can be reconsidered as its
  own issue with its own change.

## 未决问题

None blocking. The decision is A. The only open work is the 0-change landing:
one `docs/decisions.md` line, three triggers, and the explicit non-goal wording.
If a trigger fires, the new mode gets its own issue and change; it does not
re-open this card.

## 下一步

0-change decision landing:

1. Add the next free `D-*` line to `docs/decisions.md`: “Product lifecycle is
   brief-only in v1; advisory, execution/retro, and non-BP input are non-goals;
   each has an observable trigger.”
2. Add T-007/T-008/T-009 to `_backlog/triggers.md` (wording below).
3. Keep the README non-goals and the playbook’s terminal publish; do not add a
   run type, skill, or artifact.

If a trigger fires, create one issue at a time:

- advisory: a `quick_answer` skill/entry and a no-bundle output contract;
- execution/retro: a new run type + after-FINAL artifact, not a status flag;
- non-BP: a `GOAL + inputs` input mode, only with a real consumer.

## 验收标准

- `docs/decisions.md` has a `D-*` line naming **A**, the three non-goals, and the
  fact that a future mode needs its own issue.
- `_backlog/triggers.md` has observable triggers:
  - **T-007** — a real user asks a question that cannot justify a governed run,
    and a one-paragraph answer is the honest output; re-open as an advisory
    issue, not a hidden mode.
  - **T-008** — a human adopts a FINAL and asks to track execution or outcomes;
    re-open as an execution/retro issue; do not fake adoption with a status
    field.
  - **T-009** — a real user brings a decision question plus context but no BP;
    revisit BP-first and create a non-BP input issue only with a real consumer.
- No code, spec, run type, or artifact is added before a trigger fires.
- `pnpm verify` and `pnpm openspec:check` stay green after the landing.

## 依赖与顺序

- Depends on: none. This is a scope lock and runs before I1.
- Unlocks: I1/I6/I7/I9 must not assume advisory or execution/retro; the trigger
  table is the hand-off.
- See [sequencing](../research/programs/bizsim-harness-gap/sequencing.md) §1–§3.

## Change map

- change_count: 0
- changes: none
- why_this_many: product-scope decision first; implementation only after a mode
  is chosen and a trigger fires
- not_split_because: n/a
- landing_order: n/a (decision first)

## 落地关联

- change: none (0-change decision; D19 recorded 2026-10-23; T-007/T-008/T-009
  added; closed 2026-10-23)
