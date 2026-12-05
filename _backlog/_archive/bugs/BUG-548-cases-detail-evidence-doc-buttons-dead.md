---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-readonly-case-viewer-and-studio-access
family: none
review: agent
reviewed: 2026-12-05
reviewer: agent
review_note: backlog:prove-red BUG-548-cases-detail-evidence-doc-buttons-dead RED then GREEN (2026-12-05-fix-readonly-case-viewer-and-studio-access)
---

# BUG-548: Cases 详情预览面板中的 BASIS/SCENARIOS/ASSESSMENT/PANEL 证据按钮点击无响应（sidebarRight 未挂载会话面）

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Cases hub lists, groups, previews, and opens cases read-only" / "Client uses DSH native primitives..."）与 `docs/architecture/cockpit.md` 要求 `Cases` 右侧详情预览面板（`CaseDetailPane`）向用户提供只读简报预览与可用的文档操作，不得展示点击后静默失效的死按钮（历史 `BUG-456` 曾专门向 `CaseDetailPane` 传递 `sessionId` 以启用 `EvidenceFooter` 证据按钮）。
- **实际观察**（真实 Chromium 浏览器访问 `http://127.0.0.1:3132` 隔离 dev GUI）：
  1. 进入左侧栏 `案件`（`Cases`）主面板，点击任意已完成案件（如 `case-rich`、`case-c2-e2e`、`case-pev-live`）展开右侧预览窗格 `CaseDetailPane`。
  2. 预览窗格底部渲染 `BASIS.md`、`SCENARIOS.md`、`ASSESSMENT.md`、`PANEL.md` 四个按钮（均未 `disabled`）。
  3. 点击其中任意按钮，页面没有任何可见变化、没有任何提示、也不切换会话或打开文档；控制台抛出警告：
     `bizsim: openResource fallback Error: sidebarRight: no session surface is mounted at SidebarRightController.require -> SidebarRightController.openResource -> openCaseDocument`。
  4. 仅 `FINAL` 链接因带有 `href="/bizsim/final?run=..."` 且 `openDocument` 返回 `false` 未调用 `preventDefault()`，意外退化为浏览器新标签页打开原始 Markdown；其余 4 个 `<button>` 没有回退路径，完全成为静默死按钮。

## 根因

- **Trigger**：用户在 `main` 面板 `dsh-bizsim-cases`（`Cases` 中心）选中任一案件，在 `CaseDetailPane` 中点击 `EvidenceFooter` 渲染的 `BASIS.md` / `SCENARIOS.md` / `ASSESSMENT.md` / `PANEL.md` 按钮。
- **Mechanism**：DSH 主机在切离会话进入 `Cases` 主面板时卸载右栏会话表面（`sidebarRight.mounted.getSnapshot() === null`，`[data-slot="rightbar"]` 宽度为 `0`）。但 `surfaces/cases.mjs`（`CaseDetailPane`）仍将 `props.openDocument` 透传给 `briefDocument` → `primitives.mjs`（`EvidenceFooter`）；`EvidenceFooter` 仅检查 `Boolean(props.openDocument && props.sessionId && props.runPath)` 而未判断右栏会话面是否挂载（或在点击前打开目标会话 / 隐藏无法就地预览的按钮）。点击触发 `dsh-primitives.mjs`（`openCaseDocument`）调用 `sidebarRight.openResource(...)`，被 DSH `SidebarRightController.require()` 以 `sidebarRight: no session surface is mounted` 拒绝并返回 `false`，`EvidenceFooter` 的 `onClick` 丢弃返回值导致静默无响应。
- **Boundary**：在已进入会话的右侧栏 `BizSim Cockpit`（`Brief` / `Process`）及会话 `Decision` 视图中，`sidebarRight` 会话表面已挂载，点击 `BASIS.md` 等按钮可正常在右栏打开原生文档预览标签页，必须保持正常。
- **Falsifier**：在真实 DSH Web 会话中切到 `Cases` 主面板、选中 `case-rich` 并点击 `CaseDetailPane` 内的 `BASIS.md` 按钮：修复后要么不在未挂载会话面的预览中暴露不可用的死按钮，要么先打开/切回对应会话再打开文档（不再出现静默无响应与 `sidebarRight: no session surface is mounted` 异常）。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`（工作区含 `runtime/default-bsim-workspace/runs/case-rich`）。
2. 在真实浏览器打开 dev GUI URL，点击左侧栏 `案件`（`dsh-bizsim-cases`）。
3. 点击 `case-rich` 卡片展开右侧 `CaseDetailPane`，滚到底部点击 `BASIS.md` 按钮。
4. 观察 DOM 与浏览器控制台：无任何弹窗/面板/页面切换，`[data-slot="rightbar"]` 保持宽度 `0`，控制台打印 `bizsim: openResource fallback Error: sidebarRight: no session surface is mounted`。

## 本该红的检查

- **入口 / 空间缺口**：现有 `tests/contracts/cockpit-cases*.spec.mjs` 仅用 mock `openDocument` 验证 `CaseDetailPane` 是否调用了 `openDocument(sessionId, runPath, rel)`，未在真实 DSH `SidebarRightController`（`Cases` 主面板下 `mounted === null`）契约下验证点击效果，导致 `BUG-456` 补传 `sessionId` 后按钮在真实浏览器中仍为死按钮。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md`（Cases hub lists, groups, previews, and opens cases read-only + Unified right-sidebar tab is read-only, discoverable, and session-local；`openspec/rejected/cockpit.md` checked: none）
- 同组: `BUG-549`, `BUG-556`, `BUG-562`, `BUG-566`, `BUG-570`
- 说明: 同属只读案件浏览与右侧栏/文档预览链路（`fix-readonly-case-viewer-and-studio-access`）。

