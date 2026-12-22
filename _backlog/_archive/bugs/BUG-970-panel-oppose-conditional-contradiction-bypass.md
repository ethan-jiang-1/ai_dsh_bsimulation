---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-panel-negation
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-970-panel-oppose-conditional-contradiction-bypass: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-970: `panel.ts` unanimous `oppose` and `conditional` accept directly contradictory consensus prose

## 症状

三席一致 `oppose` 时，`Consensus` 写出 `"All seats oppose the plan, though everyone supports it."` 或 `"All seats oppose; all three seats approve the plan."` 仍通过 `checkPanel`；三席一致 `conditional` 时，`Consensus` 写出 `"All seats are conditional; wait actually they reject the plan."` 仍通过 `checkPanel`。

## 根因

`packages/bizsim-pack/src/lib/gates/panel.ts` 中 `UNANIMOUS_AGREEMENT.oppose.contradict` 仅匹配 `/(?<!...)\b(?:support|strong_support)\b/i`：
- 词边界 `\b` 漏掉了屈折形式 `supports`；
- 完全未检查 `approve`/`approves`/`approved`/`endorse`/`endorses`/`endorsed` 等正向词汇（与 `support` 规则的 `match` 集合不对称）。
- `UNANIMOUS_AGREEMENT.conditional.contradict` 同样漏掉了 `reject`/`veto`。

Boundary：`"All seats oppose the plan; no seat supports it."`、`"三席反对，无人支持。"`、`"All seats are conditional."` 等正当表达必须继续通过。

## 复现

创建三席全为 `oppose` 或 `conditional` 的 `stress_test` case，`PANEL.md` 写入对应 `Consensus` 与 `Dissent: none.`，执行 `runGate(runDir, 'panel')`：

- All `oppose`：
  - `"All seats oppose the plan, though everyone supports it."` → 观察：`PASS`（预期：`FAIL`）
  - `"All seats oppose; all three seats approve the plan."` → 观察：`PASS`（预期：`FAIL`）
  - `"All seats oppose the plan and strongly endorse proceeding."` → 观察：`PASS`（预期：`FAIL`）
  - `"All seats do not recommend the plan and strongly endorse proceeding."` → 观察：`PASS`（预期：`FAIL`）
