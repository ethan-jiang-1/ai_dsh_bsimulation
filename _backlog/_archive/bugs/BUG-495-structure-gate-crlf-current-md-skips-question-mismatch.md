---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-artifact-grammar-and-gate-fail-closed
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-495 RED then GREEN
---

# BUG-495: gates/structure CRLF regex skips RUN.md vs CURRENT.md question parity check when CURRENT.md uses CRLF

## 症状

当案件根目录下的 `CURRENT.md` 使用 CRLF（`\r\n`）换行时，即便其中的 `## Question` 内容已被篡改为与 `RUN.md` 完全不同的文本，`checkStructure(runDir)` 依然返回 `{ ok: true, errors: [] }`，完全跳过问题一致性校验。

## 根因

`checkStructure`（`packages/bizsim-pack/src/lib/gates/structure.mjs`）使用字面 LF 正则 `/## Question\n\n([\s\S]*?)\n\n## /.exec(String(compass))` 从 `CURRENT.md` 提取问题文本，未对 `CURRENT.md` 做 `normalizeLines` 或兼容 `\r?\n`。当文件含 `\r\n` 时正则匹配失败返回 `null`，被当作无 Question 段静默跳过比对。

- Boundary：LF 格式下问题一致的合法案件不受影响；若 `CURRENT.md` 问题被篡改或恶意删去 `## Question`，无论 LF 还是 CRLF 都应被检出。
- Falsification：若在 CRLF `CURRENT.md` 中篡改 Question 后 `checkStructure` 报错 `CURRENT.md ## Question does not match RUN.md`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { checkStructure } from "./packages/bizsim-pack/src/lib/gates/structure.mjs";
const tmp = fs.mkdtempSync("/tmp/crlf-struct-");
const r = path.join(tmp, "ws/runs/case-cr");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Original Question?" });
const cur = fs.readFileSync(path.join(r, "CURRENT.md"), "utf8").replace("Original Question?", "TAMPERED QUESTION?").replace(/\n/g, "\r\n");
fs.writeFileSync(path.join(r, "CURRENT.md"), cur);
console.log(checkStructure(r));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{ ok: true, errors: [] }`。

## 本该红的检查

`tests/` 中结构门禁测试仅在 LF 换行下验证 `CURRENT.md` 问题一致，未测 CRLF 换行或被篡改的 `CURRENT.md`。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-494-document-inline-triple-backtick-span-triggers-unclosed-g4-fence
- 同组: BUG-494-document-inline-triple-backtick-span-triggers-unclosed-g4-fence, BUG-495-structure-gate-crlf-current-md-skips-question-mismatch, BUG-500-plan-gate-swallows-decisions-md-grammar-error, BUG-505-scenario-gate-crashes-on-null-derived-entry

## 修好判据

- 永久回归: tests/lib/gates/artifact-gates.spec.mjs :: checkStructure detects Question mismatch and scalar tampering in CRLF CURRENT.md
- 边界保持绿色: LF/CRLF 问题一致的合法案件正常通过。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="detects Question mismatch" tests/lib/gates/artifact-gates.spec.mjs` -> `AssertionError: true !== false`
- 后绿: 同一命令 -> pass (`tests/lib/gates/artifact-gates.spec.mjs`, 39/39 pass)
- 变异: `pnpm backlog:prove-red BUG-495-structure-gate-crlf-current-md-skips-question-mismatch`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/structure.mjs
+++ b/packages/bizsim-pack/src/lib/gates/structure.mjs
@@ -1,7 +1,7 @@
 import path from 'node:path';
 import { caseFiles, finalFile, readJsonObject } from '../read.mjs';
 import { basisDigest } from '../digest.mjs';
-import { keyLines, normalizeLines, parseDocument } from '../document.mjs';
+import { keyLines, parseDocument } from '../document.mjs';
 import { comparisonSet } from '../decisions.mjs';
 import { hasDecisionTypeAt } from '../ledger.mjs';
 import { readState, sha256 } from '../state.mjs';
@@ -74,16 +74,15 @@ function compassErrors(compass, state, runDir) {
       errors.push('CURRENT.md posture is not derived from state.json (posture mismatch)');
     }
   }
-  const normalizedCompass = normalizeLines(compass).join('\n');
   if (versionedRun && runDir) {
-    const question = /## Question\n\n([\s\S]*?)\n\n## /.exec(normalizedCompass);
+    const question = /## Question\n\n([\s\S]*?)\n\n## /.exec(String(compass));
     let expectedQuestion = null;
     try {
       expectedQuestion = readQuestionSafe(runDir) ?? '(H0 pending)';
     } catch {
       expectedQuestion = null;
     }
-    if (expectedQuestion !== null && (!question || question[1].trim() !== expectedQuestion.trim())) {
+    if (question && expectedQuestion !== null && question[1].trim() !== expectedQuestion.trim()) {
       errors.push('CURRENT.md Question is not derived from the case (Question mismatch)');
     }
   }
@@ -137,7 +136,7 @@ function bpNoteErrors(runDir, state) {
 
 /** The value of one `- <field>: <value>` compass line, or null. */
 function compassValue(text, field) {
-  for (const line of normalizeLines(text)) {
+  for (const line of String(text).split('\n')) {
     const match = new RegExp(`^- ${field}: (.*)$`).exec(line.trim());
     if (match) return match[1].trim();
   }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-artifact-grammar-and-gate-fail-closed/`
- `packages/bizsim-pack/src/lib/gates/structure.mjs` (`compassErrors`, `compassValue`)
- `packages/bizsim-pack/src/lib/document.mjs` (`normalizeLines`)
- `tests/lib/gates/artifact-gates.spec.mjs`
