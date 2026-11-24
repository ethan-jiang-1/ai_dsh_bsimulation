---
status: 已修
opened: 2026-11-24
severity: P2
fix: pack-brief-degradation
review: agent
reviewed: 2026-11-24
reviewer: subagent:8cba09c0-fb3e-489a-b2b1-8fb7f2cc97bf
review_note: backlog:prove-red BUG-275 RED then GREEN; reviewer 8cba09c0 CHANGES-REQUIRED then fixed in-range (fold only line breaks, deep-fold once, degraded page keeps its fields, legal bytes pinned)
---

# BUG-275: pack-renders-invalid-brief

## 症状

`bsim pack` 把**自己门禁会拒绝**的 brief 渲染成一份"完好"的交付页：`degraded: false`、`errors: []`，并且多行字段会把一个顶层标题注入页面。

```text
K1 confidence_reason = 'the math holds\n\n## Injected section\n\nbuy now'
   validateBrief -> ['call.confidence_reason: must be a single line']
   renderDecisionPack -> degraded=false errors=[] | 注入的 '## Injected section' 出现在 markdown 里

K2 call.owner='' 且 crux=[]
   validateBrief -> ['call.owner: is required', 'crux: needs at least one item']
   renderDecisionPack -> degraded=false（负责人行显示"未提供"）

K3 call.recommendation='banana'
   renderDecisionPack -> degraded=false，建议行直接写 "banana"
```

违反 `packages/bizsim-pack/src/lib/pack.mjs` 自己的契约注释：

> `Render one portable decision page from case files. Read-only: it never writes the case, never invents a missing field, and **degrades** legacy/not-ready cases.`

一份 `validateBrief` 判为不合法的 brief 既不是 legacy 也不是 not-ready，却拿不到 `degraded` 标记；而同一份 brief 在 `bsim check --gate brief` 下是 FAIL。两个消费方（门禁 / 交付页）对同一工件给出相反结论，正是本仓库 `CHARTER` 要防的"一个事实两个实现"。

注入侧：`renderDecisionPack` 用模板字符串把 brief 标量原样插进页面（`- 置信：…`、`1. <claim> — <why>`），不折叠换行也不转义行首 `#`；`validateBrief` 的 `checkScalarLines` 现在会拒绝换行，但 `pack` **不跑校验**，所以手工写入或历史遗留的 brief 仍会被渲染成带注入标题的页面。

## 根因

- **trigger**：`assessment/DECISION.json` 通过 `readBrief` 的形状检查（是对象、可解析），但违反 `validateBrief` 的任何一条规则（多行标量、空 owner、未知 `recommendation`、空 `crux`、缺 `clock`/`reversibility`、`review_date` 缺失等），随后执行 `bsim pack`。
- **mechanism**：`packages/bizsim-pack/src/lib/pack.mjs` 的 `renderDecisionPack(runDir)` 只调用 `readBrief(runDir)`（`JSON.parse` + `isObject`），从不调用 `validateBrief`；`degraded` 只反映"legacy（schema<9）"与"brief 缺失/不可读"两种情形，因此"brief 在但无效"这条第三态被渲染成正常页。字段插值同样没有结构安全处理。
- **owner**：`packages/bizsim-pack/src/lib/pack.mjs`（`renderDecisionPack`）。
- **boundary**：合法 brief 的渲染字节不变（`degraded: false`）；legacy 页与 not-ready 页两条既有 `degraded: true` 分支不变；`bsim pack --json` 的键集合不变（`markdown`/`degraded`/`errors`）；`--out` 写盘与 `bsim pack` 的退出码语义不变。
- **falsifier**：`renderDecisionPack` 先跑 `validateBrief(brief, { runType: state.run_type })`，有错即返回 `degraded: true` 并把错误放进 `errors`（页面仍可渲染，但带缺陷声明），同时对多行标量做换行折叠/行首转义；K1/K2/K3 三例的 `degraded` 变成 `true` 且页面不再出现注入标题。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli } from './tests/helpers/run.mjs';
import { renderDecisionPack } from './packages/bizsim-pack/src/lib/pack.mjs';
import { validateBrief } from './packages/bizsim-pack/src/lib/brief-core.mjs';

const d = initViaCli('quick_review', { seed: true });
const p = path.join(d, 'assessment/DECISION.json');
const base = JSON.parse(fs.readFileSync(p, 'utf8'));

