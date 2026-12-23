---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round7-hitl-guard-gaps
---

# BUG-1068: classifyAskOptionText treats "Adopt without revision" as non_adopt, bypassing h2AdoptGuardReason

## 症状

At `phase: "reviewed"` (`review_route: finalize`), Lead can offer `"Adopt without revision"` without passing `assessment/DECISION.json` / critical adoption guards.

## 根因

`packages/bizsim-pack/src/hitl/egress.ts` (`classifyAskOptionText`) strips `\bno\s+(?:revision|revise|...)\b` but omits `without` / `w/o`, so the next regex matches `revision` and returns `"non_adopt"`, causing `questionOffersAdopt()` to return `false`. Boundary: genuine revision options (`"Revise before adopting"`, `"Adopt with revision"`) must stay `"non_adopt"`.

## 复现

At `phase: "reviewed"` with `review_route: finalize`:
- Option `"Adopt"` → `BIZSIM_CHECKPOINT_ASK_GUARD_DENIED`
- Option `"Adopt (no revision)"` → `BIZSIM_CHECKPOINT_ASK_GUARD_DENIED`
- Option `"Adopt without revision"` → `null` (BYPASS)

## 本该红的检查

参数化 `checkpointAskDecision` 测试未覆盖 `without` / `w/o` 否定措辞。

## 修复编组

- 编组: cluster
- 共同契约: HITL guards (`classifyAskOptionText`, `shellEgressDecision`, `user-questions/request`) must fail closed on negated adopt phrases, malformed `sources.json`, and non-writable/subagent callers.
- 同组: BUG-1068, BUG-1069, BUG-1070

## 修好判据

- 永久回归: `tests/hitl/hitl.spec.ts` :: `guards Adopt without revision and w/o revision at reviewed`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/hitl/egress.ts` (`classifyAskOptionText`)
- 来源：Round 7 Hunter #1。
