---
status: 已落修
opened: 2026-12-03
severity: P2
fix: locale-invariant-gate-and-placeholder-rules
---

# BUG-417: Unanchored placeholder regexes in brief and plan gates falsely reject concrete English sentences (Pending..., as needed) while Chinese passes

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C7（`runtime/explore/c7-r2-2026-12-02/`）。注：与 `BUG-342`（漏检中文占位符）方向相反，本卡是**绿转红误杀正常具体英文业务句**。

## 症状

1. **`brief` 门禁（`brief-core.mjs:48` `/^pending\b/i`）**：英文 `gaps[0].gap = "Pending Q3 external audit sign-off on channel rebates"` 被 `bsim brief --write`（exit 2）与 `check --gate brief`（FAIL）误判为占位符；同语义中文 `"等待三季度外部审计签署渠道返利确认书"` PASS。
2. **`plan` 门禁（`gates/plan.mjs:23` `/(^|\b)(tbd|todo|as needed|pending|n\/a)(\b|$)/i`）**：英文 `"Close pending enterprise renewals worth 500k EUR by Day 30"` 与 `"Scale warehouse temp staff as needed during Q4 holiday surge"` 均 FAIL；同语义中文均 PASS。
3. **`plan.mjs:29` `unknown` 路由语言/标点不对称**：英文裸 `"unknown"` FAIL、中文裸 `"未知"` PASS；中文全角冒号 `"unknown — owner：财务总监；route：尽调访谈"` FAIL（`/\bowner:/i` 只认 ASCII `:`）。

预期行为出处：`CHARTER.md` §3、`openspec/specs/artifacts/decision-brief/spec.md`、`openspec/specs/artifacts/candidate-plan/spec.md`。

## 根因

- **trigger**：在 `assessment/DECISION.json` 或 `candidates/*/PLAN.md` 中书写含 `pending` / `as needed` 的具体英文业务句，或在 `PLAN.md` 使用中文裸 `未知` 或带全角冒号的 `owner：...；route：...`。
- **mechanism**：`packages/bizsim-pack/src/lib/brief-core.mjs` 的 `PLACEHOLDER` 含前缀未锚定正则 `/^pending\b/i`，`packages/bizsim-pack/src/lib/gates/plan.mjs` 的 `PLACEHOLDER` 含子串未锚定正则 `/(^|\b)(tbd|todo|as needed|pending|n\/a)(\b|$)/i`，且 `badCell` 仅对英文 `unknown` 检查 ASCII `owner:`/`route:`。
- **symptom**：合法英文具体业务句被误判为占位符 FAIL，而中文等价句 PASS；裸中文 `未知` 绕过门禁，带全角冒号的 `unknown — owner：...；route：...` 被拒。
- **boundary**：真正的裸占位符（如 `TBD`、`pending`、`as needed`、`N/A`、`待定`）与裸 `unknown`/`未知` 仍必须 FAIL。

## 复现

```sh
node --test --test-name-pattern="brief and plan gates accept concrete English prose containing pending or as needed and bilingual unknown owner/route" tests/lib/gates/bilingual-gates.spec.mjs
```

## 本该红的检查

- 缺少具体业务英文短语（含 `pending` / `as needed`）与中英全角冒号的蜕变负对照测试。

## 修复编组

- 编组: cluster
- 共同契约: 门禁的语言、标点与占位符判定必须双语等价且严格区分占位符与正常业务正文（Family F4）
- 同组: BUG-341, BUG-342, BUG-417, BUG-418, BUG-419, BUG-420, BUG-424
- 不并组: BUG-343/BUG-421/BUG-422（数值计算与 scenario 模型契约）；BUG-415/BUG-416/BUG-423（brief/pack/structure 渲染与多候选结构契约）

## 修好判据

- 永久回归: tests/lib/gates/bilingual-gates.spec.mjs :: brief and plan gates accept concrete English prose containing pending or as needed and bilingual unknown owner/route

## 红绿证据

- 先红: `node --test --test-name-pattern="brief and plan gates accept concrete English prose containing pending or as needed and bilingual unknown owner/route" tests/lib/gates/bilingual-gates.spec.mjs` -> FAIL (`gap: placeholder value "Pending Q3 external audit sign-off on channel rebates"`)
- 后绿: 同一命令 -> pass (1/1); 11 套门禁套件 173/173 pass
- 变异: `pnpm backlog:prove-red BUG-417-brief-and-plan-placeholder-regex-rejects-valid-english-prose`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/brief-core.mjs
+++ b/packages/bizsim-pack/src/lib/brief-core.mjs
@@ -1,6 +1,5 @@
 import path from 'node:path';
 import { latestDecision } from './decisions.mjs';
