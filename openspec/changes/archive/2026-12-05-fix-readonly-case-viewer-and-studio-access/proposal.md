# Proposal: fix-readonly-case-viewer-and-studio-access

## Why

Six interrelated UI/projection fidelity gaps share the BizSim read-only case viewer, right-sidebar Cockpit hub, document preview/actions, and host Markdown primitive surface:
1. `BUG-549`: When a historical/unlinked case opens from `Cases` as a blank read-only viewer (`session.blank === true`), DSH intentionally hides `conversation.view`, making `DecisionView` / What-If unreachable.
2. `BUG-562`: Opening a `not_ready` historical case in a blank read-only viewer still exposes `brief.askInChat` on `Brief`, writing drafts into a read-only composer.
3. `BUG-548`: Clicking `BASIS.md`/`SCENARIOS.md`/`ASSESSMENT.md`/`PANEL.md` inside `Cases` `CaseDetailPane` silently fails because `sidebarRight.mounted` is `null` while in the `Cases` main panel.
4. `BUG-566`: `CaseDocActions` (`doc-actions.mjs`) swallows `HTTP 400 (symlink-final)` / `500` refusals on `/bizsim/final`, copies a 3-line stub as `docActions.copied`, and `CASE_PATH_RE` mismatches nested `/runs/` ancestor directories.
5. `BUG-570`: Clicking `简报` or section links from a split document pane duplicates a second `BizSim` Cockpit tab in Pane 2 instead of focusing the existing `KIND` tab, colliding hardcoded `#bsim-hub-*` ARIA IDs.
6. `BUG-556`: `DshMarkdown` (`dsh-primitives.mjs`) passes `{ copy: '', copied: '', code: '', diagram: '' }` instead of DSH's real `MarkdownLabels` (`{ code: { copyLabel, copiedLabel }, footnotes }`) and drops `props.className`.

## 可观察断言

- 入口: 在 DSH 客户端打开 `Cases` 预览窗格、只读历史查看器（已完成及 `not_ready`）、分屏文档预览动作条，以及真实 `MarkdownText` Hero 文案。
- 看到: 只读查看器可从 Dock / 简报直达完整 `DecisionView` 且在 `not_ready` 时隐藏写意图 `brief.askInChat`；`CaseDetailPane` 证据按钮可先进入会话并打开文档；`/bizsim/final` 拒绝（400/500）显式报 `copyFailed` 且嵌套 `/runs/` 路径解析正确；分屏返回简报先聚焦已有 `BizSim` 页签并使用唯一 ARIA ID；`DshMarkdown` 传入完整双语 `MarkdownLabels` 并保留 `className`。
- 反例: 逆转任一修复，对应回归测试（`BUG-548`, `BUG-549`, `BUG-556`, `BUG-562`, `BUG-566`, `BUG-570`）立红。

## What Changes

