# Proposal: process-subagents-server-client-contract

## Why

`ProcessTab` (`packages/bizsim-pack/src/client/surfaces/process.mjs`) reads `d.subagents` and `d.steps[].subagentSessionId` from `/bizsim/projection?detail=process` to render read-only `dsh-resource://subagentchat/session/...` buttons, yet `buildProcessDetail(runDir, state)` in `packages/bizsim-pack/src/cockpit/process.mjs` returned neither `subagents` nor `steps` (`phases` is the stage array), making the feature dead server-client contract code.

## 可观察断言

- 入口: 对关联了 DSH 子代理会话日志（`origin === 'subagent'`, `parentSession === state.session_id`）的案件请求 `/bizsim/projection?detail=process` 并打开右侧 `Process` 标签页。
- 看到: `buildProcessDetail` 返回非空 `subagents: [{ sessionId, mode, role }]`，`ProcessTab` 渲染「查看子会话」按钮且点击调用 `openResource('dsh-resource://subagentchat/session/<child>?parent=<parent>&mode=<mode>')`。
- 反例: 移除 `buildProcessDetail` 对 `subagents` 的采集并重跑 `cockpit-documents.spec.mjs`，端到端契约测试变红。

## What Changes

- Capture `mode` from `subagent/descriptor` and export bounded, fail-closed `listChildSubagents(parentSessionId, options)` in `packages/bizsim-pack/src/lib/session-log.mjs`.
- Populate `subagents` inside `buildProcessDetail(runDir, state, options)` in `packages/bizsim-pack/src/cockpit/process.mjs` (merging child subagent logs with optional explicit `state.subagents`, bounded and deduplicated).
- Align `collectSubagents(d)` in `packages/bizsim-pack/src/client/surfaces/process.mjs` strictly to `d.subagents` (removing the dead `d.steps` branch) and rebuild `client.js`.
- 明确不做：不伪造不存在的子代理会话 ID，当无真实子代理记录时返回空数组 `subagents: []`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: align `/bizsim/projection?detail=process` (`buildProcessDetail`) output schema `subagents` with `ProcessTab` `dsh-resource://subagentchat/session/...` consumption.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/client.js`
- Compatibility: additive `subagents: [...]` array on `buildProcessDetail` output; backward-compatible for all 2-arg callers.
- Acceptance: `tests/contracts/cockpit-documents.spec.mjs`, `pnpm backlog:prove-red BUG-297-process-subagent-chat-links-dead-server-contract`

## Decomposition

- source_issue: `BUG-297-process-subagent-chat-links-dead-server-contract`
- change_count: 1
- this_change: `process-subagents-server-client-contract`
- carried_issues: none
- why_this_many: single end-to-end `buildProcessDetail -> ProcessTab` subagents schema contract
- not_split_because: client consumer (`surfaces/process.mjs`) and server producer (`cockpit/process.mjs`) define the two ends of one contract
- landing_order: 6

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/process.mjs`
- seam: protocol
- bounded question: Does real `buildProcessDetail` output feed directly into `processDocument` to render clickable `dsh-resource://subagentchat/session/...` links for real child subagents?
- adjacent contracts: `session-log.mjs`, `/bizsim/projection?detail=process`, `subagentChatAddress`
- evidence seam: `tests/contracts/cockpit-documents.spec.mjs`
- not in scope: fabricating subagents when neither logs nor state record any
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/process.mjs`
- discovery entry: Right-sidebar `Process` tab subagent links
- earliest capture layer: `tests/contracts/cockpit-documents.spec.mjs`
