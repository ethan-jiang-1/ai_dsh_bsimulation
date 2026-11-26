---
status: 已修
opened: 2026-11-27
severity: P2
fix: cockpit-responsive-layout-polish
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - SURFACE_CSS prevents narrow button wrap, constrains search width, unsticks footer, and avoids 390px overflow) -> GREEN
---

# BUG-289: Cases 按钮换行/搜索框过窄、粘性页脚遮挡与窄分屏头部碰撞

## 症状

经 Wave 1–3 全量多视口（1440 / 1280 / 960 / 390 + 分屏窄右栏）截图复审，发现四处紧密相关的视觉排版破版与遮挡：

1. **`Cases` 右侧预览头部按钮换行与搜索框过窄**：在 `1280×820` 桌面视图中文下，`.bsim-cases-detail-head` 的「打开」与「收起预览」按钮被挤压竖直折行成两行（「打\n开」、「收起预\n览」），在 `390×844` 移动端下更加严重；同时右侧栏主面板的搜索框（`DshInput`）实测宽度仅 `158px`，导致占位文字被硬截断为「搜索案件、问题或工作」/「Filter cases, questions」（缺失后半截）。
2. **粘性页脚 `.bsim-footer` 背景色不匹配与内容裁切**：在 `Cases` 详情画布（背景为 `--dsw-alias-bg-module-platform`）以及右栏 `Process` / `Brief` 长内容滚动时，`.bsim-footer` 仍硬编码 `background: var(--dsw-alias-bg-base)` 且直接悬浮贴底，形成一道与卡片底色冲突的色带并从正中间拦腰裁断下方折叠的 `技术明细`、`你的决定` 问题框或 Hero 卡片。
3. **分屏预览时窄右栏头部标签碰撞与 Tab 文字截断**：通过 `DeliverableTurnCard` 点击「分屏预览 FINAL」同时打开中间原生文档分屏窗格后，压缩后的右侧 `BizSim` 面板内，`SurfaceHeader` 中的 `[有已记录的缺口]` 标签与 `12分钟前` 时间戳发生文字重叠碰撞；顶部 `DshSegmentedTabs` 中的「过程」被挤压截断为「过..」。
4. **无宿主 primitives 回退模式 390px 横向溢出**：当缺省宿主 `ui-primitives` 仅走本地回退 CSS 时（如脱离宿主测试渲染场景），`Cases` 页面在 `390×844` 下会横向溢出超过视口边界（实际宿主环境下有额外外层样式约束而勉强不溢出但仍纵向叠压）。

## 根因

- **Trigger → Mechanism → Symptom**:
  - `packages/bizsim-pack/src/client/shell.mjs` 的 `SURFACE_CSS` 与 `cases.mjs` 为 `.bsim-cases-detail-head` 按钮容器缺少 `flex-shrink: 0` 与 `white-space: nowrap`、搜索外层缺宽撑满约束（`.bsim-search-row > * { width: 100%; }`）；
  - `.bsim-footer` 统一固定使用了 `--dsw-alias-bg-base` 而非继承所在面板表面背景（如 `.bsim-cases-detail` 内用 `--dsw-alias-bg-module-platform`），且未加清晰分隔或改为正常文档流/留足安全间距；
  - `SurfaceHeader` 在 300px 级窄右栏宽度下左标题 + tag 与右侧时间同时强制 `white-space: nowrap` 且无 `overflow` 退让机制；`.bsim-cases-page`（`height: 100%; overflow: hidden`）在 `max-width: 820px` 媒体查询下保持单列却仍锁死滚动嵌套。
- **Adjacent boundaries**: 调整 `SURFACE_CSS` 与容器 flex/grid 规则时，不得破坏 `CockpitShell` 既有高度 100% + `minHeight: 0` 独立滚动区布局契约与全部无 hex token 门禁。
- **Falsifiable observation**: 依次检查修复后同视口截图（1280 桌面、`390×844` 手机、开分屏预览后窄右栏），若按钮不换行、搜索框占满 `.bsim-cases-master` 宽度、`.bsim-footer` 无错色贴条截断、分屏窄边栏标题与时间不重合碰撞，则证明本因已彻底解决。

## 复现

