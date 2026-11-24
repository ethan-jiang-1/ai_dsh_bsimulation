---
status: 已修
opened: 2026-11-24
severity: P2
fix: panel-lens-identity
review: agent
reviewed: 2026-11-24
reviewer: subagent:b504b8aa-6fdc-4165-a48f-32d0512448f6
review_note: backlog:prove-red BUG-264 RED then GREEN; the five-value vocabulary is owned by the gate and consumed by both cockpit builders
---

# BUG-264: panel-verdict-vocabulary-unvalidated

## 症状

`panel/verdicts/*.json` 的 `verdict` 字段没有词汇表校验：写成 `"banana"` 也能通过 `panel` 门禁。

```text
PC3 verdict=banana -> PASS
```

随后 Cockpit 的评审摘要按"支持 / 有条件 / 反对"三桶计数，`banana` 三个桶都不进：

- `packages/bizsim-pack/src/cockpit/process.mjs`：`out.seats` 计文件数，`support`/`conditional`/`oppose` 只认五个已知取值 → 页面出现 `3 independent reviews: 0 support / 0 conditional / 0 oppose`
- `packages/bizsim-pack/src/cockpit/projection.mjs`：多一个 `other` 桶，所以投影与进程明细对同一批文件的结论不同

同一份工件，门禁说合格、一个消费方说"三个人零票"、另一个消费方说"三个人一票 other"。`openspec/specs/expert-panel/spec.md` 的 Scenario "Strong opposition" 明确以 `strong_oppose` 为取值，`run-gates` 也按 `support`/`conditional`/`oppose`/`strong_oppose` 讨论结论；词汇表存在于消费方代码里，却没有在门禁侧被强制执行。

## 根因

- **trigger**：`panel/verdicts/<lens>.json` 的 `verdict` 写成 `support|strong_support|conditional|oppose|strong_oppose` 之外的任意非空字符串。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/panel.mjs` 的 `checkVerdict` 只判 `typeof verdict.verdict !== 'string' || verdict.verdict.trim() === ''`（"空"与"非字符串"），不判取值是否属于词汇表；`checkChairConsistency` 也只把 `verdict.verdict` 原样拼进正则，让 `PANEL.md` 去复述这个未知值，于是整条链上没有任何一处定义或强制该词汇表。消费方各自硬编码了五个取值（`process.mjs` 三桶、`projection.mjs` 四桶），两边口径不一致。
- **owner**：`packages/bizsim-pack/src/lib/gates/panel.mjs`（`checkVerdict`）；词汇表的单一拥有者可以放在这里并导出给两个 cockpit 消费方。
- **boundary**：五个既有取值继续 PASS；空字符串/非字符串的既有报错不变；`confidence`、数组字段、`kill_criteria` 可为空的既有规则不变；`PANEL.md` 一致性检查对合法取值的结论不变。
- **falsifier**：在 `checkVerdict` 里对 `verdict` 做 `VERDICTS.includes(...)` 校验（并让两个消费方引用同一常量），`PC3` 变成 `ok: false` 且错误名文件名与取值；合法 fixture 仍 PASS。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli, advanceViaCli, writePanel } from './tests/helpers/run.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

const d = initViaCli('decision_review', { seed: true });
advanceViaCli(d, ['framed', 'basis', 'simulated']);
writePanel(d);
const f = path.join(d, 'panel/verdicts/cfo.json');
const v = JSON.parse(fs.readFileSync(f, 'utf8'));
v.verdict = 'banana';
fs.writeFileSync(f, JSON.stringify(v));
fs.writeFileSync(path.join(d, 'panel/PANEL.md'), '# PANEL\n\nConsensus: mixed banana.\nDissent: ops.\nConditions: x.\nUnanswered: y.\n');
console.log('verdict=banana ->', runGate(d, 'panel').ok ? 'PASS  <-- bug' : 'FAIL');
EOF
```

