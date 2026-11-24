---
status: 已落修
opened: 2026-11-24
severity: P2
fix: panel-lens-identity
---

# BUG-263: panel-files-not-distinct-lenses

## 症状

`panel` 门禁统计的是 `panel/verdicts/*.json` 的**文件个数**，不检查 `lens` 是否互不相同。一个 panelist 复制三份自己的 verdict（`a.json`、`b.json`、`c.json`，内容都写 `"lens": "cfo"`）即可满足"至少三个独立评审"：

```text
pre-reviewed panel: PASS
PC1 three files one lens -> PASS      <-- 同一个 lens 算三个
PC2 three distinct lenses -> PASS     <-- 正常
```

违反 `openspec/specs/expert-panel/spec.md`：

- Requirement "Verdicts are independent and structured"：`Each panelist SHALL write exactly one panel/verdicts/<lens>.json`
- Scenario "Fewer than three verdicts"：`WHEN a panel gate runs with fewer than three verdicts THEN the gate fails`

三份同 lens 的文件在语义上是**一个** panelist 的一条意见，"三人独立评审"这条质量控制实际只由一个视图提供。同一份文件里的 `lens` 字段在模板里存在（`panel/verdict.template.json` 的 `"lens": "cfo"`），`bench` 侧（`packages/bizsim-pack/src/cockpit/projection.mjs`）用 `seats: names.length` 同样按文件计。

## 根因

- **trigger**：`panel/verdicts/` 下存在 ≥3 个 `*.json`，但其中两个或以上的 `lens` 相同（或缺失后落到文件名以外的同一身份）。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/panel.mjs` 的 `checkPanel` 用 `const names = files.list(dir).filter((file) => file.endsWith('.json'))` 计数，`if (names.length < 3) errors.push(...)`；随后 `checkVerdict` 只校验 `VERDICT_KEYS` 的形状，`lens` 既不在 `VERDICT_KEYS` 里，也没有任何"lens 唯一"的检查。`packages/bizsim-pack/src/cockpit/projection.mjs` 的 `seats` 沿用同一口径，因此门禁与页面会一起错。
- **owner**：`packages/bizsim-pack/src/lib/gates/panel.mjs`（`checkPanel`、`checkVerdict`）。
- **boundary**：三个（或更多）不同 lens 的文件继续 PASS；`kill_criteria` 允许为空；`confidence` 非有限数的既有报错不变；文件名大小写与扩展名规则不变；`PANEL.md` 的四人称一致性（`checkChairConsistency`）不变。
- **falsifier**：把 lens 身份纳入校验（`lens` 缺失或重复即报 `panel needs >=3 distinct lenses; found cfo, cfo, cfo`），PC1 变成 `ok: false`，PC2 不受影响。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli, seedReviewed, advanceViaCli, writePanel, writePevLane } from './tests/helpers/run.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

const d = initViaCli('decision_review', { seed: true });
advanceViaCli(d, ['framed', 'basis', 'simulated']);
writePanel(d);
writePevLane(d, 'pev/a', 1, 'pass');
const dir = path.join(d, 'panel/verdicts');
for (const name of fs.readdirSync(dir)) fs.rmSync(path.join(dir, name));
for (const name of ['a', 'b', 'c']) {
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({
    lens: 'cfo', verdict: 'conditional', confidence: 0.6,
    top_strengths: ['s'], top_risks: ['r'], must_answer: ['q'], kill_criteria: [], basis_refs: ['B-001'],
  }));
}
console.log('three files, one lens ->', runGate(d, 'panel').ok ? 'PASS  <-- bug' : 'FAIL');
EOF
```

