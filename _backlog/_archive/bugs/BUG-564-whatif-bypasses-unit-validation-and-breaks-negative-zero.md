---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-decision-studio-and-confidence-contracts
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:00a1ca8e-2903-4d5a-9ba7-733bf09f5915
review_note: backlog:prove-red BUG-564-whatif-bypasses-unit-validation-and-breaks-negative-zero RED -> GREEN; subagent:00a1ca8e PASS
---

# BUG-564: What-If 试算器与 studio 投影绕过单位校验导致指标误差达 12x–1000x，且负基准/零毛利率滑块失效

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Decision Studio renders evidence visuals, provenance hover, and read-only What-If"）与 `what-if-calc.mjs`（"Isomorphic closed calculator mirroring `packages/bizsim-pack/src/lib/calc.mjs`"）要求本地 What-If 试算器与封闭计算器 `calc.mjs` 保持同构一致，不得向决策者呈现数量级或币种错乱的试算结果，也不得挂出无法产出任何 KPI 的空滑块。
- **实际观察**（核对 `packages/bizsim-pack/src/cockpit/studio.mjs:164-226`、`what-if-calc.mjs:47-246` 与 `lib/calc.mjs:129-165`，并在真实 `case-rich` `/bizsim/projection?detail=studio` 及合成输入上双重校验）：
  1. **绕过 `validateMetricUnits` 导致 12x–1000x 静默错算**：
     - 真实 `case-rich`：`B-001` 单位为 `EUR/seat/year`，绑到 `calc.runway.v1` 的 `monthly_burn`；`calc.mjs` 的 `computeMetric` 拒绝报错 `monthly_burn unit "EUR/seat/year" is not monthly`，但 `studio.mjs` 与 `WhatIfLab` 照常产出 `M1 = 1 months ±0`（且分子分母均为 `B-001`，拖滑块永远不变）。
     - `cash = 500 kEUR` / `monthly_burn = 50000 EUR/month`（`calc.runway.v1`）：`calc.mjs` 拒绝 `mismatched input unit scales: cash (K) vs monthly_burn (base)`，`WhatIfLab` 却静默显示 `0.01 months`（**低估 1000 倍**）。
     - `arpu = 1200 USD/year` × `margin = 0.7` × `lifetime_months = 24`（`calc.ltv.v1`）：`calc.mjs` 拒绝 `requires arpu in base EUR`，`WhatIfLab` 却静默显示 `20160 EUR`（**高估 12 倍且错换币种**）。
  2. **负基准值（如 `cash = -50000`）挂出滑块但 0 个 KPI**：`extractWhatIfDrivers` 返回 2 个滑块（`min: -75000, max: -25000`）并挂载 `WhatIfLab`，而 `evaluateWhatIf` 因域校验失败返回 `[]`（页面显示空 KPI 区、拖动滑块毫无变化、点击「带参数回对话追问」生成空指标草稿）。
  3. **零毛利率（`margin = 0`）滑块步长锁死为 `step = 1`**：`niceStep(0)` 返回 `1`，导致 `margin` 滑块只能取 `0` 或 `1`（0% 或 100%），无法试算 0.1–0.9 的常见毛利率。

## 根因

- **Trigger**：案件 `scenarios/model.json` 含单位不匹配的派生指标、负基准参数或 `margin = 0` 基准参数时打开 Decision Studio `WhatIfLab`。
- **Mechanism**：
  1. `cockpit/studio.mjs`（`readModel`）虽导入了 `lib/calc.mjs`，却未像 `computeMetric` 一样对每个派生指标调用 `validateMetricUnits(formulaRef, inputUnits)` 过滤/报错；`what-if-calc.mjs` 也完全缺失单位一致性校验。
  2. `what-if-calc.mjs`（`extractWhatIfDrivers`）的 `impossible` 判据只检查了 `rule.max` 与 `rule.strictPositive`，漏检了 `rule.min !== undefined && args[p] < rule.min`，导致负值参数通过提取却被 `evaluateWhatIf` 静默丢弃。
  3. `what-if-calc.mjs`（`niceStep` / `driverBounds`）对 `abs === 0` 一律返回 `step = 1`，未考虑 `domain.max === 1` 的比例型参数。
