---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: run-gate-strength-and-data-errors
family: run-gate-strength
---

# BUG-664: Duplicate identity rows in RUN_RECORD.md collapse last-wins, so a disagreeing record passes

## 症状

Inserting `| run_id | case-IMPOSTOR |` above the correct row leaves `bsim check --gate record` at PASS; the file names two different run ids.

Contract: `openspec/specs/run/lifecycle/spec.md:18-24` — `RUN_RECORD.md` must match `state.json`'s immutable identity and "any identity drift fails the `record` gate"; `CHARTER.md:27` (duplicate-row anti-pattern class).

## 根因

`checkRecord` builds `new Map(rows.map(row => [row[0], row[1]]))`, so a duplicate field keeps the last row and the earlier contradictory one is invisible; there is no duplicate-row check on the Identity table. Boundary: a single-row identity passes and a drifted single row still fails. Falsifier: after the fix the duplicated row must fail (naming the field) while the correct record passes.

## 复现

```sh
copy a green reviewed run, insert `| run_id | case-IMPOSTOR |` above the real `run_id` row, then `bsim check <run> --gate record` -> observed `PASS record` (exit 0).
```

## 本该红的检查

The record tests mutate the single row's value; no test duplicates a field, so the Map's last-wins behaviour was never seen.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-655, BUG-656, BUG-657, BUG-658, BUG-659, BUG-660, BUG-661, BUG-662, BUG-663, BUG-665, BUG-666, BUG-667
- primary: BUG-655

## 修好判据

A duplicated Identity field fails the record gate naming the field; a single row keeps its drift comparison. Boundary: the schema-version and digest rows are unaffected.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `a duplicated identity row in RUN_RECORD fails the record gate`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/gates/record.ts`, `tests/lib/gates/gate-strength.spec.ts`
