# Proposal: cases-preview-by-run-path

## Why

In `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `CaseDetailPane` builds its projection store key via `cwdKey({ sessionId: selected.row.sessionId, cwd: selected.row.path }, selected.row.path)`. When a case's `state.json` records a `session_id` that does not exist in the current `$DSH_HOME` or was rebound to another run, `cwdKey` resolves to `session:<sessionId>`, causing `/bizsim/projection?session=<id>` to fail or return the wrong run and `CaseDetailPane` to collapse into the fallback `StateBox(question)` without error feedback (`BUG-284`). Additionally, passing a stale `sessionId` to `FinalLink` links `/bizsim/final?session=<stale>` instead of `/bizsim/final?run=<runPath>`.

## 可观察断言

- 入口: `Cases` 左侧列表选中含失效/缺失/已改绑 `session_id` 的案件卡片，查看右侧 `CaseDetailPane` 只读简报预览
- 看到: `CaseDetailPane` 始终按 `selected.row.path` 查询 `/bizsim/projection?run=<path>` 并完整渲染该案件简报，且 `FINAL` 链接指向 `/bizsim/final?run=<path>`；读取错误 `view.error` 时显示可读错误态而非退化为单行问题文本
- 反例: 若 `CaseDetailPane` 仍按 `selected.row.sessionId` 构造 `cwdKey` 发起 `/bizsim/projection?session=...`，`tests/contracts/cockpit-cases-client.spec.mjs` 中新增回归测试 `CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale` 立即转红

## What Changes

- Query `useProjection(selected ? selected.row.path : null)` directly by canonical `run` path in `CaseDetailPane` (`packages/bizsim-pack/src/client/surfaces/cases.mjs`) instead of `cwdKey({ sessionId: ... })`.
- Omit `sessionId` in `CaseDetailPane`'s read-only `briefNotReady`/`briefDocument` preview so `FinalLink` targets `/bizsim/final?run=<selected.row.path>`.
- Render `tr(t, 'brief.unreadable')` cleanly when `view.error && !p` instead of collapsing errors into `StateBox(question)`.
- 明确不做：不改变活跃会话槽位（`SessionHeaderChip`、`CaseProgressDock`、`CockpitHub`、`DecisionView`）按 `session:<sessionId>` 绑定投影的行为；不隐藏行 `sessionId` 对 `openCase` 的链接标识。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: `Cases` read-only detail preview queries projections by selected run path, links `FINAL` by run path, and surfaces projection read errors distinctly from unready fallback.

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: preserves `Cases` master list open behavior and active session views.
- Acceptance: `tests/contracts/cockpit-cases-client.spec.mjs` (`CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale`) and `pnpm backlog:prove-red BUG-284-cases-preview-breaks-on-stale-session-id`.

## Decomposition

- source_issue: `BUG-284-cases-preview-breaks-on-stale-session-id`
- change_count: 1
- this_change: `cases-preview-by-run-path`
- carried_issues: none
- why_this_many: single `CaseDetailPane` projection key and read-only preview contract (`BUG-284`)
- not_split_because: projection key, `FINAL` run href, and `view.error` display are all in `CaseDetailPane`
- landing_order: Wave B Change 5

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- seam: ui
- bounded question: Why does `CaseDetailPane` blank out or show a different case when a case's `state.json` holds a stale or migrated `session_id`?
- adjacent contracts: active session projection tracking in `openspec/specs/cockpit/spec.md`
- evidence seam: `tests/contracts/cockpit-cases-client.spec.mjs`
- not in scope: altering `cwdKey` semantics for active session components
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- discovery entry: `_backlog/bugs/BUG-284-cases-preview-breaks-on-stale-session-id.md`
- earliest capture layer: `tests/contracts/cockpit-cases-client.spec.mjs`
