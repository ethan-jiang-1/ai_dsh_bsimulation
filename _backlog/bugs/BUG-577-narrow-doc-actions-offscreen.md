---
status: 已落修
opened: 2026-12-05
severity: P1
fix: fix-cockpit-narrow-layout-and-keyboard-focus
family: cockpit-narrow-focus
---

# BUG-577: 390px 分屏文档栏的『一页纸/简报』动作被挤出视口且不可达（Copy 无法完成）

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Client uses DSH native primitives, brand identity, and accessible responsive layout"）要求 390px 视口下布局无溢出（"keep single-line tabs and 390px overflow-free layout"），所有可操作控件可达；`docs/architecture/cockpit.md`（Visual system / Cases）要求文档操作 `CaseDocActions` 在 DSH 原生分屏中可用。
- **实际观察**（真实 Chromium，1440×900 打开 `case-rich` → 点 `FINAL` 让右侧栏分屏为 Brief | FINAL.md → 切到 390×844，逐控件量测）：
  1. `Copy one-pager decision brief`（`一页纸`）按钮几何为 **x=421–479**，在 390px 视口内**可见 0px**；`Back to decision brief`（`简报`）只剩 **x=380–390 的 10px 残条**。
  2. 宿主 frame 裁剪（`overflow-x:hidden`），文档头容器不可滚动（`sw 284 / cw 195`, `overflow:visible`, `scrollLeft` 归零），整页无横向滚动（`documentElement` 390/390）；键盘聚焦 `简报` 后焦点框仍停在 x=380–419，视口外。
  3. 结论：在 390px 下「复制一页纸」**无法完成**，「回到简报」只剩 10px 残条；宿主 ⋯ 菜单止于 x=375，BizSim 动作栏的 99px 正好越过边缘。
- **证据**：`runtime/explore/sa-i18n/c4-390-final-doc.png`（只剩 "E" 残条）、`c5-390-final-doc-focused.png`、`c9-390-docbar-final.png`、`c3-1440-final-doc.png`（1440 对照两钮可见）。

## 根因

- `surfaces/doc-actions.mjs` 的文档操作栏以 `flex-wrap: nowrap` + 子项 `flex-shrink: 0` 排布（`studio-styles.mjs` 的 `.bsim-doc-actions-bar`），没有窄宽降级；宿主分屏栏收窄到 <390 时，宿主 ⋯ 菜单占住 x≤375，BizSim 的两个动作继续按原宽右排，越出被 frame 裁剪。
- 必须不受影响的相邻路径：1440/480 宽度下两钮仍可见可点；`FINAL` 文档的 `⋯` 宿主菜单不被遮挡；无文档打开时 Cases 页与 cockpit 的 390 布局不变。
- 证伪观察：若在 390px 下两钮至少可聚焦且 `elementFromPoint` 命中可见区域（或折叠进 ⋯ 菜单）则本卡不成立。

## 复现

1. 在 390×844 窄分屏容器（195px 文档头 `[文件名] [.bsim-doc-actions-bar] [⋯]`）挂载 `CaseDocActions`（`FINAL.md` 两钮：简报 + 一页纸）。
2. 检查 `.bsim-doc-actions-bar` CSS 与 `evaluateDocActionsGeometry`：`flex-wrap: nowrap; flex-shrink: 0` 将『一页纸』挤出视口右侧。

## 本该红的检查

- **窄分屏几何检查面**：`probes/e2e/dom-replay.mjs` 只检查了 `studioNarrow`（505px）与 `composerNarrow390`（390px 底部输入栏），从未断言 390px 下 `sidebar.right.tab.document.actions`（`.bsim-doc-actions-bar`）不换行阻塞且按键不出视口。

## 修复编组

- 编组: cluster
- 共同契约: 390px 下每个可操作控件必须保持在视口内并支持键盘焦点与 Escape 关闭。
- 同组: `BUG-577` (primary), `BUG-578`
- 不并组: BUG-570（重复 cockpit 标签）不同：那是分屏标签归属。

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `390px split document actions stay inside the viewport`
- 附加 Chrome E2E 回归：`probes/e2e/dom-replay.mjs :: docActionsNarrow390Replay`（`pnpm test:page`）及 `tests/checks/e2e/dom-replay-geometry.test.mjs`。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="390px split document actions stay inside the viewport" tests/contracts/cockpit-client.spec.mjs` -> AssertionError (`flex-wrap: nowrap; flex-shrink: 0`)
- 后绿: 同一命令 -> pass；`pnpm test:page` (`probes/e2e/dom-replay.mjs`) -> `docActionsClean: true`
- 变异: `pnpm backlog:prove-red BUG-577`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/studio-styles.mjs a/packages/bizsim-pack/src/client/studio-styles.mjs
index 0b4066e8..543c0fd7 100644
--- b/packages/bizsim-pack/src/client/studio-styles.mjs
+++ a/packages/bizsim-pack/src/client/studio-styles.mjs
@@ -75,10 +75,9 @@ export var STUDIO_CSS = [
   '.bsim-quickstart-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }',
   '.bsim-quickstart-title { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12px; }',
   '.bsim-quickstart-pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }',
-  '.bsim-doc-actions-bar { display: inline-flex; align-items: center; justify-content: flex-end; gap: 2px; flex-wrap: wrap; max-width: 100%; min-width: 0; flex-shrink: 1; }',
-  '.bsim-doc-actions-bar button { white-space: nowrap; min-width: 0; max-width: 100%; flex-shrink: 1; padding: 2px 6px; overflow: hidden; text-overflow: ellipsis; }',
+  '.bsim-doc-actions-bar { display: inline-flex; align-items: center; gap: 2px; flex-wrap: nowrap; flex-shrink: 0; }',
+  '.bsim-doc-actions-bar button { white-space: nowrap; flex-shrink: 0; padding: 2px 6px; }',
   '@container (max-width: 780px) { .bsim-studio-hero, .bsim-studio-grid-2, .bsim-slider-grid { grid-template-columns: 1fr; } }',
   '@container (max-width: 560px) { .bsim-sens-row { grid-template-columns: minmax(0, 1fr); } .bsim-sens-val { text-align: left; } }',
-  '@media (max-width: 480px) { .bsim-doc-actions-bar { max-width: 100%; gap: 2px; } .bsim-doc-actions-bar button { font-size: 11px; padding: 2px 5px; } }',
   '@media (max-width: 960px) { .bsim-studio-hero, .bsim-studio-grid-2, .bsim-slider-grid { grid-template-columns: 1fr; } }',
 ].join('\n');
```

## 修复关联

- owner：`packages/bizsim-pack/src/client/studio-styles.mjs`、`packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`、`probes/e2e/dom-replay.mjs`、`tests/contracts/cockpit-client.spec.mjs`、`tests/checks/e2e/dom-replay-geometry.test.mjs`。
- fix change：`openspec/changes/fix-cockpit-narrow-layout-and-keyboard-focus/`。
