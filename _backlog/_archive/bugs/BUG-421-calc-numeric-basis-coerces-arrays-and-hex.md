---
status: 已修
opened: 2026-12-03
severity: P2
fix: calc-numeric-strictness-and-scenario-gate
review: agent
reviewed: 2026-12-02
reviewer: subagent:f367f899-f307-4868-b547-e1a245e8a7f4
review_note: independent review PASS on 704602b2; backlog:prove-red BUG-421 RED then GREEN
---

# BUG-421: bsim calc and scenario gate silently coerce JSON arrays ([10,20] -> 1020) and hex strings (0x10 -> 16) in basis.json

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C7（`runtime/explore/c7-r2-2026-12-02/`）。注：区别于 `BUG-343`（德语逗号小数缩 1000×），本卡违反 spec 对 JSON 数组的明文拒绝条款。

## 症状

1. **JSON 数组被静默拼接为十进制数字并通过计算与门禁**：
   - `basis/basis.json` 写 `"value": [100]` → `bsim calc` exit 0 输出 `5000 EUR`，`bsim check --gate scenario` PASS。
   - `"value": [10, 20]` → `numericBasisValues` 执行 `String([10, 20]).replaceAll(',', '')` 得 `"1020"` → `bsim calc` exit 0 输出 **`51000 EUR`**（`1020 × 50`），`bsim check --gate scenario` **PASS (0)**！
2. **十六进制字符串被静默解析**：`"value": "0x10"` → `Number("0x10") === 16` → `bsim calc` exit 0 输出 `1600 EUR`，`scenario` **PASS (0)**。

预期行为出处：`openspec/specs/artifacts/scenarios/spec.md:38`（"SHALL accept only finite numbers or non-empty numeric strings, rejecting null, empty strings, booleans, **arrays**, non-finite values"）。

## 根因

- **trigger**：`basis/basis.json` 中 `item.value` 传入 JSON 数组（如 `[100]`、`[10, 20]`）、布尔值或十六进制/八进制/二进制字符串（如 `"0x10"`、`"0o10"`、`"0b10"`），或直接传给 `computeMetric` / `scenario` 门禁。
- **mechanism**：`packages/bizsim-pack/src/lib/calc.mjs::numericBasisValues` 与 `packages/bizsim-pack/src/lib/gates/scenario.mjs::numberFrom` 先执行 `String(value).replaceAll(',', '').trim()` 再调 `Number(...)`，将 `[10, 20]` 拼接为 `"1020"`、将 `"0x10"` 解析为 `16`，彻底绕过了 `parseStrictNumeric` 的类型约束；且 `parseStrictNumeric` 本身未拒绝 `0x`/`0o`/`0b` 非十进制字面量。
- **symptom**：非法数组与十六进制输入静默变成数值并通过 `bsim calc` 与 `bsim check --gate scenario`，直接违反 `artifacts/scenarios` 对数组的明文拒绝条款。
- **boundary**：有限数字与合法十进制/英文千分位字符串（如 `0`、`100`、`"1,234.56"`、`"-5.5"`）必须继续正常通过。

## 复现

```sh
node --test --test-name-pattern="numericBasisValues, computeMetric, and scenario gate reject JSON arrays and hex strings" tests/lib/method/calc.spec.mjs
```

## 本该红的检查

- `calc` 严格数值测试直接调 `computeMetric`，未走 `numericBasisValues` / `bsim calc` 真实 CLI 入口测 `basis.json` 中的数组和十六进制输入。

## 修复编组

- 编组: cluster
- 共同契约: 确定性计算器与 scenario 门禁必须共用严格十进制数值解析并校验 model.json / 列头 / 备选情景契约（Family F4）
- 同组: BUG-343, BUG-421, BUG-422
- 不并组: BUG-341/342/417/418/419/420/424（自然语言与占位符门禁契约）；BUG-415/416/423（brief/pack/structure 契约）；2026-12-03-calc-unit-consistency-and-sign-domain-contract（待人工定夺货币/符号域规则）

## 修好判据

- 永久回归: tests/lib/method/calc.spec.mjs :: numericBasisValues, computeMetric, and scenario gate reject JSON arrays and hex strings

## 红绿证据

- 先红: `node --test --test-name-pattern="numericBasisValues, computeMetric, and scenario gate reject JSON arrays and hex strings" tests/lib/method/calc.spec.mjs` -> FAIL (`B-ARR1 must be rejected by numericBasisValues`)
- 后绿: 同一命令 -> pass (1/1); 6 套 calc/scenario/studio/defensive 套件 84/84 pass
- 变异: `pnpm backlog:prove-red BUG-421-calc-numeric-basis-coerces-arrays-and-hex`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/calc.mjs
+++ b/packages/bizsim-pack/src/lib/calc.mjs
@@ -47,14 +47,12 @@ const EN_THOUSANDS_DECIMAL = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;
  * European comma-decimal strings (`1.234,56`, `12,34`).
  */
 export function parseStrictNumeric(raw) {
   if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
-  if (typeof raw !== 'string') return null;
-  const trimmed = raw.trim();
-  if (trimmed === '') return null;
-  let normalized = null;
-  if (STRICT_DECIMAL.test(trimmed)) normalized = trimmed;
-  else if (EN_THOUSANDS_DECIMAL.test(trimmed)) normalized = trimmed.replaceAll(',', '');
-  if (normalized === null) return null;
-  const value = Number(normalized);
-  return Number.isFinite(value) ? value : null;
+  if (typeof raw === 'string') {
+    const trimmed = raw.trim();
+    if (trimmed === '') return null;
+    const value = Number(trimmed);
+    return Number.isFinite(value) ? value : null;
+  }
+  return null;
 }
```

## 修复关联

- 修复 change：`calc-numeric-strictness-and-scenario-gate`
- 落地系统路径：`packages/bizsim-pack/src/lib/calc.mjs`、`packages/bizsim-pack/src/lib/gates/scenario.mjs`、`packages/bizsim-pack/src/cockpit/studio.mjs`
- 回归测试：`tests/lib/method/calc.spec.mjs`
- 关联开放卡：`_backlog/bugs/BUG-343-numeric-basis-locale-format-silently-rescales.md`
- 删掉了哪份事实副本或调用者义务：`numericBasisValues`、`computeMetric`、`scenario.mjs::numberFrom` 与 `cockpit/studio.mjs`（删除重复 `parseFiniteNumber`）共用 `parseStrictNumeric`，统一拒绝数组、布尔值与非十进制字面量（客户端 `what-if-calc.mjs` 的输入由 `studio.mjs::readModel` 统一提供）。
