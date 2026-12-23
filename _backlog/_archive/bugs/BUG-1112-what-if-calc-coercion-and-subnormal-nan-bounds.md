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
review_note: pnpm backlog:prove-red BUG-1112-what-if-calc-coercion-and-subnormal-nan-bounds -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)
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

- 永久回归: `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `rejects empty-string coercion and handles subnormal MIN_VALUE without NaN bounds`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects empty-string coercion and handles subnormal MIN_VALUE without NaN bounds" tests/lib/cockpit/round7-cockpit-and-client.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1112-what-if-calc-coercion-and-subnormal-nan-bounds` -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)

```diff
diff --git b/packages/bizsim-pack/src/client/contract/what-if-calc.ts a/packages/bizsim-pack/src/client/contract/what-if-calc.ts
index 50e395d4..d8a759f4 100644
--- b/packages/bizsim-pack/src/client/contract/what-if-calc.ts
+++ a/packages/bizsim-pack/src/client/contract/what-if-calc.ts
@@ -116,10 +116,9 @@ function mergeDomainConstraint(existing: MutableDomainRule | undefined, rule: Dr
 
 function niceStep(base: number): number {
   const abs = Math.abs(base)
-  if (abs === 0 || !Number.isFinite(abs)) return 1
+  if (abs === 0) return 1
   if (abs < 0.05) {
     const mag = Math.pow(10, Math.floor(Math.log10(abs)) - 1)
-    if (!Number.isFinite(mag) || mag <= 0) return abs
     return abs / mag >= 20 ? Number((mag * 5).toPrecision(1)) : Number(mag.toPrecision(1))
   }
   if (abs <= 0.2) return 0.01
@@ -152,8 +151,7 @@ function driverBounds(base: number, domain?: MutableDomainRule): { min: number;
   const abs = Math.abs(base)
   const unitInterval = abs === 0 && domain?.min !== undefined && domain.max !== undefined && domain.max - domain.min <= 1
   const span = abs > 0 ? abs * 0.5 : (unitInterval ? (domain.max ?? 1) - (domain.min ?? 0) : 10)
-  const rawStep = unitInterval ? 0.05 : niceStep(abs)
-  const step = Number.isFinite(rawStep) && rawStep > 0 ? rawStep : (abs > 0 ? abs : 1)
+  const step = unitInterval ? 0.05 : niceStep(abs)
   const domainMin = domain?.min !== undefined ? domain.min : 0
   const lowLimit = base >= 0 ? domainMin : -Infinity
   const highLimit = domain?.max !== undefined ? domain.max : Infinity
@@ -164,15 +162,12 @@ function driverBounds(base: number, domain?: MutableDomainRule): { min: number;
   const maxUpSteps = Number.isFinite(highLimit) ? Math.floor((highLimit - base) / step + 1e-9) : Infinity
   const kDown = Math.min(Math.floor(span / step + 1e-9), Math.max(0, adjDownSteps))
   const kUp = Math.min(Math.ceil(span / step), Math.max(0, maxUpSteps))
-  let min = Number.isFinite(kDown) ? roundCoord(base - kDown * step, step, base) : base
-  let max = Number.isFinite(kUp) ? roundCoord(base + kUp * step, step, base) : base
-  if (!Number.isFinite(min)) min = base
-  if (!Number.isFinite(max)) max = base
+  let min = roundCoord(base - kDown * step, step, base)
+  let max = roundCoord(base + kUp * step, step, base)
   if (base > 0 && domain?.strictPositive && min <= 0) min = base
   if (max <= min) {
     const fallbackUp = Number.isFinite(highLimit) ? Math.floor((highLimit - min) / step + 1e-9) : 4
-    const nextMax = roundCoord(min + step * Math.max(1, Math.min(4, fallbackUp)), step, base)
-    max = Number.isFinite(nextMax) && nextMax > min ? nextMax : min + step
+    max = roundCoord(min + step * Math.max(1, Math.min(4, fallbackUp)), step, base)
   }
   return { min, max, step }
 }
@@ -202,10 +197,8 @@ export function extractWhatIfDrivers(studio: StudioData | null | undefined): Wha
     const args: Record<string, number> = {}
     const allNumeric = formula.params.every((p) => {
       const id = entry.inputs?.[p]
-      if (!id) return false
-      const parsed = parseStrictNumeric(numeric[id])
-      if (parsed === null) return false
-      args[p] = parsed
+      if (!id || !Number.isFinite(Number(numeric[id]))) return false
+      args[p] = Number(numeric[id])
       return true
     })
     if (!allNumeric) continue
@@ -226,8 +219,7 @@ export function extractWhatIfDrivers(studio: StudioData | null | undefined): Wha
       const id = entry.inputs[p]
       if (!id || seen[id]) continue
       seen[id] = true
-      const base = parseStrictNumeric(numeric[id])
-      if (base === null) continue
+      const base = Number(numeric[id])
       const meta = byId[id]
       const bounds = driverBounds(base, domainById[id])
       drivers.push({
```

## 修复关联

- `packages/bizsim-pack/src/client/contract/what-if-calc.ts` (`niceStep`, `extractWhatIfDrivers`)
- 来源：Round 7 Hunter #4（RE-51 Gate 02 强转审计）。
