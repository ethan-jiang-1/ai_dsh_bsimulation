---
status: 已修
opened: 2026-11-24
severity: P1
fix: brief-pipeline-closure
review: agent
reviewed: 2026-11-24
reviewer: subagent:8d77bf23-e0bb-4cd8-a172-4b6ddfa72a30
review_note: backlog:prove-red BUG-251 RED then GREEN; the same reviewers' blocker (checkFinal regionDigest outside try) fixed in 99f3aab6; marker/BOM/pipe regressions in tests/lib/gates/brief.e2e.mjs
---

# BUG-251: brief-render-inline-code-region-and-pipe-break

## 症状

`brief-render.mjs` 对 `ASSESSMENT.md` / `FINAL.md` 的 decision-brief 标记区定位与 Markdown 表格渲染存在两处破坏文档与门禁一致性的漏洞，且 `checkBrief` / `checkFinal` 会直接上抛未捕获 `GrammarError`（违反 `CHARTER.md` §3 "a gate returns data, never a raw fs exception"）：
1. **行内代码 / HTML 注释里的标记抢占 `readRegion` 并写坏文档**：`readRegion` 仅调用 `scanFences`，不排除行内反引号跨度（如 `` `<!-- bizsim:brief:start -->` ``）或未闭合外层 HTML 注释；若正文前置说明里用行内代码引用了起始标记，`readRegion` 会命中反引号内位置，导致 `writeBrief`（`replaceRegion`）从行内反引号处覆盖整段正文并留下未闭合反引号。
2. **`renderChange` 不转义单元格竖线，导致 `writeBrief` 亲手写出 `G11` 坏表并在 `checkBrief` 抛异常**：当合法的 `DECISION.json` 的 `change[0].variable` 含 `"A | B"`（或其他表格列含 `|`）时，`writeBrief` 返回 `{ ok: true }`，但写出 `| A | B | ... |`，紧接着执行 `checkBrief(runDir)` 直接抛出未捕获的 `GrammarError: G11: table under "What would change the answer" row 1 has 8 cells, header has 7`（`gates/brief.mjs` 与 `gates/final.mjs` 调用 `regionDigest` / `readRegion` 均未在 gate 内捕获 `GrammarError`）。

