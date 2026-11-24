---
status: 已修
opened: 2026-11-24
severity: P1
fix: text-and-derived-fields
review: agent
reviewed: 2026-11-24
reviewer: subagent:a3ff5b4f-1f89-4b4e-90a7-cc9667e8f12a
review_note: backlog:prove-red BUG-259 RED then GREEN; reviewer a3ff5b4f APPROVE; posture/Question checks scoped to versioned runs after review
---

# BUG-259: brief-scalar-newline-corrupts-render

## 症状

`assessment/DECISION.json`（`decision-brief/1`）任何自由文本字段只要含换行，`bsim brief --write` 就会渲染出**结构非法**的 `ASSESSMENT.md`，而且命令返回成功：

```text
[fence-unbalanced] confidence_reason = '```\n## Injected heading\n```'
  validateBrief -> ok（无错误）
  writeBrief    -> ok
  checkBrief    -> FAIL ["ASSESSMENT.md: G4: fence opened at line 27 is never closed"]
```

渲染结果把多行文本原样塞进 `- confidence: medium — <text>` 列表项，于是：

1. 一个以 ``` 开头的行会开启代码围栏，尾部的 ``` 若落在下一行就永远不闭合 → G4；
2. `- owner:` / `- clock:` 等后续列表项被挤出结构；
3. 任意 `## …` 行会变成真实的 `##` 小节（`heading-only` 用例里 `## Decision question` 被注入进 brief 区域），污染两个消费该区域的文档。

实测三种输入（每种都在全新的 run 上单独复现）：

| `call.confidence_reason` | `validateBrief` | `bsim brief --write` | `checkBrief` |
|---|---|---|---|
| `` ``` `` + `## Injected heading` + `` ``` `` | ok | ok | FAIL G4（不可闭合围栏） |
| `x` + 空行 + `## Decision question` + 空行 + `SPOOF` | ok | ok | PASS（但注入了一个真实小节） |
| `first line` + 换行 + `second line` | ok | ok | PASS（列表项被折断） |

违反：`openspec/specs/decision-brief/spec.md` 的 brief 契约要求渲染区域必须可被文法读取；`docs/design/85-artifact-grammar.md` 的 G4/G8/G21；以及 `packages/bizsim-pack/src/lib/document.mjs` 作为唯一读取通道的前提 —— 一个由 `bsim` 自己写出的工件必须语法合法。

## 根因

- **trigger**：`assessment/DECISION.json` 中任一自由文本标量（`call.confidence_reason`、`call.owner`、`call.clock`、`call.trigger`、`crux[].claim`/`why`/`falsifier`、`change[].variable` 等）包含 `\n`、`\r` 或行首反引号。
- **mechanism**：`packages/bizsim-pack/src/lib/brief-core.mjs` 的 `validateBrief` 只校验"非空字符串"，不禁止多行、不禁止结构敏感字符；`packages/bizsim-pack/src/lib/brief-render.mjs` 的 `renderBriefText` 用模板字符串把值**原样插值**进列表项（没有 `cell()` 式转义、没有换行折叠），且 `writeBrief` 落盘前不重新解析渲染结果，因此"作者合法、渲染非法"这一对矛盾不会被任何一步拦住。
- **owner**：`packages/bizsim-pack/src/lib/brief-core.mjs`（`validateBrief` 的标量规则）与 `packages/bizsim-pack/src/lib/brief-render.mjs`（`renderBriefText`、`writeBrief`）。
- **boundary**：单行文本（含 `|`、反引号、CJK、长文本）必须继续原样渲染并通过；`bsim brief --write` 的成功路径（`ok`/`digest`/`files`）与 region digest 语义不变；`checkBrief` 对既有合法案例的结论不变；`FINAL.md` 的同一渲染路径一并受益。
- **falsifier**：`validateBrief` 对含换行的标量报具名错误（或在 `renderBriefText` 里把换行折叠成空格并转义行首围栏/标题），并且 `writeBrief` 在提交前对渲染结果做一次结构自检；三种输入分别变成"拒绝"或"写出可解析文档"，且不再出现 G4。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { freshRun, writeBasis, writeAssessment } from './tests/helpers/run.mjs';
import { writeBrief } from './packages/bizsim-pack/src/lib/brief-render.mjs';
import { validateBrief } from './packages/bizsim-pack/src/lib/brief-core.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

