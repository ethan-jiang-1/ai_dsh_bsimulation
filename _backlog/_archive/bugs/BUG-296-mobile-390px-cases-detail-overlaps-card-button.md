---
status: 已修
opened: 2026-11-27
severity: P1
fix: mobile-cases-detail-no-overlap
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - Cases responsive 820px rule avoids fixed overlapping two-row compression) -> GREEN
---

# BUG-296: 390px 窄屏在 Cases 选中预览时，详情面板顶部与列表卡片按钮上下叠压遮挡

## 症状

在 `390×844` 移动端/极窄视口下进入 `Cases` 页面并点击选中任意一条案件以预览右画布时：

- 虽然 `1280px` 下按钮换行与横向溢出已消除，但在 `390×844` 窄屏中，下方展开的详情面板（`.bsim-cases-detail`）顶端与上方列表（`.bsim-cases-master`）中第二张卡片（如 `case-bad-state`）右侧的「打开」按钮直接发生上下视觉重叠与半透明重影遮挡，无法正常阅读和点按。

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/shell.mjs` 的 `SURFACE_CSS` 中，`.bsim-cases-page` 设置了 `height: 100%; min-height: 0; overflow: hidden;`，而在 `@media (max-width: 820px)` 下仅将两列改为了单列（`grid-template-columns: minmax(0, 1fr)`）而未显式设置单列行高策略（`grid-template-rows`）或改由整个 `.bsim-cases-page` 统一纵向滚动 / 在选中态收起主列表。于是 `.bsim-cases-master` 与 `.bsim-cases-detail` 在有限高度内互相挤压重叠。
- **Adjacent boundaries**: 桌面宽屏（`> 820px`）左右分栏各自独立纵向滚动（Master-Detail 保持左列表右预览并排）以及无横向滚动条溢出的约束必须保持。
- **Falsifiable observation**: 在 `390×844` 下选中任意案件打开预览，若检查 `case-card` 所在 `.bsim-cases-master` 与 `.bsim-cases-detail` 的 `getBoundingClientRect()` 不再存在纵向相交区域（或窄屏互斥切换显示详情加返回），且页面零重影遮挡，即验证已修好。

## 复现

1. 将浏览器视口设置为 `390×844`，进入 `Cases` 页面。
2. 点击任意一条案件（例如 `case-unlinked`）触发选中预览。
3. 观察列表卡片与详情面板边界（实机截图：`runtime/e2e/audit-r2/wave2a/11-mobile-390-reduced-motion-dark.png`）。

## 本该红的检查

- `BUG-289` 修复仅检查了按钮高度 `btnHeight <= 36` 与横向溢出 `scrollWidth <= innerWidth`，未校验 `@media (max-width: 820px)` 且带 `.bsim-cases-page--detail` 选中态时 `.bsim-cases-master` 与 `.bsim-cases-detail` 两块区域的真实几何矩形是否相交叠压。

## 修复编组

- 编组: solo
- 不并组: 属于 `Cases` 窄屏响应式单列切换/行高布局契约（`shell.mjs`）。

## 修好判据

- 在 `390×844` 与 `820px` 以下窄视口选中案件查看详情时，列表区域与详情区域零物理重叠/透字（可流畅滚动浏览或单视图展示并用「收起预览」退回列表）。
- 永久回归: `tests/contracts/cockpit-surface.spec.mjs` :: `Cases responsive 820px rule avoids fixed overlapping two-row compression`

## 红绿证据

- 先红: `node --test --test-name-pattern="Cases responsive 820px rule avoids fixed overlapping two-row compression" tests/contracts/cockpit-surface.spec.mjs` -> AssertionError (`mobile .bsim-cases-page switches to flex layout`)
- 后绿: `node --test tests/contracts/cockpit-surface.spec.mjs` -> 9/9 pass
- 变异: `pnpm backlog:prove-red BUG-296-mobile-390px-cases-detail-overlaps-card-button`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index 8306a683..5840d464 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -2230,7 +2230,7 @@ var SHELL = {
       '.bsim-search-row > * { width: 100%; box-sizing: border-box; }',
       '.bsim-input { width: 100%; box-sizing: border-box; font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 6px 10px; }',
       '.bsim-case--selected { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }',
-      '@media (max-width: 820px) { .bsim-cases-page { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow-x: hidden; overflow-y: auto; padding: 12px; } .bsim-cases-master, .bsim-cases-detail { flex: 0 0 auto; min-height: max-content; overflow: visible; padding-right: 0; } .bsim-cases-page--detail .bsim-cases-master { display: none; } }',
+      '@media (max-width: 820px) { .bsim-cases-page { grid-template-columns: minmax(0, 1fr); height: auto; min-height: 100%; overflow-x: hidden; overflow-y: auto; padding: 12px; } .bsim-cases-master, .bsim-cases-detail { overflow: visible; padding-right: 0; } }',
       '.bsim-header-chip { position: relative; display: inline-flex; align-items: center; }',
       '.bsim-header-trigger { display: inline-flex; align-items: center; gap: 6px; }',
       '.bsim-header-popover { position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 20; min-width: 180px; display: grid; gap: 4px; padding: 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-elevation-panel, var(--dsw-alias-bg-module-platform)); }',
diff --git b/packages/bizsim-pack/src/client/shell.mjs a/packages/bizsim-pack/src/client/shell.mjs
index 0937eb7a..8b24a63f 100644
--- b/packages/bizsim-pack/src/client/shell.mjs
+++ a/packages/bizsim-pack/src/client/shell.mjs
@@ -187,7 +187,7 @@ export var SHELL = {
       '.bsim-search-row > * { width: 100%; box-sizing: border-box; }',
       '.bsim-input { width: 100%; box-sizing: border-box; font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 6px 10px; }',
       '.bsim-case--selected { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }',
-      '@media (max-width: 820px) { .bsim-cases-page { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow-x: hidden; overflow-y: auto; padding: 12px; } .bsim-cases-master, .bsim-cases-detail { flex: 0 0 auto; min-height: max-content; overflow: visible; padding-right: 0; } .bsim-cases-page--detail .bsim-cases-master { display: none; } }',
+      '@media (max-width: 820px) { .bsim-cases-page { grid-template-columns: minmax(0, 1fr); height: auto; min-height: 100%; overflow-x: hidden; overflow-y: auto; padding: 12px; } .bsim-cases-master, .bsim-cases-detail { overflow: visible; padding-right: 0; } }',
       '.bsim-header-chip { position: relative; display: inline-flex; align-items: center; }',
       '.bsim-header-trigger { display: inline-flex; align-items: center; gap: 6px; }',
       '.bsim-header-popover { position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 20; min-width: 180px; display: grid; gap: 4px; padding: 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-elevation-panel, var(--dsw-alias-bg-module-platform)); }',
```

## 修复关联

- `packages/bizsim-pack/src/client/shell.mjs`（`SURFACE_CSS`：`.bsim-cases-page`、`@media (max-width: 820px)`）
- `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`Cases`、`.bsim-cases-page--detail`）
- `packages/bizsim-pack/src/client/client.js`
- `tests/contracts/cockpit-surface.spec.mjs`