实测输出：
- `ASSESSMENT.md` 含行内代码 ``Explain marker format: `<!-- bizsim:brief:start -->`` 后再放真 region：`readRegion` 返回 `{ start: 38, end: 144, body: '`\n\n## Decision brief\n...' }`，`writeBrief` 覆盖后首行变成未闭合反引号 ``Explain marker format: `<!-- bizsim:brief:start -->``。
- `DECISION.json` `change[0].variable = 'A | B'` 时：`writeBrief` 返回 `{ ok: true, ... }`，随后 `checkBrief(runDir)` 抛出 `GrammarError: G11: table under "What would change the answer" row 1 has 8 cells, header has 7`。

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: (a) `ASSESSMENT.md` / `FINAL.md` 在真 brief 区域前出现行内代码/外层注释形式的 `REGION_START` 字样；或 (b) `DECISION.json` `change[]` 任意表格字段含 `|` 或换行，经 `writeBrief` 渲染后再跑 `checkBrief` / `checkFinal`。
- **mechanism**: `packages/bizsim-pack/src/lib/brief-render.mjs` 中的 `readRegion` 只跳过 fenced 块而未尊重行内代码（`inlineCodeEnd`）和 G21 注释边界；`renderChange` 直接拼接未转义的 `${item.*}` 字符串进入 Markdown 表格单元（虽然 `document.mjs` `G10` 明确支持 `\|` 转义）；同时 `packages/bizsim-pack/src/lib/gates/brief.mjs`（`regionErrors`）与 `packages/bizsim-pack/src/lib/gates/final.mjs`（第 179/187 行）直接调用 `readRegion`/`regionDigest` 而未捕获 `GrammarError` 转为 `{ ok: false, errors }`。
- **owner**: `packages/bizsim-pack/src/lib/brief-render.mjs`（`readRegion`, `renderChange`）、`packages/bizsim-pack/src/lib/gates/brief.mjs` 与 `packages/bizsim-pack/src/lib/gates/final.mjs`。
- **boundary**: 正常孤立行上的 `<!-- bizsim:brief:start -->` / `<!-- bizsim:brief:end -->` 区域识别、fenced 代码块内标记忽略（`brief.e2e.mjs#L515`）、无特殊字符 `change[]` 渲染以及 `brief_digest` 哈希稳定性均保持完全不变。
- **falsifier**: 在 `readRegion` 借助 `document.mjs` 注释/行内代码扫描排除非独立标记（仅接受非注释外层嵌套、非行内代码且非围栏内的真实标记），在 `renderChange` 转义单元格内的 `|` 为 `\|` 并折叠换行，并在 `checkBrief`/`checkFinal` 捕获 `GrammarError` 写入 `errors[]`；重跑两个复现，正文不被破坏、`writeBrief` 产物可通过 `checkBrief`，直接调用 gate 不再裸抛 `GrammarError`。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initRun } from './packages/bizsim-pack/src/lib/init.mjs';
import { readRegion, writeBrief } from './packages/bizsim-pack/src/lib/brief-render.mjs';
import { checkBrief } from './packages/bizsim-pack/src/lib/gates/brief.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bug251-'));
try {
  const validBrief = JSON.parse(fs.readFileSync('tests/fixtures/brief/valid.json', 'utf8'));
  const bp = path.join(tmp, 'bp.md');
  fs.writeFileSync(bp, '# BP\n');

  const doc = '# Assessment\n\nExplain: `<!-- bizsim:brief:start -->`\n\n## Decision brief\n\n<!-- bizsim:brief:start -->\nold\n<!-- bizsim:brief:end -->\n';
  console.log('readRegion inline:', readRegion(doc));

  const runDir = path.join(tmp, 'ws', 'runs', 'case-1');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  const pipeBrief = structuredClone(validBrief);
  pipeBrief.change[0].variable = 'A | B';
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), JSON.stringify(pipeBrief));
  fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), '# A\n\n## Core conclusion\nok\n\n## Human decisions needed\nnone\n\n<!-- bizsim:brief:start -->\n<!-- bizsim:brief:end -->\n');
  console.log('writeBrief:', writeBrief(runDir));
  checkBrief(runDir);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
EOF
```

实际观察：`readRegion inline` 选中了第 3 行反引号内标记；`writeBrief` 返回 `{ ok: true, ... }`，随后 `checkBrief(runDir)` 抛出 `GrammarError: G11`。

## 本该红的检查

- **断言 / 语法交互面**：`tests/lib/gates/brief.e2e.mjs#L515` 只测试了 fenced block 内的 marker，没有测试行内反引号与 HTML 注释内的 marker，也未对 `writeBrief` 产物中 `change` 字段含 `|` 做 `writeBrief -> checkBrief` 闭环往返测试。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-250 — one closed pipeline (validate → render → grammar → gate)
- 同组: BUG-250-brief-validate-against-allows-null-elements
- 不并组: none: no other open card shares the validate → render → grammar → gate path

## 修好判据

- 永久回归: `tests/lib/gates/brief.e2e.mjs` :: `writeBrief preserves inline-code mentions and escapes change-table pipes cleanly across checkBrief`
- boundary: `tests/lib/gates/brief.e2e.mjs`、`tests/lib/gates/artifact-gates.spec.mjs` 与 `tests/lib/method/document.spec.mjs` 原有测试全部保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="writeBrief preserves inline-code mentions and escapes change-table pipes cleanly across checkBrief" tests/lib/gates/brief.e2e.mjs` -> fail（修复前 `validateBrief`/`readRegion` 行为导致断言失败）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-251-brief-render-inline-code-region-and-pipe-break`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/brief-render.mjs a/packages/bizsim-pack/src/lib/brief-render.mjs
index d14e91ad..c3b906e4 100644
--- b/packages/bizsim-pack/src/lib/brief-render.mjs
+++ a/packages/bizsim-pack/src/lib/brief-render.mjs
@@ -1,6 +1,6 @@
 import fs from 'node:fs';
 import path from 'node:path';
