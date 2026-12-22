---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-whatif-math-parity
---

# BUG-1024: Prototype-key lookup in `buildWhatIfStudioModel` and `computeMetric`

## 症状

1. `buildWhatIfStudioModel` 传入 `inputs: { customers: 'constructor', arpu: 'toString' }` 时，误将其当作有效 `basis_id` 并把 `Object` / `toString` 函数对象写入返回的 `studio.numericBasis`：
   - Observed: `{ derivedCount: 1, numericBasisKeys: ['constructor', 'toString'], constructorValType: 'function', errors: [] }`
   - Expected: 拒绝非自有键/未知 `basis_id`，`derivedCount: 0`。
2. `computeMetric('calc.revenue.v1', Object.create({ customers: 10, arpu: 5 }))` 接受原型链继承参数并返回 `{ value: 50, raw: 50, unit: 'EUR', decimals: 2 }`，而非报缺参错误。

## 根因

两处均使用 `in` 运算符而非 `Object.hasOwn`：
- `buildWhatIfStudioModel`（`packages/bizsim-pack/src/lib/methods/what-if.ts`）：`if (!refId || !(refId in numericBasis))`
- `computeMetric`（`packages/bizsim-pack/src/lib/calc.ts`）：`if (!(param in input))`

边界：正常自有键（如 `numericBasis['B-1']` 与普通对象字面量参数）行为不变。

## 复现

1. 在临时 case 目录写入 `scenarios/model.json`（含 `derived[0].inputs = { customers: 'constructor', arpu: 'toString' }`），调用 `whatIf.buildStudioModel(tmpDir, { 'B-1': 10 }, { 'B-1': 'people' }, errors)`。
   - Observed: `derivedCount: 1`, `typeof studio.numericBasis.constructor === 'function'`, `errors: []`
   - Expected: `derivedCount: 0`, `numericBasisKeys: []`
2. 调用 `computeMetric('calc.revenue.v1', Object.create({ customers: 10, arpu: 5 }))`。
   - Observed: `{ value: 50, raw: 50, unit: 'EUR', decimals: 2 }`
   - Expected: 抛出 missing parameter 错误。

## 本该红的检查

现有 `what-if` Studio 与 `calc` 测试未覆盖原型属性名（`constructor`/`toString`/`__proto__`）与 `Object.create` 继承对象。

## 修复编组

- 编组: cluster
- 共同契约: 确定性财务计算与单位校验（`shared/what-if.ts`、`lib/calc.ts`、`shared/methods/multi-period-cashflow.ts`、`lib/methods/what-if.ts`）必须对币种、量级、周期、舍入、原型键和 gate/calc 输入语义保持 fail-closed 与完全一致。
- 同组: BUG-1021, BUG-1022, BUG-1023, BUG-1024, BUG-1025
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/method/round1-numeric-truth.spec.ts :: rejects prototype keys in buildWhatIfStudioModel and inherited params in computeMetric
- 必须保持：正常自有键 `B-*` 与 plain object 参数计算不变。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/methods/what-if.ts`（`buildWhatIfStudioModel`）
- `packages/bizsim-pack/src/lib/calc.ts`（`computeMetric`）
- 本轮来源：Round 6 Lane D（differential/prototype-key testing）。
