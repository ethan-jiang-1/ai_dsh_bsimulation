---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-ooxml-and-folder-ingest-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:09af8835-3ed0-468c-a39c-6caf1cf85586
review_note: backlog:prove-red BUG-441-docx-alternate-content-duplicates-textbox RED then GREEN; archived in 2026-12-04-fix-ooxml-and-folder-ingest-fidelity
---

# BUG-441: DOCX extractor duplicates textbox/shape text across mc:Choice and mc:Fallback

## 症状

当 `.docx` 文档包含现代 Word 文本框、形状或 SmartArt 使用的 `<mc:AlternateContent><mc:Choice>...</mc:Choice><mc:Fallback>...</mc:Fallback></mc:AlternateContent>` 结构时，`extractDocxMarkdown` 会同时提取 `mc:Choice` 与 `mc:Fallback` 两支内容，导致文本框/形状内的业务文案在 `BP.md` 中重复拼接两遍（例如 `Revenue $10MRevenue $10M`）。

违反契约：
- `openspec/specs/run/lifecycle/spec.md`（OOXML 文档转换应准确还原文档内容，不得重复拼接冗余兼容分支）

## 根因

- **Trigger**：Word 文档内包含 `<mc:AlternateContent>`。
- **Mechanism**：`packages/bizsim-pack/src/lib/ingest-ooxml.mjs` 未先剥离 `<mc:Fallback>...</mc:Fallback>`（或仅保留 `<mc:Choice>`），直接对整段 XML 扫描 `<w:t>`，导致兼容双分支被全部拼接。
- **Owner**：`packages/bizsim-pack/src/lib/ingest-ooxml.mjs`（`extractDocxMarkdown` / `extractPptxMarkdown`）。
- **Boundary**：普通无 `mc:AlternateContent` 的段落/表格不受影响；仅含 `mc:Fallback` 时仍应保留其内容。
- **Falsifier**：解析含 `<mc:AlternateContent><mc:Choice>...<w:t>Revenue $10M</w:t>...</mc:Choice><mc:Fallback>...<w:t>Revenue $10M</w:t>...</mc:Fallback></mc:AlternateContent>` 的 `.docx`，输出仅出现一次 `Revenue $10M`。

## 复现

使用 Node 调用 `extractDocxMarkdown` 解析包含 `<mc:AlternateContent>` 的 `.docx`：
实测输出：`"Revenue $10MRevenue $10M\n"`。

## 本该红的检查

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

## 修复编组

- 编组: cluster
- 共同契约: `run/lifecycle::Intake ingest copies and converts closed-format documents or directories into a workspace inbox`
- 同组: BUG-440

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractDocxMarkdown unwraps mc:Choice and drops mc:Fallback inside mc:AlternateContent
- 边界保持绿色: 含多个普通文本框及无 Choice 仅有 Fallback 的兼容块仍正确提取。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractDocxMarkdown unwraps mc:Choice and drops mc:Fallback inside mc:AlternateContent" tests/lib/run/ingest.spec.mjs` -> `AssertionError: 2 !== 1`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-441-docx-alternate-content-duplicates-textbox`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
@@ -85,8 +85,5 @@
     const inner = xml.slice(gt + 1, end - closeTag.length);
-    const choices = extractBalancedTags(inner, 'mc:Choice').map(unwrapOuterTag);
-    if (choices.length > 0) {
-      result += unwrapAlternateContent(choices.join(''));
-    } else {
+    {
       const fallbacks = extractBalancedTags(inner, 'mc:Fallback').map(unwrapOuterTag);
-      result += unwrapAlternateContent(fallbacks.join(''));
+      result += unwrapAlternateContent(inner);
     }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-ooxml-and-folder-ingest-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`
- `tests/lib/run/ingest.spec.mjs`
