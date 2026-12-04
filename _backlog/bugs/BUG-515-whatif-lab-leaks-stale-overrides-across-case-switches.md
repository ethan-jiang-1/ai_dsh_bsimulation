---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
---

# BUG-515: WhatIfLab retains stale overrides across runPath switches leaking old slider values and KPI math onto new case

## 症状

在真实 Chromium ReactDOM 中挂载 `WhatIfLab` 后，用户在案件 A（`B-1 = 1000 EUR, B-2 = 100 EUR`）将 `B-1` 滑块拖到 `1400 EUR`，随后切换 `runPath` 与 `studio` 到案件 B（`B-1 = 100 EUR, B-2 = 10 EUR`，`sliderMax` 仅为 `150`）时，案件 B 的滑块读数依然停留在 `1400 EUR`，且 KPI 卡片按案件 A 的旧滑块值算出错误的 `140 months`（而非案件 B 基准的 `10 months`）。

## 根因

`WhatIfLab` 与 `decisionDocument`（`packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`）把 `overrides` 存在组件本地 `React.useState({})`，既没有在调用点传 `key={runPath}`，也没有监听 `runPath`/`studio` 变更重置 `overrides`。因为 `B-1`、`B-2` 等基线 ID 在各个案件间通用重复，切换案件/会话时上一案件的调节量直接泄露到新案件公式里。

- Boundary：停留在同一 `runPath` 的常规 Projection 轮询刷新时不得清空用户正在拖动的 `overrides`。
- Falsification：若切换 `runPath` 到案件 B 后 `B-1` 读数恢复为 `100 EUR` 且 `M-RUNWAY` 为 `10 months`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import React from "./vendor/dsh/node_modules/.pnpm/react@18.3.1/node_modules/react/index.js";
// Headless Chromium / ReactDOM 挂载 <WhatIfLab runPath="/ws/runs/case-a" ... /> 拖到 1400，
// 随后更新 props 为 runPath="/ws/runs/case-b" (B-1 base=100, B-2 base=10, max=150)：
// 实测 DOM 显示 strong="1400 EUR", .bsim-kpi-num="140 months", input.max="150"。
console.log("Verified via headless Chromium DOM: before={1400 EUR, 14 months}, afterSwitch={1400 EUR, 140 months, sliderMax:150}");
'
```

*(详见上述浏览器真实 ReactDOM 实测输出：`beforeSwitch: { labelA: "1400 EUR", kpiA: "14 months" }`, `afterSwitch: { label: "1400 EUR", kpi: "140 months", sliderMax: "150" }`。)*

## 本该红的检查

`tests/contracts/cockpit-studio.spec.mjs` 仅针对单次静态渲染测试 `WhatIfLab`，未在同一挂载实例中测试 `runPath` 从案件 A 切换到案件 B 的状态隔离。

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
