# Proposal: deliverable-turn-card-dedup

## Why

In multi-turn sessions on a ready BizSim case, `DeliverableTurnCard` (`conversation.chat.turnTail`) renders a duplicate card under every completed turn instead of keeping only the latest turn visible. It mutates `latestTurnBySession[sid]` during the render phase, so the subsequent `useEffect` check `seq > (latestTurnBySession[sid] || 0)` evaluates `false` and never notifies earlier mounted instances to re-render and hide.

## 可观察断言

- 入口: 在同一个已绑定且处于 `ready` 状态的 BizSim 会话里连续发送第 1 轮与第 2 轮消息（`conversation.chat.turnTail` 依次挂载 `seq: 1` 与 `seq: 2`）
- 看到: 第 2 轮完成并提交后，第 1 轮下方的 `.bsim-turn-card` 自动消失，整个会话视图仅保留第 2 轮下方的单张交付卡
- 反例: 若在 `DeliverableTurnCard` 渲染阶段提前把 `latestTurnBySession[sid]` 写成新 `seq`，新增回归测试 `tests/contracts/cockpit-client.spec.mjs :: DeliverableTurnCard hides earlier turn card when a later turn mounts in React render-then-effect order` 立即变红

## What Changes

- Update `DeliverableTurnCard` in `packages/bizsim-pack/src/client/surfaces/ambient.mjs` to stop mutating `latestTurnBySession[sid]` during render, advancing `latestTurnBySession[sid]` and notifying subscribed prior-turn instances solely inside `useEffect`.
- Rebuild `packages/bizsim-pack/src/client/client.js` via `pnpm build:client`.
- Add a multi-instance render-then-effect regression test in `tests/contracts/cockpit-client.spec.mjs`.
- 明确不做：不改变 `CaseProgressDock`、`SessionHeaderChip` 或后端 `/bizsim/projection` 协议。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: Clarify and enforce single-latest-turn deduplication across multiple `DeliverableTurnCard` instances in one session.

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`
- Compatibility: Preserves ambient slot registration, `seq`/`turn` fallback, and non-BizSim silent `null` behavior.
- Acceptance: Multi-turn `DeliverableTurnCard` deduplication passes in contract tests and live Chrome multi-turn observation (`BUG-307`).

## Decomposition

- source_issue: `BUG-307-deliverable-turn-card-duplicates-across-turns`
- change_count: 1
- this_change: deliverable-turn-card-dedup
- carried_issues: none
- why_this_many: Single client component lifecycle bug inside `DeliverableTurnCard` (`ambient.mjs`).
- not_split_because: Server and sibling ambient slots are unaffected.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/ambient.mjs`
- seam: ui
- bounded question: Why do earlier mounted `DeliverableTurnCard` instances stay visible after a newer turn mounts?
- adjacent contracts: `CaseProgressDock` and `SessionHeaderChip` in `ambient.mjs`
- evidence seam: `tests/contracts/cockpit-client.spec.mjs` and compiled `packages/bizsim-pack/src/client/client.js`
- not in scope: Server projection routes, `SessionRowMark`, `SessionRowHover`
- triggered policies: none

## Approval

- none: not a protected surface
- decision: approved

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/ambient.mjs`
- discovery entry: `conversation.chat.turnTail`
- earliest capture layer: client
