---
status: 已修
opened: 2026-12-06
severity: P2
fix: cockpit-ui-022-intake-and-expert-hardening
family: cockpit-ui-input-subagent-guards
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-603-quickstart-excel-warn-ignores-narrative-attachments RED then GREEN; 14/14 whole-client PASS
---

# BUG-603: QuickstartDock shows standalone-Excel warning when PDF/PPT/Word plan is attached alongside Excel

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（`Blank Lead Quickstart dock and case document actions stay scoped and draft-only`）与 `openspec/specs/run/lifecycle/spec.md`（`Standalone spreadsheets... fail closed` / mixed narrative + spreadsheet directory）规定：Excel 警示仅针对**单独**提交 Excel 表格缺少商业逻辑叙述的场景（`intake.cue.excelWarn` 文案明确写「单张 Excel 表格缺少商业逻辑叙述…」）；当用户已同时附带 Word / PDF / PPT / MD / TXT 主计划书文档时，应显示材料就位提示而非单张 Excel 警告。
- **实际表现**：在真实 Chrome + DSH `0.2.2-rc.5` 页面中，向空白 Lead 会话输入框先附带 `sample-bp.pdf`，再附带 `financials.xlsx` 后，顶部提示条立即从蓝色的「材料已就位 — 直接发送…」退化为黄色警告「单张 Excel 表格缺少商业逻辑叙述，建议连同计划书放进同一文件夹点「导入资料文件夹」，或直接拖入 Word / PDF / PPT / MD / TXT」。

## 根因

- **Trigger**：空白 Lead 会话输入框的附件列表中同时包含可读计划书文档（`.pdf`/`.docx`/`.pptx`/`.md`/`.txt`）与表格文件（`.xlsx`/`.xls`/`.csv`）。
- **Mechanism**：`packages/bizsim-pack/src/client/surfaces/quickstart.mjs` 中的 `hasExcelAttachment(attachments, draft)` 仅判断 `attachments.some(isExcel)`，未检查附件集合或输入中是否同时存在叙述型计划书文档，导致「BP + 财务表」组合被误判为「单张 Excel」。
- **Boundary**：仅附带 Excel/CSV（无 PDF/PPT/DOCX/MD/TXT 附件且无已导入资料目录）时，`excelWarn` 必须继续触发。
- **Falsifier**：传入 `[sample-bp.pdf, financials.xlsx]` 断言不显示 `intake.cue.excelWarn` 而显示 `intake.cue.docReady`；仅传入 `[financials.xlsx]` 断言仍显示 `intake.cue.excelWarn`。

## 复现

1. 启动隔离开发 GUI（`pnpm dev:gui`）并打开空白 Lead 会话；
2. 通过输入框 `+ -> 文件` 依次附加 `sample-bp.pdf` 与 `financials.xlsx`；
3. 观察 `.bsim-intake-cue` 文本变为 `intake.cue.excelWarn`（实测于 DSH `0.2.2-rc.5` 活体 Chrome CDP 探索）。

## 本该红的检查

- **断言缺口**：现有 `tests/contracts/cockpit-intake-concierge.spec.mjs` 只测了单张 Excel 触发警告的正例，未测「PDF/DOCX/PPTX + Excel 混合附件不误报」的边界反例。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-602-expert-tool-card-short-name-fallback
- 同组: BUG-602-expert-tool-card-short-name-fallback

## 修好判据

- 永久回归: `tests/contracts/dsh-whole-client.vitest.ts` :: `QuickstartDock suppresses standalone Excel warning when a narrative plan document is attached alongside Excel`
- Boundary：单独附加 `.xlsx`/`.csv` 时仍显示 `intake.cue.excelWarn`。

## 红绿证据

- 先红: `pnpm test:client:whole` (`QuickstartDock suppresses standalone Excel warning when a narrative plan document is attached alongside Excel`) -> FAIL (`Received "单张 Excel 表格缺少商业逻辑叙述…"` instead of `intake.cue.docReady`)
- 后绿: 同一命令 -> PASS (`14/14 passed`)
- 变异: `pnpm backlog:prove-red BUG-603-quickstart-excel-warn-ignores-narrative-attachments`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
--- a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
@@ -43,23 +43,13 @@ function attachmentName(att) {
   return att.name || att.filename || att.fileName || att.path || '';
 }
 
-var EXCEL_FILE_RE = /\.(xlsx|xls|xlsm|xlsb|csv)$/i;
-var NARRATIVE_PLAN_RE = /\.(pdf|pptx|docx|md|markdown|txt)$/i;
-
-function hasExcelAttachment(attachments, draft, inboxReady) {
-  if (inboxReady) return false;
-  if (Array.isArray(attachments) && attachments.length > 0) {
-    var hasExcel = attachments.some(function (att) {
-      return EXCEL_FILE_RE.test(String(attachmentName(att)));
-    });
-    if (!hasExcel) return false;
-    var hasNarrative = attachments.some(function (att) {
-      return NARRATIVE_PLAN_RE.test(String(attachmentName(att)));
-    });
-    return !hasNarrative;
+function hasExcelAttachment(attachments, draft) {
+  if (Array.isArray(attachments) && attachments.some(function (att) {
+    return /\.(xlsx|xls|xlsm|xlsb|csv)$/i.test(String(attachmentName(att)));
+  })) {
+    return true;
   }
-  return /\b[^\s]+\.(xlsx|xls)\b/i.test(String(draft || ''))
-    && !/\b[^\s]+\.(pdf|pptx|docx|md|markdown|txt)\b/i.test(String(draft || ''));
+  return /\b[^\s]+\.(xlsx|xls)\b/i.test(String(draft || ''));
 }
 
 function hasAnyAttachment(input, resolvedAttachments, hookAttCount) {
@@ -273,7 +263,7 @@ export function QuickstartDock(props) {
   if (!isLead && !showNonLeadDefaultWsCue && !showNonLeadErrCue) return null;
   if (isLead && !canDraft) return null;
 
-  var excelWarn = isLead ? hasExcelAttachment(effectiveAttachments, draft, Boolean(intake && intake.status === 'ready')) : false;
+  var excelWarn = isLead ? hasExcelAttachment(effectiveAttachments, draft) : false;
   var cueNode = renderCueBanner({
     t: t,
     intake: intake,
```

## 修复关联

- change: `cockpit-ui-022-intake-and-expert-hardening`
- 落地路径：`packages/bizsim-pack/src/client/surfaces/quickstart.mjs`、`packages/bizsim-pack/client/client.js`、`tests/contracts/dsh-whole-client.vitest.ts`
- 同类扫描：全仓仅 `quickstart.mjs` 的 `hasExcelAttachment` 生成前端单张 Excel 警告；后端 `packages/bizsim-pack/src/lib/ingest.mjs` 已允许目录内混合叙述文档与 Excel。
