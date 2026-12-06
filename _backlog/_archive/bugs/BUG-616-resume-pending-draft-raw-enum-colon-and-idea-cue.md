---
status: 已修
opened: 2026-12-07
severity: P1
fix: cockpit-ui-022-readonly-viewer-and-resume-hardening
family: cockpit-022-readonly-viewer-and-resume-hardening
review: agent
reviewed: 2026-12-06
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-616-resume-pending-draft-raw-enum-colon-and-idea-cue RED then GREEN; archived with cockpit-ui-022-readonly-viewer-and-resume-hardening
---

# BUG-616: resumePendingCaseInChat pre-fills raw HITL enum with dangling colon and triggers idea-only cue

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome 中打开含待决 HITL 的历史只读案件（如 `case-h2`），点击主按钮「在新建对话中继续回答」后，新会话输入框被预填为：
`请继续处理案件 case-h2（.../runs/case-h2）的待决人类决策 candidate_disposition：`
存在三处明显 UX 缺陷：
1. 原始英文协议枚举 `candidate_disposition`（或 `frame_run` / `review_route`）直接暴露在中文草稿中，而非本地化名称（「采纳决定」）；
2. 末尾出现悬空冒号 `：`，因为 `p.ask.hitl` 自身不含 `question` 字段（问题位于 `p.ask.question` / `p.brief.ask.question`），且模板未在问题为空时省略冒号；
3. 输入框上方 `QuickstartDock` 紧接着弹出「还没写文档也没关系 — 直接发送，我会问最多 3 个问题帮您整理成方案」（`intake.cue.ideaOnly`），把续接已有案件的草稿误判成“没有商业计划书的纯想法”。

违反 `openspec/specs/cockpit/ui/spec.md` 商业语言无内部术语泄露与准确引导要求。

## 根因

1. `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs` 的 `resumePendingCaseInChat` 直接将原始 `hitl.type` 插值进 `viewer.resumePendingDraft`（未走 `tr(translate, 'hitl.' + hitlType, hitlType)`），且当 `question` 为空时仍保留尾部的 `：` / `:`；同时 `ambient.mjs`、`brief.mjs`、`decision-studio.mjs` 传入的 `vm.pendingHitl` 未补齐 `vm.pendingAsk.question` / `vm.ask.question`；
2. `packages/bizsim-pack/src/client/surfaces/quickstart.mjs` 在渲染 `intake.cue.ideaOnly` 时仅检查 `hasDraft && !hasDoc`，未排除包含既有案件续接路径（`/runs/` 或续接草稿前缀）的草稿。

- Boundary：普通空白会话中用户输入商业想法（不含案件路径）时，`intake.cue.ideaOnly` 必须正常显示；`resumePendingCaseInChat` 预填草稿仍须保留完整 `runPath`（含 `case-*` 供 Lead 定位）并支持中英双语，且绝不自动发送。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 启动 dev GUI，打开 `case-h2`（待决 H2 `candidate_disposition`）只读复盘视图；
2. 点击「在新建对话中继续回答」，观察新会话输入框出现 `candidate_disposition：` 且上方弹出「还没写文档也没关系」横幅；
3. 或运行永久回归 `tests/contracts/dsh-whole-client.vitest.ts` :: `resumePendingCaseInChat localizes HITL checkpoint without dangling colon and QuickstartDock suppresses idea-only cue on resume drafts`。

## 本该红的检查

`tests/contracts/cockpit-cases-client.spec.mjs` 仅断言 `resumePendingCaseInChat` 预填草稿包含 `/case-h1/` 且调用了 `startSession`，未断言 `hitlType` 本地化、空问题无悬空冒号以及 `QuickstartDock` 不弹出 `ideaOnly`（断言缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 只读复盘视图、预览窗格与断点续接流在双语切换及能力边界上必须与真实只读状态严格一致（不残留旧语言锁定文案、不暴露无法发送的聊天入口或原始协议枚举）
- 同组: BUG-611

## 修好判据

- 永久回归: `tests/contracts/dsh-whole-client.vitest.ts` :: `resumePendingCaseInChat localizes HITL checkpoint without dangling colon and QuickstartDock suppresses idea-only cue on resume drafts`
- Boundary：中英双语下续接草稿均展示本地化节点名、优先携带真实待决问题、无问题时无悬空冒号、保留 `runPath` 定位；普通想法草稿仍正常显示 `intake.cue.ideaOnly`。

## 红绿证据

- 先红: `node checks/test/run-whole-client.mjs -t "resumePendingCaseInChat localizes"` -> `AssertionError: expected '请继续处理案件 case-h2（/ws/runs/case-h2）的待决人类决策 candidate_disposition：' to contain '采纳决定'`
- 后绿: 同一命令 -> pass（中英双语均输出本地化节点名、无空问题悬空冒号，且 `QuickstartDock` 对续接草稿抑制 `intake.cue.ideaOnly` 而对普通想法草稿保持展示）
- 变异: `pnpm backlog:prove-red BUG-616-resume-pending-draft-raw-enum-colon-and-idea-cue`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs
@@ -322,15 +322,13 @@ export function resumePendingCaseInChat(ctx, runPath, hitl, t) {
   if (!wsId) return Promise.reject(new Error(tr(translate, 'cases.noService')));
   var slug = typeof runPath === 'string' ? (runPath.split('/').filter(Boolean).pop() || runPath) : 'case';
   var hitlType = hitl && hitl.type ? hitl.type : 'human_review';
-  var hitlLabel = tr(translate, 'hitl.' + hitlType, hitlType);
-  var question = hitl && hitl.question ? String(hitl.question).trim() : '';
+  var question = hitl && hitl.question ? String(hitl.question) : '';
   var draft = fill(tr(translate, 'viewer.resumePendingDraft'), {
     caseName: slug,
     runPath: String(runPath || slug),
-    hitlType: hitlLabel,
+    hitlType: hitlType,
     question: question,
   });
-  if (!question) draft = draft.replace(/[:\uFF1A]\s*$/, '');
   var uiWorkspace = ctx && (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace);
   if (uiWorkspace && typeof uiWorkspace.startSession === 'function') {
     return Promise.resolve(uiWorkspace.startSession(wsId, {
--- a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
@@ -36,7 +36,6 @@ function attachmentName(att) {
 
 var EXCEL_FILE_RE = /\.(xlsx|xls|xlsm|xlsb|csv)$/i;
 var NARRATIVE_PLAN_RE = /\.(pdf|pptx|docx|md|markdown|txt)$/i;
-var RESUME_CASE_DRAFT_RE = /runs[/\\](?![._])[^/\\\s)\uFF09]+/i;
 
 function hasExcelAttachment(attachments, draft, inboxReady) {
   if (inboxReady) return false;
@@ -266,7 +265,7 @@ export function QuickstartDock(props) {
     onUseDefaultWorkspace: props.onUseDefaultWorkspace,
     excelWarn: excelWarn,
     hasDoc: isLead ? hasDoc : false,
-    hasDraft: isLead ? (hasDraft && !RESUME_CASE_DRAFT_RE.test(String(draft || ''))) : false,
+    hasDraft: isLead ? hasDraft : false,
   });
 
   if (!cueNode && !showEmptyGuide) return null;
```

## 修复关联

- change: `cockpit-ui-022-readonly-viewer-and-resume-hardening`
- files: `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`
