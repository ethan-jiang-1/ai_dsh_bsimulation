---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1096: dispositionInForce keeps candidate-bound validated H2 active after switching review_route to finalize

## 症状

After recording `review_route candidates` → `candidate_selection select C-1` → `candidate_disposition validated adopt C-1` → `review_route reviewed finalize`, the stale candidate-bound H2 disposition remains in force and `candidateDispositionProblem` returns `null`.

## 根因

`packages/bizsim-pack/src/lib/decisions.ts` (`dispositionInForce`) returns `true` unconditionally whenever the latest `review_route` is neither `"candidates"` nor `"stop"`, ignoring that the H2 row was scoped to `phase: "validated"` and candidate `C-1`. Boundary: legitimate `finalize`-route H2 rows stay in force.

## 复现

With sequence `DEC-001 candidates` → `DEC-002 select C-1` → `DEC-003 validated adopt C-1` → `DEC-004 finalize`:
- `latestDecision("candidate_disposition")` → returns `DEC-003`
- `candidateDispositionProblem` → `null`

## 本该红的检查

有状态多步序列测试未覆盖 `candidates`（含 `validated` H2）切回 `finalize` 的失效不变量。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/run/state-sequence-invariants.spec.ts` :: `invalidates validated candidate-bound H2 after switching route to finalize`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/decisions.ts` (`dispositionInForce`, `latestDecision`, `candidateDispositionProblem`)
- 来源：Round 7 Hunter #3（RE-31 有状态序列审计）。