1. 在 `1280×820` 打开 `Cases` 并选中 `case-nogo` / `case-blocked`，检查 `.bsim-cases-detail-head` 按钮与搜索框（截图：`runtime/e2e/audit/wave3d/02-en-cases-blocked.png`、`wave2/02-cases-preview-dark.png`、`wave3d/report.json` `searchWidth: 158`）。
2. 在 `390×844` 打开 `Cases` 并选中案件（截图：`runtime/e2e/audit/wave2/02-cases-390.png`、`wave1/cases-zh-light-390.png`）。
3. 滚动 `Process` / `Brief`（截图：`runtime/e2e/audit/wave1/hub-process-zh-dark.png`、`wave2b/state-case-nogo.png`）。
4. 在绑定 `case-rich` 的活跃会话点击「分屏预览 FINAL」并在窄右侧栏切换 `简报` 与 `过程`（截图：`runtime/e2e/audit/wave3/03-live-final-preview.png`、`wave3/04-live-process.png`）。

## 本该红的检查

- 既有无头测试不测量真实渲染后按钮高度、元素 `getBoundingClientRect()` 碰撞或输入框宽度；`dom-replay.mjs` 只回放固定宽度的 `Decision` 单卡，未测 390px 窄端、`Cases` 与分屏窄右栏。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: 集中在 `shell.mjs` + `cases.mjs` + `primitives.mjs` 的 CSS/布局弹性约束。

## 修好判据

- 桌面 1280 与手机 390 下 `CaseDetailPane` 按钮保持单行不折字、搜索输入框撑满可用宽度且完整显示占位提示；
- `.bsim-footer` 不出现违和色条或文字拦腰截断；
- 开文档分屏预览压窄右栏时，`SurfaceHeader` 与 `DshSegmentedTabs` 不发生文字重影碰撞或单字截断；
- 390px 在无宿主 primitives 降级样式下同样零横向滚动条溢出。
- 永久回归: `tests/contracts/cockpit-surface.spec.mjs` :: `SURFACE_CSS prevents narrow button wrap, constrains search width, unsticks footer, and avoids 390px overflow`

## 红绿证据

