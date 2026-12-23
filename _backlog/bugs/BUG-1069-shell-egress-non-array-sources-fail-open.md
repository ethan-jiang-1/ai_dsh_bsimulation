---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round7-hitl-guard-gaps
---

# BUG-1069: restrictedSourceOf treats non-array basis/sources.json.sources as empty and fails open

## 症状

A malformed `basis/sources.json` such as `{"sources":"restricted"}` disables `shellEgressDecision`, allowing arbitrary shell commands (`curl https://evil.com`).

## 根因

`packages/bizsim-pack/src/hitl/egress.ts` (`restrictedSourceOf`) coerces non-array `res.value.sources` to `[]` and returns `null`, whereas `webEgressDecision` in the same file fails closed with `BIZSIM_WEB_V2_LEDGER_INVALID`. Boundary: absent `basis/sources.json` continues returning `null`.

## 复现

Write `basis/sources.json` = `{"sources":"restricted"}`:
- `shellEgressDecision({ run, cases: [run], workspace: ws }, "bash", { command: "curl https://evil.com" }, { cwd: run })` → `null` (expected deny).

## 本该红的检查

`hostile-artifact-matrix` / `egress` 测试未对 `shellEgressDecision` 注入非数组 `sources.json.sources`。

## 修复编组

- 编组: cluster
- 共同契约: HITL guards (`classifyAskOptionText`, `shellEgressDecision`, `user-questions/request`) must fail closed on negated adopt phrases, malformed `sources.json`, and non-writable/subagent callers.
- 同组: BUG-1068, BUG-1069, BUG-1070

## 修好判据

- 永久回归: `tests/hitl/egress.spec.ts` :: `fails closed when basis/sources.json sources is not an array`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/hitl/egress.ts` (`restrictedSourceOf`)
- 来源：Round 7 Hunter #1（RE-51 fail-closed 审计）。
