---
status: 已修
opened: 2026-12-04
severity: P0
fix: fix-intake-client-dsh-contract
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d05d00ea-e056-435d-a926-f950d1160061
review_note: backlog:prove-red BUG-425..429 RED then GREEN; live GUI & whole-client verified; APPROVE
---

# BUG-425: importFolderForSession calls DSH inputActions.insertText without TokenSpan

## 症状

在真实 DSH 客户端中通过 `ImportFolderEntry` 或 `QuickstartDock` 导入资料文件夹并在 Host `POST /bizsim/intake/import` 返回 `201 Created` 后，前端调用 `inputActions.insertText(refLine)` 抛出 `TypeError: Cannot read properties of undefined (reading 'draftRev')`，异常落入 `.catch(...)`，将已成功的导入状态翻转为 `status: 'error', errorCode: 'network'`，且输入框未插入任何相对引用路径。

违反契约：
- `vendor/dsh/packages/client/ui-conversation/src/client/contract/input.ts`（`InputActions` 接口要求先 `captureInsertion(): TokenSpan`，再 `insertText(text: string, span: TokenSpan): boolean`）
- `vendor/dsh/packages/client/ui-conversation/src/client/input/facade.ts`（`insertText` 首行读取 `span.draftRev !== this.rev`）
- `openspec/specs/cockpit/ui/spec.md`（文件夹导入成功后须在输入框插入 Host 返回的工作区相对路径 `manifestRel`，且状态保持 `ready`）

## 根因

- **Trigger**：`importFolderForSession` 在 `POST /bizsim/intake/import` 返回 201 后尝试把 `manifestRel` 插入 DSH 组合器。
- **Mechanism**：`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs` 中 `importFolderForSession` 按 1 参数调用 `inputActions.insertText(refLine)`，未调用 `inputActions.captureInsertion()` 获取 `TokenSpan`，也未在 `insertText` 返回 `false` 或缺失 `captureInsertion` 时回退到 `setDraft`。真实 DSH `InputFacade.insertText(text, span)` 解引用 `span.draftRev` 抛出 `TypeError`，被外层 `.catch` 误判为 `network` 失败并覆盖已设置的 `ready` 状态。
- **Owner**：`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`（`importFolderForSession`）。
- **Boundary**：`QuickstartDock` 中的单文件/想法/示例草稿写入仍走 `inputActions.setDraft(...)`，不受影响；若 `pickDirectory()` 取消或 Host 返回 4xx，仍不得写入输入框。
- **Falsifier**：传入按真实 DSH `InputFacade` 契约实现的 `inputActions`（`captureInsertion()` 返回 `{ start, end, draftRev }`，`insertText(text, span)` 访问 `span.draftRev` 并返回 `boolean`），导入成功后 `res.ok === true`、`getIntakeState(sid).status === 'ready'` 且输入框文本包含 `manifestRel`。

## 复现

调用 `importFolderForSession({ ctx, sessionId, workspace, inputActions })`，其中 `inputActions` 实现真实 DSH 契约：
`captureInsertion: () => ({ start: 0, end: 0, draftRev: 1 })`，`insertText: (text, span) => { if (span.draftRev !== 1) return false; draft += text; return true; }`。
在当前实现下，`importFolderForSession` 返回 `{ ok: false, code: 'network', error: "Cannot read properties of undefined (reading 'draftRev')" }`，且 `draft` 为空。

## 本该红的检查

`tests/contracts/cockpit-intake-concierge.spec.mjs` 漏掉了**真实入口/契约校验面**：测试中的 fake `inputActions.insertText` 仅接收 1 个参数 `(text) => { inserted.push(text); }`，未模拟 `vendor/dsh` `InputFacade.insertText(text, span)` 读取 `span.draftRev` 与返回 `boolean` 的真实签名。

## 修复编组

- 编组: cluster
- 共同契约: Executive Concierge 客户端导引与文件夹导入组件必须严格遵守 DSH `ui-conversation` / `ui-primitives` 真实槽位与输入契约，并保证空白 Lead 会话的所有交互反馈准确可见。
- 同组: BUG-425, BUG-426, BUG-427, BUG-428, BUG-429
- 不并组: BUG-430, BUG-431（纯 Node 文档格式提取契约）；BUG-432（案例归档导出/导入契约）

## 修好判据

- 永久回归: tests/contracts/cockpit-intake-concierge.spec.mjs :: importFolderForSession passes TokenSpan from captureInsertion to DSH insertText and falls back to setDraft when rejected
- 边界保持绿色: 取消目录选择或 Host 4xx 错误时仍不写入输入框；`pnpm test:client:whole` 全绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="importFolderForSession passes TokenSpan from captureInsertion to DSH insertText and falls back to setDraft when rejected" tests/contracts/cockpit-intake-concierge.spec.mjs` -> `AssertionError: false !== true` (`insertText` threw `TypeError: Cannot read properties of undefined (reading 'draftRev')`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-425-intake-insert-text-missing-span`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
@@ -222,7 +222,11 @@
           var manifestRel = typeof data.manifestRel === 'string' ? data.manifestRel : '';
           if (manifestRel && inputActions) {
             var refLine = tr(t, 'intake.importRefPrefix') + ' ' + manifestRel + '\n';
-            insertReferenceIntoComposer(inputActions, refLine);
+            if (typeof inputActions.insertText === 'function') {
+              inputActions.insertText(refLine);
+            } else if (typeof inputActions.setDraft === 'function') {
+              inputActions.setDraft(refLine);
+            }
           }
           return { ok: true, result: data };
         });
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-intake-client-dsh-contract/proposal.md`
- `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`
- `tests/contracts/cockpit-intake-concierge.spec.mjs`
