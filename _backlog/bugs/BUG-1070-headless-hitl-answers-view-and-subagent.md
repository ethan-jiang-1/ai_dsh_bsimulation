---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round7-hitl-guard-gaps
---

# BUG-1070: user-questions/request answers headlessly for read-only view sessions and child subagents

## 症状

A `mode: "view"` viewer session or a child `subagent` invoking `ask_user_question` in `intake`/`framed` silently receives operator answers from `human/ANSWERS.json`.

## 根因

`packages/bizsim-pack/src/index.ts` (`apply`, `user-questions/request` listener) calls `sessionDirectoryOf(ctx, request.agent)` and `readHeadlessAnswerBatch` without checking `isHostViewSession(ctx, sessionId)`, `resolveCallerPreset(ctx, request.agent) === "lead"`, or `origin !== "subagent"`. Boundary: bound writable Lead sessions in `intake`/`framed` keep receiving valid headless batches.

## 复现

- After `markHostViewSession(ctx, "session-viewer-1")`: returns `{"answers":[{"id":"q1","selected":["Yes"]}]}` instead of calling `next()`.
- With `{ id: "sub-uuid-1", cwd: ws, agentPreset: "analyst", origin: "subagent" }`: returns `{"answers":[{"id":"q1","selected":["Yes"]}]}` instead of calling `next()`.

## 本该红的检查

Host `user-questions/request` 测试未覆盖只读 view session 与 subagent 调起分支。

## 修复编组

- 编组: cluster
- 共同契约: HITL guards (`classifyAskOptionText`, `shellEgressDecision`, `user-questions/request`) must fail closed on negated adopt phrases, malformed `sources.json`, and non-writable/subagent callers.
- 同组: BUG-1068, BUG-1069, BUG-1070

## 修好判据

- 永久回归: tests/lib/host/headless-hitl.spec.ts（待修时落测） :: `delegates view sessions and subagents to next() on user-questions/request`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/index.ts` (`apply`)
- 来源：Round 7 Hunter #1。