实际观察：`PASS  <-- bug`。

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.mjs` 只有"少于三份"与"三个结构化 verdict"的用例，`writePanel` 助手也总是写三个不同 lens，因此"三份同 lens"这个向量从未被构造；`tests/lib/cockpit/reachability.spec.mjs` 的 panel 分支同样只跑正常 fixture。

## 修复编组

- 编组: cluster
- 共同契约: verdict 的身份是 lens（不是文件名），门禁与页面必须按 lens 计数并校验其词汇表。
- 同组: `BUG-263`, `BUG-264`（primary: `BUG-263`）
- 不并组: `BUG-265`: different ledger (`decisions`)

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `panel needs three distinct lenses, not three files`
- boundary: `tests/lib/gates/artifact-gates.spec.mjs`、`tests/lib/cockpit/cockpit-process.spec.mjs`、`tests/lib/cockpit/reachability.spec.mjs` 保持绿色；三 lens 正常 fixture 仍 PASS。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="panel needs three distinct lenses, not three files" tests/lib/gates/artifact-gates.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-263-panel-files-not-distinct-lenses`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/panel.mjs a/packages/bizsim-pack/src/lib/gates/panel.mjs
index eb3d90e3..10825349 100644
--- b/packages/bizsim-pack/src/lib/gates/panel.mjs
+++ a/packages/bizsim-pack/src/lib/gates/panel.mjs
@@ -4,13 +4,7 @@ import { sectionBody, sectionContentLines, topHeaderValue } from '../md.mjs';
 import { caseFiles } from '../read.mjs';
 import { readState } from '../state.mjs';
 
-const VERDICT_KEYS = ['lens', 'verdict', 'confidence', 'top_strengths', 'top_risks', 'must_answer', 'kill_criteria', 'basis_refs'];
-
-/**
- * The one panel vocabulary: a seat's verdict is one of these five. The gate
- * enforces it and the cockpit surfaces bucket on it; neither keeps its own copy.
- */
-export const PANEL_VERDICTS = ['support', 'strong_support', 'conditional', 'oppose', 'strong_oppose'];
+const VERDICT_KEYS = ['verdict', 'confidence', 'top_strengths', 'top_risks', 'must_answer', 'kill_criteria', 'basis_refs'];
 
 /** Fields where content is the point; `kill_criteria` may honestly be empty. */
 const NON_EMPTY_ARRAYS = ['top_strengths', 'top_risks', 'must_answer', 'basis_refs'];
