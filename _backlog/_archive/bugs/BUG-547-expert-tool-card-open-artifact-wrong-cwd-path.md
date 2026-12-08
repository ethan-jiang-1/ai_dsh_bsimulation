---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-cockpit-client-dsh-host-contracts
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:2e6b1a72
review_note: Verified by 2e6b1a72 on a7683bb7; backlog:prove-red RED->GREEN passed and 84 client/defensive tests plus test:client:whole pass.
---

# BUG-547: ExpertToolCard Open artifact passes run-relative path to openFile resolving against workspace cwd instead of runPath

## 症状

在 Live Expert Room 中，`analyst`、`critic`、`panelist`、`validator` 的 `ExpertToolCard` 渲染出的“打开产物 / Open artifact”按钮点击后无法打开任何文件，DSH 宿主返回 `workspace-file/not-found`（`no entry at "basis/BASIS.md"`）。

## 根因

`extractArtifactPath`（`packages/bizsim-pack/src/client/surfaces/tool-views.mjs`）剥离了 `runs/<slug>/` 前缀并只返回相对案件的路径（如 `basis/BASIS.md`），随后 `ExpertToolCard` 直接把该相对路径传给 `props.openFile(artifactRel)`。但在真实 DSH `ui-chat`（`vendor/dsh/packages/client/ui-chat/src/client/apply.ts`）与 `workspace-files` 中，`openFile` 始终按会话头部 `session.cwd`（即项目工作区根目录，而非 `runs/<slug>/`）解析相对路径，导致访问 `<workspace>/basis/BASIS.md` 而失败。

- Boundary：打开子代理会话（`openResource`）与无产物的普通卡片不受影响；在多案件工作区中打开产物必须解析到当前案件 `runPath`（或 `runs/<slug>/<rel>`）。
- Falsification：若 `ExpertToolCard` 点击打开产物向 `openFile`/`openResource` 传入了包含当前案件路径的地址并能通过真实 DSH `workspaceFiles.read` 读取，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { setReact } from "./packages/bizsim-pack/src/client/react.mjs";
setReact({ createElement: (type, props, ...children) => ({ type, props: { ...props, children } }) });
const { ExpertToolCard } = await import("./packages/bizsim-pack/src/client/surfaces/tool-views.mjs");
const opened = [];
const el = ExpertToolCard({
  t: (k) => k,
  toolName: "analyst",
  sessionId: "session-1",
  block: { kind: "tool-result", isError: false, call: { args: { description: "Analyze", prompt: "Inspect runs/case-rich/basis/BASIS.md" } }, content: [] },
  openFile: (p) => opened.push(p),
});
function walk(node) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) { node.forEach(walk); return; }
  if (typeof node.props?.onClick === "function") node.props.onClick();
  walk(node.props?.children);
}
walk(el);
console.log("ExpertToolCard openFile called with:", JSON.stringify(opened));
'
```

实测输出：`ExpertToolCard openFile called with: ["basis/BASIS.md"]`（且在运行态 DSH RPC `workspaceFiles/read` 中读取 `"basis/BASIS.md"` 返回 `workspace-file/not-found`）。

## 本该红的检查

`tests/` 仅在组件单元测试中断言 `openFile` 回调收到了 `'basis/BASIS.md'` 字符串，未对照 `vendor/dsh` `ui-chat` `openFile` 实际按工作区 `session.cwd` 解析的宿主行为。

## 修复编组

- 编组: cluster (fix-cockpit-client-dsh-host-contracts)
- 共同契约: see BUG-546-client-open-cases-calls-missing-open-main-panel
- 同组: BUG-546-client-open-cases-calls-missing-open-main-panel, BUG-547-expert-tool-card-open-artifact-wrong-cwd-path

## 修好判据

- 永久回归: tests/contracts/cockpit-expert-onboarding.spec.mjs :: ExpertToolCard resolves open artifact against cached runPath on workspace cwd
- Boundary: openResource subagent chat link and plain run-relative unit cards without cached runPath continue working unchanged

## 红绿证据

- 先红: `node --test --test-name-pattern="ExpertToolCard resolves open artifact against cached runPath on workspace cwd" tests/contracts/cockpit-expert-onboarding.spec.mjs` -> AssertionError (`U2=1`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-547`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/registration.mjs
+++ b/packages/bizsim-pack/src/client/registration.mjs
@@ -309,7 +309,7 @@ import { resetSettings } from './settings.mjs';
           });
         });
       }, 'bizsim: quickstart dock');
