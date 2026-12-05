---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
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

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（`studio.mjs` 与 `what-if-calc.mjs` 复刻/复用 `validateMetricUnits` 守卫，负基准不挂空滑块，`margin = 0` 使用合法小数步长）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/cockpit/studio.mjs`
- `packages/bizsim-pack/src/client/what-if-calc.mjs`
- `packages/bizsim-pack/src/lib/calc.mjs`
- `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`
