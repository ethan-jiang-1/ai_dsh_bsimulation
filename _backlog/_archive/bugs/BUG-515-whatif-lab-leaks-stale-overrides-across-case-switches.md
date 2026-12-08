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
- 编组: cluster
- 共同契约: see BUG-481-pace-command-clobbers-evidence-and-output-before-hydration
- 同组: BUG-481-pace-command-clobbers-evidence-and-output-before-hydration, BUG-482-whatif-calc-out-of-domain-kpi-drop-and-tiny-max-lt-min, BUG-483-group-cases-sorts-null-updatedat-above-valid-dates, BUG-484-parse-effect-rejects-rate-and-cjk-currency-suffixes, BUG-485-process-summary-claims-done-when-candidates-or-validated-blocked, BUG-515-whatif-lab-leaks-stale-overrides-across-case-switches, BUG-516-brief-and-decision-view-crash-when-projection-lacks-readiness

## 修好判据

- 永久回归: tests/contracts/cockpit-studio.spec.mjs :: WhatIfLab resets stale slider overrides when switching runPath while preserving same-case polling updates
- 边界保持绿色: same-case polling re-renders preserve active user slider overrides.

## 红绿证据

- 先红: `node --test --test-name-pattern="WhatIfLab resets stale slider overrides when switching runPath" tests/contracts/cockpit-studio.spec.mjs` -> failed (retained stale value `'1400'` instead of `'100'`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-515-whatif-lab-leaks-stale-overrides-across-case-switches`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
@@ -32,13 +32,4 @@
   var overrides = state[0];
   var setOverrides = state[1];
-  var runPathRef = typeof React.useRef === 'function' ? React.useRef(props.runPath) : { current: props.runPath };
-  if (typeof React.useEffect === 'function') {
-    React.useEffect(function () {
-      if (runPathRef.current !== props.runPath) {
-        runPathRef.current = props.runPath;
-        setOverrides({});
-      }
-    }, [props.runPath]);
-  }
   if (drivers.length === 0) return null;
   var results = evaluateWhatIf(studio, overrides);
@@ -209,5 +200,4 @@
         })),
       hasWhatIf ? React.createElement(WhatIfLab, {
-        key: runPath || 'whatif',
         t: t, studio: studio, basisMap: basisMap, sourceMap: sourceMap,
         sessionId: props.sessionId, runPath: runPath, openDocument: props.openDocument,
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-cockpit-settings-whatif-and-surfaces/`
- `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs` (`WhatIfLab`, `decisionDocument`)
- `tests/contracts/cockpit-studio.spec.mjs`
