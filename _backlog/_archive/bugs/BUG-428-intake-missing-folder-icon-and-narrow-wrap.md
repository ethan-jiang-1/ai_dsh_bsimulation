---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-intake-client-dsh-contract
family: none
review: agent
reviewed: 2026-12-03
reviewer: subagent:d05d00ea-e056-435d-a926-f950d1160061
review_note: backlog:prove-red BUG-428-intake-missing-folder-icon-and-narrow-wrap RED then GREEN; archived with fix-intake-client-dsh-contract
---

# BUG-428: Folder import buttons use nonexistent DSH icon name, wrap at 390px, and double-border cue-only strip

## 症状

在真实 DSH Web GUI（暗色/亮色、1280px 与 390px 视口）中观察到三处同源的 UI 渲染缺陷：
1. `QuickstartDock` 中的「导入资料文件夹」按钮与 `ImportFolderEntry` 中的「资料文件夹」按钮均缺失文件夹图标（实际渲染纯文字无 SVG）。
2. 在 390px 窄屏视口下，底部工具栏按钮「资料文件夹」换行折断为「资料文件 / 夹」。
3. 当 `QuickstartDock` 仅显示单条状态横幅（如 `excelWarn`、`docReady`、`ideaOnly`）而隐藏空闲导引行时，外层 `.bsim-intake-strip` 与内层 `.bsim-intake-cue` 同时渲染圆角边框，形成嵌套双层边框盒。

违反契约：
- `vendor/dsh/packages/client/ui-primitives`（真实导出图标名为 `IconFolderOpenOutlineRegular`，不存在 `IconFolderOutlineRegular`）
- `openspec/specs/cockpit/ui/spec.md`（使用真实 DSH 原语/图标，在桌面与窄屏均紧凑不折断、不堆叠多余外壳）

## 根因

- **Trigger**：`QuickstartDock` / `ImportFolderEntry` 渲染文件夹按钮，或在仅显示 `cueNode` 状态及 390px 窄视口下渲染。
- **Mechanism**：
  1. `surfaces/quickstart.mjs` 与 `surfaces/intake-actions.mjs` 调用 `dshIcon('IconFolderOutlineRegular', ...)`，而 `@deepseek-ai/dsh-client-ui-primitives` 仅导出 `IconFolderOpenOutlineRegular` / `IconFolderCloseRegular`，导致 `dshIcon` 返回 `null`。
  2. `ImportFolderEntry` 未加 `white-space: nowrap` 样式类，窄屏下工具栏空间压缩导致中文按钮标签纵向折行。
  3. `QuickstartDock` 在 `!showEmptyGuide && cueNode` 时仍使用带边框和内边距的 `.bsim-intake-strip` 外壳包裹已自带边框与内边距的 `.bsim-intake-cue`。
- **Owner**：`packages/bizsim-pack/src/client/surfaces/quickstart.mjs`、`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`、`packages/bizsim-pack/src/client/shell.mjs`。
- **Boundary**：完整空闲导引条（`showEmptyGuide === true`）仍保留 `.bsim-intake-strip` 单层外框，且不改变其它 DSH 工具栏按钮样式。
- **Falsifier**：
  1. 用真实 `vendor/dsh/packages/client/ui-primitives` 图标表核对图标名，`dshIcon('IconFolderOpenOutlineRegular')` 返回有效元素。
  2. `ImportFolderEntry` 带 `bsim-toolbar-entry`（`white-space: nowrap`），`QuickstartDock` 仅显示 `cueNode` 时带 `bsim-intake-strip--cue-only`（无外框/内边距）。

## 复现

在隔离 dev GUI 加载空白 Lead 会话，分别在 1280×820 与 390×820 视口截图检查，并在输入框键入文字进入 `ideaOnly` 单横幅态；检查按钮内是否存在 `<svg>`、390px 下「资料文件夹」是否折行、以及单横幅态是否双层边框。

## 本该红的检查

P2 视觉与图标名检查面：原单元测试未校验 `dshIcon` 参数名是否在真实 `@deepseek-ai/dsh-client-ui-primitives` 导出集合中，也未测试 cue-only 容器修饰类与工具栏按钮防折行类。

## 修复编组

- 编组: cluster
- 共同契约: Executive Concierge 客户端导引与文件夹导入组件必须严格遵守 DSH `ui-conversation` / `ui-primitives` 真实槽位与输入契约，并保证空白 Lead 会话的所有交互反馈准确可见。
- 同组: BUG-425

## 修好判据

- 永久回归: tests/contracts/cockpit-intake-concierge.spec.mjs :: folder import entries use valid DSH IconFolderOpenOutlineRegular icon, nowrap toolbar class, and cue-only container without double border
- 边界保持绿色: 完整空闲导引条保持单层外框，且 1280px/390px 暗色与亮色截图目视无折行、有图标、无双边框。

## 红绿证据

- 先红: `node --test --test-name-pattern="folder import entries use valid DSH IconFolderOpenOutlineRegular icon, nowrap toolbar class, and cue-only container without double border" tests/contracts/cockpit-intake-concierge.spec.mjs` -> `AssertionError: QuickstartDock must render valid DSH folder icon (0 !== 1)`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-428-intake-missing-folder-icon-and-narrow-wrap`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
@@ -232,7 +232,7 @@
   if (!cueNode && !showEmptyGuide) return null;
 
   return React.createElement('section', {
-    className: showEmptyGuide ? 'bsim-intake-strip' : 'bsim-intake-strip bsim-intake-strip--cue-only',
+    className: 'bsim-intake-strip',
     'aria-label': tr(t, 'intake.title'),
   },
   cueNode,
@@ -251,6 +251,6 @@
             onClick: function () {
               props.onImportFolder({ sessionId: sid, workspace: cwd, inputActions: props.inputActions });
             },
-          }, dshIcon('IconFolderOpenOutlineRegular', { size: 13 }) || null, tr(t, 'intake.importFolder'))
+          }, dshIcon('IconFolderOutlineRegular', { size: 13 }) || null, tr(t, 'intake.importFolder'))
           : null),
       React.createElement(DshButton, {
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-intake-client-dsh-contract/proposal.md`
- `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`
- `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`
- `packages/bizsim-pack/src/client/shell.mjs`
- `tests/contracts/cockpit-intake-concierge.spec.mjs`