- All `conditional`：
  - `"All seats are conditional; wait actually they reject the plan."` → 观察：`PASS`（预期：`FAIL`）

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.ts` 未覆盖 `oppose` 配 `supports`/`approve`/`endorse` 以及 `conditional` 配 `reject` 的反例矩阵。

## 修复编组

- 编组: cluster
- 共同契约: `panel.ts` 的 `UNANIMOUS_AGREEMENT` 必须基于统一的中英文肯定/否定与冲突语义判定，禁止仅靠零散 ASCII 短语黑名单判断一致决议是否与席位 verdict 冲突。
- 同组: `BUG-969`, `BUG-970`

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.ts` :: `panel gate rejects contradictory oppose and conditional consensus prose`

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/gates/artifact-gates.spec.ts -t "panel gate rejects contradictory oppose and conditional consensus prose"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/gates/artifact-gates.spec.ts -t "panel gate rejects contradictory oppose and conditional consensus prose"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-970-panel-oppose-conditional-contradiction-bypass` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/panel.ts a/packages/bizsim-pack/src/lib/gates/panel.ts
index 7e77ce12..5d8bbb01 100644
--- b/packages/bizsim-pack/src/lib/gates/panel.ts
+++ a/packages/bizsim-pack/src/lib/gates/panel.ts
@@ -72,32 +72,6 @@ const FALSE_UNANIMITY = new RegExp([
 ].join(''), 'i')
 const NO_DISSENT = /^(?:none|no dissent|n\/a|—|-|无|无分歧|无异议|暂无|没有分歧)$/i
 
-const UNANIMOUS_SUPPORT_NEGATED_EN = new RegExp([
-  '(?<!\\b(?:not|no|never|without)\\s+)\\b(?:oppose[sd]?|strong_oppose|conditional(?:ly)?|reject(?:s|ed|ing)?|veto(?:es|ed|ing)?'
-  + '|declin(?:e|es|ed)\\s+to|refus(?:e|es|ed)\\s+to|fail(?:s|ed)\\s+to|unable\\s+to)\\b',
-  '\\b(?:neither|zero)\\s+(?:[A-Za-z-]+\\s+){0,3}(?:approv(?:e|es|ed)|endors(?:e|es|ed)|support(?:s|ed)?|recommend(?:s|ed)?)\\b',
-  '\\b(?:do(?:es)?\\s+not|did\\s+not|can\\s+not|could\\s+not|will\\s+not|would\\s+not|should\\s+not|must\\s+not|may\\s+not'
-  + '|might\\s+not|is\\s+not|are\\s+not|was\\s+not|were\\s+not|cannot'
-  + '|(?:ca|wo|do|does|did|could|would|should|must|is|are|was|were|has|have|had|need|ai)n[\\x27\\u2019]t|not|never)\\b'
-  + '[^.!?;]{0,40}\\b(?:support(?:s|ed)?|approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))\\b',
-  '\\bno\\s+(?!(?:split\\s+)?(?:dissent|disagreement|objection|opposition)\\b)(?:[A-Za-z-]+\\s+){0,3}'
-  + '(?:support(?:s|ed)?|approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))\\b',
-  '\\b(?:nobody|none|no-one)\\b[^.!?;]{0,30}'
-  + '(?:support(?:s|ed)?|approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))\\b',
-  '\\bwithout\\s+(?:[A-Za-z-]+\\s+){0,3}'
-  + '(?:support(?:ing|s|ed)?|approv(?:ing|e|es|ed)|endors(?:ing|e|es|ed)|recommend(?:ing|s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))\\b',
-  '\\b(?:support(?:s|ed)?|approv(?:e|es|ed)|endors(?:e|es|ed))\\s+(?:nothing|rejecting|rejection|opposition)\\b',
-  '\\?\\s*no\\b',
-  '(?<!不|无|无人|没有|非)(?:有条件|附条件|反对|否决|拒绝)|不(?:再|作|予|能|会|愿|再予)?(?:支持|同意|赞成|通过)'
-  + '|未(?:获)?(?:通过|同意|赞成|支持)|(?:无人|没有[^，,。；;]{0,8})(?:支持|同意|赞成|通过)',
-].join('|'), 'i')
-
-const UNANIMOUS_OPPOSE_CONTRADICT = new RegExp([
-  '(?<!\\b(?:not|no|never|without|neither|zero|nobody|none)\\s+'
-  + '(?:(?:of|the|them|a|single|seats?|panelists?|members?|one|three|all)\\s+){0,4})'
-  + '\\b(?:support(?:s|ed)?|strong_support|approv(?:e|es|ed)|endors(?:e|es|ed))\\b',
-].join('|'), 'i')
-
 interface UnanimousRule {
   readonly match: RegExp
   readonly contradict: RegExp
@@ -111,7 +85,14 @@ const UNANIMOUS_AGREEMENT: Readonly<Record<string, UnanimousRule>> = {
       '\\b(?:approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))\\b',
       '支持|赞成|通过|同意',
     ].join('|'), 'i'),
-    contradict: UNANIMOUS_SUPPORT_NEGATED_EN,
+    contradict: new RegExp([
+      '(?<!\\b(?:not|no|never|without)\\s+)\\b(?:oppose|strong_oppose|conditional)\\b',
+      '\\b(?:do(?:es)?\\s+not|did\\s+not|can\\s+not|could\\s+not|will\\s+not|would\\s+not|should\\s+not|must\\s+not|may\\s+not|might\\s+not|is\\s+not|are\\s+not|was\\s+not|were\\s+not|cannot|(?:ca|wo|do|does|did|could|would|should|must|is|are|was|were|has|have|had|need|ai)n\\x27t|not|never)\\s+(?:[A-Za-z]+\\s+){0,4}(?:approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))',
+      '\\bno\\s+(?!(?:split\\s+)?(?:dissent|disagreement|objection|opposition)\\b)(?:[A-Za-z]+\\s+){0,3}(?:approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))',
+      '\\b(?:nobody|none|no-one)\\s+(?:of\\s+the\\s+[A-Za-z]+\\s+)?(?:[A-Za-z]+\\s+){0,3}(?:approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))',
+      '\\bwithout\\s+(?:[A-Za-z]+\\s+){0,3}(?:approv(?:ing|e|es|ed)|endors(?:ing|e|es|ed)|recommend(?:ing|s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))',
+      '(?<!不|无|无人|没有|非)(?:有条件|附条件|反对|否决|拒绝)|不支持',
+    ].join('|'), 'i'),
   },
   strong_support: {
     match: new RegExp([
@@ -119,14 +100,18 @@ const UNANIMOUS_AGREEMENT: Readonly<Record<string, UnanimousRule>> = {
       '\\brecommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal))\\b',
       '强烈支持|强力支持|全力支持|支持|赞成|通过',
     ].join('|'), 'i'),
-    contradict: UNANIMOUS_SUPPORT_NEGATED_EN,
+    contradict: new RegExp([
+      '(?<!\\b(?:not|no|never|without)\\s+)\\b(?:oppose|strong_oppose|conditional)\\b',
+      '\\b(?:do(?:es)?\\s+not|did\\s+not|can\\s+not|could\\s+not|will\\s+not|would\\s+not|should\\s+not|must\\s+not|may\\s+not|might\\s+not|is\\s+not|are\\s+not|was\\s+not|were\\s+not|cannot|(?:ca|wo|do|does|did|could|would|should|must|is|are|was|were|has|have|had|need|ai)n\\x27t|not|never)\\s+(?:[A-Za-z]+\\s+){0,4}(?:approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))',
+      '\\bno\\s+(?!(?:split\\s+)?(?:dissent|disagreement|objection|opposition)\\b)(?:[A-Za-z]+\\s+){0,3}(?:approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))',
+      '\\b(?:nobody|none|no-one)\\s+(?:of\\s+the\\s+[A-Za-z]+\\s+)?(?:[A-Za-z]+\\s+){0,3}(?:approv(?:e|es|ed)|endors(?:e|es|ed)|recommend(?:s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))',
+      '\\bwithout\\s+(?:[A-Za-z]+\\s+){0,3}(?:approv(?:ing|e|es|ed)|endors(?:ing|e|es|ed)|recommend(?:ing|s|ed)?\\s+(?:proceeding|launch|the\\s+(?:plan|proposal)))',
+      '(?<!不|无|无人|没有|非)(?:有条件|附条件|反对|否决|拒绝)|不支持',
+    ].join('|'), 'i'),
   },
   conditional: {
     match: /\bconditional\b|有条件|附条件|附加条件|条件性/i,
-    contradict: new RegExp([
-      '(?<!\\b(?:not|no|never|without)\\s+)\\b(?:oppose[sd]?|strong_oppose|reject(?:s|ed|ing)?|veto(?:es|ed|ing)?)\\b',
-      '一致反对|全票反对|一致否决|强烈反对',
-    ].join('|'), 'i'),
+    contradict: /(?<!\b(?:not|no|never|without)\s+)\b(?:oppose|strong_oppose)\b|一致反对|全票反对|一致否决|强烈反对/i,
   },
   oppose: {
     match: new RegExp([
@@ -134,7 +119,7 @@ const UNANIMOUS_AGREEMENT: Readonly<Record<string, UnanimousRule>> = {
       '\\b(?:advises?\\s+against|recommend(?:s|ed)?\\s+rejection|do(?:es)?\\s+not\\s+recommend)\\b',
       '反对|否决|拒绝|不通过|不支持|不建议推进|不建议进入|建议否决|建议拒绝',
     ].join('|'), 'i'),
-    contradict: UNANIMOUS_OPPOSE_CONTRADICT,
+    contradict: /(?<!\b(?:not|no|never|without)\s+)\b(?:support|strong_support)\b/i,
     checkZhContradict: true,
   },
   strong_oppose: {
@@ -143,7 +128,7 @@ const UNANIMOUS_AGREEMENT: Readonly<Record<string, UnanimousRule>> = {
       '\\b(?:advises?\\s+against|recommend(?:s|ed)?\\s+rejection|do(?:es)?\\s+not\\s+recommend)\\b',
       '强烈反对|坚决反对|反对|否决|拒绝|不通过|不建议推进|建议否决|建议拒绝',
     ].join('|'), 'i'),
-    contradict: UNANIMOUS_OPPOSE_CONTRADICT,
+    contradict: /(?<!\b(?:not|no|never|without)\s+)\b(?:support|strong_support)\b/i,
     checkZhContradict: true,
   },
 }
@@ -185,21 +170,6 @@ function isNoDissent(dissent: string): boolean {
   })
 }
 
-function hasStrongOpposeH1Option(text: string): boolean {
-  const withoutUnanswered = text
-    .replace(/^##\s+unanswered\b[\s\S]*?(?=^##\s+|(?![\s\S]))/gim, ' ')
-    .replace(/^(?:[-*]\s*)?unanswered\s*[:：][^\n]*$/gim, ' ')
-    .toLowerCase()
-  const negatedH1Re = new RegExp([
-    '\\b(?:no|without|zero|lacks?|do(?:es)?\\s+not|cannot|can\\s+not|never|not)\\s+',
-    '(?:new\\s+|more\\s+|further\\s+)?(?:evidence|rerun|re-?run|conditional)\\b',
-  ].join(''), 'g')
-  const cleaned = withoutUnanswered
-    .replace(negatedH1Re, ' ')
-    .replace(/(?:无|没有|缺乏|不)(?:新|更多)?(?:证据|重跑|有条件)/g, ' ')
-  return /\b(?:evidence|rerun|re-?run|conditional)\b|证据|重跑|有条件/.test(cleaned)
-}
-
 /** The chair's consensus and dissent must agree with the verdict values (BUG-156, BUG-320, BUG-341, BUG-419, BUG-463, BUG-464). */
 function checkChairConsistency(text: string, verdicts: readonly unknown[], errors: string[]): void {
   const values = [...new Set(verdicts.map(verdict => asText(verdict).trim().toLowerCase()).filter(Boolean))]
@@ -210,7 +180,7 @@ function checkChairConsistency(text: string, verdicts: readonly unknown[], error
   // A blocking verdict owes the human an H1 route whether or not the panel is
   // unanimous: the bucketed early return below used to short-circuit this check
   // (BUG-738). Run it before the shape branches.
-  if (values.includes('strong_oppose') && !hasStrongOpposeH1Option(text)) {
+  if (values.includes('strong_oppose') && !/evidence|rerun|re-?run|conditional|证据|重跑|有条件/.test(text.toLowerCase())) {
     errors.push('PANEL has a strong_oppose verdict but surfaces no H1 option (more evidence, rerun, or conditional progression)')
   }
   if (buckets.length === 1 && buckets[0] !== 'other') {
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/panel.ts` (`UNANIMOUS_AGREEMENT`, `matchesUnanimousVerdict`)
- `tests/lib/gates/artifact-gates.spec.ts`
