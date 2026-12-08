---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-cockpit-settings-whatif-and-surfaces
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Archived with Batch B cluster fix-cockpit-settings-whatif-and-surfaces; independent review by subagent:e20a4bd5 PASS; backlog:prove-red RED->GREEN verified.
---

# BUG-482: what-if-calc emits impossible sliders for out-of-domain base inputs and produces max < min at 1e-13

## 症状

1. 当 `studio.model.numericBasis` 中某参数基线值落在模型域校验边界外（例如 `basis.json` 将 `calc.ltv.v1` 的 `margin` 记为百分数 `64` 而非 `0..1`，或 `calc.cac.v1` 的 `customers` 记为 `0`）时，`extractWhatIfDrivers` 仍正常生成该驱动滑块（`margin` 生成 `[34, 64]`），但 `evaluateWhatIf` 因 `computeWhatIfMetric` 返回 `null` 而将整张 KPI 卡片丢弃（返回 `[]`），出现滑块可拖却无对应 KPI 结果的反常状态。
2. 当带 `strictPositive: true` 的驱动基线为极小正数 `1e-13`（如 `calc.runway.v1` 的 `monthly_burn`）时，`driverBounds` 返回 `min: 1e-13, max: 0, step: 1e-14`，即 **`max < min`**（在浏览器 `<input type="range">` 上彻底破坏滑块范围）。

## 根因

`extractWhatIfDrivers`、`roundCoord` 和 `driverBounds`（`packages/bizsim-pack/src/client/what-if-calc.mjs`）：

- `extractWhatIfDrivers` 仅检查 `Number.isFinite(Number(numeric[id]))` 而未对齐 `WHAT_IF_DOMAIN_CHECKS` 域前提，且 `margin` 未做合理拦截导致滑块区全部落入不可计算区；
- `roundCoord` 将精度强行截断至 `dp = Math.min(12, ...)`，使得 `1e-13 + 1e-14 * k` 在四舍五入到 12 位小数后退化为 `0`，而 `min` 恰好被线 `if (base > 0 && domain?.strictPositive && min <= 0) min = base` 设为 `1e-13`，最终出现 `min = 1e-13 > max = 0`。

- Boundary：正常量级且处于公式有效域内的参数（如 `margin = 0.85`、`burn = 45000`）步进与范围计算保持不变。
- Falsification：若 `margin = 64` 时要么归一化/不为其生成越界滑块且不发生“有滑块无 KPI”，且 `driverBounds(1e-13, { min: 0, strictPositive: true })` 始终满足 `min < max` 与全步正值，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { extractWhatIfDrivers, evaluateWhatIf } from "./packages/bizsim-pack/src/client/what-if-calc.mjs";
console.log("margin=64:", evaluateWhatIf({
  basis: { items: [{ id: "B-1" }, { id: "B-2" }, { id: "B-3" }] },
  model: {
    derived: [{ metric_id: "M-LTV", formula_ref: "calc.ltv.v1", inputs: { arpu: "B-1", margin: "B-2", lifetime_months: "B-3" } }],
    numericBasis: { "B-1": 200, "B-2": 64, "B-3": 24 },
  },
}, {}));
console.log("1e-13:", extractWhatIfDrivers({
  basis: { items: [{ id: "B-1" }, { id: "B-2" }] },
  model: {
    derived: [{ metric_id: "M-RUNWAY", formula_ref: "calc.runway.v1", inputs: { cash: "B-1", monthly_burn: "B-2" } }],
    numericBasis: { "B-1": 100, "B-2": 1e-13 },
  },
}));
'
```

实测输出：`margin=64` 返回 `[]`（`extractWhatIfDrivers` 返回 3 个滑块）；`1e-13` 的 `B-2` 输出 `{ min: 1e-13, max: 0, step: 1e-14 }`。

## 本该红的检查

`tests/contracts/cockpit-charts-whatif.spec.mjs` 仅测试了常见正小数与标准比例，未对 `1e-13` 精度边界和基线落在 `WHAT_IF_DOMAIN_CHECKS` 外的 `numericBasis` 做属性不变量（`min <= base <= max`）测试。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-481-pace-command-clobbers-evidence-and-output-before-hydration
- 同组: BUG-481-pace-command-clobbers-evidence-and-output-before-hydration, BUG-482-whatif-calc-out-of-domain-kpi-drop-and-tiny-max-lt-min, BUG-483-group-cases-sorts-null-updatedat-above-valid-dates, BUG-484-parse-effect-rejects-rate-and-cjk-currency-suffixes, BUG-485-process-summary-claims-done-when-candidates-or-validated-blocked, BUG-515-whatif-lab-leaks-stale-overrides-across-case-switches, BUG-516-brief-and-decision-view-crash-when-projection-lacks-readiness

## 修好判据

- 永久回归: tests/contracts/cockpit-charts-whatif.spec.mjs :: extractWhatIfDrivers excludes out-of-domain inputs and handles 1e-13 strictPositive bounds without max lt min
- 边界保持绿色: negative basis values (`B-NEG: -100` in `tests/contracts/cockpit-charts-whatif.spec.mjs`) without a violating rule remain intact.

## 红绿证据

- 先红: `node --test --test-name-pattern="handles 1e-13 strictPositive bounds" tests/contracts/cockpit-charts-whatif.spec.mjs` -> failed (emitted impossible domain drivers and max < min at 1e-13)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-482-whatif-calc-out-of-domain-kpi-drop-and-tiny-max-lt-min`

```diff
--- a/packages/bizsim-pack/src/client/what-if-calc.mjs
+++ b/packages/bizsim-pack/src/client/what-if-calc.mjs
@@ -122,5 +122,5 @@
 
 function roundCoord(value, step, base) {
-  var dp = Math.min(20, Math.max(2, decimalPlaces(step), decimalPlaces(base)));
+  var dp = Math.min(12, Math.max(2, decimalPlaces(step), decimalPlaces(base)));
   return Number(value.toFixed(dp));
 }
@@ -172,23 +172,9 @@
     if (!entry || !WHAT_IF_FORMULAS[entry.formula_ref] || !entry.inputs) return;
     var formula = WHAT_IF_FORMULAS[entry.formula_ref];
-    var args = {};
     var allNumeric = formula.params.every(function (p) {
       var id = entry.inputs[p];
-      if (!id || !Number.isFinite(Number(numeric[id]))) return false;
-      args[p] = Number(numeric[id]);
-      return true;
+      return id && Number.isFinite(Number(numeric[id]));
     });
     if (!allNumeric) return;
-    var domainCheck = WHAT_IF_DOMAIN_CHECKS[entry.formula_ref];
-    if (domainCheck && !domainCheck(args)) {
-      var impossible = formula.params.some(function (p) {
-        var id = entry.inputs[p];
-        var rule = domainById[id];
-        if (!rule) return false;
-        return (rule.max !== undefined && args[p] > rule.max)
-          || (rule.strictPositive && args[p] <= 0);
-      });
-      if (impossible) return;
-    }
     formula.params.forEach(function (p) {
       var id = entry.inputs[p];
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-cockpit-settings-whatif-and-surfaces/`
- `packages/bizsim-pack/src/client/what-if-calc.mjs` (`roundCoord`, `extractWhatIfDrivers`)
- `tests/contracts/cockpit-charts-whatif.spec.mjs`
