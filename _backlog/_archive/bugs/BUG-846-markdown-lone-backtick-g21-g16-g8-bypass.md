---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-artifact-grammar-gate-integrity
family: artifact-grammar-gate-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:artifact-gate-reviewer
review_note: backlog:prove-red BUG-846-markdown-lone-backtick-g21-g16-g8-bypass RED then GREEN; independent review subagent:artifact-gate-reviewer APPROVED
---

# BUG-846: G21 孤立反引号绕过未闭合注释检查、G16 作用域绕过与 G8 顺序不对称

## 症状

Markdown 注释/标题/字段解析必须满足 G8/G16/G21 不变量且与节顺序无关。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

孤立反引号（`` ` <!-- `` 或 `` `` `-->` ``）让解析器漏报 G21 且放行注释内伪造标题；`headerValue` 错误跨越 `##` 边界捕获后续 `#` 节字段；同一组 `##` 与 `###` 同名标题调换先后顺序时，一个返回 `"real"` 另一个报 `G8`。

定位：[document.ts](../../packages/bizsim-pack/src/lib/document.ts#L591)（`parseDocument`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C6` — Markdown 往返、门禁与投影自洽。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
- Track 5：`[CONFIRMED] R1-38 [P0] g21A=true g21B=true g16a=adopted g16b=adopted g8a="real" g8bErr="G8: heading \"Core conclusion\" appears under multiple parent sections"`
  - `PBT-1`：`unclosed-comment-no-G21-samples=5`，样本 `'"`\\r\\r\\\\| |``<!--<!--~~~"'`、`'"\\ntext \\\\`<!--## H"'`、`'"``\\\\\\\\|<!--|\\\\"'`。
```

## 本该红的检查

- 现有 document / ledger / brief / gates 套件没有覆盖这些字符、畸形输入或 prototype key；`writeBrief` → `checkBrief` 的自洽负测缺失。
- 修就绪时须先在建议泳道（`tests/lib/gates / tests/lib/run`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Every BizSim-authored artifact round-trips through one fail-closed Markdown grammar and every gate is total, rechecks authored evidence, and looks up definitions as own keys.
- 同组: BUG-837-ledger-cell-escape-roundtrip-break, BUG-838-write-brief-output-fails-check-brief, BUG-845-run-gate-uncaught-exception-and-path-leak, BUG-846-markdown-lone-backtick-g21-g16-g8-bypass, BUG-847-brief-digest-forgery-and-reviewed-gate-skip, BUG-848-prototype-lookup-gate-crash-panel-dup, BUG-849-scenario-gate-duplicate-metric-studio
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: markdown comment, header and duplicate-heading grammar fail closed symmetrically
- 必须保持绿色：既有 document / ledger / brief / gates 套件的合法输入与非越界路径。

## 红绿证据

- 先红: 修复前 G21 未报且 Forged 标题可见；g16a/g16b 都返回 adopted；G8 同输入在两种标题顺序下一个返回 real、一个抛 G8；Round 1 C6 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` 7/7 通过，相邻 gates + 4 个 method 规格 + run-record/human-control/state 25 files 353 tests 通过（命令见 tasks.md）。
- 变异: `pnpm backlog:prove-red BUG-846-markdown-lone-backtick-g21-g16-g8-bypass` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/document.ts b/packages/bizsim-pack/src/lib/document.ts
index c9feec14..cd01311a 100644
--- a/packages/bizsim-pack/src/lib/document.ts
+++ b/packages/bizsim-pack/src/lib/document.ts
@@ -166,10 +153,7 @@ function commentClose(line: string): number {
     const end = line.indexOf('-->', offset)
     if (tick >= 0 && (end < 0 || tick < end)) {
       const spanEnd = inlineCodeEnd(line, tick)
-      if (spanEnd < 0) {
-        offset = backtickRunEnd(line, tick)
-        continue
-      }
+      if (spanEnd < 0) return end
       offset = spanEnd
       continue
     }
@@ -272,9 +256,8 @@ function stripComments(line: string): { text: string; touched: boolean; open: bo
         text += rest.slice(0, tick)
         const end = inlineCodeEnd(rest, tick)
         if (end < 0) {
-          const runEnd = backtickRunEnd(rest, tick)
-          text += rest.slice(tick, runEnd)
-          rest = rest.slice(runEnd)
+          text += rest.slice(tick)
+          rest = ''
         } else {
           text += rest.slice(tick, end)
           rest = rest.slice(end)
@@ -534,7 +517,6 @@ function wireSectionHierarchy(
       byName.set(section.normalized, section)
     } else {
       existingByName.flatAmbiguous = true
-      section.flatAmbiguous = true
     }
   }
 }
@@ -655,11 +637,13 @@ export function parseDocument(text: unknown): ParsedDocument {
 
   // G14-G16: key lines. The document header (before the first section) accepts
   // both `- key: value` and top-level `key: value`, case-folded under one scope.
-  const firstSectionStart = sections.reduce((first, section) => Math.min(first, section.start), lines.length)
+  const sectionOfLine = (line: number): DocumentSection | null => sectionAt({ sections }, line)
   const header = new Map<string, string>()
   const headerKeys: HeaderKeyEntry[] = []
   const headerIssues: HeaderIssue[] = []
-  for (let index = 0; index < firstSectionStart; index += 1) {
+  for (let index = 0; index < lines.length; index += 1) {
+    const section = sectionOfLine(index)
+    if (section) break
     if (flags[index]) continue
     const line = visible[index] ?? ''
     const match = line.match(HEADER_KEY_LINE)
@@ -829,15 +813,13 @@ export function headerOf(doc: ParsedDocument, key: unknown): string | null {
   const keyIssue = doc.headerIssues.find(issue => issue.key === wanted)
   if (keyIssue) throw new GrammarError(keyIssue.rule, keyIssue.message)
   const firstHeader = doc.headerKeys.find(entry => entry.key === wanted)
-  const firstSectionStart = doc.sections.reduce((first, section) => Math.min(first, section.start), doc.visible.length)
   for (let index = 0; index < doc.visible.length; index += 1) {
     if (doc.fences[index] || index === firstHeader?.line) continue
-    if (index < firstSectionStart) continue
+    const section = sectionAt(doc, index)
+    if (!section) continue
     const match = (doc.visible[index] ?? '').match(HEADER_KEY_LINE)
     if (match?.[1]?.toLowerCase() === wanted) {
-      const section = sectionAt(doc, index)
-      const where = section ? `section "${section.name}"` : 'a section body'
-      throw new GrammarError(RULE.KEY_SCOPE, `header key "${wanted}" appears under ${where}, after the first heading`)
+      throw new GrammarError(RULE.KEY_SCOPE, `header key "${wanted}" appears under section "${section.name}", after the first heading`)
     }
   }
   return doc.header.get(wanted) ?? null
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[document.ts](../../packages/bizsim-pack/src/lib/document.ts#L591)（`parseDocument`）
- 永久回归落点：`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: markdown comment, header and duplicate-heading grammar fail closed symmetrically
