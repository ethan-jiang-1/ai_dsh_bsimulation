---
status: 已修
opened: 2026-12-03
severity: P2
fix: calc-numeric-strictness-and-scenario-gate
review: agent
reviewed: 2026-12-02
reviewer: subagent:f367f899-f307-4868-b547-e1a245e8a7f4
review_note: independent review PASS on 704602b2; backlog:prove-red BUG-422 RED then GREEN
---

# BUG-422: scenario gate ignores model.json formula_ref/unit, accepts not_<column> headers, and passes duplicate base rows or placeholder no_alternative_reason

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C7（`runtime/explore/c7-r2-2026-12-02/`）。

## 症状

1. **`scenarios/model.json` 的 `formula_ref` 与 `unit` 完全未校验**：`model.json` 写 `formula_ref: "calc.BOGUS.v999", unit: "JPY"`，Markdown 写 `calc.revenue.v1` / `EUR`，`bsim check --gate scenario` **PASS (0)**。
2. **命中 `CHARTER.md §3` 明确禁止的 `not_<column>` 反模式**：`Driver Tree` 改为 `driver_id | not_formula | not_input_basis_refs`、`Scenario Matrix` 改为 `not_scenario | not_trigger | non_human_owner` → `bsim check --gate scenario` **PASS (0)**（`columnIndex` 做子串匹配而非精确匹配）。
3. **重复 `base` 行与占位 `no_alternative_reason` 绕过备选情景约束**：写两行 `base` 无备选情景且无 `no_alternative_reason` 列 → **PASS (0)**；单行 `base` 时 `no_alternative_reason` 填 `TBD` / `-` / `待定` → 全部 **PASS (0)**。

预期行为出处：`CHARTER.md` §3（Anti-pattern: `not_<column>` accepted as `<column>`）；`openspec/specs/artifacts/scenarios/spec.md`。

## 根因

- **trigger**：`scenarios/model.json` 中 `formula_ref` 或 `unit` 与 Markdown 派生指标或公式注册表不一致；或 `SCENARIOS.md` 表头使用 `not_<column>`（如 `not_formula`、`not_scenario`、`non_human_owner`）；或 `Scenario Matrix` 存在重复 `base` 行、或单 `base` 行 `no_alternative_reason` 填写占位符（`TBD`/`-`/`待定`）。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/scenario.mjs` 中：(1) `checkDerivedRow` 只校验 Markdown 侧的 `ref`/`unit`，从未核对 `entry.formula_ref` 与 `entry.unit`；(2) `Driver Tree` 和 `Scenario Matrix` 使用子串 `columnIndex` 而非精确列名匹配，接受 `not_<column>`；(3) `Scenario Matrix` 仅以 `rows.length === 1` 判定 base-only 且只检查 `!reason.trim()`，放行重复 `base` 行与占位 `no_alternative_reason`。
- **symptom**：`model.json` 漂移、`CHARTER.md §3` 明确禁止的 `not_<column>` 反模式、重复 `base` 绕过备选情景与占位符原因均静默 PASS `scenario` 门禁。
- **boundary**：合法模板列头（包括 `Driver Tree` 的 `formula` 与 `formula / relation`）和真实非占位 `no_alternative_reason` 必须继续 PASS。

## 复现

```sh
node --test --test-name-pattern="scenario gate checks model formula_ref and unit, rejects not-prefixed columns, duplicate base rows, and placeholder no_alternative_reason" tests/lib/gates/scenario.spec.mjs
```

## 本该红的检查

- `scenario` 门禁缺少 `not_<column>` 负向测试、`model.json` vs Markdown 漂移测试、重复 `base` 与占位 `no_alternative_reason` 负向测试。

## 修复编组

- 编组: cluster
- 共同契约: 确定性计算器与 scenario 门禁必须共用严格十进制数值解析并校验 model.json / 列头 / 备选情景契约（Family F4）
- 同组: BUG-343, BUG-421, BUG-422
- 不并组: BUG-341/342/417/418/419/420/424（自然语言与占位符门禁契约）；BUG-415/416/423（brief/pack/structure 契约）；2026-12-03-calc-unit-consistency-and-sign-domain-contract（待人工定夺货币/符号域规则）

## 修好判据

- 永久回归: tests/lib/gates/scenario.spec.mjs :: scenario gate checks model formula_ref and unit, rejects not-prefixed columns, duplicate base rows, and placeholder no_alternative_reason

## 红绿证据

- 先红: `node --test --test-name-pattern="scenario gate checks model formula_ref and unit, rejects not-prefixed columns, duplicate base rows, and placeholder no_alternative_reason" tests/lib/gates/scenario.spec.mjs` -> FAIL (`model.json formula_ref/unit drift must fail`)
- 后绿: 同一命令 -> pass (1/1); 6 套 calc/scenario/studio/defensive 套件 84/84 pass
- 变异: `pnpm backlog:prove-red BUG-422-scenario-gate-ignores-model-ref-unit-and-accepts-not-columns-dup-base`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/scenario.mjs
+++ b/packages/bizsim-pack/src/lib/gates/scenario.mjs
@@ -45,11 +45,6 @@ function checkDerivedRow(row, columns, entries, values, seen, errors) {
     errors.push(`derived metric ${id} has no scenarios/model.json entry`);
     return;
   }
-  const jsonRef = typeof entry.formula_ref === 'string' ? entry.formula_ref.trim() : '';
-  if (!jsonRef) errors.push(`derived metric ${id} model.json has no formula_ref`);
-  else if (ref && jsonRef !== ref) {
-    errors.push(`derived metric ${id} model.json formula_ref ${jsonRef} != Markdown ${ref}`);
-  }
   const inputs = entry.inputs;
   if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs) || Object.keys(inputs).length === 0) {
     errors.push(`derived metric ${id} has no inputs object`);
```

## 修复关联

- 修复 change：`calc-numeric-strictness-and-scenario-gate`
- 落地系统路径：`packages/bizsim-pack/src/lib/gates/scenario.mjs`
- 回归测试：`tests/lib/gates/scenario.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`scenario.mjs` 统一以精确列名匹配 `Driver Tree`/`Scenario Matrix`、校验 `model.json` `formula_ref`/`unit` 一致性，并以去重情景集合与 `isPlaceholderReason` 约束 `Scenario Matrix`。
