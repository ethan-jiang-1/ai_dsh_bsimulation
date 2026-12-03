---
status: 已修
opened: 2026-12-03
severity: P2
fix: brief-pack-and-structure-gate-integrity
review: agent
reviewed: 2026-12-03
reviewer: subagent:cd7fc9dd-b65c-45e4-ab3d-5b7a22f9c9da
review_note: PASS by subagent:cd7fc9dd-b65c-45e4-ab3d-5b7a22f9c9da on 1e2c2b15; backlog:prove-red RED->GREEN PASS
---

# BUG-416: DECISION.json rejects numeric change[].threshold on stress/decision runs, overwrites numeric 0 with not computed, and accepts OOB integer ask.recommended

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C7（`runtime/explore/c7-r2-2026-12-02/`）。

## 症状

1. **数值 `0` 阈值在渲染时被静默篡改为 `not computed`**：在 `quick_review` 案件中将 `change[0].threshold = 0`（盈亏平衡阈值 0 EUR），`bsim brief --write`（exit 0）与 `bsim check --gate brief`（PASS）均放行，但渲染进 `ASSESSMENT.md` 变为 `| ARPU | 1000 EUR | not computed | 0 | EUR | annual | B-2 |`（`brief-render.mjs` 使用 `item.threshold || 'not computed'` 吞掉 falsy `0`）。
2. **数值型 `threshold` 在 `stress_test`/`decision_review` 被误杀**：`change[0].effect = 0` 被接受，但 `change[0].threshold = 0` 或 `850` 均触发 `bsim brief --write`（exit 2）与 `bsim check --gate brief`（FAIL），改为字符串 `"0"` 即 PASS。
3. **越界整数 `ask.recommended` 绕过门禁**：仅 2 个选项时，`ask.recommended = 99` 或 `-1` 均通过 `bsim brief --write`（exit 0）与 `bsim check --gate brief`（PASS）（`brief-core.mjs` 未校验 `0 <= recommended < options.length`）。

预期行为出处：`openspec/specs/artifacts/decision-brief/spec.md`（`non-empty values SHALL name an existing option`；不得静默篡改合法数值）。

## 根因

- **trigger**：`assessment/DECISION.json` 中 `change[].threshold` 填数值（如 `0` 或 `850`），或 `ask.recommended` 填越界整数（如 `-1` 或 `99`）。
- **mechanism**：(1) `packages/bizsim-pack/src/lib/brief-render.mjs::renderChange` 使用 `item.threshold || 'not computed'`，把合法数值 `0` 误判为 falsy 篡改为 `not computed`；(2) `packages/bizsim-pack/src/lib/brief-core.mjs::validateChange` 仅用 `text(item.threshold)` 判定，把 `stress_test`/`decision_review` 下的合法有限数值（`0`、`850`）判为空；(3) `brief-core.mjs::validateAsk` 仅检查 `Number.isInteger(recommended)`，未校验 `0 <= recommended < options.length`。
- **symptom**：`threshold = 0` 被静默渲染为 `not computed`，数值型 `threshold` 在 `stress_test`/`decision_review` 被拒，越界整数 `ask.recommended` 静默通过 `validateBrief` 与 `brief` 门禁。
- **boundary**：字符串型 `threshold`、空/未设置 `ask.recommended`（`undefined`/`null`/`""`）与合法索引 `0 <= i < options.length` 或合法选项标签必须继续通过；缺失 `threshold` 且无 `verification_step` 在 `stress_test`/`decision_review` 仍必须 FAIL。

## 复现

```sh
node --test --test-name-pattern="brief validation and renderer preserve numeric threshold including zero and reject out-of-bounds integer ask\.recommended" tests/lib/gates/brief.e2e.mjs
```

## 本该红的检查

- `brief` 校验与渲染测试未覆盖数值型 `threshold`（含 `0`）与越界整数 `ask.recommended`。

## 修复编组

- 编组: cluster
- 共同契约: decision-brief 校验/渲染、一页纸决策包与多候选 structure 门禁必须保真读取并校验所有合法字段与候选路径（Family F4）
- 同组: BUG-415, BUG-416, BUG-423
- 不并组: BUG-341/342/417/418/419/420/424（双语与占位符门禁契约）；BUG-343/421/422（数值计算与 scenario 门禁契约）

## 修好判据

- 永久回归: tests/lib/gates/brief.e2e.mjs :: brief validation and renderer preserve numeric threshold including zero and reject out-of-bounds integer ask.recommended

## 红绿证据

- 先红: `node --test --test-name-pattern="brief validation and renderer preserve numeric threshold including zero and reject out-of-bounds integer ask\.recommended" tests/lib/gates/brief.e2e.mjs` -> FAIL (`change[0].threshold: a stress_test/decision_review row needs a threshold or a verification step`)
- 后绿: 同一命令 -> pass (1/1); 5 套 pack/brief/artifact/comparison 套件 121/121 pass
- 变异: `pnpm backlog:prove-red BUG-416-brief-numeric-threshold-rejected-and-zero-silently-not-computed`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/brief-core.mjs
+++ b/packages/bizsim-pack/src/lib/brief-core.mjs
@@ -167,10 +167,6 @@ function validateCrux(crux, runType, fail) {
   }
 }
 
-function hasFiniteOrText(value) {
-  return (typeof value === 'number' && Number.isFinite(value)) || Boolean(text(value));
-}
-
 function validateChange(change, runType, fail) {
   if (change.length === 0) fail('change', 'needs at least one row');
   const variables = new Set();
@@ -182,7 +178,7 @@ function validateChange(change, runType, fail) {
     if (variables.has(text(item.variable))) fail(`${where}.variable`, 'repeats another row');
     variables.add(text(item.variable));
     if (item.not_computed === true && !text(item.reason)) fail(`${where}.reason`, 'a not_computed row needs a reason');
-    if (runType !== 'quick_review' && !hasFiniteOrText(item.threshold) && !text(item.verification_step)) {
+    if (runType !== 'quick_review' && !text(item.threshold) && !text(item.verification_step)) {
       fail(`${where}.threshold`, 'a stress_test/decision_review row needs a threshold or a verification step');
     }
   }
@@ -256,10 +252,8 @@ function validateAsk(ask, fail) {
     || recommended === null
     || (typeof recommended === 'string' && recommended.trim() === '');
   if (!noRecommendation) {
-    const labels = options.map((option) => text(option?.label)).filter(Boolean);
-    const validLabel = typeof recommended === 'string' && labels.includes(text(recommended));
-    const validIndex = Number.isInteger(recommended) && recommended >= 0 && recommended < options.length;
-    if (!validLabel && !validIndex) {
+    const labels = options.map((option) => text(option?.label));
+    if (!labels.includes(text(recommended)) && !Number.isInteger(recommended)) {
       fail('ask.recommended', 'must name an option label or index');
     }
   }
```

## 修复关联

- 修复 change：`brief-pack-and-structure-gate-integrity`
- 落地系统路径：`packages/bizsim-pack/src/lib/brief-core.mjs`、`packages/bizsim-pack/src/lib/brief-render.mjs`
- 回归测试：`tests/lib/gates/brief.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：`brief-core.mjs` 与 `brief-render.mjs` 统一按有限数值或非空字符串处理 `threshold`（保真 `0`），并校验 `ask.recommended` 整数边界 `0 <= i < options.length`。
