---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-whatif-math-parity
---

# BUG-1021: Currency parser misses `¥` and misclassifies AUD/CAD/SGD/NZD/KRW/TWD CJK names as `CNY`

## 症状

单位解析器 `parseUnitSpec`（及下游 `formulaUnitError`、`normalizeCashflowCurrency`、`validateCashflowUnitConsistency`）存在两类币种错误：
1. `¥` 未被识别为任何币种：`parseUnitSpec('¥')` 返回 `currency: null`，导致 `formulaUnitError('calc.runway.v1', { cash: '¥', monthly_burn: '¥/month' })` 报错 `cash unit "¥" does not name a currency`（而同一文件内的 `COMPACT_CURRENCY_PREFIX` 与 `MILLION_UNIT_RE` 均显式包含 `¥`）。
2. 多字外币中文全称被误判为 `CNY`：`澳大利亚元`、`加拿大元`、`新加坡元`、`新西兰元`、`韩国元`、`台湾元` 均返回 `currency: 'CNY'`；`normalizeCashflowCurrency('澳大利亚元')` 返回 `'CNY'`；`validateCashflowUnitConsistency('CNY', 'month', { 'B-1': '澳大利亚元' }, ['B-1'], { cashAnchorIds: ['B-1'] })` 返回 `[]`（误放行）。

## 根因

`UNIT_CURRENCY_PATTERNS`（`packages/bizsim-pack/src/shared/what-if.ts`）：
1. 未包含 `¥` 符号（注：`¥` 在中文与日文间存在歧义时应至少显式拒绝或按约定处理，不应与 `COMPACT_CURRENCY_PREFIX` 自相矛盾地静默返回 `null`）。
2. `CNY` 正则使用单字符负向后顾 `(?<![美欧日港英加澳新韩台])元`，对于多字国名（`澳大利亚元` 的前一字为 `亚`、`加拿大元` 为 `大`、`新加坡元` 为 `坡`、`新西兰元` 为 `兰`、`韩国元` 为 `国`、`台湾元` 为 `湾`）负向后顾全部失效，导致误命中 `CNY`。

边界：`欧元`/`日元`/`美元`/`人民币`/`CNY`/`RMB` 必须继续正确解析；`BUG-920` 与 `BUG-949` 未覆盖此多字中文币种与 `¥` 规则。

## 复现

直接调用 `parseUnitSpec`、`formulaUnitError`、`normalizeCashflowCurrency`、`validateCashflowUnitConsistency`：
- Observed:
  - `parseUnitSpec('¥')` → `{ raw: '¥', currency: null, scale: 'base', period: null }`
  - `formulaUnitError('calc.runway.v1', { cash: '¥', monthly_burn: '¥/month' })` → `'calc.runway.v1 cash unit "¥" does not name a currency'`
  - `parseUnitSpec('澳大利亚元')` → `{ raw: '澳大利亚元', currency: 'CNY', scale: 'base', period: null }`
  - `normalizeCashflowCurrency('加拿大元')` → `'CNY'`
  - `normalizeCashflowCurrency('新加坡元')` → `'CNY'`
  - `validateCashflowUnitConsistency('CNY', 'month', { 'B-1': '澳大利亚元' }, ['B-1'], { cashAnchorIds: ['B-1'] })` → `[]`
- Expected: 多字外币中文名称不得被误判为 `CNY`；`¥` 行为明确一致（不与 `COMPACT_CURRENCY_PREFIX` 脱节）。

## 本该红的检查

现有单位解析测试仅使用 ISO 代码和单字简称（如 `澳元`/`加元`），未覆盖完整中文国名币种与裸 `¥`。

## 修复编组

- 编组: cluster
- 共同契约: 确定性财务计算与单位校验（`shared/what-if.ts`、`lib/calc.ts`、`shared/methods/multi-period-cashflow.ts`、`lib/methods/what-if.ts`）必须对币种、量级、周期、舍入、原型键和 gate/calc 输入语义保持 fail-closed 与完全一致。
- 同组: BUG-1021, BUG-1022, BUG-1023, BUG-1024, BUG-1025
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/method/round1-numeric-truth.spec.ts :: rejects multi-char non-CNY CJK currency names and handles yen symbol explicitly
- 必须保持：`欧元`/`日元`/`美元`/`人民币`/`EUR`/`USD`/`CNY` 正常解析。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/shared/what-if.ts`（`UNIT_CURRENCY_PATTERNS`）
- `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`（`normalizeCashflowCurrency`, `validateCashflowUnitConsistency`）
- 本轮来源：Round 6 Lane D（differential/boundary testing）。
