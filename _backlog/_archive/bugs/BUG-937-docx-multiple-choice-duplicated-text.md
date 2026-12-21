---
status: 已修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-untrusted-parser-bounds
family: round3-untrusted-parser-bounds
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-parser
review_note: backlog:prove-red BUG-937-docx-multiple-choice-duplicated-text RED then GREEN
---

# BUG-937: DOCX mc:AlternateContent joins every mc:Choice (duplicated text)

## 症状

openspec/specs/run/lifecycle/spec.md:102 — DOCX/PPTX/PDF convert "cleanly without XML comments, raw XML leakage, deleted text, duplicated fallback frames, or hidden slides".

A valid `mc:AlternateContent` with two `mc:Choice` branches emits both branches' text (`ChoiceA\n\nChoiceB\n`). OOXML says a consumer processes the first Choice whose namespaces it understands and falls back only when none is understood. Observed duplicated text.

## 根因

`unwrapAlternateContent` (ingest-ooxml.ts:145-147) concatenates `choices.join('')` and recurses, so every Choice is included. Round-1 tests only cover one Choice + Fallback (correctly not duplicated).

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-10-docx-multi-choice-dup.ts`

## 本该红的检查

No test with two mc:Choice branches.

## 修复编组

- 编组: cluster
- 共同契约: 每个 untrusted 文档/会话解码器都 bounded、对输入类线性、对 well-formed 输入无损，预算失败 fail closed。
- 同组: BUG-928-pdf-overlap-bfrange-quadratic
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: DOCX AlternateContent emits only the first understood Choice
- 必须保持：The existing one-Choice + Fallback behaviour stays.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "DOCX AlternateContent emits only the first understood Choice" tests/lib/run/round2-parser-budgets.e2e.ts` -> markdown contained both ChoiceA and ChoiceB
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-937` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/lib/ingest-ooxml.ts a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
index 2e8a1fad..69b662ff 100644
--- b/packages/bizsim-pack/src/lib/ingest-ooxml.ts
+++ a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
@@ -19,7 +19,6 @@ export interface PptxExtractionResult {
 export interface XlsxExtractionResult {
   readonly markdown: string
   readonly sheetCount: number
-  readonly truncated: boolean
 }
 
 export function decodeXmlEntities(text: unknown): string {
@@ -145,9 +144,7 @@ function unwrapAlternateContent(xml: string, depth = 0): string {
     const inner = unwrapOuterTag(xml.slice(start, end))
     const choices = extractBalancedTags(inner, 'mc:Choice').map(unwrapOuterTag)
     if (choices.length > 0) {
-      // OOXML: a consumer processes the first Choice it understands. This parser
-      // has no namespace-preference table, so the first Choice is the understood one.
-      result += unwrapAlternateContent(choices[0] ?? '', depth + 1)
+      result += unwrapAlternateContent(choices.join(''), depth + 1)
     } else {
       const fallbacks = extractBalancedTags(inner, 'mc:Fallback').map(unwrapOuterTag)
       result += unwrapAlternateContent(fallbacks.join(''), depth + 1)
@@ -620,21 +617,16 @@ export function extractXlsxMarkdown(buf: Buffer): XlsxExtractionResult {
   const sstBuf = entries.get('xl/sharedStrings.xml')
   const sharedStrings = sstBuf ? parseSharedStringsXml(sstBuf.toString('utf8')) : []
   const sections: string[] = []
-  let truncatedAny = false
   for (const sheet of sheets) {
     const { rows, truncated } = parseXlsxSheetRows(sheet.buf.toString('utf8'), sharedStrings)
     const table = renderGfmTable(rows)
     if (!table) continue
     const part = [`## Sheet: ${sheet.name}`, '', table]
-    if (truncated) {
-      truncatedAny = true
-      part.push('', `> Truncated to first ${XLSX_MAX_ROWS} rows; full workbook preserved in raw/.`)
-    }
+    if (truncated) part.push('', `> Truncated to first ${XLSX_MAX_ROWS} rows; full workbook preserved in raw/.`)
     sections.push(part.join('\n'))
   }
   return {
     markdown: sections.length > 0 ? `${sections.join('\n\n').trim()}\n` : '',
     sheetCount: sheets.length,
-    truncated: truncatedAny,
   }
 }
````

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-ooxml.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