const base = JSON.parse(fs.readFileSync('tests/fixtures/brief/valid.json', 'utf8'));
for (const [label, reason] of [
  ['fence-unbalanced', '```\n## Injected heading\n```'],
  ['heading-only', 'x\n\n## Decision question\n\nSPOOF'],
  ['two-line', 'first line\nsecond line'],
]) {
  const d = freshRun({ type: 'decision_review' });
  writeBasis(d); writeAssessment(d);
  const b = JSON.parse(JSON.stringify(base));
  b.call.confidence_reason = reason;
  fs.writeFileSync(path.join(d, 'assessment/DECISION.json'), JSON.stringify(b, null, 2) + '\n');
  const v = validateBrief(b, { runType: 'decision_review' });
  let wrote = 'ok';
  try { writeBrief(d); } catch (e) { wrote = e.name; }
  const gate = runGate(d, 'brief');
  console.log(`[${label}] validate=${v.errors.length ? 'ERR' : 'ok'} write=${wrote} gate=${gate.ok ? 'PASS' : 'FAIL ' + JSON.stringify(gate.errors.slice(0,1))}`);
}
EOF
```

实际观察：`[fence-unbalanced] validate=ok write=ok gate=FAIL ["ASSESSMENT.md: G4: fence opened at line 27 is never closed"]`。

## 本该红的检查

`tests/lib/gates/brief.e2e.mjs` 与 `tests/lib/cockpit/brief-readiness.spec.mjs` 覆盖了缺字段、错枚举、空值、`null`/数组等形状问题，但没有一条用例给**自由文本**喂换行或结构敏感字符；`tests/lib/method/document.spec.mjs` 证明了文法能识别 G4，但没有任何测试把"作者写 → `bsim` 渲染 → 文法读取"这条链串起来跑一遍。缺的是"写入后必须可读"的往返断言。

## 修复编组

- 编组: solo
- 不并组: `BUG-261`: different artifact (`basis` 两视图)；`BUG-270`: different artifact (`CURRENT.md` 派生字段)

## 修好判据

- 永久回归: `tests/lib/gates/brief.e2e.mjs` :: `a multi-line brief scalar is either rejected or rendered as a readable document`
- boundary: `tests/lib/gates/brief.e2e.mjs`、`tests/lib/cockpit/reachability.spec.mjs`、`tests/lib/cockpit/brief-readiness.spec.mjs` 全部保持绿色；单行含 `|`/反引号/CJK 的字段渲染结果不变。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="a multi-line brief scalar is either rejected or rendered as a readable document" tests/lib/gates/brief.e2e.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-259-brief-scalar-newline-corrupts-render`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/brief-core.mjs a/packages/bizsim-pack/src/lib/brief-core.mjs
index 80ae705f..80206a59 100644
--- b/packages/bizsim-pack/src/lib/brief-core.mjs
+++ a/packages/bizsim-pack/src/lib/brief-core.mjs
@@ -285,21 +285,6 @@ function validatePlaceholders(brief, fail) {
 }
 
 /** Validate one brief and return `{errors, missing}`; no prose grading. */
-/** A brief scalar is one line: a newline would rewrite the rendered document. */
-function checkScalarLines(value, where, fail) {
-  if (typeof value === 'string') {
-    if (/[\r\n]/.test(value)) fail(where.replace(/^\./, '') || 'brief', 'must be a single line');
-    return;
-  }
-  if (Array.isArray(value)) {
-    value.forEach((item, index) => checkScalarLines(item, `${where}[${index}]`, fail));
-    return;
-  }
-  if (isObject(value)) {
-    for (const [key, item] of Object.entries(value)) checkScalarLines(item, where ? `${where}.${key}` : key, fail);
-  }
-}
-
 export function validateBrief(brief, { runType = 'quick_review' } = {}) {
   const errors = [];
   const missing = [];
@@ -315,7 +300,6 @@ export function validateBrief(brief, { runType = 'quick_review' } = {}) {
     else if (brief[key] === null || brief[key] === '') fail(key, 'is empty');
   }
 
-  checkScalarLines(brief, '', fail);
   validateCall(isObject(brief.call) ? brief.call : {}, runType, fail);
   validateCriteria(isObject(brief.criteria) ? brief.criteria : {}, runType, fail);
   validateCrux(array(brief.crux), runType, fail);
```

## 修复关联

- `packages/bizsim-pack/src/lib/brief-core.mjs`（`validateBrief`）
- `packages/bizsim-pack/src/lib/brief-render.mjs`（`renderBriefText`、`writeBrief`）
- `tests/lib/gates/brief.e2e.mjs`
- fix change: 待开（建议 `brief-text-structural-safety`）
