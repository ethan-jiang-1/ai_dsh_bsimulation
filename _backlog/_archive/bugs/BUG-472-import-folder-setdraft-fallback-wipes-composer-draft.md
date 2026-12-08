---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-cockpit-composer-and-intake-ui
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:5607d517-2ad8-4de5-9321-dc74f2bfca34
review_note: backlog:prove-red BUG RED then GREEN; archived in 2026-12-04-fix-cockpit-composer-and-intake-ui
---

# BUG-472: insertReferenceIntoComposer falls back to setDraft and wipes user prompt when insertText returns false

## 症状

用户在对话输入框（composer）中已输入问题或提示词草稿，随后通过 `"资料文件夹"` / `importFolderForSession` 导入文件夹时，若 DSH `inputActions.insertText(refLine, span)` 返回 `false`（DSH `InputFacade` 在 `phase === 'adjudicating' | 'submitting'`、span 坐标失效或 `insertAsyncText` 未应用时返回 `false`）或缺少 `captureInsertion()`，导入完成后输入框中用户原有全部草稿内容会被静默覆盖清空，仅剩 `@runs/_inbox-.../manifest.json` 一行引用。

## 根因

`insertReferenceIntoComposer`（`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`）在 `insertText(refLine, span) === false` 或 `captureInsertion` 不存在且 `insertText.length > 1` 时，直接跌入兜底分支调用 `inputActions.setDraft(refLine)`。DSH `InputActions.setDraft`（`vendor/dsh/packages/client/ui-conversation/src/client/input/facade.ts`）语义是整框替换而非追加，从而把用户既有的提示词草稿覆盖销毁。

- Boundary：输入框原本为空时的插入与正常的 `insertText` 增量插入路径不受影响；`insertText` 返回 `false` 或不可插时，不得用 `setDraft` 清空已有用户输入。
- Falsification：若 `insertText` 返回 `false` 时 `importFolderForSession` 保留原有草稿或仅做无破坏性提示而不调用 `setDraft` 覆盖非空草稿，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { importFolderForSession } from "./packages/bizsim-pack/src/client/surfaces/intake-actions.mjs";
let draft = "Please evaluate my DACH expansion plan:";
const origFetch = globalThis.fetch;
globalThis.fetch = async () => ({
  ok: true, status: 201,
  json: async () => ({ manifestRel: "runs/_inbox-1/manifest.json", bpRel: "runs/_inbox-1/BP.md", summary: { total: 2, converted: 2, scannedPdf: 0, skipped: 0 } }),
});
await importFolderForSession({
  ctx: { uiWorkspace: { pickDirectory: async () => "/tmp/docs" } },
  sessionId: "s1",
  workspace: "/tmp/ws",
  inputActions: {
    captureInsertion: () => ({ offset: 0, draftRev: 1 }),
    insertText: () => false,
    setDraft: (v) => { draft = v; },
  },
  t: (k) => k,
});
globalThis.fetch = origFetch;
console.log("finalDraft=", JSON.stringify(draft));
'
```

实测输出：`finalDraft= "intake.importRefPrefix runs/_inbox-1/manifest.json\n"`，原有 `"Please evaluate my DACH expansion plan:"` 丢失。

## 本该红的检查

`tests/` 中测试 `importFolderForSession` 的 mock 仅测 `setDraft` 空箱或 `insertText` 返回 `true` 的成功路径，未验证 `insertText` 返回 `false`（符合 DSH `facade.ts` 真实返回协议）时不能清空已有草稿。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: DSH 输入区与空白页引导在窄视口、工作区状态及草稿保护下保持布局与状态一致性。
- 同组: BUG-448

## 修好判据

- 永久回归: tests/contracts/cockpit-intake-concierge.spec.mjs :: importFolderForSession preserves composer draft when insertText returns false
- 边界保持绿色: `insertText` 返回 `true` 时正常插入相对路径；仅提供 `setDraft` 的无 `insertText` 轻量环境仍写入草稿且永不自动提交。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="importFolderForSession preserves composer draft when insertText returns false" tests/contracts/cockpit-intake-concierge.spec.mjs` -> AssertionError (`must never overwrite user draft with setDraft when insertText returns false`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-472-import-folder-setdraft-fallback-wipes-composer-draft`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
@@ -187,22 +146,17 @@ function setSessionState(sessionId, next) {
 }
 
 function insertReferenceIntoComposer(inputActions, refLine) {
-  if (!inputActions || !refLine) return false;
+  if (!inputActions || !refLine) return;
   if (typeof inputActions.insertText === 'function') {
     if (typeof inputActions.captureInsertion === 'function') {
       var span = inputActions.captureInsertion();
-      if (span && inputActions.insertText(refLine, span) !== false) return true;
-      // insertText refused (locked phase or stale draft revision): preserve user draft instead of calling setDraft.
-      return false;
+      if (span && inputActions.insertText(refLine, span) !== false) return;
+    } else if (inputActions.insertText.length <= 1) {
+      inputActions.insertText(refLine);
+      return;
     }
-    if (inputActions.insertText.length <= 1) {
-      return inputActions.insertText(refLine) !== false;
-    }
-    return false;
   }
   if (typeof inputActions.setDraft === 'function') {
     inputActions.setDraft(refLine);
-    return true;
   }
-  return false;
 }
```

## 修复关联

- 代码: `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs` (`insertReferenceIntoComposer`)
- 回归测试: `tests/contracts/cockpit-intake-concierge.spec.mjs`
- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-cockpit-composer-and-intake-ui/` (commit `127005ba`)
- 同类位置检查: `QuickstartDock` 模板动作仅在 `!hasDraft` 时显示，不存在覆盖非空草稿路径。
