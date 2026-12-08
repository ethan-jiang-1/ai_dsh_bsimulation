---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-studio-whatif-and-tornado-math
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:82846819-dc36-490c-ae74-050fe5e703d1
review_note: backlog:prove-red BUG-439 RED then GREEN; 14/14 charts/studio + whole-client + verify:fast pass
---

# BUG-439: WhatIfLab slider bounds exceed calc.ltv.v1 margin <= 1 domain and silently drop LTV KPI

## 症状

在 Decision Studio 的只读 What-If 试算面板（`WhatIfLab`）中，当 `calc.ltv.v1` 的基准利润率 `margin` 大于 `0.67`（例如 `base = 0.8`）时，滑块上界为 `1.2`（`0.8 * 1.5`）。用户把滑块拖到 `> 1.0`（如 `1.2`）时，`calc.ltv.v1` 的定义域校验（`margin <= 1`）失败返回 `null`，`evaluateWhatIf` 静默跳过该指标，导致界面上的 **LTV KPI 卡片凭空消失**，无任何提示。

违反契约：
- `openspec/specs/cockpit/ui/spec.md`（Decision Studio 提供与五公式闭式计算器同构的只读 What-If 试算，滑块范围须遵守公式物理定义域）

## 根因

- **Trigger**：`calc.ltv.v1` 的 `margin` 基准值 `> 0.67`（或任何接近边界的参数如 `lifetime_months = 0`、`customers = 1` 等），用户在 `WhatIfLab` 拖动滑块超出公式域。
- **Mechanism**：`packages/bizsim-pack/src/client/what-if-calc.mjs` 中 `driverBounds(base)` 仅按 `[max(0, base * 0.5), base * 1.5]` 计算滑块上下界，未结合公式参数域约束（如 `margin <= 1`、严格正分母 `customers > 0` / `monthly_burn > 0` / `headcount > 0`）；而 `evaluateWhatIf` 在 `computeWhatIfMetric` 返回 `null` 时直接 `return` 丢弃整个 KPI 卡片。
- **Owner**：`packages/bizsim-pack/src/client/what-if-calc.mjs`（`driverBounds`、`extractWhatIfDrivers`、`evaluateWhatIf`）。
- **Boundary**：普通无上界参数（`customers`、`arpu`、`cash`、`spend`、`revenue`）仍保留 ±50% 探索区间；所有公式滑块合法范围内不得出现卡片消失。
- **Falsifier**：构造 `calc.ltv.v1` 含 `margin = 0.8` 的 `studio` 对象，对 `extractWhatIfDrivers` 产出的 `margin` 滑块遍历 `[min, max]` 每个步长，所有点位均须返回有效 KPI 且 `margin.max <= 1`。

## 复现

使用 Node 调用 `extractWhatIfDrivers(studio)` 与 `evaluateWhatIf(studio, { 'B-02': marginDriver.max })`（其中 `B-02` 为 `margin = 0.8`）：
- `marginDriver` 为 `{ min: 0.4, max: 1.2, step: 0.1 }`
- `evaluateWhatIf(studio, { 'B-02': 1.2 })` 返回 `[]`（LTV 卡片消失）。

## 本该红的检查

`tests/contracts/cockpit-documents.spec.mjs` 或 What-If 单测未对滑块全区间 `[min, max]` 与边界基准值（`margin = 0.8` 等）做属性/边界不变量验证。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: Decision Studio 的参数滑块范围、步进网格及敏感度龙卷风图数值解析必须与五公式闭式计算器及量纲语义严格一致。
- 同组: BUG-439, BUG-469, BUG-455
- 不并组: BUG-456/BUG-457/BUG-459（Cases 与文档链接），BUG-435（ExpertRoom 图标）。

## 修好判据

