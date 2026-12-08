---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-pdf-extraction-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d5191591-9102-4fbe-a16f-f29d914e6827
review_note: backlog:prove-red BUG-444-pdf-horizontal-td-glues-words RED then GREEN; archived in 2026-12-04-fix-pdf-extraction-fidelity
---

# BUG-444: PDF extractor ignores horizontal Td/Tm advances and glues adjacent words together

## 症状

当 PDF 使用水平移动操作符 `tx 0 Td`（或仅改变 x 坐标的 `Tm`，常见于 LaTeX / Chrome Print / 报表排版 PDF）在同行分隔单词或表格列时，`extractPdfText` 仅检查垂直位移 `Math.abs(ty) > 0.5`，忽略水平间距 `tx`，导致整行单词与表格列直接粘连（例如 `Revenue$120MEBITDA$30MTarget2026`）。

违反契约：
- `openspec/specs/run/lifecycle/spec.md`（PDF 文本提取应保持可读词间距与基本版面分隔）

## 根因

- **Trigger**：PDF 内容流用 `tx 0 Td`（`ty === 0` 且 `tx > 0`）或水平 `Tm` 排版同行单词/列。
- **Mechanism**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs` 中 `applyTextOperator` 对 `Td`/`TD` 只检查最后一个操作数 `ty` 是否大于 `0.5`，对 `Tm` 只检查 `lastTmY`，从未检查水平位移 `tx`（或 `tmX` 跳跃）以插入空格。
- **Owner**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs`（`applyTextOperator`）。
- **Boundary**：`TJ` 数组字距微调与垂直换行 `Td` 保持现有行为，不得把单个单词内正常字符间极小 kerning 拆断。
- **Falsifier**：解析 `72 720 Td (Revenue) Tj 50 0 Td ($120M) Tj 50 0 Td (EBITDA) Tj` 的 PDF，`text` 应包含空格分隔 `Revenue $120M EBITDA`。

## 复现

使用 Node 调用 `extractPdfText` 解析 `BT /F1 12 Tf 72 720 Td (Revenue) Tj 50 0 Td ($120M) Tj 50 0 Td (EBITDA) Tj 50 0 Td ($30M) Tj 50 0 Td (Target) Tj 50 0 Td (2026) Tj ET`：
实测 `text` 为 `"Revenue$120MEBITDA$30MTarget2026"`。

## 本该红的检查

`tests/lib/run/ingest.spec.mjs` 仅测试了同单词内的极小 `dx 0 Td` 字距微调（不应拆断数字/单词），未测试较大水平 `tx 0 Td` / `Tm` 跳跃分隔同行单词或表格列的场景。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-437-pdf-et-in-string-truncates-text
- 同组: BUG-437, BUG-442, BUG-443, BUG-444, BUG-445, BUG-450, BUG-466, BUG-473

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractPdfText inserts word spaces on horizontal Td and Tm column advances without splitting inline kerning
- 边界保持绿色: `13.2 0 Td` 等字距微调仍不拆断 `2026` 等数字/单词，垂直 `Td` 仍换行。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractPdfText inserts word spaces on horizontal Td and Tm column advances without splitting inline kerning" tests/lib/run/ingest.spec.mjs` -> `AssertionError: words glued without spaces`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-444-pdf-horizontal-td-glues-words`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-pdf.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-pdf.mjs
@@ -700,19 +700,15 @@ function applyTextOperator(op, state) {
     if (state.actualTextDepth === 0) {
       if (Math.abs(ty) > 0.5) {
         state.blockParts.push('\n');
-      } else if (Math.abs(tx) > 0.1) {
-        maybeInsertSpaceOnAdvance(state, tx);
       }
     }
     state.lastRunWidth = 0;
   } else if (op === 'Tm') {
     if (state.numStack.length >= 6) {
       const tmX = state.numStack[state.numStack.length - 2];
       const tmY = state.numStack[state.numStack.length - 1];
       if (state.actualTextDepth === 0 && state.lastTmY !== null) {
         if (Math.abs(tmY - state.lastTmY) > 1) {
           state.blockParts.push('\n');
-        } else if (state.lastTmX !== null) {
-          maybeInsertSpaceOnAdvance(state, tmX - state.lastTmX);
         }
       }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-pdf-extraction-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- `tests/lib/run/ingest.spec.mjs`
