---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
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
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
