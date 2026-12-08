---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: run-gate-strength-and-data-errors
family: run-gate-strength
---

# BUG-667: trajectory --strict exits 0 for a run whose linked session log cannot be read

## 症状

`node probes/analyze/trajectory.ts --run <run> --json --strict` exits 0 with `smells: []` when the run's `session_id` names a session with no log, while `bsim check --gate trace` fails the same fixture.

Contract: `probes/analyze/trajectory.ts:5-9` — "`--strict` exits 1 when smells or projection consistency mismatches are detected"; a strict analyzer must not report OK for a provenance source it never read.

## 根因

trajectory-diagnose treats a missing session bucket as a null lead and raises no smell; the exit code derives only from smells/consistency. Boundary: a readable session keeps its diagnostics and --strict still exits 0 for a clean readable run. Falsifier: after the fix the missing-log fixture must exit 1 with a named reason while a clean run stays 0.

## 复现

```sh
copy a reviewed run, set `session_id` to a non-existent session, then `node probes/analyze/trajectory.ts --run <run> --json --strict` -> observed exit 0 with empty arrays; `bsim check <run> --gate trace` -> FAIL naming the missing log.
```

## 本该红的检查

probes/analyze has no negative test for an unreadable or unresolvable session, so the missing-bucket branch had no red shape.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-655, BUG-656, BUG-657, BUG-658, BUG-659, BUG-660, BUG-661, BUG-662, BUG-663, BUG-664, BUG-665, BUG-666
- primary: BUG-655

## 修好判据

`--strict` exits non-zero and names the unreadable session when the run's linked log cannot be resolved or read; a clean run keeps exit 0. Boundary: the smell rules and the projection consistency check are unchanged.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `the strict trajectory probe fails a run whose linked session log is missing`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`probes/analyze/trajectory.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `tests/lib/gates/gate-strength.spec.ts`