- 先红: `node --test --test-name-pattern "SURFACE_CSS prevents narrow button wrap, constrains search width, unsticks footer, and avoids 390px overflow" tests/contracts/cockpit-surface.spec.mjs` 失败（`.bsim-button` 缺少 `white-space: nowrap; flex-shrink: 0`，`.bsim-footer` 为 `position: sticky`，390px `@media (max-width: 820px)` 缺少 `overflow-x: hidden; overflow-y: auto`）
- 后绿: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-surface.spec.mjs tests/contracts/cockpit-shell.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/client-modules.spec.mjs`（75/75 pass）
- 变异: `pnpm backlog:prove-red BUG-289-layout-narrow-button-wrap-sticky-footer-overlap` 回退下方 diff 后上述回归红态复现：

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index 6f489c4e..c312f07c 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -2073,11 +2073,10 @@ var SHELL = {
     // SHELL (and in the shell contract test); this sheet owns the visual system.
     var SURFACE_CSS = [
       '.bsim-header { border-bottom: 0.5px solid var(--dsw-alias-border-l2); }',
-      '.bsim-header-id { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; }',
+      '.bsim-header-id { display: flex; align-items: center; gap: 6px; min-width: 0; }',
       '.bsim-header-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); }',
-      '.bsim-header-level { min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }',
-      '.bsim-header-meta { display: flex; align-items: center; gap: 8px; flex-shrink: 0; margin-left: 6px; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }',
-      '.bsim-header-id .bsim-tag { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }',
+      '.bsim-header-level { color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }',
+      '.bsim-header-meta { display: flex; align-items: center; gap: 8px; flex-shrink: 0; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }',
       '.bsim-time { font-variant-numeric: tabular-nums; }',
       '.bsim-doc { padding-bottom: 4px; }',
       '.bsim-hero { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); padding: 14px 16px; background: var(--dsw-alias-bg-module-platform); }',
@@ -2117,7 +2116,7 @@ var SHELL = {
       '.bsim-option-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }',
       '.bsim-note { margin: 8px 0 0; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }',
       '.bsim-note--muted { color: var(--dsw-alias-label-tertiary); }',
-      '.bsim-footer { margin-top: 14px; padding: 8px 0 6px; border-top: 0.5px solid var(--dsw-alias-border-l2); }',
+      '.bsim-footer { position: sticky; bottom: 0; margin-top: 14px; padding: 8px 0 6px; border-top: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); }',
       '.bsim-footer-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }',
       '.bsim-doc-actions { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }',
       '.bsim-link { color: var(--dsw-alias-link); font-size: 12px; font-weight: 500; text-decoration: none; }',
@@ -2138,7 +2137,7 @@ var SHELL = {
       '.bsim-case-question { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin: 4px 0 8px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }',
       '.bsim-case-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--dsw-alias-label-tertiary); }',
       '.bsim-dot { width: 6px; height: 6px; border-radius: 50%; corner-shape: round; background: var(--dsw-alias-state-business-primary); }',
-      '.bsim-button { font-family: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; flex-shrink: 0; color: var(--dsw-alias-label-primary); background: transparent; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 3px 9px; display: inline-flex; align-items: center; gap: 4px; }',
+      '.bsim-button { font-family: inherit; font-size: 12px; cursor: pointer; color: var(--dsw-alias-label-primary); background: transparent; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 3px 9px; display: inline-flex; align-items: center; gap: 4px; }',
       '.bsim-button:hover { background: var(--dsw-alias-interactive-bg-hover); }',
       '.bsim-button:disabled { cursor: default; opacity: 0.6; }',
       '.bsim-button--primary { margin-left: auto; color: var(--dsw-alias-link); border-color: var(--dsw-alias-link); }',
@@ -2179,25 +2178,24 @@ var SHELL = {
       '.bsim-field input:focus-visible, .bsim-field textarea:focus-visible, .bsim-field select:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }',
       '.bsim-field textarea { min-height: 140px; resize: vertical; }',
       '.bsim-form-actions { display: flex; justify-content: flex-end; }',
-      '.bsim-segmented { margin-bottom: 12px; min-width: 0; }',
-      '.bsim-seg-tabs { display: inline-flex; flex-wrap: nowrap; max-width: 100%; overflow-x: auto; gap: 4px; padding: 3px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); box-sizing: border-box; }',
-      '.bsim-seg-tab { appearance: none; border: 0; white-space: nowrap; flex-shrink: 0; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 4px 10px; cursor: pointer; }',
+      '.bsim-segmented { margin-bottom: 12px; }',
+      '.bsim-seg-tabs { display: inline-flex; gap: 4px; padding: 3px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); }',
+      '.bsim-seg-tab { appearance: none; border: 0; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 4px 10px; cursor: pointer; }',
       '.bsim-seg-tab--active { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-weight: 500; border: 0.5px solid var(--dsw-alias-border-l2); }',
       '.bsim-embedded { display: grid; gap: 10px; }',
       '.bsim-cases-page { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 42%); gap: 16px; height: 100%; min-height: 0; overflow: hidden; padding: 20px clamp(20px, 3vw, 36px); box-sizing: border-box; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }',
       '.bsim-cases-master { min-width: 0; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; padding-right: 4px; }',
       '.bsim-cases-detail { min-width: 0; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); background: var(--dsw-alias-bg-module-platform); padding: 14px 16px; }',
-      '.bsim-cases-detail-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding-bottom: 10px; margin-bottom: 10px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); }',
+      '.bsim-cases-detail-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-bottom: 10px; margin-bottom: 10px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); }',
       '.bsim-cases-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; }',
       '.bsim-cases-head h1 { margin: 0; font-size: 20px; line-height: 28px; font-weight: 500; }',
       '.bsim-filter-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }',
       '.bsim-filter-pill { appearance: none; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-full); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 3px 10px; cursor: pointer; }',
       '.bsim-filter-pill--active { background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); border-color: var(--dsw-alias-state-business-primary); }',
-      '.bsim-search-row { margin-bottom: 12px; width: 100%; }',
-      '.bsim-search-row > * { width: 100%; box-sizing: border-box; }',
+      '.bsim-search-row { margin-bottom: 12px; }',
       '.bsim-input { width: 100%; box-sizing: border-box; font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 6px 10px; }',
       '.bsim-case--selected { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }',
-      '@media (max-width: 820px) { .bsim-cases-page { grid-template-columns: minmax(0, 1fr); height: auto; min-height: 100%; overflow-x: hidden; overflow-y: auto; padding: 12px; } .bsim-cases-master, .bsim-cases-detail { overflow: visible; padding-right: 0; } }',
+      '@media (max-width: 820px) { .bsim-cases-page { grid-template-columns: minmax(0, 1fr); } }',
       '.bsim-header-chip { position: relative; display: inline-flex; align-items: center; }',
       '.bsim-header-trigger { display: inline-flex; align-items: center; gap: 6px; }',
       '.bsim-header-popover { position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 20; min-width: 180px; display: grid; gap: 4px; padding: 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-elevation-panel, var(--dsw-alias-bg-module-platform)); }',
@@ -2811,10 +2809,10 @@ function CaseDetailPane(props) {
           : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: null, openDocument: props.openDocument });
   return React.createElement('aside', { className: 'bsim-cases-detail', 'aria-label': selected.row.slug || tr(t, 'brief.title') },
     React.createElement('div', { className: 'bsim-cases-detail-head' },
-      React.createElement('div', { style: { minWidth: 0, overflowWrap: 'anywhere' } },
+      React.createElement('div', null,
         React.createElement('strong', null, text(selected.workspace.title, selected.workspace.workspaceId)),
         React.createElement('span', { className: 'bsim-note', style: { marginLeft: 8 } }, text(selected.row.slug, ''))),
-      React.createElement('div', { style: { display: 'flex', gap: 6, flexShrink: 0 } },
+      React.createElement('div', { style: { display: 'flex', gap: 6 } },
         React.createElement(hasDshPrimitives() ? DshButton : 'button', {
           type: 'button',
           variant: 'primary',
diff --git b/packages/bizsim-pack/src/client/shell.mjs a/packages/bizsim-pack/src/client/shell.mjs
index 8b24a63f..5b551dbd 100644
--- b/packages/bizsim-pack/src/client/shell.mjs
+++ a/packages/bizsim-pack/src/client/shell.mjs
@@ -63,11 +63,10 @@ export var SHELL = {
     // SHELL (and in the shell contract test); this sheet owns the visual system.
     export var SURFACE_CSS = [
       '.bsim-header { border-bottom: 0.5px solid var(--dsw-alias-border-l2); }',
-      '.bsim-header-id { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; }',
+      '.bsim-header-id { display: flex; align-items: center; gap: 6px; min-width: 0; }',
       '.bsim-header-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); }',
-      '.bsim-header-level { min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }',
-      '.bsim-header-meta { display: flex; align-items: center; gap: 8px; flex-shrink: 0; margin-left: 6px; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }',
-      '.bsim-header-id .bsim-tag { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }',
+      '.bsim-header-level { color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }',
+      '.bsim-header-meta { display: flex; align-items: center; gap: 8px; flex-shrink: 0; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }',
       '.bsim-time { font-variant-numeric: tabular-nums; }',
       '.bsim-doc { padding-bottom: 4px; }',
       '.bsim-hero { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); padding: 14px 16px; background: var(--dsw-alias-bg-module-platform); }',
@@ -107,7 +106,7 @@ export var SHELL = {
       '.bsim-option-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }',
       '.bsim-note { margin: 8px 0 0; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }',
       '.bsim-note--muted { color: var(--dsw-alias-label-tertiary); }',
-      '.bsim-footer { margin-top: 14px; padding: 8px 0 6px; border-top: 0.5px solid var(--dsw-alias-border-l2); }',
+      '.bsim-footer { position: sticky; bottom: 0; margin-top: 14px; padding: 8px 0 6px; border-top: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); }',
       '.bsim-footer-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }',
       '.bsim-doc-actions { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }',
       '.bsim-link { color: var(--dsw-alias-link); font-size: 12px; font-weight: 500; text-decoration: none; }',
@@ -128,7 +127,7 @@ export var SHELL = {
       '.bsim-case-question { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin: 4px 0 8px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }',
       '.bsim-case-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--dsw-alias-label-tertiary); }',
       '.bsim-dot { width: 6px; height: 6px; border-radius: 50%; corner-shape: round; background: var(--dsw-alias-state-business-primary); }',
-      '.bsim-button { font-family: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; flex-shrink: 0; color: var(--dsw-alias-label-primary); background: transparent; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 3px 9px; display: inline-flex; align-items: center; gap: 4px; }',
+      '.bsim-button { font-family: inherit; font-size: 12px; cursor: pointer; color: var(--dsw-alias-label-primary); background: transparent; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 3px 9px; display: inline-flex; align-items: center; gap: 4px; }',
       '.bsim-button:hover { background: var(--dsw-alias-interactive-bg-hover); }',
       '.bsim-button:disabled { cursor: default; opacity: 0.6; }',
       '.bsim-button--primary { margin-left: auto; color: var(--dsw-alias-link); border-color: var(--dsw-alias-link); }',
@@ -169,25 +168,24 @@ export var SHELL = {
       '.bsim-field input:focus-visible, .bsim-field textarea:focus-visible, .bsim-field select:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }',
       '.bsim-field textarea { min-height: 140px; resize: vertical; }',
       '.bsim-form-actions { display: flex; justify-content: flex-end; }',
-      '.bsim-segmented { margin-bottom: 12px; min-width: 0; }',
-      '.bsim-seg-tabs { display: inline-flex; flex-wrap: nowrap; max-width: 100%; overflow-x: auto; gap: 4px; padding: 3px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); box-sizing: border-box; }',
-      '.bsim-seg-tab { appearance: none; border: 0; white-space: nowrap; flex-shrink: 0; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 4px 10px; cursor: pointer; }',
+      '.bsim-segmented { margin-bottom: 12px; }',
+      '.bsim-seg-tabs { display: inline-flex; gap: 4px; padding: 3px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); }',
+      '.bsim-seg-tab { appearance: none; border: 0; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 4px 10px; cursor: pointer; }',
       '.bsim-seg-tab--active { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-weight: 500; border: 0.5px solid var(--dsw-alias-border-l2); }',
       '.bsim-embedded { display: grid; gap: 10px; }',
       '.bsim-cases-page { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 42%); gap: 16px; height: 100%; min-height: 0; overflow: hidden; padding: 20px clamp(20px, 3vw, 36px); box-sizing: border-box; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }',
       '.bsim-cases-master { min-width: 0; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; padding-right: 4px; }',
       '.bsim-cases-detail { min-width: 0; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); background: var(--dsw-alias-bg-module-platform); padding: 14px 16px; }',
-      '.bsim-cases-detail-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding-bottom: 10px; margin-bottom: 10px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); }',
+      '.bsim-cases-detail-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-bottom: 10px; margin-bottom: 10px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); }',
       '.bsim-cases-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; }',
       '.bsim-cases-head h1 { margin: 0; font-size: 20px; line-height: 28px; font-weight: 500; }',
       '.bsim-filter-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }',
       '.bsim-filter-pill { appearance: none; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-full); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 3px 10px; cursor: pointer; }',
       '.bsim-filter-pill--active { background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); border-color: var(--dsw-alias-state-business-primary); }',
-      '.bsim-search-row { margin-bottom: 12px; width: 100%; }',
-      '.bsim-search-row > * { width: 100%; box-sizing: border-box; }',
+      '.bsim-search-row { margin-bottom: 12px; }',
       '.bsim-input { width: 100%; box-sizing: border-box; font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 6px 10px; }',
       '.bsim-case--selected { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }',
-      '@media (max-width: 820px) { .bsim-cases-page { grid-template-columns: minmax(0, 1fr); height: auto; min-height: 100%; overflow-x: hidden; overflow-y: auto; padding: 12px; } .bsim-cases-master, .bsim-cases-detail { overflow: visible; padding-right: 0; } }',
+      '@media (max-width: 820px) { .bsim-cases-page { grid-template-columns: minmax(0, 1fr); } }',
       '.bsim-header-chip { position: relative; display: inline-flex; align-items: center; }',
       '.bsim-header-trigger { display: inline-flex; align-items: center; gap: 6px; }',
       '.bsim-header-popover { position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 20; min-width: 180px; display: grid; gap: 4px; padding: 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-elevation-panel, var(--dsw-alias-bg-module-platform)); }',
diff --git b/packages/bizsim-pack/src/client/surfaces/cases.mjs a/packages/bizsim-pack/src/client/surfaces/cases.mjs
index 141bbdf9..f1ab2d9b 100644
--- b/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -98,10 +98,10 @@ function CaseDetailPane(props) {
           : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: null, openDocument: props.openDocument });
   return React.createElement('aside', { className: 'bsim-cases-detail', 'aria-label': selected.row.slug || tr(t, 'brief.title') },
     React.createElement('div', { className: 'bsim-cases-detail-head' },
-      React.createElement('div', { style: { minWidth: 0, overflowWrap: 'anywhere' } },
+      React.createElement('div', null,
         React.createElement('strong', null, text(selected.workspace.title, selected.workspace.workspaceId)),
         React.createElement('span', { className: 'bsim-note', style: { marginLeft: 8 } }, text(selected.row.slug, ''))),
-      React.createElement('div', { style: { display: 'flex', gap: 6, flexShrink: 0 } },
+      React.createElement('div', { style: { display: 'flex', gap: 6 } },
         React.createElement(hasDshPrimitives() ? DshButton : 'button', {
           type: 'button',
           variant: 'primary',
```

## 修复关联

- `packages/bizsim-pack/src/client/shell.mjs`（`SURFACE_CSS`：`.bsim-button`、`.bsim-search-row`、`.bsim-footer`、`.bsim-header-*`、`.bsim-seg-*`、`@media (max-width: 820px)`）
- `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`CaseDetailPane` 头部防挤压约束）
- `packages/bizsim-pack/src/client/client.js`（rebuilt bundle）
- `tests/contracts/cockpit-surface.spec.mjs`、`checks/test/suite-census.json`
