---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: none
---

# BUG-1107: SensitivityTornado computes 0/0 = NaN and renders <rect width="NaN" /> on zero effect

## 症状

When every row in a unit group has `effect: 0` or `"0%"`, `SensitivityTornado` emits a React NaN attribute warning and renders `<rect width="NaN" />`.

## 根因

`packages/bizsim-pack/src/client/decision/charts.tsx` (`SensitivityTornado`) computes `const groupMax = maxAbsByGroup[grp] ?? 1`. Nullish coalescing does not trigger on `0`, so `Math.abs(0) / 0` yields `NaN`. Boundary: non-zero groups retain proportional bar widths.

## 复现

`renderToStaticMarkup(<SensitivityTornado t={t} change={[{ variable: "Churn", current: "5%", effect: "0%", unit: "%", threshold: "10%" }]} />)`:
- Warning: `Received NaN for the width attribute.`
- Rendered: `width="NaN"`.

## 本该红的检查

图表组件渲染测试未覆盖全零敏感性变化组。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/contracts/cockpit-surface-parity.spec.ts` :: `renders finite SVG widths in SensitivityTornado when effect is zero`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/client/decision/charts.tsx` (`SensitivityTornado`)
- 来源：Round 7 Hunter #4。
