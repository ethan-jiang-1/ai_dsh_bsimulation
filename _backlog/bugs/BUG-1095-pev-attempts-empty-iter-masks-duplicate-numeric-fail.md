---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1095: Empty iter-01/ claims numeric slot in pevAttempts and masks iter-1 fail verdict

## 症状

Adding an empty `candidates/C-1/pev/c/iter-01/` directory alongside `iter-1,2,3/VALIDATE.md` (`fail`) silently drops `iter-1` and flips `retryExhausted` from `true` to `false`.

## 根因

`packages/bizsim-pack/src/lib/decisions.ts` (`pevAttempts`) calls `seenIterations.add(iteration)` before checking `if (!files.exists(validate)) continue`. Boundary: valid non-duplicate iterations retain existing retry counting.

## 复现

Create `iter-01/` (empty) + `iter-1/2/3` (`VALIDATE.md` = `fail`):
- With empty `iter-01/`: `retryExhausted` → `false`
- Without empty `iter-01/`: `retryExhausted` → `true`

## 本该红的检查

`pevAttempts` 测试未覆盖补零重复目录名 `iter-01`（空目录）与 `iter-1` 并存的情况。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/gates/pev.spec.ts（待修时落测） :: `does not let empty padded iter-01 mask iter-1 fail verdict`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/decisions.ts` (`pevAttempts`)
- 来源：Round 7 Hunter #3。
