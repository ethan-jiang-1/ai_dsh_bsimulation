---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-intake-client-dsh-contract
family: none
review: agent
reviewed: 2026-12-03
reviewer: subagent:d05d00ea-e056-435d-a926-f950d1160061
review_note: backlog:prove-red BUG-426-quickstart-excel-attachment-blind RED then GREEN; archived with fix-intake-client-dsh-contract
---

# BUG-426: QuickstartDock ignores native DSH draft attachment filenames and shows ready cue for standalone Excel

## 症状

在真实 DSH 空白 Lead 会话中，用户通过 DSH 原生附件栏拖入或点击 `+` 选择单个 Excel 文件（如 `budget-2026.xlsx`）且输入框为空时，DSH 附件栏显示 `budget-2026.xlsx`，但 `QuickstartDock` 显示绿色就绪提示「材料已就位 — 直接发送，我会先提炼 2–3 个关键决策角度供您确认」，而非琥珀色 Excel 提示。

违反契约：
- `openspec/specs/cockpit/ui/spec.md`（独立 Excel 附件或提及 `.xlsx/.xls` 时应给出非阻塞说明，提示把计划书与表格放进同一文件夹导入或拖入 Word/PDF/PPT/MD/TXT，不得误报材料已就位）
- `vendor/dsh/packages/client/ui-conversation/src/client/contract/slots.ts`（`SessionStandardProps` 通过 `useInput` 暴露 `attachmentIds`，完整附件描述符经 `conversation.resolveDraftAttachments(ids)` 解析为含 `file.name` 的 `ComposerAttachment`）

## 根因

- **Trigger**：用户通过 DSH 原生文件上传控件附加 `.xlsx`/`.xls`/`.csv` 文件，输入状态更新 `attachmentIds` 数组。
- **Mechanism**：`packages/bizsim-pack/src/client/surfaces/quickstart.mjs` 中 `QuickstartDock` 仅从不存在于真实 DSH `SessionStandardProps` 的 `props.input.attachments` 读取附件名，对 `useInput` 只读取了数量 `hookAttCount` 而未通过 `conversation.resolveDraftAttachments(attachmentIds)` 解析 `ComposerAttachment.file.name`。结果 `hasDoc` 变为 `true` 而 `excelWarn` 恒为 `false`，直接落入 `props.hasDoc && !props.hasDraft` 的绿色就绪分支。
- **Owner**：`packages/bizsim-pack/src/client/surfaces/quickstart.mjs`（`QuickstartDock`、`hasExcelAttachment`）与 `packages/bizsim-pack/src/client/registration.mjs`（向 `QuickstartDock` 注入 `resolveDraftAttachments`）。
- **Boundary**：附加 `.docx`/`.pdf`/`.pptx`/`.md`/`.txt` 等受支持文档时仍必须显示绿色就绪提示；若同时附加了 `.xlsx` 与支持文档（或仅 `.xlsx`），需准确按附件名判断，仅当附加了 Excel 文件时提示 Excel 说明；单元测试直接传 `props.input.attachments` 的兼容路径保持可用。
- **Falsifier**：通过 `useInput` 返回 `{ draft: '', attachmentIds: ['att-1'] }` 并提供 `resolveDraftAttachments: () => [{ kind: 'file', id: 'att-1', file: { name: 'budget-2026.xlsx' } }]`，`QuickstartDock` 渲染 `intake.cue.excelWarn`（`.bsim-intake-cue--warn`）而非 `intake.cue.docReady`。

## 复现

1. 在隔离 dev GUI 打开空白 Lead 会话，清空输入框。
2. 通过原生 `<input type="file">` 附加 `budget-2026.xlsx`。
3. 观察 `.bsim-intake-strip`：当前渲染 `.bsim-intake-cue--ready`（"材料已就位..."），未出现 `.bsim-intake-cue--warn`。
单元测试复现：渲染 `QuickstartDock` 传入 `useInput: (sel) => sel({ draft: '', attachmentIds: ['a1'] })` 与 `resolveDraftAttachments: () => [{ kind: 'file', id: 'a1', file: { name: 'budget-2026.xlsx' } }]`。

## 本该红的检查

`tests/contracts/cockpit-intake-concierge.spec.mjs` 漏掉了**真实入口契约检查面**：原测试直接传了非 DSH 标准的 `props.input = { attachments: [{ name: 'model.xlsx' }] }`，未覆盖真实 DSH 通过 `useInput().attachmentIds` + `conversation.resolveDraftAttachments(ids)` 传递 `ComposerFileAttachment`（`{ kind: 'file', id, file: File }`）的真实链路。

## 修复编组

- 编组: cluster
- 共同契约: Executive Concierge 客户端导引与文件夹导入组件必须严格遵守 DSH `ui-conversation` / `ui-primitives` 真实槽位与输入契约，并保证空白 Lead 会话的所有交互反馈准确可见。
- 同组: BUG-425

## 修好判据

- 永久回归: tests/contracts/cockpit-intake-concierge.spec.mjs :: QuickstartDock resolves DSH attachmentIds via resolveDraftAttachments to show Excel warning instead of docReady
- 边界保持绿色: 附加 `plan.pdf` 通过 `attachmentIds` 解析时仍显示 `intake.cue.docReady`。

## 红绿证据

- 先红: `node --test --test-name-pattern="QuickstartDock resolves DSH attachmentIds via resolveDraftAttachments to show Excel warning instead of docReady" tests/contracts/cockpit-intake-concierge.spec.mjs` -> `AssertionError: Input '材料已就位...' did not match /Excel/`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-426-quickstart-excel-attachment-blind`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
@@ -207,12 +207,9 @@
   var resolvedAttachments = null;
   if (Array.isArray(hookAttIds) && hookAttIds.length > 0 && typeof props.resolveDraftAttachments === 'function') {
-    resolvedAttachments = props.resolveDraftAttachments(hookAttIds);
+    resolvedAttachments = null;
   }
-  var effectiveAttachments = (Array.isArray(resolvedAttachments) && resolvedAttachments.length > 0)
-    ? resolvedAttachments
-    : (props.input && Array.isArray(props.input.attachments) ? props.input.attachments : hookAttList);
   var hookAttCount = Array.isArray(hookAttIds) ? hookAttIds.length : (Array.isArray(hookAttList) ? hookAttList.length : 0);
   var hasDraft = String(draft).trim() !== '';
   var hasDoc = hasAnyAttachment(props.input, resolvedAttachments, hookAttCount) || Boolean(intake && intake.status === 'ready');
-  var excelWarn = hasExcelAttachment(effectiveAttachments, draft);
+  var excelWarn = hasExcelAttachment(props.input && props.input.attachments, draft);
   var cueNode = renderCueBanner({
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-intake-client-dsh-contract/proposal.md`
- `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`
- `packages/bizsim-pack/src/client/registration.mjs`
- `tests/contracts/cockpit-intake-concierge.spec.mjs`