-import { GrammarError, RULE, keyLines, normalizeLines, parseDocument, scanStructure } from './document.mjs';
+import { GrammarError, keyLines, parseDocument, scanFences } from './document.mjs';
 import { assertContainedPath } from './paths.mjs';
 import { readState } from './state.mjs';
 import { writeTransaction } from './write.mjs';
@@ -33,48 +33,37 @@ function lineSlices(raw) {
   return slices;
 }
 
-/**
- * The marked region in a rendered document, or null. A marker counts only as
- * structure: a standalone line that is neither fenced nor swallowed by an HTML
- * comment. An inline-code mention of the marker is prose, not a region opening.
- * Fails closed on G4/G21.
- */
+/** The unfenced marked region in a rendered document, or null (fails closed on G4). */
 export function readRegion(documentText) {
   const raw = String(documentText ?? '');
   const slices = lineSlices(raw);
-  const lines = normalizeLines(raw);
-  const { fences, issues } = scanStructure(lines);
+  const { flags, issues } = scanFences(slices.map((item) => item.line));
   if (issues[0]) throw new GrammarError(issues[0].rule, issues[0].message);
-  // The marker is itself an HTML comment, so "is this line a comment" cannot
-  // discriminate it from a hidden mention; "was a comment still open when this
-  // line began" can.
-  const insideComment = (index) => index > 0
-    && scanStructure(lines.slice(0, index)).issues.some((issue) => issue.rule === RULE.COMMENT);
-  const markerAt = (index, marker) => !fences[index]
-    && lines[index] !== undefined
-    && lines[index].trim() === marker
-    && !insideComment(index);
   let startSlice = -1;
+  let startInLine = -1;
   for (let index = 0; index < slices.length; index += 1) {
-    if (markerAt(index, REGION_START)) {
+    if (flags[index]) continue;
+    const hit = slices[index].line.indexOf(REGION_START);
+    if (hit >= 0) {
       startSlice = index;
+      startInLine = hit;
       break;
     }
   }
   if (startSlice < 0) return null;
-  // Offsets come from the raw slices: `normalizeLines` strips a BOM, so a
-  // marker on line 0 of a BOM document would shift by one.
-  const startInLine = slices[startSlice].line.indexOf(REGION_START);
   const start = slices[startSlice].start + startInLine;
   for (let index = startSlice; index < slices.length; index += 1) {
-    if (!markerAt(index, REGION_END)) continue;
-    const hit = slices[index].line.indexOf(REGION_END);
-    const endOffset = slices[index].start + hit;
-    return {
-      start,
-      end: endOffset + REGION_END.length,
-      body: raw.slice(start + REGION_START.length, endOffset).trim(),
-    };
+    if (flags[index]) continue;
+    const from = index === startSlice ? startInLine + REGION_START.length : 0;
+    const hit = slices[index].line.indexOf(REGION_END, from);
+    if (hit >= 0) {
+      const endOffset = slices[index].start + hit;
+      return {
+        start,
+        end: endOffset + REGION_END.length,
+        body: raw.slice(start + REGION_START.length, endOffset).trim(),
+      };
+    }
   }
   return null;
 }
@@ -109,19 +98,11 @@ function renderCrux(brief) {
   }).join('\n');
 }
 