- **Boundary**：单位合法且参数在定义域内的 5 个封闭公式派生指标必须继续正常渲染滑块与精确 KPI，并与 `lib/calc.mjs` 输出逐位一致。
- **Falsifier**：分别传入单位不匹配（`kEUR` vs `EUR/month`、`USD/year`）、负基准 `cash = -50000`、`margin = 0` 给 `readModel` / `extractWhatIfDrivers` / `evaluateWhatIf`：修复前分别产出 1000x/12x 错数、有滑块无 KPI、`step = 1`；修复后单位不匹配指标被拒绝（并记录到错误而非展示错误 KPI）、负基准不挂空滑块、`margin = 0` 使用细粒度步长（如 `0.05`）。

## 复现

1. 请求运行中 dev GUI 的 `GET /bizsim/projection?run=<workspace>/runs/case-rich&detail=studio`，观察 `B-001` 单位为 `EUR/seat/year` 却仍导出 `calc.runway.v1`（对比 `computeMetric` 抛错）。
2. 在 Node 中对 `extractWhatIfDrivers` 与 `evaluateWhatIf` 传入：
   - `{ derived: [{ metric_id: 'M_RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' } }], numericBasis: { 'B-1': 500, 'B-2': 50000 } }`（`B-1` 单位 `kEUR`，`B-2` 单位 `EUR/month`）→ 输出 `0.01 months`。
   - 负基准 `cash: -50000` → `extractWhatIfDrivers` 返回 2 个驱动项，`evaluateWhatIf` 返回 `[]`。
   - `margin: 0` → 滑块 `{ min: 0, max: 1, step: 1 }`。

## 本该红的检查

- **断言 / 空间缺口**：`tests/contracts/cockpit-studio*.spec.mjs` 未对齐 `lib/calc.mjs` 的 `validateMetricUnits` 契约，也未覆盖负基准值与 `margin = 0` 边界。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md`（Decision Studio renders evidence visuals, provenance hover, and read-only What-If）与 `openspec/rejected/artifacts.md`（`R-033` checked: fail closed on mismatched units without rescaling）
- 同组: `BUG-559`, `BUG-560`, `BUG-565`, `BUG-569`, `BUG-572`
- 说明: 同属 Decision Studio / What-If 数据保真度与域校验修复簇（`fix-decision-studio-and-confidence-contracts`）。

## 修好判据

- 永久回归: tests/contracts/cockpit-charts-whatif.spec.mjs :: BUG-564: studio.mjs and what-if-calc refuse mismatched units, exclude negative rule.min baselines, and keep decimal steps for margin=0

## 红绿证据

- 先红: AssertionError: extractWhatIfDrivers returned mismatched-unit sliders instead of [], buildStudioDetail failed to reject mismatched kEUR vs EUR/month
- 后绿: tests/contracts/cockpit-charts-whatif.spec.mjs + tests/contracts/cockpit-studio.spec.mjs :: BUG-564 PASS
- 变异: `pnpm backlog:prove-red BUG-564-whatif-bypasses-unit-validation-and-breaks-negative-zero`

```diff
diff --git b/packages/bizsim-pack/src/client/what-if-calc.mjs a/packages/bizsim-pack/src/client/what-if-calc.mjs
index b5dc4a9c..cae41062 100644
--- b/packages/bizsim-pack/src/client/what-if-calc.mjs
+++ a/packages/bizsim-pack/src/client/what-if-calc.mjs
@@ -84,95 +84,6 @@ var DRIVER_DOMAIN_RULES = {
   'calc.human_efficiency.v1:headcount': { min: 0, strictPositive: true },
 };
 