-      registerExpertToolViews(ctx, { ns: NS, t: t, openResource: openResource, openDocument: openDocument });
+      registerExpertToolViews(ctx, { ns: NS, t: t, openResource: openResource });
       ctx.effect(function () {
         return ctx.slots.inject('sidebar.right.tab.document.actions', function () {
           return ctx.slots.register({
--- a/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
@@ -2,7 +2,7 @@
 
 import { React } from '../react.mjs';
 import { DshButton, DshStateDot, DshTag, DshTextShimmer, dshIcon } from '../dsh-primitives.mjs';
-import { cwdKey, getCachedProjection, store } from '../store.mjs';
+import { cwdKey, store } from '../store.mjs';
 import { cachedStudioVerdicts } from '../studio-store.mjs';
 import { text, tr, verdictLabel } from '../style.mjs';
 import { subagentChatAddress } from './process.mjs';
@@ -58,28 +58,6 @@ export function extractArtifactPath(prompt) {
   return rel;
 }
 
-function cachedRunPathOf(props) {
-  if (props && typeof props.runPath === 'string' && props.runPath) return props.runPath.replace(/\/+$/, '');
-  var passive = props && props.sessionId ? getCachedProjection(props.sessionId) : null;
-  if (passive && passive.data && passive.data.run && typeof passive.data.run.path === 'string' && passive.data.run.path) {
-    return passive.data.run.path.replace(/\/+$/, '');
-  }
-  var key = cwdKey(props, props && props.cwd);
-  var entry = key && store[key];
-  if (entry && entry.data && entry.data.run && typeof entry.data.run.path === 'string' && entry.data.run.path) {
-    return entry.data.run.path.replace(/\/+$/, '');
-  }
-  return '';
-}
-
-function openExpertArtifact(props, artifactRel, runPath) {
-  if (props.sessionId && runPath && typeof props.openDocument === 'function') {
-    if (props.openDocument(props.sessionId, runPath, artifactRel)) return;
-  }
-  if (typeof props.openFile !== 'function') return;
-  props.openFile(runPath ? runPath + '/' + artifactRel : artifactRel);
-}
-
 function verdictTone(verdict) {
   if (verdict === 'support' || verdict === 'strong_support') return 'success';
   if (verdict === 'oppose' || verdict === 'strong_oppose') return 'danger';
@@ -134,11 +112,10 @@ export function ExpertToolCard(props) {
   var statusLabel = tr(t, statusKey);
   var desc = text(args.description, '');
   var artifactRel = extractArtifactPath(args.prompt);
-  var runPath = cachedRunPathOf(props);
   var duration = elapsedLabel(t, block, phase);
   var panelVerdict = cachedPanelistVerdict(props, args);
   var canInspectChild = Boolean(childId && props.sessionId && typeof props.openResource === 'function');
-  var canOpenArtifact = Boolean(artifactRel && (typeof props.openFile === 'function' || (typeof props.openDocument === 'function' && runPath && props.sessionId)));
+  var canOpenArtifact = Boolean(artifactRel && typeof props.openFile === 'function');
 
   return React.createElement('div', {
     className: 'bsim-expert-card' + (isError ? ' bsim-expert-card--error' : ''),
@@ -170,7 +147,7 @@ export function ExpertToolCard(props) {
         variant: 'ghost',
         size: 'sm',
         onClick: function () {
-          openExpertArtifact(props, artifactRel, runPath);
+          props.openFile(artifactRel);
         },
       }, tr(t, 'tool.openArtifact') + ': ' + artifactRel) : null)
     : null);
@@ -189,7 +166,6 @@ export function registerExpertToolViews(ctx, deps) {
             t: deps.t,
             toolName: props.toolName || roleName,
             openResource: deps.openResource,
-            openDocument: deps.openDocument,
           }));
         });
       });
```

## 修复关联

- Change: `openspec/changes/archive/2026-12-05-fix-cockpit-client-dsh-host-contracts`
- Implementation: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs` (`ExpertToolCard`, `registerExpertToolViews`), `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/client/client.js`
- Regression: `tests/contracts/cockpit-expert-onboarding.spec.mjs`