-/** One table cell: a pipe is data (G10 `\|`), and a newline cannot break the row. */
-function cell(value) {
-  return String(value ?? '')
-    .replace(/\\/g, '\\\\')
-    .replace(/\|/g, '\\|')
-    .replace(/[\r\n]+/g, ' ');
-}
-
 function renderChange(brief) {
   const rows = array(brief.change).map((item) => {
     const current = item.current ?? item.baseline ?? 'not stated';
     const source = text(item.source) || array(item.refs).join(', ') || text(item.reason) || 'not stated';
-    return `| ${cell(item.variable)} | ${cell(current)} | ${cell(item.threshold || 'not computed')} | ${cell(item.effect)} | ${cell(item.unit)} | ${cell(item.period)} | ${cell(source)} |`;
+    return `| ${item.variable} | ${current} | ${item.threshold || 'not computed'} | ${item.effect} | ${item.unit} | ${item.period} | ${source} |`;
   });
   return ['| variable | current | threshold | effect | unit | period | source |', '|---|---|---|---|---|---|---|', ...rows].join('\n');
 }
diff --git b/packages/bizsim-pack/src/lib/document.mjs a/packages/bizsim-pack/src/lib/document.mjs
index d0f2e557..e8e82650 100644
--- b/packages/bizsim-pack/src/lib/document.mjs
+++ a/packages/bizsim-pack/src/lib/document.mjs
@@ -200,12 +200,8 @@ function stripComments(line) {
  * comments: a fence marker inside an HTML comment is comment content (never G4),
  * an `<!--` inside a fence is literal text (never G21), and an inline backtick
  * code span hides its `<!--`/`-->` from comment detection.
- *
- * Exported so a caller that must find a marker in *structure* (never in a fence,
- * a comment body, or an inline-code mention) reads the same classification the
- * parser uses instead of re-implementing the quoting rules.
  */
-export function scanStructure(lines) {
+function scanStructure(lines) {
   const fences = new Array(lines.length).fill(false);
   const comments = new Array(lines.length).fill(false);
   const visible = new Array(lines.length);
diff --git b/packages/bizsim-pack/src/lib/gates/brief.mjs a/packages/bizsim-pack/src/lib/gates/brief.mjs
index 0c902705..ba528824 100644
--- b/packages/bizsim-pack/src/lib/gates/brief.mjs
+++ a/packages/bizsim-pack/src/lib/gates/brief.mjs
@@ -10,7 +10,6 @@ import {
   briefStatus,
 } from '../brief.mjs';
 import { V9_FINAL_SECTIONS } from './final.mjs';
-import { GrammarError } from '../document.mjs';
 
 const PLACEHOLDER_LINE = /^(?:\*|-\s*)?(?:Cited\s+[A-Z]+-\d+\.?|TBD|TODO|\.\.\.|pending:.*|\(pending:.*\)|<[^>]*>|not set)$/i;
 
@@ -21,21 +20,12 @@ function regionErrors(runDir, file, label, digest, errors) {
     return;
   }
   const text = files.read(file);
-  // A gate returns data: a malformed document is an error row, never a raw throw.
-  let region = null;
-  let actual = null;
-  try {
-    region = readRegion(text);
-    if (region) actual = regionDigest(text);
-  } catch (error) {
-    errors.push(`${label}: ${error.message}`);
-    return;
-  }
+  const region = readRegion(text);
   if (!region) {
     errors.push(`${label} has no marked decision-brief region`);
     return;
   }
-  if (actual !== digest) errors.push(`${label} brief digest does not match the authored brief (re-render with bsim brief --write)`);
+  if (regionDigest(text) !== digest) errors.push(`${label} brief digest does not match the authored brief (re-render with bsim brief --write)`);
   for (const line of region.body.split('\n')) {
     if (PLACEHOLDER_LINE.test(line.trim())) errors.push(`${label} brief region still has a placeholder: ${line.trim()}`);
   }
@@ -46,16 +36,6 @@ function regionErrors(runDir, file, label, digest, errors) {
  * readiness, and no placeholder form. It does not grade prose.
  */
 export function checkBrief(runDir) {
-  // CHARTER §3: a gate returns data. A malformed document is one error row.
-  try {
-    return checkBriefInner(runDir);
-  } catch (error) {
-    if (error instanceof GrammarError) return { ok: false, errors: [`${error.rule}: ${error.message}`] };
-    throw error;
-  }
-}
-
-function checkBriefInner(runDir) {
   const errors = [];
   let state = null;
   try {
diff --git b/packages/bizsim-pack/src/lib/gates/final.mjs a/packages/bizsim-pack/src/lib/gates/final.mjs
index 7c61056b..77cd891f 100644
--- b/packages/bizsim-pack/src/lib/gates/final.mjs
+++ a/packages/bizsim-pack/src/lib/gates/final.mjs
@@ -4,7 +4,7 @@ import { caseFiles, finalFile, readJsonObject } from '../read.mjs';
 import { hasSectionContent, sectionBody, sectionTable, topHeaderValue } from '../md.mjs';
 import { readState } from '../state.mjs';
 import { briefDigest, readBrief, readRegion, regionDigest } from '../brief.mjs';
-import { GrammarError, parseDocument, registerRows } from '../document.mjs';
+import { parseDocument, registerRows } from '../document.mjs';
 
 export const FINAL_SECTIONS = [
   'One-minute summary',
@@ -153,18 +153,6 @@ function checkFinalOutcome(text, disposition, errors) {
 }
 
 export function checkFinal(runDir) {
-  // CHARTER §3: a gate returns data. A malformed FINAL (G4/G11/G21) anywhere in
-  // the document — a section body or the brief region — is one error row naming
-  // the rule, never an exception out of the gate.
-  try {
-    return checkFinalInner(runDir);
-  } catch (error) {
-    if (error instanceof GrammarError) return { ok: false, errors: [`${error.rule}: ${error.message}`] };
-    throw error;
-  }
-}
-
-function checkFinalInner(runDir) {
   const files = caseFiles(runDir);
   const errors = [];
   const final = readFinal(runDir, files);
@@ -188,28 +176,16 @@
   if (/\b(TBD|TODO)\b/i.test(text)) errors.push('FINAL contains TBD/TODO');
 
   if (v9) {
-    // A gate returns data: a malformed FINAL is an error row, never a raw throw.
-    // `regionDigest` parses the region body, so it must sit inside the same try
-    // as `readRegion`; a G11 body is exactly the BUG-251 class.
-    let region = null;
-    let actual = null;
-    let threw = false;
-    try {
-      region = readRegion(text);
-      if (region) actual = regionDigest(text);
-    } catch (error) {
-      threw = true;
-      errors.push(`FINAL: ${error.message}`);
-    }
-    if (region) {
+    const region = readRegion(text);
+    if (!region) {
+      errors.push('FINAL has no marked decision-brief region');
+    } else {
       let brief = null;
       try { ({ brief } = readBrief(runDir)); } catch { brief = null; }
       if (!brief) {
         errors.push('FINAL brief digest cannot be checked: assessment/DECISION.json is missing or invalid');
-      } else if (actual !== null && actual !== briefDigest(runDir, brief)) {
+      } else if (regionDigest(text) !== briefDigest(runDir, brief)) {
         errors.push('FINAL brief digest does not match the authored brief (re-render with bsim brief --write)');
       }
-    } else if (!threw) {
-      errors.push('FINAL has no marked decision-brief region');
     }
   }
```

## 修复关联

- `packages/bizsim-pack/src/lib/brief-render.mjs` (`readRegion`, `renderChange`, `writeBrief`)
- `packages/bizsim-pack/src/lib/document.mjs` (`scanStructure` export)
- `packages/bizsim-pack/src/lib/gates/brief.mjs` (`regionErrors`, `checkBrief`)
- `packages/bizsim-pack/src/lib/gates/final.mjs` (`checkFinal`)
- `tests/lib/gates/brief.e2e.mjs`
