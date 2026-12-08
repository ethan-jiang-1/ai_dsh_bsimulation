---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-ledger-column-and-pattern-matching
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Independent PASS by e20a4bd5 on 02bce1fb: header-indexed tables, anchored basis IDs, panel no-dissent check; 110/110 + verify:fast + backlog:prove-red RED->GREEN
---

# BUG-501: gates/assessment checkSettlement reads columns positionally ignoring table.headers and accepts bare 'human:' reviewer

## 症状

`gates/assessment.mjs` 校验 `assessment/ASSESSMENT.md` 的 `## Key Claims & Evidence Settlement` 表格时存在两个盲区：

1. 将 `reviewer` 列重排到第 2 列、填写 `reviewer = "human:"`（空人名），`checkAssessment` 完全不报审阅人列名错位或缺少人名错误（实际用第 8 列的 `status = "verified"` 与第 9 列的 `plan_effect = "none"` 当作 `reviewer` 和 `planEffect`）；
2. 允许没有实际签署人名称的裸前缀 `"human:"` 通过审阅人校验。

## 根因

`checkSettlement`（`packages/bizsim-pack/src/lib/gates/assessment.mjs`）直接按数组下标 `[id, claim, basis, evidence, confidence, impact, status, reviewer, planEffect]` 解构行单元，既不读取 `table.headers` 做列名映射，又仅检查 `!String(reviewer ?? '').startsWith('human:')`，放过了 `'human:'`（空白/空名称）。

- Boundary：标准列序且填 `human:<name>`（如 `human:founder`）的合法结算表不受影响。
- Falsification：若列重排且 `reviewer` 为裸 `'human:'` 时 `checkAssessment` 报告列缺失或空审阅人名称错误，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { checkAssessment } from "./packages/bizsim-pack/src/lib/gates/assessment.mjs";
const tmp = fs.mkdtempSync("/tmp/assess-col-");
const r = path.join(tmp, "ws/runs/case-as");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
fs.mkdirSync(path.join(r, "assessment"), { recursive: true });
fs.writeFileSync(path.join(r, "assessment/ASSESSMENT.md"), [
  "# Assessment", "", "## Key Claims & Evidence Settlement", "",
  "| claim_id | reviewer | claim | basis_refs | evidence_support | confidence | impact | status | plan_effect |",
  "|---|---|---|---|---|---|---|---|---|",
  "| CLM-1 | human: | Margin holds | B-1 | direct | high | primary | verified | none |",
].join("\n"));
console.log(checkAssessment(r).errors);
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出报错中无任何关于列序或裸 `human:` 审阅人的提示。

## 本该红的检查

`tests/` 仅在标准固定列序和带名 `human:founder` 上测试 `checkAssessment`。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-499-research-update-source-readiness-hardcodes-cell-index-corrupting-basis-md
- 同组: BUG-499-research-update-source-readiness-hardcodes-cell-index-corrupting-basis-md, BUG-501-assessment-gate-positional-columns-and-bare-human-prefix, BUG-491-basis-gate-unanchored-id-regex-skips-json-md-crosscheck, BUG-492-panel-gate-bullet-none-bypasses-is-no-dissent

## 修好判据

