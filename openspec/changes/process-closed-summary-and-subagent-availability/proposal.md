# Proposal: process-closed-summary-and-subagent-availability

## Why

Two contradictions mislead operators on `ProcessTab`:
1. `summaryOf` in `packages/bizsim-pack/src/cockpit/process.mjs` returns `closedDelivered` whenever `deliverables/FINAL.md` exists on disk even if `state.phase !== 'closed'` (`phase.state === 'pending'`), displaying "已关闭并交付" beside a "待走" stage label.
2. `readSubagents` includes entries from `state.subagents` without checking if a real session log exists in `sessionsDir`, so `ProcessTab` opens a blank `dsh-resource://subagentchat/session/...` pane with no unavailable indicator when the child log is missing.

## 可观察断言

- 入口: 打开 `phase !== 'closed'` 但含 `deliverables/FINAL.md` 的案件，或 `state.subagents` 引用已清理/缺失日志的案件并进入 `BizSim -> 过程`
- 看到: 未走到 `closed` 阶段时显示 `待关闭与交付`；日志缺失的子会话按钮呈禁用并带「记录不可用 / Transcript unavailable」提示，不再静默打开空白分屏
- 反例: 若 unclosed 阶段仍返回 `closedDelivered` 或缺失子会话仍允许触发 `openResource`，新增回归测试 `tests/lib/cockpit/cockpit-process.spec.mjs :: unclosed phase never claims closedDelivered summary and missing subagent session surfaces clear unavailable state` 立即变红

## What Changes

- Guard `case 'closed'` in `summaryOf` (`packages/bizsim-pack/src/cockpit/process.mjs`) with `phase.state !== 'pending' && present('final')`.
- Add `hasSessionLog` in `packages/bizsim-pack/src/lib/session-log.mjs` (and annotate pre-existing `document-only` catches on lines 438/469), populate `available: boolean` in `readSubagents` (`process.mjs`), add `process.subagentUnavailable` to `zh`/`en` dictionaries, render unavailable subagents disabled in `surfaces/process.mjs`, and rebuild `client.js`.
- Add regression tests in `tests/lib/cockpit/cockpit-process.spec.mjs` and update `tests/contracts/cockpit-documents.spec.mjs`.
- 明确不做：不改变已到达 `closed` 且存在 `FINAL.md` 时的 `closedDelivered` 语义，不屏蔽可读取的子会话日志。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: Ensure `closedDelivered` summary requires non-pending `closed` phase and missing subagent transcripts surface an explicit disabled unavailable state instead of opening blank panes.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`
- Compatibility: Legacy fixtures omitting `sub.available` stay clickable (`available !== false`); all real `buildProcessDetail` payloads include explicit `available` booleans.
- Acceptance: Process projection and client contract tests pass red->green (`BUG-306`).

## Decomposition

- source_issue: `BUG-306-process-tab-contradictory-closed-delivered-and-silent-missing-subagent`
- change_count: 1
- this_change: process-closed-summary-and-subagent-availability
- carried_issues: none
- why_this_many: Both symptoms live in `buildProcessDetail` + `ProcessTab` contract fixed in one coherent change.
- not_split_because: Both are small, non-conflicting fixes on the Process tab contract (`BUG-306`).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/process.mjs`
- seam: ui
- bounded question: How should `ProcessTab` prevent contradictory `closedDelivered` copy and silent blank missing-subagent split panes?
- adjacent contracts: `listChildSubagents` (`lib/session-log.mjs`) and `A closed run with FINAL is summarized as delivered`
- evidence seam: `tests/lib/cockpit/cockpit-process.spec.mjs` and `tests/contracts/cockpit-documents.spec.mjs`
- not in scope: Blocked phase exception propagation (`BUG-309`)
- triggered policies: none

## Approval

- none: not a protected surface
- decision: approved

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/process.mjs`
- discovery entry: `ProcessTab`
- earliest capture layer: cockpit projection