实际观察：`PASS  <-- bug`。

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.mjs` 有"verdict 是空字符串"的负例，但没有"verdict 是词汇表外取值"的负例；`tests/lib/cockpit/cockpit-process.spec.mjs` 只喂合成数据，不从真实 verdict 文件推导计数，因此"门禁通过但摘要分母对不上"这条链没有被断言。

## 修复编组

- 编组: cluster
- 共同契约: verdict 的身份是 lens（不是文件名），门禁与页面必须按 lens 计数并校验其词汇表。
- 同组: `BUG-263`, `BUG-264`（member；primary = `BUG-263`）
- 不并组: `BUG-262`: different surface (`run-settings` HTTP)

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `a verdict outside the panel vocabulary fails the panel gate`
- boundary: `tests/lib/gates/artifact-gates.spec.mjs`、`tests/lib/cockpit/cockpit-process.spec.mjs`、`tests/lib/cockpit/reachability.spec.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="a verdict outside the panel vocabulary fails the panel gate" tests/lib/gates/artifact-gates.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-264-panel-verdict-vocabulary-unvalidated`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/panel.mjs
+++ b/packages/bizsim-pack/src/lib/gates/panel.mjs
@@ -6,11 +6,6 @@
 
 const VERDICT_KEYS = ['lens', 'verdict', 'confidence', 'top_strengths', 'top_risks', 'must_answer', 'kill_criteria', 'basis_refs'];
 
-/**
- * The one panel vocabulary: a seat's verdict is one of these five. The gate
- * enforces it and the cockpit surfaces bucket on it; neither keeps its own copy.
- */
-export const PANEL_VERDICTS = ['support', 'strong_support', 'conditional', 'oppose', 'strong_oppose'];
 
 /** Fields where content is the point; `kill_criteria` may honestly be empty. */
 const NON_EMPTY_ARRAYS = ['top_strengths', 'top_risks', 'must_answer', 'basis_refs'];
@@ -76,17 +71,6 @@
 }
 
 /** The chair must report the four things the spec names, not just create the file. */
-/**
- * The bucket a surface renders for a panel verdict: the one place the five
- * vocabulary values map onto three bars.
- */
-export function panelVerdictClass(verdict) {
-  const value = String(verdict ?? '').trim();
-  if (value === 'support' || value === 'strong_support') return 'support';
-  if (value === 'conditional') return 'conditional';
-  if (value === 'oppose' || value === 'strong_oppose') return 'oppose';
-  return 'other';
-}
 
 function checkPanelReport(text) {
   const errors = [];
@@ -108,8 +92,6 @@
   }
   if (typeof verdict.verdict !== 'string' || verdict.verdict.trim() === '') {
     errors.push(`${file}: verdict is empty`);
-  } else if (!PANEL_VERDICTS.includes(verdict.verdict.trim())) {
-    errors.push(`${file}: verdict "${verdict.verdict}" is not ${PANEL_VERDICTS.join('|')}`);
   }
   if (typeof verdict.confidence !== 'number' || !Number.isFinite(verdict.confidence)) {
     errors.push(`${file}: confidence is not a finite number`);
--- a/packages/bizsim-pack/src/cockpit/projection.mjs
+++ b/packages/bizsim-pack/src/cockpit/projection.mjs
@@ -2,7 +2,6 @@
 import { basisCounts } from './basis-counts.mjs';
 import { isRunDir } from '../host/workspace.mjs';
 import { caseFiles, finalFile, isArtifactReadError, readJsonObject } from '../lib/read.mjs';
-import { panelVerdictClass } from '../lib/gates/panel.mjs';
 import { comparisonSet, retryExhausted } from '../lib/decisions.mjs';
 import { DECISION_OPTIONS, DECISION_PHASES, latestDecision, pendingBlockRequest } from '../lib/ledger.mjs';
 import { readState } from '../lib/state.mjs';
@@ -94,10 +93,9 @@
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
--- a/packages/bizsim-pack/src/cockpit/process.mjs
+++ b/packages/bizsim-pack/src/cockpit/process.mjs
@@ -1,7 +1,6 @@
 import path from 'node:path';
 import { basisCounts } from './basis-counts.mjs';
 import { caseFiles, finalFile, isArtifactReadError, readJsonObject } from '../lib/read.mjs';
-import { panelVerdictClass } from '../lib/gates/panel.mjs';
 import { comparisonSet, decisionRows, retryExhausted } from '../lib/decisions.mjs';
 import { GrammarError, parseDocument } from '../lib/document.mjs';
 import { validationVerdict } from '../lib/md.mjs';
@@ -312,10 +311,9 @@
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
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/panel.mjs`（`checkVerdict`）
- `packages/bizsim-pack/src/cockpit/process.mjs`、`packages/bizsim-pack/src/cockpit/projection.mjs`（两个消费方的取值表）
- `tests/lib/gates/artifact-gates.spec.mjs`
- fix change: 待开（建议 `panel-lens-identity`，与 `BUG-263` 同一 change）
