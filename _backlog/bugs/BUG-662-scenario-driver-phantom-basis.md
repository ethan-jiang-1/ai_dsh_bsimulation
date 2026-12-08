---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: run-gate-strength-and-data-errors
family: run-gate-strength
---

# BUG-662: The Driver Tree accepts a phantom B-999 basis reference

## 症状

A Driver Tree row citing `B-999` (not present in `basis/basis.json`) passes `bsim check --gate scenario` and the reviewed set.

Contract: `openspec/specs/artifacts/scenarios/spec.md:11` — "Every driver SHALL cite a `B-*` reference and formula"; contrast :29-31 where Derived Metrics inputs must resolve; `openspec/specs/artifacts/decision-brief/spec.md:38` — "every `B-*` SHALL resolve in `basis/basis.json`".

## 根因

`checkDriverTree` only regex-matches `/B-\d+/` in the refs cell; `basisInputs()` is used by the derived-metric check but not by the driver check, so a phantom id is never resolved. Boundary: a real ref passes and the derived-metric resolution is unchanged. Falsifier: after the fix `B-999` must fail naming the row while `B-001` passes.

## 复现

```sh
copy a green reviewed run, change a Driver Tree row's refs from `B-001, B-002` to `B-999, B-002`, then `bsim check <run> --gate scenario` -> observed `PASS scenario` (exit 0).
```

## 本该红的检查

The driver-tree test asserts a missing B-* token but never an unknown one; the derived-metric test covers resolution, the driver test does not.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-655, BUG-656, BUG-657, BUG-658, BUG-659, BUG-660, BUG-661, BUG-663, BUG-664, BUG-665, BUG-666, BUG-667
- primary: BUG-655

## 修好判据

Every driver's `B-*` tokens resolve in `basis/basis.json` (unknown id fails naming the row and id); known ids pass. Boundary: the derived-metric resolution and formula checks are unchanged.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `a driver citing an unknown basis id fails the scenario gate`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/gates/scenario.ts`, `tests/lib/gates/gate-strength.spec.ts`
