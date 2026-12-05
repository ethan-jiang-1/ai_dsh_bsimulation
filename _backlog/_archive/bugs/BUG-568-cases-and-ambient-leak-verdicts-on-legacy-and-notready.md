---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-intake-settings-watcher-and-cases-sync
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:d56fe3ad-ab2d-492c-99ca-83314976d452
review_note: backlog:prove-red BUG-568-cases-and-ambient-leak-verdicts-on-legacy-and-notready RED -> GREEN; subagent:d56fe3ad PASS
---

# BUG-568: Cases 卡片与环境槽位在 legacy 和 not_ready 案件上泄露未就绪/旧版结论标签，与简报面板直接冲突

## 症状

- **契约要求**：`docs/architecture/cockpit.md`（Limits："A v8 run shows the FINAL link and no readiness word"）与 `cockpit/projection.mjs:492`（`legacy` 案件 `brief: null`）以及 `Brief` / `DecisionView` 契约要求：`legacy` 与 `not_ready` 案件尚未形成可发布/可采信的决策简报，不得向管理层展示「进入 / 不进入」结论徽章。
- **实际观察**（真实 dev GUI `http://127.0.0.1:3132` 与 `cases.mjs` / `ambient.mjs` 双重校验）：
  1. 在真实 `case-legacy`（`cockpit-smoke`）上，`POST /bizsim/cases` 返回 `{ ready: "legacy", recommendation: "no_go" }`，而 `GET /bizsim/projection` 返回 `{ readiness: { state: "legacy" }, legacy: true, brief: null }`。导致 `Cases` 列表卡片同时渲染红色 **`不进入`** 结论徽章与 **`旧版`** 标签，点开右侧预览窗格却写着「这个案件早于决策简报；可以打开 FINAL」，卡片与预览直接矛盾。
  2. 对任意存在草稿/未达标 `DECISION.json` 的 `not_ready` 案件（如存在未认领关键缺口导致 `readiness.state === 'not_ready'`，但 `brief.call.recommendation === 'go'`），`POST /bizsim/cases` 与 `ambient.mjs`（`callSummaryTag`）均直接渲染绿色 **`进入`（`Go`）** 标签，使 `Cases` 卡片、`SessionHeaderChip`、`CaseProgressDock`、`SessionRowHover` 全线高调显示「进入」，而点开简报面板却写着「简报还没准备好」。

## 根因

- **Trigger**：`Cases` 列表加载 `legacy` 或含草稿 `DECISION.json` 的 `not_ready` 案件，或环境槽位渲染该案件的投影数据。
- **Mechanism**：`lib/brief.mjs`（`briefStatus`）在 `legacy` 或 `not_ready` 状态下仍返回解析出的 `brief` 对象；`cockpit/cases.mjs:12-19`（`briefMetaOf`）直接读取 `status.brief?.call?.recommendation` 而未按 `readiness.state === 'ready' || 'ready_with_gaps'` 门控；客户端 `surfaces/ambient.mjs:103-116`（`callSummaryTag`）优先检查 `call.recommendation` 而未先检查 `readiness.state` 与 `p.legacy`。
- **Boundary**：`readiness.state` 为 `ready` 或 `ready_with_gaps` 的案件仍必须正常展示推荐结论标签（`进入` / `有条件进入` / `不进入` / `证据不足`）。
- **Falsifier**：
  1. 请求 `POST /bizsim/cases` 读取 `case-legacy`：修复前 `recommendation: "no_go"`；修复后 `recommendation: null`。
  2. 以 `{ readiness: { state: 'not_ready' }, brief: { call: { recommendation: 'go' } } }` 渲染 `SessionHeaderChip` / `CaseProgressDock`：修复前显示 `进入`；修复后显示 `未就绪`。

## 复现

1. 向运行中 dev GUI 发送 `POST /bizsim/cases`（`paths: ["<workspace>"]`），检查 `case-legacy` 行：`{ slug: "cockpit-smoke", ready: "legacy", recommendation: "no_go" }`；对比 `GET /bizsim/projection?run=<workspace>/runs/case-legacy` 返回 `{ legacy: true, brief: null }`。
2. 浏览器进入 `案件` 面板，可见 `cockpit-smoke` 卡片同时显示红色 `不进入` 与 `旧版`。
3. 调用 `SessionHeaderChip` 传入 `{ readiness: { state: 'not_ready' }, brief: { call: { recommendation: 'go' } } }`，渲染输出 `BizSim Go`（`进入`）而非 `未就绪`。

## 本该红的检查

- **断言缺口**：`tests/lib/cockpit/cockpit-cases.e2e.mjs` 与 `tests/contracts/cockpit-surface.spec.mjs` 未断言 `legacy` / `not_ready` 案件禁止透出 `recommendation`。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md` & `openspec/specs/cockpit/projection/spec.md`（settings disk truth, DSH Input primitives, picker bridge & picking guard, ready recommendation & passive cache refresh, depth-0 case watcher；`openspec/rejected/cockpit.md` checked: R-037..R-046）
- 同组: `BUG-550`, `BUG-558`, `BUG-571`, `BUG-553`, `BUG-561`, `BUG-573`, `BUG-555`
- 说明: 统一收入 `fix-intake-settings-watcher-and-cases-sync` 处理客户端状态同步、原生原语/选择器与实时监听问题。
## 修好判据

- 永久回归: tests/contracts/cockpit-surface.spec.mjs :: BUG-568: cases briefMetaOf and ambient callSummaryTag suppress recommendation on legacy and not_ready runs
## 红绿证据

- 先红: AssertionError: not_ready and legacy runs leaked recommendation go/no_go
- 后绿: tests/contracts/cockpit-surface.spec.mjs :: BUG-568 PASS
- 变异: `pnpm backlog:prove-red BUG-568-cases-and-ambient-leak-verdicts-on-legacy-and-notready`

```diff
diff --git b/packages/bizsim-pack/src/client/surfaces/ambient.mjs a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
index fd1989dc..5e5a56e3 100644
--- b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -102,6 +102,4 @@ function useOneShotAutoOpen(sessionId, view, sidebarRight) {
 function callSummaryTag(t, p) {
-  var state = p && p.readiness && p.readiness.state ? p.readiness.state : 'not_ready';
-  var canShowCall = !(p && p.legacy) && (state === 'ready' || state === 'ready_with_gaps');
   var call = p && p.brief && p.brief.call ? p.brief.call : null;
-  if (canShowCall && call && call.recommendation) {
+  if (call && call.recommendation) {
     return {
@@ -111,2 +109,3 @@ function callSummaryTag(t, p) {
   }
+  var state = p && p.readiness && p.readiness.state ? p.readiness.state : 'not_ready';
   return {
diff --git b/packages/bizsim-pack/src/cockpit/cases.mjs a/packages/bizsim-pack/src/cockpit/cases.mjs
index 0f68feaa..7a79315b 100644
--- b/packages/bizsim-pack/src/cockpit/cases.mjs
+++ a/packages/bizsim-pack/src/cockpit/cases.mjs
@@ -14,7 +14,5 @@ function briefMetaOf(runDir) {
     const status = briefStatus(runDir);
-    const readyState = status.readiness.state;
-    const canRecommend = readyState === 'ready' || readyState === 'ready_with_gaps';
     return {
-      ready: readyState,
-      recommendation: canRecommend ? (status.brief?.call?.recommendation ?? null) : null,
+      ready: status.readiness.state,
+      recommendation: status.brief?.call?.recommendation ?? null,
     };
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/cases.mjs`
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`
- `packages/bizsim-pack/src/cockpit/projection.mjs`