- Support `section === 'decision'` in `CockpitHub` (`embedded: true` `DecisionView` without hiding `CaseProgressDock`), add `ambient.openStudio` CTAs in `CaseProgressDock` (`.bsim-dock--readonly`) & `Brief`, and guard `briefNotReady` with `isBlankViewer` (`BUG-549`, `BUG-562`).
- Return `false` cleanly in `openCaseDocument` when `sidebarRight.mounted` is empty, and wire `CaseDetailPane` fallback (`openCase` + post-mount `openCaseDocument`) when `sidebarRight` has no mounted surface (`BUG-548`).
- Anchor `CASE_PATH_RE` to the innermost `runs/<slug>/` and treat non-404/refusal `/bizsim/final` errors as `failed` (`docActions.copyFailed`) without copying cached stubs (`BUG-566`).
- Share `openCockpitTab(sidebarRight, section)` in `helpers.mjs` focusing any existing `KIND` tab (`tabsIn`/`openTabs` + `focus`) before `openTab`, and replace hardcoded DOM IDs in `cockpit-hub.mjs` with `React.useId()` (`BUG-570`).
- Update `DshMarkdown` (`dsh-primitives.mjs`) and `dictionaries-{zh,en}-intake.mjs` to pass `{ code: { copyLabel, copiedLabel }, footnotes }` and preserve `className` wrapper (`BUG-556`).
- 明确不做：不修改 `vendor/dsh/`，不新增 `CockpitShell`（保持 count === 4），不新建平行 What-If 弹窗（`R-038`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/{dsh-primitives,helpers,dictionaries-zh-intake,dictionaries-en-intake,store,enhancements,registration}.mjs`, `packages/bizsim-pack/src/client/surfaces/{ambient,brief,cases,cockpit-hub,decision-studio,doc-actions,actions}.mjs`, `packages/bizsim-pack/client/client.js`.
- Compatibility: Backwards compatible with single-pane / mock `sidebarRight` tests (`tabsIn`/`focus` optional) and `404` run-scoped `cachedBriefText` fallback.
- Acceptance: `cockpit-client.spec.mjs`, `cockpit-cases-client.spec.mjs`, `cockpit-expert-onboarding.spec.mjs`, `cockpit-shell.spec.mjs`, `cockpit-documents.spec.mjs`, `client-modules.spec.mjs`, `dsh-client-contracts.spec.mjs`, `defensive-coverage.spec.mjs`, `pnpm test:client:whole`.

## Decomposition

- source_issue: `BUG-549-blank-viewer-hides-decision-studio-and-header-chip`
- change_count: 1
- this_change: fix-readonly-case-viewer-and-studio-access
- carried_issues: `BUG-562-readonly-viewer-notready-brief-exposes-write-draft-cta`, `BUG-548-cases-detail-evidence-doc-buttons-dead`, `BUG-566-doc-actions-copies-stub-as-copied-on-final-refusal`, `BUG-570-split-pane-doc-actions-duplicates-cockpit-tab-and-aria-ids`, `BUG-556-dsh-markdown-wrong-labels-shape-and-dropped-classname`
- why_this_many: All six defects occur strictly on the BizSim read-only viewer, Cases/doc preview, right-sidebar Cockpit tab, and Markdown host-primitive presentation surfaces under `cockpit/ui`.
- not_split_because: Grouping into one contract change consolidates overlapping edits in `cockpit-hub.mjs`, `brief.mjs`, `doc-actions.mjs`, `helpers.mjs`, and `dictionaries-*-intake.mjs` with shared verification across `cockpit-client`, `cockpit-cases-client`, and `cockpit-expert-onboarding`.
- landing_order: 1) RED tests in `cockpit-client.spec.mjs`, `cockpit-cases-client.spec.mjs`, `cockpit-expert-onboarding.spec.mjs`; 2) implement client modules + rebuild `client.js`; 3) verify GREEN + census + `prove-red` x6 + archive.

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/{cockpit-hub,brief,cases,doc-actions,ambient}.mjs` & `dsh-primitives.mjs`
- seam: ui
- bounded question: How do BizSim read-only viewers, Cases previews, split-pane Cockpit links, doc copy actions, and `DshMarkdown` honor real DSH `sidebarRight`/`MarkdownText`/`session.blank` contracts without altering `vendor/dsh`?
- adjacent contracts: `cockpit/ui::Decision Studio renders evidence visuals, provenance hover, and read-only What-If`, `cockpit/ui::Unified right-sidebar tab is read-only, discoverable, and session-local`, `cockpit/ui::Blank Lead Quickstart dock and case document actions stay scoped and draft-only`
- evidence seam: Client React component suites (`cockpit-client.spec.mjs`, `cockpit-cases-client.spec.mjs`, `cockpit-expert-onboarding.spec.mjs`, `dsh-whole-client.vitest.ts`)
- not in scope: Modifying `vendor/dsh/`, altering backend `/bizsim/*` routes, or adding a 5th `CockpitShell`
- triggered policies: openspec/policies/simple-reliable-control.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/fix-readonly-case-viewer-and-studio-access`
- discovery entry: `_backlog/bugs/BUG-549-blank-viewer-hides-decision-studio-and-header-chip.md`
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs` + `tests/contracts/cockpit-cases-client.spec.mjs` + `tests/contracts/cockpit-expert-onboarding.spec.mjs`
