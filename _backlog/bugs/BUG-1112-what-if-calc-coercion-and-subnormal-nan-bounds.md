---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: none
---

# BUG-1112: what-if-calc coerces ""/null/booleans to 0/1 and produces step: 0, NaN bounds on MIN_VALUE

## 症状

`extractWhatIfDrivers` emits synthetic drivers for `""`, `null`, `false` (`0`) and `true` (`1`), and emits `{ step: 0, min: NaN, max: NaN }` for subnormal positive `base` (`Number.MIN_VALUE`).

## 根因

`packages/bizsim-pack/src/client/contract/what-if-calc.ts` (`niceStep`, `extractWhatIfDrivers`) uses `Number.isFinite(Number(numeric[id]))` instead of `parseStrictNumeric`, and `niceStep` computes `Math.pow(10, -325) = 0` dividing by zero. Boundary: normal finite numeric values keep existing slider bounds.

## 复现

- `numericBasis: { "B-1": "", "B-2": 100 }` → driver `{ id: "B-1", base: 0, min: 0, max: 10, step: 1 }`
- `numericBasis: { "B-1": Number.MIN_VALUE, "B-2": 100 }` → driver `{ id: "B-1", base: 5e-324, min: NaN, max: NaN, step: 0 }`

## 本该红的检查

`what-if-calc` 缺少非数字运行态强转与极端次正规浮点数的边界测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/contracts/what-if-calc.spec.ts（待修时落测） :: `rejects coerced non-numbers and keeps finite bounds for subnormal floats`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/client/contract/what-if-calc.ts` (`niceStep`, `extractWhatIfDrivers`)
- 来源：Round 7 Hunter #4（RE-51 Gate 02 强转审计）。