## 修好判据

- 永久回归: tests/contracts/cockpit-cases-client.spec.mjs :: BUG-548: CaseDetailPane evidence button opens case session and previews document when sidebarRight surface is unmounted

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="BUG-548: CaseDetailPane evidence button opens case session and previews document when sidebarRight surface is unmounted" tests/contracts/cockpit-cases-client.spec.mjs` -> `AssertionError: clicking evidence button while unmounted opens the case session (0 !== 1)`
- 后绿: 同一命令 -> pass (`BUG-548` + 18/18 in `cockpit-cases-client.spec.mjs`)
- 变异: `pnpm backlog:prove-red BUG-548-cases-detail-evidence-doc-buttons-dead`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -89,13 +89,6 @@ function CaseDetailPane(props) {
   var view = useProjection(key);
   if (!selected) return null;
   var docSessionId = (selected.row && selected.row.sessionId) || props.sessionId || null;
-  var openDetailDocument = typeof props.openDocument === 'function'
-    ? function (sid, rpath, rel) {
-      if (props.openDocument(sid, rpath, rel) !== false) return true;
-      if (typeof props.openWithDoc === 'function') { props.openWithDoc(rel); return true; }
-      return false;
-    }
-    : undefined;
   var p = view.data;
   var state = projectionState(view);
   var body = view.loading && !p
@@ -109,8 +102,8 @@ function CaseDetailPane(props) {
           : p.legacy
             ? React.createElement(StateBox, null,
               React.createElement('div', null, tr(t, 'brief.legacy')),
-              React.createElement(FinalLink, { cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, runPath: p.run ? p.run.path : selected.row.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: openDetailDocument, label: tr(t, 'brief.final') }))
+              React.createElement(FinalLink, { cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, runPath: p.run ? p.run.path : selected.row.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }))
             : p.readiness && p.readiness.state === 'not_ready'
-              ? briefNotReady({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, openDocument: openDetailDocument })
-              : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, openDocument: openDetailDocument });
+              ? briefNotReady({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, openDocument: props.openDocument })
+              : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, openDocument: props.openDocument });
   return React.createElement('aside', { className: 'bsim-cases-detail', 'aria-label': selected.row.slug || tr(t, 'brief.title') },
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- `packages/bizsim-pack/src/client/primitives.mjs`
- `packages/bizsim-pack/src/client/dsh-primitives.mjs`