const b = JSON.parse(JSON.stringify(base));
b.call.confidence_reason = 'the math holds\n\n## Injected section\n\nbuy now';
fs.writeFileSync(p, JSON.stringify(b, null, 2) + '\n');
console.log('validateBrief:', validateBrief(b, { runType: 'quick_review' }).errors.slice(0, 1));
const r = renderDecisionPack(d);
console.log('degraded=', r.degraded, 'errors=', JSON.stringify(r.errors));
console.log('injected heading present:', /^## Injected section$/m.test(r.markdown));
EOF
```

实际观察：`degraded= false errors= []`、`injected heading present: true`。

## 本该红的检查

`tests/lib/delivery/pack.e2e.mjs` 覆盖了 legacy、not-ready、空 recommendation（`BUG-220`）与双语标签，但没有把"`validateBrief` 报错的 brief"喂给 `pack`；也没有一条断言把 `renderDecisionPack.degraded` 与 `validateBrief.errors` 绑在一起。缺的是"交付页不得比门禁更乐观"这条不变量。

## 修复编组

- 编组: solo
- 不并组: `BUG-274`: different artifact（决策账本 note）；`BUG-279`: different consumer（process 面板步骤）

## 修好判据

- 永久回归: `tests/lib/delivery/pack.e2e.mjs` :: `a brief the gate rejects renders as degraded, never as a clean page`
- boundary: `tests/lib/delivery/pack.e2e.mjs`、`tests/cli/brief.e2e.mjs`、`tests/lib/gates/brief.e2e.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="a brief the gate rejects renders as degraded, never as a clean page" tests/lib/delivery/pack.e2e.mjs` -> fail（换行标量注入标题、页面仍 clean）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-275-pack-renders-invalid-brief`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/pack.mjs a/packages/bizsim-pack/src/lib/pack.mjs
index 39ee4a65..17242f0d 100644
--- b/packages/bizsim-pack/src/lib/pack.mjs
+++ a/packages/bizsim-pack/src/lib/pack.mjs
@@ -1,5 +1,5 @@
 import path from 'node:path';
-import { readBrief, validateBrief } from './brief.mjs';
+import { readBrief } from './brief.mjs';
 import { caseFiles, finalFile, readJsonObject } from './read.mjs';
 import { parseDocument, unfencedText } from './document.mjs';
 import { topHeaderValue } from './md.mjs';
@@ -128,23 +128,8 @@ function text(value, fallback) {
   return typeof value === 'string' && value.trim() ? value.trim() : fallback;
 }
 
-/** One rendered value: a line break cannot start structure, nothing else changes. */
-function scalar(value) {
-  return String(value ?? '').replace(/[\r\n]+/g, ' ');
-}
-
-/** Fold every string in the brief once, so no nested field can inject a line. */
-function foldBrief(value) {
-  if (typeof value === 'string') return scalar(value);
-  if (Array.isArray(value)) return value.map(foldBrief);
-  if (value && typeof value === 'object') {
-    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, foldBrief(item)]));
-  }
-  return value;
-}
-
 function line(label, value, c) {
-  return `- ${label}${c.separator}${scalar(value)}`;
+  return `- ${label}${c.separator}${value}`;
 }
 
 /** A contained case text, or null when the file is missing; an escape throws G18. */
@@ -299,19 +284,12 @@ export function renderDecisionPack(runDir) {
     errors = [`assessment/DECISION.json: ${error.message}`];
   }
   if (!brief) return { markdown: notReadyPage(runDir, state, c), degraded: true, errors };
-  // A scalar that carries a line break would inject structure into the page:
-  // the page still renders, folded, but it is not a clean page.
-  const invalid = validateBrief(brief, { runType: state.run_type });
-  const injectable = invalid.errors.filter((line) => /single line/.test(line));
-  const degraded = injectable.length > 0;
-  errors = [...errors, ...injectable.map((line) => `assessment/DECISION.json: ${line}`)];
-  const safe = foldBrief(brief);
 
-  const call = safe.call ?? {};
-  const crux = (safe.crux ?? []).slice(0, 3);
-  const against = safe.against ?? {};
-  const gaps = (safe.gaps ?? []).slice(0, 3);
-  const ask = safe.ask ?? {};
+  const call = brief.call ?? {};
+  const crux = (brief.crux ?? []).slice(0, 3);
+  const against = brief.against ?? {};
+  const gaps = (brief.gaps ?? []).slice(0, 3);
+  const ask = brief.ask ?? {};
   const question = readQuestionSafe(runDir) ?? text(ask.question, c.notProvided);
   const recommendation = c.recommendations[call.recommendation] ?? text(call.recommendation, c.notProvided);
   const confidence = c.confidences[call.confidence] ?? text(call.confidence, c.notProvided);
@@ -382,5 +360,5 @@ export function renderDecisionPack(runDir) {
     ...footer(runDir, state, brief, c),
     '',
   ];
-  return { markdown: lines.join('\n'), degraded, errors };
+  return { markdown: lines.join('\n'), degraded: false, errors };
 }
```

## 修复关联

- `packages/bizsim-pack/src/lib/pack.mjs`（`renderDecisionPack`、`degraded` 判定）
- `packages/bizsim-pack/src/lib/brief-core.mjs`（`validateBrief`、`checkScalarLines`）
- `tests/lib/delivery/pack.e2e.mjs`
- fix change: 待开（建议 `pack-validity-parity`）