- 永久回归: tests/lib/gates/did-settlement.e2e.mjs :: checkAssessment resolves columns by table headers and rejects bare human reviewer prefix
- 边界保持绿色: 默认列序、v4 三列表与实名 `human:founder` 审阅人继续通过。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="resolves columns by table headers" tests/lib/gates/did-settlement.e2e.mjs` -> `D-001 has unknown status "high"`
- 后绿: 同一命令 -> pass (`tests/lib/gates/did-settlement.e2e.mjs`, 14/14 pass)
- 变异: `pnpm backlog:prove-red BUG-501-assessment-gate-positional-columns-and-bare-human-prefix`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/assessment.mjs
+++ b/packages/bizsim-pack/src/lib/gates/assessment.mjs
@@ -3,29 +3,14 @@ import { decisionRows } from '../ledger.mjs';
 import { caseFiles, readJsonObject } from '../read.mjs';
 import { hasSection, hasSectionContent, headerValue, sectionBody } from '../md.mjs';
 import { readState } from '../state.mjs';
-import { parseDocument } from '../document.mjs';
+import { parseDocument, registerRows } from '../document.mjs';
 
 const STATUSES = ['draft', 'accepted', 'revised', 'rejected'];
 const SETTLED = ['accepted', 'revised'];
 
-/** Parse the D-* decision register table with its column headers intact. */
-function decisionRegisterTable(text) {
-  const doc = parseDocument(text);
-  const tables = [
-    ...(doc.documentTables ?? []),
-    ...doc.sections.flatMap((section) => section.tables),
-  ];
-  return tables.find((table) => table.headers.some((h) => String(h).trim().toLowerCase() === 'd-id'))
-    ?? tables[0]
-    ?? null;
-}
-
-function registerColumn(headers, ...names) {
-  for (const name of names) {
-    const idx = headers.indexOf(name);
-    if (idx >= 0) return idx;
-  }
-  return -1;
+/** Data rows of a `| D-… |` register, as trimmed cells. */
+function decisionRowsOf(text) {
+  return registerRows(parseDocument(text), /^D-\d+$/);
 }
 
 function sourceLedger(runDir, errors) {
@@ -48,59 +33,23 @@ function sourceLedger(runDir, errors) {
   );
 }
 
-function checkSettlement(runDir, table, errors) {
+function checkSettlement(runDir, rows, errors) {
   const files = caseFiles(runDir);
-  const headers = (table?.headers ?? []).map((h) => String(h).trim().toLowerCase());
-  const cols = {
-    id: registerColumn(headers, 'd-id'),
-    claim: registerColumn(headers, 'claim / judgment', 'claim'),
-    basis: registerColumn(headers, 'basis_refs'),
-    evidence: registerColumn(headers, 'evidence_refs'),
-    confidence: registerColumn(headers, 'confidence'),
-    impact: registerColumn(headers, 'impact'),
-    status: registerColumn(headers, 'status'),
-    reviewer: registerColumn(headers, 'reviewer'),
-    planEffect: registerColumn(headers, 'plan_effect'),
-  };
-  let missingCols = false;
-  for (const [key, idx] of [
-    ['d-id', cols.id], ['claim / judgment', cols.claim], ['basis_refs', cols.basis],
-    ['evidence_refs', cols.evidence], ['confidence', cols.confidence], ['impact', cols.impact],
-    ['status', cols.status], ['reviewer', cols.reviewer], ['plan_effect', cols.planEffect],
-  ]) {
-    if (idx < 0) {
-      errors.push(`assessment/DECISIONS.md needs a ${key} column`);
-      missingCols = true;
-    }
-  }
-  if (missingCols) return;
-
-  const rows = (table?.data ?? [])
-    .map((cells) => cells.map((cell) => cell.trim()))
-    .filter((cells) => /^D-\d+$/.test(cells[cols.id] ?? ''));
-  if (rows.length === 0) errors.push('assessment/DECISIONS.md has no D-* row');
-
   // One id, one row: the settlement map would otherwise silently keep the last.
   const seen = new Set();
   for (const cells of rows) {
-    const id = cells[cols.id];
+    const id = cells[0];
+    if (!/^D-\d+$/.test(id)) continue;
     if (seen.has(id)) errors.push(`${id} appears more than once in assessment/DECISIONS.md`);
     else seen.add(id);
   }
   const sources = sourceLedger(runDir, errors);
   const ledger = decisionRows(runDir);
-  const known = new Map(rows.map((cells) => [cells[cols.id], cells]));
+  const known = new Map(rows.map((cells) => [cells[0], cells]));
   for (const cells of rows) {
-    const id = cells[cols.id];
-    const claim = cells[cols.claim];
-    const basis = cells[cols.basis];
-    const evidence = cells[cols.evidence];
-    const confidence = cells[cols.confidence];
-    const impact = cells[cols.impact];
-    const status = cells[cols.status];
-    const reviewer = cells[cols.reviewer];
-    const planEffect = cells[cols.planEffect];
+    const [id, claim, basis, evidence, confidence, impact, status, reviewer, planEffect] = cells;
     const label = id || '(no D-ID)';
+    if (!/^D-\d+$/.test(id)) errors.push(`${label} has no D-* id`);
     for (const [name, value] of [
       ['claim', claim], ['basis_refs', basis], ['evidence_refs', evidence],
       ['confidence', confidence], ['impact', impact], ['status', status],
@@ -113,11 +62,10 @@ function checkSettlement(runDir, table, errors) {
       continue;
     }
     if (!SETTLED.includes(status)) continue;
-    const reviewerText = String(reviewer ?? '').trim();
-    if (!/^human:\s*\S+/.test(reviewerText) && !/^DEC-\d+$/.test(reviewerText)) {
+    if (!String(reviewer ?? '').startsWith('human:') && !/^DEC-\d+$/.test(reviewer ?? '')) {
       errors.push(`${label} is ${status} but its reviewer is not DEC-* or human:<name>`);
-    } else if (/^DEC-\d+$/.test(reviewerText) && !ledger.some((row) => row.id === reviewerText)) {
-      errors.push(`${label} reviewer ${reviewerText} is not in decisions/DECISIONS.md`);
+    } else if (/^DEC-\d+$/.test(reviewer) && !ledger.some((row) => row.id === reviewer)) {
+      errors.push(`${label} reviewer ${reviewer} is not in decisions/DECISIONS.md`);
     }
     const refs = [...String(evidence ?? '').matchAll(/SRC-\d+/g)].map((match) => match[0]);
     if (refs.length === 0) {
@@ -138,7 +86,7 @@ function checkSettlement(runDir, table, errors) {
     for (const ref of [...new Set([...conclusion.matchAll(/D-\d+/g)].map((match) => match[0]))]) {
       const cells = known.get(ref);
       if (!cells) errors.push(`Core conclusion cites ${ref}, which is not in assessment/DECISIONS.md`);
-      else if (!SETTLED.includes(cells[cols.status])) errors.push(`Core conclusion cites ${ref} with status ${cells[cols.status]}, not accepted/revised`);
+      else if (!SETTLED.includes(cells[6])) errors.push(`Core conclusion cites ${ref} with status ${cells[6]}, not accepted/revised`);
     }
   }
 }
@@ -176,20 +124,14 @@ export function checkAssessment(runDir) {
   if (!files.exists(decisions)) {
     errors.push('missing assessment/DECISIONS.md');
   } else {
-    const table = decisionRegisterTable(files.read(decisions));
+    const rows = decisionRowsOf(files.read(decisions));
+    if (rows.length === 0) errors.push('assessment/DECISIONS.md has no D-* row');
     if (version >= 5) {
-      checkSettlement(runDir, table, errors);
+      checkSettlement(runDir, rows, errors);
     } else {
-      const headers = (table?.headers ?? []).map((h) => String(h).trim().toLowerCase());
-      const idCol = Math.max(0, registerColumn(headers, 'd-id'));
-      const claimCol = Math.max(1, registerColumn(headers, 'claim / judgment', 'claim'));
-      const rows = (table?.data ?? [])
-        .map((cells) => cells.map((cell) => cell.trim()))
-        .filter((cells) => /^D-\d+$/.test(cells[idCol] ?? ''));
-      if (rows.length === 0) errors.push('assessment/DECISIONS.md has no D-* row');
       for (const row of rows) {
-        const id = row[idCol] || '(no id)';
-        if (!row[claimCol]) errors.push(`${id} has no claim`);
+        const id = row[0] || '(no id)';
+        if (!row[1]) errors.push(`${id} has no claim`);
       }
     }
   }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-ledger-column-and-pattern-matching/`
- `packages/bizsim-pack/src/lib/gates/assessment.mjs` (`decisionRegisterTable`, `checkSettlement`, `checkAssessment`)
- `tests/lib/gates/did-settlement.e2e.mjs`
