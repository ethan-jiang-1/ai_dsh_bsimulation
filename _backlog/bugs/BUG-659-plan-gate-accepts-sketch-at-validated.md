---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: run-gate-strength-and-data-errors
family: run-gate-strength
---

# BUG-659: The plan gate accepts plan_level sketch with three tables, and such a plan reaches validated

## 症状

A `candidates/<id>/PLAN.md` declaring `plan_level: sketch` with only its three tables passes `bsim check --gate plan` and `bsim advance --to validated`.

Contract: `openspec/specs/artifacts/candidate-plan/spec.md:5` ("structural minimum rows that prevent thin prose plans from reaching `validated`") and :11 ("Every candidate PLAN.md SHALL declare plan_level (draft or candidate)").

## 根因

`LEVELS` includes `sketch` and the gate only requires the sketch tables when that level is declared; no gate rejects `sketch` at the `validated` boundary, so the artifact chooses its own stringency. Boundary: `draft` and `candidate` plans keep their matrices and the dry-run/sketch use at lower phases stays legal. Falsifier: after the fix, a sketch plan at `validated` must fail while a draft plan passes.

## 复现

```sh
build a decision_review run with candidate C1, overwrite PLAN.md with a sketch-level plan (three tables), advance to candidates and then validated -> observed `PASS plan` at `validated`. Expected: the plan gate fails a sketch at validated.
```

## 本该红的检查

The candidate-plan tests assert the sketch/draft/candidate matrices separately but never assert which levels are legal at `validated`.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-655, BUG-656, BUG-657, BUG-658, BUG-660, BUG-661, BUG-662, BUG-663, BUG-664, BUG-665, BUG-666, BUG-667
- primary: BUG-655

## 修好判据

At `validated`, a `PLAN.md` declaring `sketch` fails the plan gate (naming the level), while `draft`/`candidate` plans keep their current matrices; earlier phases may still read a sketch. Boundary: the dry-run and candidate-selection paths are unchanged.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `the plan gate rejects a sketch candidate plan at validated`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/gates/plan.ts`, `tests/lib/gates/gate-strength.spec.ts`
