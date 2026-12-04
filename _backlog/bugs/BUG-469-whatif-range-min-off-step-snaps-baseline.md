---
status: 调查中
opened: 2026-12-04
severity: P2
fix: none
family: none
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
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