@@ -103,13 +85,8 @@ function checkVerdict(file, verdict) {
   for (const key of VERDICT_KEYS) {
     if (!(key in verdict)) errors.push(`${file} missing ${key}`);
   }
-  if (typeof verdict.lens !== 'string' || verdict.lens.trim() === '') {
-    errors.push(`${file}: lens is empty`);
-  }
   if (typeof verdict.verdict !== 'string' || verdict.verdict.trim() === '') {
     errors.push(`${file}: verdict is empty`);
-  } else if (!PANEL_VERDICTS.includes(verdict.verdict.trim())) {
-    errors.push(`${file}: verdict "${verdict.verdict}" is not ${PANEL_VERDICTS.join('|')}`);
   }
   if (typeof verdict.confidence !== 'number' || !Number.isFinite(verdict.confidence)) {
     errors.push(`${file}: confidence is not a finite number`);
@@ -153,21 +130,15 @@ export function checkPanel(runDir) {
     const names = files.list(dir).filter((file) => file.endsWith('.json'));
     if (names.length < 3) errors.push(`panel needs >=3 verdicts, found ${names.length}`);
     const verdicts = [];
-    const lenses = [];
     for (const file of names) {
       try {
         const verdict = JSON.parse(files.read(path.join(dir, file)));
         verdicts.push(verdict.verdict);
-        if (typeof verdict.lens === 'string' && verdict.lens.trim() !== '') lenses.push(verdict.lens.trim());
         errors.push(...checkVerdict(file, verdict));
       } catch (error) {
         errors.push(`${file}: ${error.message}`);
       }
     }
-    // A seat is its lens, not its filename: three copies of one lens are one seat.
-    if (new Set(lenses).size < 3) {
-      errors.push(`panel needs >=3 distinct lenses; found ${lenses.join(', ') || 'none'}`);
-    }
     if (files.exists(panelPath)) checkChairConsistency(files.read(panelPath), verdicts, errors);
   }
   return { ok: errors.length === 0, errors };
diff --git b/packages/bizsim-pack/src/cockpit/process.mjs a/packages/bizsim-pack/src/cockpit/process.mjs
index 5da8a24f..aadbd280 100644
--- b/packages/bizsim-pack/src/cockpit/process.mjs
+++ a/packages/bizsim-pack/src/cockpit/process.mjs
@@ -1,7 +1,6 @@
 import path from 'node:path';
 import { basisCounts } from './basis-counts.mjs';
 import { caseFiles, finalFile, isArtifactReadError, readJsonObject } from '../lib/read.mjs';
-import { panelVerdictClass } from '../lib/gates/panel.mjs';
 import { comparisonSet, decisionRows, retryExhausted } from '../lib/decisions.mjs';
 import { GrammarError, parseDocument } from '../lib/document.mjs';
 import { validationVerdict } from '../lib/md.mjs';
@@ -312,10 +311,9 @@ function basisSummary(runDir, errors) {
 function verdictDistribution(verdicts) {
   const out = { support: 0, conditional: 0, oppose: 0, other: 0 };
   for (const verdict of verdicts) {
-    const bucket = panelVerdictClass(verdict.verdict);
-    if (bucket === 'support') out.support += 1;
-    else if (bucket === 'conditional') out.conditional += 1;
-    else if (bucket === 'oppose') out.oppose += 1;
+    if (verdict.verdict === 'support' || verdict.verdict === 'strong_support') out.support += 1;
+    else if (verdict.verdict === 'conditional') out.conditional += 1;
+    else if (verdict.verdict === 'oppose' || verdict.verdict === 'strong_oppose') out.oppose += 1;
     else out.other += 1;
   }
   return out;
diff --git b/packages/bizsim-pack/src/cockpit/projection.mjs a/packages/bizsim-pack/src/cockpit/projection.mjs
index e105affe..c0a75d22 100644
--- b/packages/bizsim-pack/src/cockpit/projection.mjs
+++ a/packages/bizsim-pack/src/cockpit/projection.mjs
@@ -2,7 +2,6 @@ import path from 'node:path';
 import { basisCounts } from './basis-counts.mjs';
 import { isRunDir } from '../host/workspace.mjs';
 import { caseFiles, finalFile, isArtifactReadError, readJsonObject } from '../lib/read.mjs';
-import { panelVerdictClass } from '../lib/gates/panel.mjs';
 import { comparisonSet, retryExhausted } from '../lib/decisions.mjs';
 import { DECISION_OPTIONS, DECISION_PHASES, latestDecision, pendingBlockRequest } from '../lib/ledger.mjs';
 import { readState } from '../lib/state.mjs';
@@ -94,10 +93,9 @@ function panelStats(runDir, errors) {
       continue;
     }
     const verdict = res.value.verdict;
-    const bucket = panelVerdictClass(verdict);
-    if (bucket === 'support') distribution.support += 1;
-    else if (bucket === 'conditional') distribution.conditional += 1;
-    else if (bucket === 'oppose') distribution.oppose += 1;
+    if (verdict === 'support' || verdict === 'strong_support') distribution.support += 1;
+    else if (verdict === 'conditional') distribution.conditional += 1;
+    else if (verdict === 'oppose' || verdict === 'strong_oppose') distribution.oppose += 1;
     else distribution.other += 1;
   }
   return { seats: names.length, distribution };
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/panel.mjs`（`checkPanel`、`checkVerdict`）
- `packages/bizsim-pack/src/cockpit/projection.mjs`（`seats` 口径）
- `tests/lib/gates/artifact-gates.spec.mjs`
- fix change: 待开（建议 `panel-lens-identity`）
