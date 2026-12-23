---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:437a3ca9-025b-4f4e-9e04-47a522547a94
review_note: pnpm backlog:prove-red BUG-1107-charts-tornado-zero-effect-renders-nan-svg-width -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)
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

- 永久回归: `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `renders finite SVG width instead of NaN for zero-effect SensitivityTornado rows`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "renders finite SVG width instead of NaN for zero-effect SensitivityTornado rows" tests/lib/cockpit/round7-cockpit-and-client.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1107-charts-tornado-zero-effect-renders-nan-svg-width` -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)

```diff
diff --git b/packages/bizsim-pack/src/client/decision/charts.tsx a/packages/bizsim-pack/src/client/decision/charts.tsx
index d713b650..f1065c3f 100644
--- b/packages/bizsim-pack/src/client/decision/charts.tsx
+++ a/packages/bizsim-pack/src/client/decision/charts.tsx
@@ -250,7 +250,7 @@ export function SensitivityTornado(props: {
         const isUncomputed = Boolean(item.not_computed)
         const val = !isUncomputed ? parseEffect(item.effect) : null
         const neg = val !== null ? val < 0 : /^-\s*/.test(text(item.effect, ''))
-        const groupMax = maxAbsByGroup[sensitivityUnitGroup(item.unit)] || 1
+        const groupMax = maxAbsByGroup[sensitivityUnitGroup(item.unit)] ?? 1
         const ratio = val !== null ? Math.max(0.08, Math.min(1, Math.abs(val) / groupMax)) : 0
         const barWidth = Math.round(ratio * 220)
         const fillToken = neg ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-state-success-primary)'
```

## 修复关联

- `packages/bizsim-pack/src/client/decision/charts.tsx` (`SensitivityTornado`)
- 来源：Round 7 Hunter #4。
