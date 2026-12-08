---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-studio-whatif-and-tornado-math
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:82846819-dc36-490c-ae74-050fe5e703d1
review_note: backlog:prove-red BUG-469 RED then GREEN; archived in 2026-12-04-fix-studio-whatif-and-tornado-math
---

# BUG-469: WhatIfLab driverBounds min/step misalignment causes HTML5 range input to snap away from baseline and prevents returning to base

## 症状

在 headless Chromium 中渲染真实 `WhatIfLab` 组件（`DecisionView` 内）时，基线值 `Monthly burn = 45000 EUR`（`B-002`）与 `Monthly ARPU = 232 EUR`（`B-004`）在页面首次挂载后，HTML `<input type="range">` 滑块的 DOM `value` 即被浏览器静默吸附偏离基线：

- `B-002`（标题显示 `45000 EUR`）：`<input min="22500" max="67500" step="1000" value="45000">` 在 Chromium 中实际 `input.value === "45500"`（`22500 + 23 * 1000`）。
- `B-004`（标题显示 `232 EUR`）：`<input min="116" max="348" step="25" value="232">` 在 Chromium 中实际 `input.value === "241"`（`116 + 5 * 25`）。

滑块拇指位置与上方显示的基线数值不一致，且用户在拖动任意一次后无法再将滑块拖回原始基线 `45000` 或 `232`（只能停在 `44500`/`45500` 或 `216`/`241`）。

## 根因

`driverBounds`（`packages/bizsim-pack/src/client/what-if-calc.mjs`）直接用 `min = base - abs * 0.5`、`step = niceStep(abs)` 构造 `<input type="range">` 的 `min`/`max`/`step` 属性，没有保证 `(base - min) % step === 0`（或将 `min`/`max` 对齐为 `base - k * step`）。HTML5 `<input type="range">` 规范以 `min` 作为步进基准点强制将 `value` 吸附到 `min + k * step`，当 `(base * 0.5)` 不是 `step` 的整数倍时，任何非整倍基线值在 `WhatIfLab`（`packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`）挂载即偏离并脱离可达步进网格。

- Boundary：不改变 `computeWhatIfMetric` 的闭式公式、数值基线值 `base` 本身，也不放开已对齐步长值（如 `600000`、`120`）的正常取整精度。
- Falsification：若在 real browser 中挂载 `WhatIfLab` 后，`base=232` 对应 `<input type="range">` 的 `input.value` 仍等于 `"232"` 且 `(Number(value) - Number(min)) % Number(step) === 0`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { extractWhatIfDrivers } from "./packages/bizsim-pack/src/client/what-if-calc.mjs";
const studio = {
  basis: { items: [{ id: "B-002", label: "Monthly burn", unit: "EUR" }, { id: "B-004", label: "Monthly ARPU", unit: "EUR" }] },
  model: {
    derived: [
      { metric_id: "M-RUNWAY", formula_ref: "calc.runway.v1", inputs: { cash: "B-001", monthly_burn: "B-002" } },
      { metric_id: "M-REV", formula_ref: "calc.revenue.v1", inputs: { customers: "B-003", arpu: "B-004" } },
    ],
    numericBasis: { "B-001": 600000, "B-002": 45000, "B-003": 120, "B-004": 232 },
  },
};
for (const d of extractWhatIfDrivers(studio)) {
  const steps = (d.base - d.min) / d.step;
  console.log(d.id, d, "stepsFromMin=", steps, "isExact=", Number.isInteger(steps));
}
'
```

真实 Chromium headless 实测：`<input type="range" data-driver="B-002">` 报告 `value="45500"`（`min="22500", step="1000"`）；`<input type="range" data-driver="B-004">` 报告 `value="241"`（`min="116", step="25"`）。

## 本该红的检查

`tests/contracts/cockpit-studio.spec.mjs` 仅使用 Node 虚拟 DOM 检查 `<input type="range">` 属性是否存在，未校验 `(base - min) / step` 为整数，也未在真实浏览器 DOM 中检查 `<input type="range">` 的 `element.value` 是否保持等于 `base`。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: Decision Studio 的参数滑块范围、步进网格及敏感度龙卷风图数值解析必须与五公式闭式计算器及量纲语义严格一致。
- 同组: BUG-439

## 修好判据

- 永久回归: tests/contracts/cockpit-charts-whatif.spec.mjs :: WhatIf driverBounds aligns min and max on an exact step grid containing base
- 边界保持绿色: `base` 值本身及 `computeWhatIfMetric` 闭式结果不变；`600000`、`120` 等原有对齐值及零/负测试基线保持有效范围。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="WhatIf driverBounds aligns min and max on an exact step grid containing base" tests/contracts/cockpit-charts-whatif.spec.mjs` -> AssertionError (`driver B-002 base=45000 is off HTML5 step grid (min=22500, step=1000, steps=22.5)`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-469-whatif-range-min-off-step-snaps-baseline`（反向补丁见下）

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

- 代码: `packages/bizsim-pack/src/client/what-if-calc.mjs` (`driverBounds` 对齐 `base ± k * step`), `packages/bizsim-pack/client/client.js`
- 回归测试: `tests/contracts/cockpit-charts-whatif.spec.mjs`
- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-studio-whatif-and-tornado-math/` (commit `3d135c58`)
- 同类位置检查: 客户端仅 `WhatIfLab` 渲染 `<input type="range">` 滑块。