- 永久回归: tests/contracts/cockpit-charts-whatif.spec.mjs :: WhatIf driverBounds respects margin <= 1 and strict-positive denominator domains without dropping KPIs
- 边界保持绿色: 无上界参数（`customers`、`arpu`、`cash`、`spend`、`revenue`）保留 ±50% 试算范围；所有滑块点位 `[min, max]` 均返回有效 KPI。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="WhatIf driverBounds respects margin <= 1 and strict-positive denominator domains without dropping KPIs" tests/contracts/cockpit-charts-whatif.spec.mjs` -> AssertionError (`margin max must be <= 1 (got 1.2)`)
- 后绿: 同一命令 -> pass (`9/9` in `cockpit-charts-whatif.spec.mjs`)
- 变异: `pnpm backlog:prove-red BUG-439-whatif-margin-slider-exceeds-domain-drops-kpi`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/what-if-calc.mjs
+++ b/packages/bizsim-pack/src/client/what-if-calc.mjs
@@ -70,36 +70,9 @@ export function computeWhatIfMetric(formulaRef, values) {
   };
 }
 
-var DRIVER_DOMAIN_RULES = {
-  'calc.revenue.v1:customers': { min: 0 },
-  'calc.revenue.v1:arpu': { min: 0 },
-  'calc.cac.v1:spend': { min: 0 },
-  'calc.cac.v1:customers': { min: 0, strictPositive: true },
-  'calc.ltv.v1:arpu': { min: 0 },
-  'calc.ltv.v1:margin': { min: 0, max: 1 },
-  'calc.ltv.v1:lifetime_months': { min: 0 },
-  'calc.runway.v1:cash': { min: 0 },
-  'calc.runway.v1:monthly_burn': { min: 0, strictPositive: true },
-  'calc.human_efficiency.v1:revenue': { min: 0 },
-  'calc.human_efficiency.v1:headcount': { min: 0, strictPositive: true },
-};
-
-function mergeDomainConstraint(existing, rule) {
-  var next = existing ? { min: existing.min, max: existing.max, strictPositive: existing.strictPositive } : {};
-  if (rule.min !== undefined) next.min = next.min !== undefined ? Math.max(next.min, rule.min) : rule.min;
-  if (rule.max !== undefined) next.max = next.max !== undefined ? Math.min(next.max, rule.max) : rule.max;
-  if (rule.strictPositive) next.strictPositive = true;
-  return next;
-}
-
 function niceStep(base) {
   var abs = Math.abs(base);
   if (abs === 0) return 1;
-  if (abs < 0.05) {
-    var mag = Math.pow(10, Math.floor(Math.log10(abs)) - 1);
-    return abs / mag >= 20 ? Number((mag * 5).toPrecision(1)) : Number(mag.toPrecision(1));
-  }
-  if (abs <= 0.2) return 0.01;
   if (abs <= 2) return 0.1;
   if (abs <= 20) return 0.5;
   if (abs <= 200) return 5;
@@ -109,43 +82,16 @@ function niceStep(base) {
   return 10000;
 }
 
-function decimalPlaces(value) {
-  var s = String(value);
-  var expIdx = s.indexOf('e-');
-  if (expIdx >= 0) {
-    var frac = s.slice(0, expIdx).split('.')[1] || '';
-    return Number(s.slice(expIdx + 2)) + frac.length;
-  }
-  var dot = s.indexOf('.');
-  return dot >= 0 ? s.length - dot - 1 : 0;
-}
-
-function roundCoord(value, step, base) {
-  var dp = Math.min(12, Math.max(2, decimalPlaces(step), decimalPlaces(base)));
-  return Number(value.toFixed(dp));
-}
-
-function driverBounds(base, domain) {
+function driverBounds(base) {
   var abs = Math.abs(base);
   var span = abs > 0 ? abs * 0.5 : 10;
+  var min = base >= 0 ? Math.max(0, base - span) : base - span;
+  var max = base + span;
   var step = niceStep(abs);
-  var domainMin = domain && domain.min !== undefined ? domain.min : 0;
-  var lowLimit = base >= 0 ? domainMin : -Infinity;
-  var highLimit = domain && domain.max !== undefined ? domain.max : Infinity;
-  var maxDownSteps = Number.isFinite(lowLimit) ? Math.floor((base - lowLimit) / step + 1e-9) : Infinity;
-  if (domain && domain.strictPositive && base > 0 && roundCoord(base - maxDownSteps * step, step, base) <= 0) {
-    maxDownSteps = Math.max(0, maxDownSteps - 1);
-  }
-  var maxUpSteps = Number.isFinite(highLimit) ? Math.floor((highLimit - base) / step + 1e-9) : Infinity;
-  var kDown = Math.min(Math.floor(span / step + 1e-9), Math.max(0, maxDownSteps));
-  var kUp = Math.min(Math.ceil(span / step), Math.max(0, maxUpSteps));
-  var min = roundCoord(base - kDown * step, step, base);
-  var max = roundCoord(base + kUp * step, step, base);
-  if (base > 0 && domain && domain.strictPositive && min <= 0) min = base;
-  if (max <= min) {
-    var fallbackUp = Number.isFinite(highLimit) ? Math.floor((highLimit - min) / step + 1e-9) : 4;
-    max = roundCoord(min + step * Math.max(1, Math.min(4, fallbackUp)), step, base);
-  }
+  min = Number(min.toFixed(2));
+  max = Number(max.toFixed(2));
+  if (base > 0 && min === 0) min = step < base ? step : Number((base * 0.1).toFixed(2));
+  if (max <= min) max = min + step * 4;
   return { min: min, max: max, step: step };
 }
 
@@ -157,15 +103,6 @@ export function extractWhatIfDrivers(studio) {
   items.forEach(function (item) {
     if (item && item.id) byId[item.id] = item;
   });
-  var domainById = {};
-  studio.model.derived.forEach(function (entry) {
-    if (!entry || !WHAT_IF_FORMULAS[entry.formula_ref] || !entry.inputs) return;
-    WHAT_IF_FORMULAS[entry.formula_ref].params.forEach(function (p) {
-      var id = entry.inputs[p];
-      var rule = DRIVER_DOMAIN_RULES[entry.formula_ref + ':' + p];
-      if (id && rule) domainById[id] = mergeDomainConstraint(domainById[id], rule);
-    });
-  });
   var seen = {};
   var drivers = [];
   studio.model.derived.forEach(function (entry) {
@@ -182,7 +119,7 @@ export function extractWhatIfDrivers(studio) {
       seen[id] = true;
       var base = Number(numeric[id]);
       var meta = byId[id] || {};
-      var bounds = driverBounds(base, domainById[id]);
+      var bounds = driverBounds(base);
       drivers.push({
         id: id,
         param: p,
```

## 修复关联

- 代码: `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/client/client.js`
- 回归测试: `tests/contracts/cockpit-charts-whatif.spec.mjs`
- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-studio-whatif-and-tornado-math/` (commit `3d135c58`)
- 同类位置检查: `computeWhatIfMetric` 与服务端 `src/lib/calc.mjs` 定义域规则已核对一致。
