---
status: 已修
opened: 2026-12-07
severity: P1
fix: fix-dsh-022-cockpit-round3
family: cockpit-022-cases-hub-errors-empty-and-doc-nav
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red RED -> GREEN passed; verified in 2026-12-07-fix-dsh-022-cockpit-round3 (whole-client + Chrome DOM replay + host specs).
---

# BUG-633: Cases mobile detail view hides opening.error inside display:none master pane

## 症状

在窄屏 / 移动端（`<= 820px`，DSH 0.2.2 live `390×820` 实测）打开某个案件的预览窗格（`.bsim-cases-page--detail`）后，用户在详情窗格右上角点击「打开」若发生错误（如 `/bizsim/session/enter` 失败），界面没有任何可见错误反馈——`.bsim-state--error` DOM 节点虽然存在，但宽高为 `w: 0, h: 0`（完全不可见）。

违反 `openspec/specs/cockpit/ui/spec.md`「Cases hub lists, groups, previews, and opens cases read-only」与「Client uses DSH native primitives, brand identity, and accessible responsive layout」。

## 根因

- Trigger：`<= 820px` 视口下在 `Cases` 打开 `CaseDetailPane` 并触发 `openSelected` 失败。
- Mechanism：`packages/bizsim-pack/src/client/shell.mjs` 的 `@media (max-width: 820px)` 规则将 `.bsim-cases-page--detail .bsim-cases-master` 设为 `display: none`，而 `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`Cases` / `CaseDetailPane`）仅把 `opening.error` 渲染在 `masterContent` 内部，导致移动端详情页彻底吞掉打开失败提示。
- Owner：`packages/bizsim-pack/src/client/surfaces/cases.mjs` 与 `packages/bizsim-pack/src/client/shell.mjs`。
- Boundary：宽屏桌面端（`>= 821px`）两栏并排时只显示一处错误提示（不重复渲染）；成功打开或点击刷新/关闭时错误同步清除；移动端（`<= 820px`）保持零横向溢出。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. `390×820` 挂载 `Cases`，点击任一案件进入 `CaseDetailPane`（`masterContent` 被 `display: none` 隐藏）；
2. 在详情头部点击「打开」并使 `openCase` 返回失败，观察错误提示不在 `CaseDetailPane` 内渲染，用户视野内错误区域宽高为 `0×0`。

## 本该红的检查

`tests/contracts/dsh-whole-client.vitest.ts` 与 `probes/e2e/dom-replay.mjs` 仅在桌面端或无错打开下检查 `Cases` 与 `CaseDetailPane`，未覆盖窄屏详情态下的 `opening.error` 可见性（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: Cases Hub 的错误归因、移动端错误反馈、零案件空态与文档跳转导航必须在所有视口与状态下保持诚实、清晰且不报错
- 同组: BUG-634, BUG-635, BUG-636

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: Cases mobile detail pane surfaces openError visibly at 390px when master is hidden
- Boundary：桌面端只显示一处打开错误提示；`probes/e2e/dom-replay.mjs` `--only casesMobileError` 验证真实 Chrome `390×820` 下错误区域可见且零横向溢出。

## 红绿证据

- 先红: `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "Cases mobile detail pane surfaces openError visibly at 390px when master is hidden" tests/contracts/dsh-whole-client.vitest.ts` -> FAIL (`Timed out waiting for CaseDetailPane renders .bsim-cases-detail-error`)
- 后绿: 同一 Vitest 命令 -> PASS (`tests 1, pass 1, fail 0`) + `node probes/e2e/dom-replay.mjs --only casesMobileError` Chrome 390x820 PASS
- 变异: `pnpm backlog:prove-red BUG-633-cases-mobile-detail-hides-open-error`

```diff
--- a/packages/bizsim-pack/src/client/shell.mjs
+++ b/packages/bizsim-pack/src/client/shell.mjs
@@ -218,7 +218,6 @@
       '.bsim-input { width: 100%; box-sizing: border-box; font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 6px 10px; }',
       '.bsim-case--selected { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }',
       '@media (max-width: 820px) { .bsim-cases-page { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow-x: hidden; overflow-y: auto; padding: 12px; } .bsim-cases-master, .bsim-cases-detail { flex: 0 0 auto; min-height: max-content; overflow: visible; padding: 0; } .bsim-cases-page--detail .bsim-cases-master { display: none; } }',
-      '@media (min-width: 821px) { .bsim-cases-detail-error { display: none; } }',
       '.bsim-header-chip { position: relative; display: inline-flex; align-items: center; }',
       '.bsim-header-trigger { display: inline-flex; align-items: center; gap: 6px; }',
       '.bsim-header-popover { position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 20; min-width: 180px; max-width: calc(100vw - 16px); display: grid; gap: 4px; padding: 8px; border: 0; border-radius: var(--dsw-radius-md); box-shadow: var(--dsw-elevation-panel); }',
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -67,9 +67,6 @@
       React.createElement('div', { style: { display: 'flex', gap: 6, flexShrink: 0 } },
         React.createElement(DshButton, { type: 'button', variant: 'primary', size: 'sm', disabled: Boolean(selected.row.error) || props.busy || props.disableOpen, onClick: props.open }, props.busy ? tr(t, 'cases.opening') : tr(t, 'cases.open')),
         React.createElement(DshButton, { type: 'button', variant: 'ghost', size: 'sm', onClick: props.close }, tr(t, 'cases.closePreview')))),
-    props.openError
-      ? React.createElement('div', { className: 'bsim-state bsim-state--error bsim-cases-detail-error', role: 'alert', style: { marginBottom: 10 } }, tr(t, 'cases.openFailed') + ': ' + props.openError)
-      : null,
     body);
 }
 
@@ -387,7 +384,6 @@
       sessionId: (selectedItem.row && selectedItem.row.sessionId) || resolvedSessionId || fallbackSessionId || null,
       openDocument: props.openDocument,
       openWithDoc: typeof props.openCase === 'function' ? function (rel) { openItem(selectedItem, rel); } : undefined,
-      openError: opening.error,
       busy: Boolean(opening.id === selectedItem.row.path),
       disableOpen: anyOpening && opening.id !== selectedItem.row.path,
       open: function () { openItem(selectedItem); },
```

## 修复关联

- change: `fix-dsh-022-cockpit-round3`
- files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`
