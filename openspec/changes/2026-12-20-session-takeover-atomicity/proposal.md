# Proposal: 2026-12-20-session-takeover-atomicity

## Why

Round 1 动态审计发现：`enterSession` 的 takeover 先 `releaseOwnerForTakeover`（把 `state.json.session_id` 置 null、revision 加一）再调用 `workingDirectory.set`；如果后者失败，函数虽然返回 error，却留下 `session_id: null`、`revision` 自增的无主 Case。会话接管必须是一个原子承诺：失败时保留原 owner 与原 revision。

## 可观察断言

- 入口: Host `POST /bizsim/session/enter` 背后的 `enterSession(ctx, {mode:'bind', takeover:true})`。
- 看到: `workingDirectory.set` 抛错时，返回 error；`state.json` 与调用前字节相等（`session_id` 与 `revision` 不变），原 owner 继续有效。
- 反例: 删除 takeover snapshot 恢复或让 catch 仍返回 error 但不 restore，命名回归先红。

## What Changes

- 在 `releaseOwnerForTakeover` 前保存原 `RunState` snapshot；仅当本次 takeover 释放过 owner 且 `workingDirectory.set` 失败时，用 snapshot 原子恢复 `state.json` 与原 `CURRENT.md`，再返回原错误。
- 明确不做：成功接管语义、其他 session-enter 的校验或 workingDirectory 行为变化。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/host/workspace.ts`, `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`（与 C2/C1 共享 commit 的完整影响面见 tasks.md）
- Compatibility: 成功接管与无 takeover 的 bind/reset 不变；仅失败路径补回滚。
- Acceptance: 命名 takeover 回归；既有 session-enter / role 套件。

## Decomposition

- source_issue: `BUG-831-enter-session-failed-takeover-mutation`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: One atomic takeover rule: a refused takeover must leave the original ownership/document state byte-for-byte intact.
- not_split_because: Single card, single transaction boundary; no other member shares the exact rollback mechanism.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/workspace.ts`
- seam: state
- bounded question: Does a failed takeover leave the pre-existing owner and revision unchanged?
- adjacent contracts: `cockpit/projection` session-enter requirement, `run/protocol` atomic writer
- evidence seam: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`
- not in scope: other session-enter failures already refused before mutation
- triggered policies: `openspec/rejected/run.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/workspace.ts`
- discovery entry: `openspec/specs/cockpit/projection/spec.md`
- earliest capture layer: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`
