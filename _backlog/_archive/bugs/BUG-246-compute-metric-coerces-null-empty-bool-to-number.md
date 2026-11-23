---
status: 已修
opened: 2026-11-23
severity: P2
fix: calc-strict-numeric-args
review: agent
reviewed: 2026-11-24
reviewer: subagent:93a3acd4-c66f-4736-a7ff-236adddb227a
review_note: pnpm backlog:prove-red BUG-246-compute-metric-coerces-null-empty-bool-to-number: RED -> GREEN; subagent:93a3acd4 PASS
---

# BUG-246: compute-metric-coerces-null-empty-bool-to-number

## 症状

`packages/bizsim-pack/src/lib/calc.mjs` 的确定性公式计算器 `computeMetric(formulaRef, values)` 在校验数值参数时使用 `Number(values[param])` 与 `Number.isFinite(value)`，导致 JavaScript 将 `null`、`""`、`false`、`[]` 静默强转为 `0`，将 `true` 强转为 `1`，而不像同文件 `numericBasisValues`（以及 `calc.mjs` 头文件 docstring 对 non-numeric 参数报错的要求）那样将其视为非法参数拒绝。

实测输出：
- `computeMetric('calc.revenue.v1', { customers: null, arpu: 10 })` -> `{ value: 0, raw: 0, unit: 'EUR', decimals: 2 }`（未抛 `not numeric`）
- `computeMetric('calc.revenue.v1', { customers: '', arpu: 10 })` -> `{ value: 0, raw: 0, unit: 'EUR', decimals: 2 }`
- `computeMetric('calc.revenue.v1', { customers: true, arpu: 10 })` -> `{ value: 10, raw: 10, unit: 'EUR', decimals: 2 }`
- `computeMetric('calc.revenue.v1', { customers: false, arpu: 10 })` -> `{ value: 0, raw: 0, unit: 'EUR', decimals: 2 }`
- `computeMetric('calc.revenue.v1', { customers: [], arpu: 10 })` -> `{ value: 0, raw: 0, unit: 'EUR', decimals: 2 }`

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: `computeMetric` 收到的参数对象 `values` 中某个字段值为 `null`、空/空白字符串、布尔值或数组/对象（或 `values` 本身为数组/非对象）。
- **mechanism**: `packages/bizsim-pack/src/lib/calc.mjs` 第 72-76 行直接对原始 `values[param]` 调用 `Number(values[param])` 并仅判断 `!Number.isFinite(value)`，未像同文件 `numericBasisValues`（先拒绝非字符串/数字、对字符串校验非空再 `Number`）那样限制类型，导致 JS 隐式类型转换把 `null`/`""`/`false`/`[]` 变成合法有限数字 `0`、`true` 变成 `1`。
- **owner**: `packages/bizsim-pack/src/lib/calc.mjs` 中的 `computeMetric`。
- **boundary**: 有限数字（含 `0`）以及可解析为有限数字的非空数字字符串（如 `"10"` / `"0"`）必须继续正常计算并按公式精度舍入；`numericBasisValues`、`bsim calc` 与 `checkScenario` 对真实 Basis 数值流的行为保持不变。
- **falsifier**: 在 `computeMetric` 读取每个 `values[param]` 时拒绝 `typeof raw !== 'number' && typeof raw !== 'string'` 以及 `typeof raw === 'string' && raw.trim() === ''` 并抛出 `${formulaRef} parameter ${param} is not numeric`；重跑同一复现，`null`/`""`/`true`/`false`/`[]` 全部抛出 `/not numeric/`。

## 复现

```sh
node --input-type=module - <<'EOF'
import { computeMetric } from './packages/bizsim-pack/src/lib/calc.mjs';

for (const v of [null, '', true, false, []]) {
  console.log(JSON.stringify(v), computeMetric('calc.revenue.v1', { customers: v, arpu: 10 }));
}
EOF
```

