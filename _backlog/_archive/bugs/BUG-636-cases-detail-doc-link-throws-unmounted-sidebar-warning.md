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

# BUG-636: CaseDetailPane document links invoke unmounted sidebarRight.openResource instead of openWithDoc

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome 中，用户在「案件」（Cases Hub）主面板点击任一案件展开右侧预览（`CaseDetailPane`），再点击底部的「完整决策简报」（或证据依据/情景测算/专家评审录等文档按钮）时，`Cases` 页面虽然位于主内容区且没有任何活跃对话右侧栏挂载，代码却先调用 `props.openDocument(...)` → `sidebarRight.openResource(...)`，触发真实控制台告警 `bizsim: openResource fallback Error: sidebarRight: no session surface is mounted`，随后才在异常 catch 后退回 `openWithDoc`；更危险的是若恰好曾存在后台挂载的 `mounted` 会话，`props.openDocument` 还会静默把文档打开在不可见的另一个会话右侧栏里而停留在 `Cases` 页面不动。

违反 `openspec/specs/cockpit/ui/spec.md`「Cases hub lists, groups, previews, and opens cases read-only」与浏览器零控制台异常/告警确定性要求。

## 根因

- Trigger：在 `Cases` 主面板打开的 `CaseDetailPane` 中点击 `FINAL.md` / `EvidenceFooter` 文档链接。
- Mechanism：`packages/bizsim-pack/src/client/surfaces/cases.mjs`（`CaseDetailPane`）构造 `openDetailDocument` 时先尝试 `props.openDocument(sid, rpath, rel)`，仅当它返回 `false` 时才回退 `props.openWithDoc(rel)`——而在 `Cases` 主面板激活时，`sidebarRight.openResource` 在 DSH `0.2.2` 下因无会话挂载直接抛错打 warning（或在错误挂载时静默打开到不可见的会话）。
- Owner：`packages/bizsim-pack/src/client/surfaces/cases.mjs`（`CaseDetailPane`）。
- Boundary：在 `Cases` 预览窗格内点击文档链接应优先通过 `openWithDoc` 打开案件会话并定位到目标文档；在对话/简报/决策台内的 `EvidenceFooter` / `FinalLink`（存在真实挂载的对话右侧栏）仍直接调用 `props.openDocument` 就地分屏打开。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 在 DSH `0.2.2` Web UI 打开 `Cases`，选中任一有 `FINAL.md` 的案件展开 `CaseDetailPane`；
2. 点击「完整决策简报」按钮，观察控制台打印 `bizsim: openResource fallback Error: sidebarRight: no session surface is mounted` 告警。

## 本该红的检查

`tests/contracts/dsh-whole-client.vitest.ts` 仅验证了 `CaseDetailPane` 内不显示 `brief.answerInChat`，未点击其内部文档链接验证是否错误调用了 `sidebarRight.openResource`（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: Cases Hub 的错误归因、移动端错误反馈、零案件空态与文档跳转导航必须在所有视口与状态下保持诚实、清晰且不报错
- 同组: BUG-633, BUG-634, BUG-635

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: CaseDetailPane document links route via openWithDoc without calling unmounted sidebarRight.openResource
- Boundary：`Brief` / `Process` / `Decision Desk` 内的 `openDocument` 直开右侧栏分屏行为保持不变；不传入 `openWithDoc` 时 `CaseDetailPane` 仍能回退调用 `openDocument`。

## 红绿证据

- 先红: `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "CaseDetailPane document links route via openWithDoc without calling unmounted sidebarRight.openResource" tests/contracts/dsh-whole-client.vitest.ts` -> FAIL (`Timed out waiting for CaseDetailPane routes FINAL click via openCase/openWithDoc`)
- 后绿: 同一 Vitest 命令 -> PASS (`tests 1, pass 1, fail 0`)
- 变异: `pnpm backlog:prove-red BUG-636-cases-detail-doc-link-throws-unmounted-sidebar-warning`

```diff
--- a/packages/bizsim-pack/src/client/dsh-primitives.mjs
+++ b/packages/bizsim-pack/src/client/dsh-primitives.mjs
@@ -317,7 +317,7 @@ export function sessionFileAddress(sessionId, filePath) {
   return 'dsh-resource://file/session/' + encodeAddressSegment(String(sessionId || '')) + '/' + pathPart;
 }
 
-export function openCaseDocument(sidebarRight, sessionId, runPath, relPath, options) {
+export function openCaseDocument(sidebarRight, sessionId, runPath, relPath) {
   if (!sidebarRight || typeof sidebarRight.openResource !== 'function' || !sessionId || !runPath) return false;
   var base = String(runPath).replace(/\/+$/, '');
   var rel = String(relPath || '').replace(/^\/+/, '');
@@ -329,11 +329,7 @@ export function openCaseDocument(sidebarRight, sessionId, runPath, relPath, opti
     sidebarRight.openResource(sessionFileAddress(sessionId, target), { preferNewPane: true });
     return true;
   } catch (err) {
-    var isUnmountedRace = Boolean(options && options.quietUnmounted && err && typeof err.message === 'string'
-      && err.message.indexOf('no session surface is mounted') >= 0);
-    if (!isUnmountedRace && typeof console !== 'undefined' && typeof console.warn === 'function') {
-      console.warn('bizsim: openResource fallback', err);
-    }
+    if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn('bizsim: openResource fallback', err);
     return false;
   }
 }
--- a/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -69,9 +69,7 @@ function triggerAutoOpenWhenMounted(sidebarRight, sessionId, runPath, openDoc) {
       return;
     }
     var tabOk = hasAutoOpenedSession(sessionId) || tryAutoOpenCockpitTab(sidebarRight, sessionId);
-    var docOk = !openDoc || (tabOk && openCaseDocument(sidebarRight, sessionId, runPath, openDoc, {
-      quietUnmounted: attemptIndex < AUTO_OPEN_DELAYS_MS.length,
-    }));
+    var docOk = !openDoc || openCaseDocument(sidebarRight, sessionId, runPath, openDoc);
     if (tabOk && docOk) { cleanup(); return; }
     if (timer === null && attemptIndex < AUTO_OPEN_DELAYS_MS.length && typeof setTimeout === 'function') {
       var delay = AUTO_OPEN_DELAYS_MS[attemptIndex++];
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -29,11 +29,13 @@
   var view = useProjection(key);
   if (!selected) return null;
   var docSessionId = (selected.row && selected.row.sessionId) || props.sessionId || null;
-  var openDetailDocument = typeof props.openWithDoc === 'function'
-    ? function (_sid, _rpath, rel) { props.openWithDoc(rel); return true; }
-    : (typeof props.openDocument === 'function'
-      ? function (sid, rpath, rel) { return props.openDocument(sid, rpath, rel) !== false; }
-      : undefined);
+  var openDetailDocument = typeof props.openDocument === 'function'
+    ? function (sid, rpath, rel) {
+      if (props.openDocument(sid, rpath, rel) !== false) return true;
+      if (typeof props.openWithDoc === 'function') { props.openWithDoc(rel); return true; }
+      return false;
+    }
+    : undefined;
   var p = view.data;
   var state = projectionState(view);
   var body = rowError
```

## 修复关联

- change: `fix-dsh-022-cockpit-round3`
- files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`
