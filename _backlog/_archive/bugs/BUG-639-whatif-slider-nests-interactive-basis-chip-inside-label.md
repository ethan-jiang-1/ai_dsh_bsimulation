---
status: 已修
opened: 2026-12-07
severity: P1
fix: fix-dsh-022-cockpit-round3
family: cockpit-022-narrow-popovers-settings-and-a11y
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red RED -> GREEN passed; verified in 2026-12-07-fix-dsh-022-cockpit-round3 (whole-client + Chrome DOM replay + host specs).
---

# BUG-639: WhatIfLab nests interactive BasisRefChip button inside slider label element

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome 打开「决策台」（Decision Desk），`WhatIfLab` 交互试算区的每个敏感性滑块都被包在 `<label class="bsim-slider-item">` 中，同时内部既包含 `<button class="bsim-ref-chip">`（`BasisRefChip` 可点击打开 `BASIS.md` 并触发悬停卡片）又包含 `<input type="range">`。一个 `<label>` 内嵌套另一个交互式 `<button>` 违反 HTML5 内容模型与 WAI-ARIA 无障碍语义（`querySelectorAll('label button').length > 0`），辅助技术及点击事件易产生歧义或误聚焦。

违反 `openspec/specs/cockpit/ui/spec.md`「Client uses DSH native primitives, brand identity, and accessible responsive layout」与「Decision Studio renders evidence visuals, provenance hover, and read-only What-If」。

## 根因

- Trigger：渲染带至少 1 个驱动因子的 `WhatIfLab`。
- Mechanism：`packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`（`WhatIfLab`）直接把外层容器写成了 `<label className="bsim-slider-item">`，囊括了 `BasisRefChip`（`<button>`）和 `<input type="range">`。
- Owner：`packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`（`WhatIfLab`）。
- Boundary：滑块通过 `<label htmlFor={sliderId}>` 与 `<input id={sliderId} type="range">` 继续保持完整标签关联；拖动滑块、KPI 实时计算和点击 `BasisRefChip` 打开 `BASIS.md` / 悬停提示完全不变。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 渲染包含数字驱动因子与来源引用（如 `B-001`）的 `WhatIfLab`；
2. 检查 DOM，`label button` 选择器匹配到 `.bsim-ref-chip`。

## 本该红的检查

`tests/contracts/cockpit-surface-parity.spec.mjs` 验证了 `WhatIfLab` 的公式与标签文本，但未断言 `<label>` 内不能嵌套交互式 `BasisRefChip` `<button>`（断言缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 窄屏浮层、表单草稿收口与交互控件语义必须在响应式视口、视图切换和可访问性边界下保持自洽与不溢出
- 同组: BUG-637, BUG-638

## 修好判据

- 永久回归: tests/contracts/cockpit-surface-parity.spec.mjs :: Decision Desk WhatIfLab never nests interactive BasisRefChip buttons inside slider label elements
- Boundary：`WhatIfLab` 滑块仍具 `id` 与对应 `htmlFor` 标签及 `aria-label`，数值联动和 `BasisRefChip` 点击打开文档不变。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-surface-parity.spec.mjs` -> FAIL (`<label>` nested `<button class="bsim-ref-chip">` inside `WhatIfLab`)
- 后绿: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-surface-parity.spec.mjs` -> PASS
- 变异: `pnpm backlog:prove-red BUG-639-whatif-slider-nests-interactive-basis-chip-inside-label`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
@@ -76,20 +76,14 @@ export function WhatIfLab(props) {
     })),
     React.createElement('div', { className: 'bsim-slider-grid' }, drivers.map(function (d) {
       var current = d.id in overrides ? overrides[d.id] : d.base;
-      var sliderId = 'bsim-whatif-' + String(d.id).replace(/[^a-zA-Z0-9_-]/g, '_');
-      return React.createElement('div', { key: d.id, className: 'bsim-slider-item' },
+      return React.createElement('label', { key: d.id, className: 'bsim-slider-item' },
         React.createElement('div', { className: 'bsim-slider-head' },
-          React.createElement('span', { className: 'bsim-slider-label-wrap' },
-            React.createElement('label', { htmlFor: sliderId }, d.label),
-            ' ',
-            React.createElement(BasisRefChip, {
-              t: t, refId: d.id, basisMap: props.basisMap, sourceMap: props.sourceMap,
-              sessionId: props.sessionId, runPath: props.runPath, openDocument: props.openDocument,
-            })),
+          React.createElement('span', null, d.label + ' ', React.createElement(BasisRefChip, {
+            t: t, refId: d.id, basisMap: props.basisMap, sourceMap: props.sourceMap,
+            sessionId: props.sessionId, runPath: props.runPath, openDocument: props.openDocument,
+          })),
           React.createElement('strong', null, String(current) + (d.unit ? ' ' + d.unit : ''))),
         React.createElement('input', {
-          id: sliderId,
-          'aria-label': d.label,
           type: 'range',
           'data-driver': d.id,
           min: String(d.min),
```

## 修复关联

- change: `fix-dsh-022-cockpit-round3`
- files: `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `tests/contracts/cockpit-surface-parity.spec.mjs`