实际观察：5 种非数值输入全部返回 `{ value: 0|10, raw: 0|10, unit: 'EUR', decimals: 2 }` 而未抛错。

## 本该红的检查

- **断言面**：`tests/lib/method/calc.spec.mjs` 第 34、37 行只用字符串 `'n/a'` 验证 `is not numeric`，未将 `null`、`""`、布尔值和空数组放入坏输入用例。

## 修复编组

- 编组: solo
- 不并组: BUG-236: different contract (CLI JSON object-root check in `commands/calc.mjs`)

## 修好判据

- 永久回归: `tests/lib/method/calc.spec.mjs` :: `computeMetric rejects null, empty string, boolean, and array parameters as not numeric`
- boundary: `tests/lib/method/calc.spec.mjs`、`tests/cli/calc.e2e.mjs`、`tests/lib/gates/scenario.spec.mjs` 全部原有测试保持绿色。

## 红绿证据

- 先红: `node --test --test-name-pattern="computeMetric rejects null, empty string, boolean, and array parameters as not numeric" tests/lib/method/calc.spec.mjs` -> fail (`Missing expected exception: expected rejection for null`)
- 后绿: `node --test tests/lib/method/calc.spec.mjs tests/cli/calc.e2e.mjs tests/lib/gates/scenario.spec.mjs` -> pass (21/21)
- 变异: `pnpm backlog:prove-red BUG-246-compute-metric-coerces-null-empty-bool-to-number`

```diff
diff --git b/packages/bizsim-pack/src/lib/calc.mjs a/packages/bizsim-pack/src/lib/calc.mjs
index 386187ca..e927d8f8 100644
--- b/packages/bizsim-pack/src/lib/calc.mjs
+++ a/packages/bizsim-pack/src/lib/calc.mjs
@@ -54,18 +54,6 @@ function roundMetric(value, decimals) {
   return Number(Number(value).toFixed(decimals));
 }
 
-/** Reject JS implicit numeric coercion (`null`, blanks, booleans, arrays, objects). */
-function parseStrictNumeric(raw) {
-  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
-  if (typeof raw === 'string') {
-    const trimmed = raw.trim();
-    if (trimmed === '') return null;
-    const value = Number(trimmed);
-    return Number.isFinite(value) ? value : null;
-  }
-  return null;
-}
-
 /**
  * Compute one registered formula from numeric parameter values.
  * Unknown refs, missing/extra parameters, and non-finite results are errors.
@@ -73,20 +61,17 @@ function parseStrictNumeric(raw) {
 export function computeMetric(formulaRef, values) {
   const formula = FORMULAS[formulaRef];
   if (!formula) throw new Error(`unknown formula_ref: ${formulaRef}`);
-  if (!values || typeof values !== 'object' || Array.isArray(values)) {
-    throw new Error(`${formulaRef} parameters must be an object`);
-  }
-  const given = Object.keys(values);
+  const given = Object.keys(values ?? {});
   for (const param of formula.params) {
-    if (!(param in values)) throw new Error(`${formulaRef} missing parameter: ${param}`);
+    if (!(param in (values ?? {}))) throw new Error(`${formulaRef} missing parameter: ${param}`);
   }
   for (const param of given) {
     if (!formula.params.includes(param)) throw new Error(`${formulaRef} unknown parameter: ${param}`);
   }
   const args = {};
   for (const param of formula.params) {
-    const value = parseStrictNumeric(values[param]);
-    if (value === null) throw new Error(`${formulaRef} parameter ${param} is not numeric`);
+    const value = Number(values[param]);
+    if (!Number.isFinite(value)) throw new Error(`${formulaRef} parameter ${param} is not numeric`);
     args[param] = value;
   }
   const raw = formula.compute(args);
```

## 修复关联

- `packages/bizsim-pack/src/lib/calc.mjs` (`computeMetric`, `numericBasisValues`)
- `tests/lib/method/calc.spec.mjs`
