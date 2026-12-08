---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-ooxml-and-folder-ingest-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:09af8835-3ed0-468c-a39c-6caf1cf85586
review_note: backlog:prove-red BUG-438-folder-ingest-skips-excel-despite-ui-guidance RED then GREEN; archived in 2026-12-04-fix-ooxml-and-folder-ingest-fidelity
---

# BUG-438: Folder ingest skips Excel spreadsheets as unsupported_format despite QuickstartDock telling users to import them in a folder

## 症状

当用户在空白 Lead 会话中拖入 Excel 表格（`.xlsx`）时，`QuickstartDock` 的提示文案明确引导用户：「单张 Excel 表格缺少商业逻辑叙述，建议连同计划书放进同一文件夹点「导入资料文件夹」」（英文版同：`Put it in a folder with your plan and click "Import folder"`）。但当用户照此把 `plan.md` 与 `model.xlsx` 放入同一文件夹并执行文件夹导入（`POST /bizsim/intake/import` / `ingestToInbox`）时，`model.xlsx` 被完全跳过且报错警告 `Skipped model.xlsx (unsupported_format)`，既不复制进 `raw/`，也不提取或保留在 `BP.md` / `manifest.json` 的已导入材料中。

违反契约：
- `openspec/specs/cockpit/ui/spec.md` & `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`（引导用户将 Excel 与计划书放入同一文件夹导入，但实际导入管线将其当成不支持格式直接丢弃）

## 根因

- **Trigger**：按 `QuickstartDock` 的 `intake.cue.excelWarn` 引导，将计划书与 `.xlsx`/`.xls`/`.csv` 表格放入同一文件夹执行 `ingestToInbox`。
- **Mechanism**：`packages/bizsim-pack/src/lib/ingest.mjs` 中 `processDirectory` 将所有 `cls.kind !== 'supported'`（包括 `cls.kind === 'excel'`）的条目统一按 `unsupported_format` 跳过，未对文件夹内的电子表格做任何提取（或至少保留原件到 `raw/` 并记录为辅助财务材料）。
- **Owner**：`packages/bizsim-pack/src/lib/ingest.mjs`（`processDirectory`）及 `packages/bizsim-pack/src/client/dictionaries-*-intake.mjs`。
- **Boundary**：单独上传 `.xlsx` 作为独立 BP 仍须拒绝为 `unsupported_standalone_excel`；含计划书+表格的文件夹须真正接纳或明确一致地处理 Excel 材料。
- **Falsifier**：对包含 `plan.md` 与 `model.xlsx` 的目录调用 `ingestToInbox`，`model.xlsx` 不应以 `unsupported_format` 被直接丢弃。

## 复现

1. 创建临时目录含 `plan.md` 与 `model.xlsx`。
2. 调用 `ingestToInbox({ workspace, sourcePath })`（或通过 UI `ImportFolderEntry` 导入该目录）。
3. 实测返回：`warnings: ["Skipped model.xlsx (unsupported_format)"]`，`raw/` 中仅有 `01-plan.md`，无 `model.xlsx`。

## 本该红的检查

`tests/lib/run/ingest.spec.mjs` 仅测了独立 `.xlsx` 拒收和 `.docx/.pdf/.pptx/.md` 目录导入，未按 UI 引导测试「BP + Excel 同文件夹导入」的端到端契约。

## 修复编组

- 编组: cluster
- 共同契约: `run/lifecycle::Intake ingest copies and converts closed-format documents or directories into a workspace inbox`
- 同组: BUG-440
- 不并组: UI 文案已指向目录导入

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: ingestToInbox converts Excel spreadsheets inside folders while rejecting standalone Excel files
- 边界保持绿色: 独立 `.xlsx` 仍拒绝 `unsupported_standalone_excel`，纯 Excel 目录仍拒绝 `no_readable_documents`。

## 红绿证据

- 先红: `node --test --test-name-pattern="ingestToInbox converts Excel spreadsheets inside folders while rejecting standalone Excel files" tests/lib/run/ingest.spec.mjs` -> `AssertionError: 1 !== 3`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-438-folder-ingest-skips-excel-despite-ui-guidance`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest.mjs
+++ b/packages/bizsim-pack/src/lib/ingest.mjs
@@ -437,4 +437,4 @@
   for (const item of discovered) {
     const cls = item.cls ?? classifyExtension(path.extname(item.rel));
-    if (cls.kind !== 'supported' && cls.kind !== 'excel') {
+    if (cls.kind !== 'supported') {
       skippedCount += 1;
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-ooxml-and-folder-ingest-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest.mjs`
- `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`
- `tests/lib/run/ingest.spec.mjs`