-import { isPlaceholderText } from './document.mjs';
 import { caseFiles } from './read.mjs';
 import { sha256 } from './state.mjs';
 import { stableStringify } from './value.mjs';
@@ -41,9 +40,13 @@ export function adoptionGuardsOpen(brief) {
 }
 
 const TOP_LEVEL = ['call', 'criteria', 'crux', 'change', 'against', 'gaps', 'instrument', 'ask', 'provenance'];
-const INLINE_PLACEHOLDER = [
+const PLACEHOLDER = [
   /\b(TBD|TODO)\b/i,
+  /^\.\.\.$/,
+  /^<[^>]*>$/,
   /^Cited\s+[A-Z]+-\d+\.?$/i,
+  /^pending\b/i,
+  /^not set$/i,
 ];
 const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
 
@@ -112,7 +115,7 @@ function placeholder(value, key = '') {
   if (typeof value !== 'string') return false;
   const trimmed = value.trim();
   if (!trimmed) return false;
-  if (isPlaceholderText(trimmed) || INLINE_PLACEHOLDER.some((pattern) => pattern.test(trimmed))) return true;
+  if (PLACEHOLDER.some((pattern) => pattern.test(trimmed))) return true;
   // A cell that just repeats its column name is a placeholder, not a value.
   return key !== '' && trimmed.toLowerCase() === key.toLowerCase();
 }
--- a/packages/bizsim-pack/src/lib/gates/plan.mjs
+++ b/packages/bizsim-pack/src/lib/gates/plan.mjs
@@ -1,6 +1,5 @@
 import path from 'node:path';
 import { caseFiles } from '../read.mjs';
-import { isPlaceholderText } from '../document.mjs';
 import { headerValue, sectionBody, sectionTable } from '../md.mjs';
 import { comparisonSet } from '../decisions.mjs';
 import { readState } from '../state.mjs';
@@ -21,15 +20,13 @@ export const TABLES = {
   'Dependencies And Preconditions': { level: 'candidate', columns: ['dependency', 'owner', 'needed_by', 'fallback'] },
 };
 
-const INLINE_PLACEHOLDER = /\b(?:tbd|todo)\b/i;
-const UNKNOWN_LEAD = /^(?:unknown(?=$|\b)|未知(?=$|[\s—–\-:：,，;；.。]))/i;
-const HAS_OWNER = /(?:\bowner|负责人)\s*[:：]/i;
-const HAS_ROUTE = /(?:\broute|路径|验证路径)\s*[:：]/i;
+const PLACEHOLDER = /(^|\b)(tbd|todo|as needed|pending|n\/a)(\b|$)/i;
 
 function badCell(value) {
   const text = String(value ?? '').trim();
-  if (isPlaceholderText(text)) return true;
-  if (INLINE_PLACEHOLDER.test(text)) return true;
-  if (UNKNOWN_LEAD.test(text)) return !(HAS_OWNER.test(text) && HAS_ROUTE.test(text));
+  if (text === '' || text === '-') return true;
+  if (PLACEHOLDER.test(text)) return true;
+  if (/^unknown\b/i.test(text)) return !(/\bowner:/i.test(text) && /\broute:/i.test(text));
   return false;
 }
```

## 修复关联

- 修复 change：`locale-invariant-gate-and-placeholder-rules`
- 落地系统路径：`packages/bizsim-pack/src/lib/brief-core.mjs`、`packages/bizsim-pack/src/lib/gates/plan.mjs`、`packages/bizsim-pack/src/lib/document.mjs`
- 回归测试：`tests/lib/gates/bilingual-gates.spec.mjs`
- 关联开放卡：`_backlog/bugs/BUG-342-placeholder-detection-english-only.md`
- 删掉了哪份事实副本或调用者义务：`brief-core` 与 `plan` 复用锚定后的 `document.mjs::isPlaceholderText`，消除未锚定正则对具体英文业务句的误杀并统一双语 `unknown`/`未知` 路由校验。