-/** @type {Array<[string, RegExp]>} */
-var UNIT_CURRENCY = [
-  ['EUR', /\bEUR\b|€|\u6b27\u5143/i],
-  ['JPY', /\bJPY\b|\u65e5\u5143/i],
-  ['USD', /\bUSD\b|\$|\u7f8e\u5143/i],
-  ['GBP', /\bGBP\b|£|\u82f1\u9551/i],
-  ['HKD', /\bHKD\b|\u6e2f\u5e01|\u6e2f\u5143/i],
-  ['SGD', /\bSGD\b|\u65b0\u5143/i],
-  ['CHF', /\bCHF\b/i],
-  ['CNY', /\b(?:CNY|RMB)\b|\u4eba\u6c11\u5e01|(?<![\u7f8e\u6b27\u65e5\u6e2f\u82f1\u52a0\u6fb3\u65b0\u97e9\u53f0])\u5143/i],
-];
-
-/** @type {Array<[string, RegExp]>} */
-var UNIT_SCALE = [
-  ['yi', /\u4ebf/],
-  ['wan', /\u4e07/],
-  ['B', /(?:^|[\s0-9$€£¥])B(?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[bB][nN]|[bB]illion)\b|\u5341\u4ebf/],
-  ['M', /(?:^|[\s0-9$€£¥])(?:M|m(?=\s*(?:EUR|USD|CNY|RMB|JPY|GBP|HKD|\$|€|¥)))(?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[mM][nN]|[mM]illion)\b|\u767e\u4e07/],
-  ['K', /(?:^|[\s0-9$€£¥])[kK](?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[tT]housand)\b|\u5343/],
-];
-
-var UNIT_MONEY_PIN = {
-  'calc.human_efficiency.v1': ['revenue', 'CNY'],
-  'calc.revenue.v1': ['arpu', 'EUR'],
-  'calc.cac.v1': ['spend', 'EUR'],
-  'calc.ltv.v1': ['arpu', 'EUR'],
-};
-
-var UNIT_COUNT_PIN = {
-  'calc.human_efficiency.v1': 'headcount',
-  'calc.revenue.v1': 'customers',
-  'calc.cac.v1': 'customers',
-};
-
-function parseUnitSpecClient(raw) {
-  var text = typeof raw === 'string' ? raw.trim() : '';
-  if (!text) return { raw: '', currency: null, scale: 'base', period: null };
-  var curMatch = UNIT_CURRENCY.find(function (pair) { return pair[1].test(text); });
-  var scaleMatch = UNIT_SCALE.find(function (pair) { return pair[1].test(text); });
-  var period = null;
-  if (/\/\s*(?:year|yr)\b|\b(?:year|annual)\b|(?:\/|\u6bcf)\s*\u5e74/i.test(text)) period = 'year';
-  else if (/\/\s*(?:quarter|qtr)\b|(?:\/|\u6bcf)\s*\u5b63/i.test(text)) period = 'quarter';
-  else if (/\/\s*(?:week|wk)\b|\bweek\b|(?:\/|\u6bcf)\s*\u5468/i.test(text)) period = 'week';
-  else if (/\/\s*(?:day|d)\b|\b(?:day|daily)\b|(?:\/|\u6bcf)\s*[\u65e5\u5929]/i.test(text)) period = 'day';
-  else if (/\/\s*(?:month|mo)\b|\bmonth\b|(?:\/|\u6bcf)\s*\u6708/i.test(text)) period = 'month';
-  return { raw: text, currency: curMatch ? curMatch[0] : null, scale: scaleMatch ? scaleMatch[0] : 'base', period: period };
-}
-
-function isValidWhatIfUnits(formulaRef, entry, byId) {
-  var formula = WHAT_IF_FORMULAS[formulaRef];
-  if (!formula || !entry || !entry.inputs) return false;
-  var inputUnits = {};
-  formula.params.forEach(function (p) {
-    var item = byId[entry.inputs[p]];
-    inputUnits[p] = item && item.unit ? item.unit : '';
-  });
-  if (formulaRef === 'calc.runway.v1') {
-    var cash = parseUnitSpecClient(inputUnits.cash);
-    var burn = parseUnitSpecClient(inputUnits.monthly_burn);
-    if (cash.currency && burn.currency && cash.currency !== burn.currency) return false;
-    if (cash.raw && burn.raw && cash.scale !== burn.scale) return false;
-    if (burn.period && burn.period !== 'month') return false;
-    return true;
-  }
-  var pinned = UNIT_MONEY_PIN[formulaRef];
-  if (pinned) {
-    var spec = parseUnitSpecClient(inputUnits[pinned[0]]);
-    if (spec.raw) {
-      if ((spec.currency && spec.currency !== pinned[1]) || spec.scale !== 'base') return false;
-      if (formulaRef === 'calc.ltv.v1' && spec.period && spec.period !== 'month') return false;
-    }
-  }
-  var countParam = UNIT_COUNT_PIN[formulaRef];
-  if (countParam) {
-    var countSpec = parseUnitSpecClient(inputUnits[countParam]);
-    if (countSpec.raw && countSpec.scale !== 'base') return false;
-  }
-  return true;
-}
-
-function indexBasisItems(studio) {
-  var items = studio && studio.basis && Array.isArray(studio.basis.items) ? studio.basis.items : [];
-  var byId = {};
-  items.forEach(function (item) {
-    if (item && item.id) byId[item.id] = item;
-  });
-  return byId;
-}
-
 function mergeDomainConstraint(existing, rule) {
   var next = existing ? { min: existing.min, max: existing.max, strictPositive: existing.strictPositive } : {};
   if (rule.min !== undefined) next.min = next.min !== undefined ? Math.max(next.min, rule.min) : rule.min;
@@ -216,9 +127,8 @@ function roundCoord(value, step, base) {
 
 function driverBounds(base, domain) {
   var abs = Math.abs(base);
-  var unitInterval = abs === 0 && domain && domain.min !== undefined && domain.max !== undefined && domain.max - domain.min <= 1;
-  var span = abs > 0 ? abs * 0.5 : (unitInterval ? domain.max - domain.min : 10);
-  var step = unitInterval ? 0.05 : niceStep(abs);
+  var span = abs > 0 ? abs * 0.5 : 10;
+  var step = niceStep(abs);
   var domainMin = domain && domain.min !== undefined ? domain.min : 0;
   var lowLimit = base >= 0 ? domainMin : -Infinity;
   var highLimit = domain && domain.max !== undefined ? domain.max : Infinity;
@@ -242,11 +152,14 @@ function driverBounds(base, domain) {
 export function extractWhatIfDrivers(studio) {
   if (!studio || !studio.model || !Array.isArray(studio.model.derived) || !studio.model.numericBasis) return [];
   var numeric = studio.model.numericBasis;
-  var byId = indexBasisItems(studio);
+  var items = studio.basis && Array.isArray(studio.basis.items) ? studio.basis.items : [];
+  var byId = {};
+  items.forEach(function (item) {
+    if (item && item.id) byId[item.id] = item;
+  });
   var domainById = {};
   studio.model.derived.forEach(function (entry) {
     if (!entry || !WHAT_IF_FORMULAS[entry.formula_ref] || !entry.inputs) return;
-    if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) return;
     WHAT_IF_FORMULAS[entry.formula_ref].params.forEach(function (p) {
       var id = entry.inputs[p];
       var rule = DRIVER_DOMAIN_RULES[entry.formula_ref + ':' + p];
@@ -257,7 +170,6 @@ export function extractWhatIfDrivers(studio) {
   var drivers = [];
   studio.model.derived.forEach(function (entry) {
     if (!entry || !WHAT_IF_FORMULAS[entry.formula_ref] || !entry.inputs) return;
-    if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) return;
     var formula = WHAT_IF_FORMULAS[entry.formula_ref];
     var args = {};
     var allNumeric = formula.params.every(function (p) {
@@ -273,8 +185,7 @@ export function extractWhatIfDrivers(studio) {
         var id = entry.inputs[p];
         var rule = domainById[id];
         if (!rule) return false;
-        return (rule.min !== undefined && args[p] < rule.min)
-          || (rule.max !== undefined && args[p] > rule.max)
+        return (rule.max !== undefined && args[p] > rule.max)
           || (rule.strictPositive && args[p] <= 0);
       });
       if (impossible) return;
@@ -305,11 +216,9 @@ export function evaluateWhatIf(studio, overrides) {
   if (!studio || !studio.model || !Array.isArray(studio.model.derived) || !studio.model.numericBasis) return [];
   var baseValues = studio.model.numericBasis;
   var nextValues = Object.assign({}, baseValues, overrides || {});
-  var byId = indexBasisItems(studio);
   var out = [];
   studio.model.derived.forEach(function (entry) {
     if (!entry || !WHAT_IF_FORMULAS[entry.formula_ref] || !entry.inputs) return;
-    if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) return;
     var formula = WHAT_IF_FORMULAS[entry.formula_ref];
     var baseArgs = {};
     var curArgs = {};
diff --git b/packages/bizsim-pack/src/cockpit/studio.mjs a/packages/bizsim-pack/src/cockpit/studio.mjs
index b1938286..26c727c7 100644
--- b/packages/bizsim-pack/src/cockpit/studio.mjs
+++ a/packages/bizsim-pack/src/cockpit/studio.mjs
@@ -1,5 +1,5 @@
 import path from 'node:path';
-import { FORMULAS, parseStrictNumeric, validateMetricUnits } from '../lib/calc.mjs';
+import { FORMULAS, parseStrictNumeric } from '../lib/calc.mjs';
 import { panelVerdictClass } from '../lib/gates/panel.mjs';
 import { columnIndex, sectionTable } from '../lib/md.mjs';
 import { caseFiles, isArtifactReadError, readJsonObject } from '../lib/read.mjs';
@@ -99,16 +99,15 @@ function basisTableMeta(runDir, errors) {
 function readBasis(runDir, errors) {
   const empty = { counts: { total: 0, usable: 0, conditional: 0, missing: 0, conflicting: 0 }, items: [], truncated: false };
   const res = readJsonObject(runDir, 'basis/basis.json');
-  if (res.status === 'absent') return { basis: empty, numericBasis: {}, unitMap: {} };
+  if (res.status === 'absent') return { basis: empty, numericBasis: {} };
   if (!res.ok) {
     errors.push(`basis/basis.json: ${res.error.message}`);
-    return { basis: empty, numericBasis: {}, unitMap: {} };
+    return { basis: empty, numericBasis: {} };
   }
   const rawItems = Array.isArray(res.value.items) ? res.value.items : [];
   const meta = basisTableMeta(runDir, errors);
   const counts = basisCounts(rawItems) || empty.counts;
   const numericBasis = {};
-  const unitMap = {};
   const items = [];
   for (const raw of rawItems) {
     if (!raw || typeof raw !== 'object' || typeof raw.basis_id !== 'string') continue;
@@ -118,14 +117,13 @@ function readBasis(runDir, errors) {
     const valStr = clip(raw.value ?? md.value ?? '', 64);
     const num = parseStrictNumeric(raw.value ?? md.value);
     if (num !== null) numericBasis[id] = num;
-    unitMap[id] = clip(raw.unit ?? md.unit ?? '', 32);
     if (items.length < CAPS.basis) {
       items.push({
         id,
         label: deriveBasisLabel(raw, md, id),
         role: clip(raw.role ?? '', 48),
         value: valStr,
-        unit: unitMap[id],
+        unit: clip(raw.unit ?? md.unit ?? '', 32),
         scope: clip(raw.time_scope ?? raw.scope ?? md.scope ?? '', 64),
         materiality: clip(raw.materiality ?? '', 48),
         status: clip(raw.status ?? '', 32),
@@ -137,7 +135,6 @@ function readBasis(runDir, errors) {
   return {
     basis: { counts, items, truncated: rawItems.length > CAPS.basis },
     numericBasis,
-    unitMap,
   };
 }
 
@@ -164,7 +161,7 @@ function readSources(runDir, errors) {
   return out;
 }
 
-function readModel(runDir, numericBasis, unitMap, errors) {
+function readModel(runDir, numericBasis, errors) {
   const res = readJsonObject(runDir, 'scenarios/model.json');
   if (res.status === 'absent') return { derived: [], numericBasis: {} };
   if (!res.ok) {
@@ -203,7 +200,6 @@ function readModel(runDir, numericBasis, unitMap, errors) {
     const inputs = entry.inputs;
     if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)) continue;
     const mapped = {};
-    const inputUnits = {};
     let validInputs = true;
     for (const param of formula.params) {
       const refId = clip(inputs[param] ?? '', 48);
@@ -212,18 +208,9 @@ function readModel(runDir, numericBasis, unitMap, errors) {
         break;
       }
       mapped[param] = refId;
-      inputUnits[param] = unitMap[refId] ?? '';
-    }
-    if (!validInputs) continue;
-    try {
-      validateMetricUnits(formulaRef, inputUnits);
-    } catch (error) {
-      errors.push(`scenarios/model.json ${metricId || formulaRef}: ${error.message}`);
-      continue;
-    }
-    for (const refId of Object.values(mapped)) {
       referencedNumeric[refId] = numericBasis[refId];
     }
+    if (!validInputs) continue;
     const outputNum = parseStrictNumeric(entry.output);
     derived.push({
       metric_id: metricId || formulaRef,
@@ -330,9 +317,9 @@ function readCriteria(runDir, errors) {
 /** Read-only bounded studio projection (`bizsim-studio/1`); never writes state. */
 export function buildStudioDetail(runDir, _state = null) {
   const errors = [];
-  const { basis, numericBasis, unitMap } = readBasis(runDir, errors);
+  const { basis, numericBasis } = readBasis(runDir, errors);
   const sources = readSources(runDir, errors);
-  const model = readModel(runDir, numericBasis, unitMap, errors);
+  const model = readModel(runDir, numericBasis, errors);
   const scenarios = readScenarios(runDir, errors);
   const verdicts = readVerdicts(runDir, errors);
   const criteria = readCriteria(runDir, errors);
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/studio.mjs`
- `packages/bizsim-pack/src/client/what-if-calc.mjs`
- `packages/bizsim-pack/src/lib/calc.mjs`
- `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`
