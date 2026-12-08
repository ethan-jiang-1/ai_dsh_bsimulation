---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: run-gate-strength-and-data-errors
family: run-gate-strength
---

# BUG-661: Scenario rows accept placeholder trigger and human_owner cells

## 症状

A Scenario Matrix row with `human_owner: TBD` (and a placeholder trigger) passes `bsim check --gate scenario` and the reviewed set.

Contract: `openspec/specs/artifacts/scenarios/spec.md:11` — "every scenario row SHALL name an observable trigger and a human decision owner"; `CHARTER.md:24/27` (prose where a section is required; empty-only checks).

## 根因

`checkScenarios` tests only emptiness (`if (!row[triggerCol])`), unlike `plan.ts`'s `badCell` placeholder predicate, so a cell containing `TBD` is "present". Boundary: a real owner/trigger passes and the column-set checks are unchanged. Falsifier: after the fix `TBD` must fail naming the row while a real owner passes.

## 复现

```sh
copy a green reviewed run, set the base scenario's `human_owner` to `TBD`, then `bsim check <run> --gate scenario` -> observed `PASS scenario` (exit 0).
```

## 本该红的检查

The scenario tests mutate numeric/unit shapes and missing cells, never a placeholder string in a required text cell.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-655, BUG-656, BUG-657, BUG-658, BUG-659, BUG-660, BUG-662, BUG-663, BUG-664, BUG-665, BUG-666, BUG-667
- primary: BUG-655

## 修好判据

A required `trigger`/`human_owner` cell that is only a placeholder fails the scenario gate naming the row and column; a real value passes. Boundary: the numeric/unit and D-ID checks are unchanged.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `a placeholder scenario trigger or human owner fails the scenario gate`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/gates/scenario.ts`, `tests/lib/gates/gate-strength.spec.ts`
