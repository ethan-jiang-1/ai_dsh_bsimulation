---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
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
