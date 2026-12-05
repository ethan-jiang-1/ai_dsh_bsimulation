---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-559: Decision Studio 灵敏度龙卷风图在所有行硬编码伪造 70% 红色阈值线且跨单位直接比较数值导致柱长严重失真

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Decision Studio renders evidence visuals, provenance hover, and read-only What-If"）与 `docs/architecture/cockpit-copy.md` 规定决策工作台的证据可视化必须忠实呈现决策敏感变量，不得向决策者展示伪造指标或失真数值。
- **实际观察**（直接渲染 `packages/bizsim-pack/src/client/surfaces/charts.mjs` 的 `SensitivityTornado`）：
  1. **硬编码伪造红色阈值线**：`SensitivityTornado` 对每一行可解析数值的 SVG 都固定渲染一条位于 `x1="168"`（宽 `240` 的 `70%`）的红色虚线（`--dsw-alias-state-error-primary`），与该行的 `item.threshold`、`item.current` 或 `item.effect` 毫无关系——即便 `threshold: "none"` 也照画不误；视觉上最大那一行（`width="220"`）永远“突破红线”，严重误导决策者认为该变量已触发风险/翻盘阈值。
  2. **跨单位裸值缩放失真**：`maxAbs` 与排序直接拿不同量纲的数值做比较（例如 `-15%` 解析为 `15`、`+120000 EUR` 解析为 `120000`），导致关键的 `-15%` 敏感变量被排在最底且柱长压成最小兜底宽度 `18px`（`8%`），视觉上看起来微不足道。
  3. **重复拼接单位**：当 `item.effect` 已含单位符号（如 `"-15%"`）且 `item.unit` 也为 `"%"` 时，渲染出 `-15% %`。
  4. **合法 `not_computed: true` 渲染字面量 `"true"` 且吞掉 `item.reason`，文本型 `effect` 被误标「未重算」**：`brief-core.mjs:185` 定义 `change[].not_computed` 为布尔值 `true` 并配 `item.reason`，而 `charts.mjs:151` 执行 `text(item && item.not_computed, text(item && item.reason, ...))`，`text(true, fallback)` 返回字面量 **`"true"`** 彻底隐藏真正原因；同时合法的非纯数字文本影响（如 `"-4 months runway"`）因 `val === null` 落入 `isUncomputed || val === null`，在已计算的数值旁赫然显示 **`未重算` / `Not computed`**！

## 根因

- **Trigger**：`DecisionView` 的 `SensitivityTornado` 渲染 `brief.change` 敏感性列表（尤其是含不同单位的行或无具体数值阈值的行）。
- **Mechanism**：`surfaces/charts.mjs`（`SensitivityTornado`）在 SVG 中写死 `<line x1={168} ... stroke="var(--dsw-alias-state-error-primary)" strokeDasharray="3 2" />` 作为装饰性“阈值线”，未基于真实阈值计算；同时跨所有行共享单一无量纲 `maxAbs`，且右侧文本无条件拼接 `item.effect + ' ' + item.unit`。
- **Boundary**：所有行共享同一量纲（如全为 EUR）且有真实数值影响时，仍按绝对影响幅度清晰排序并渲染正负色条；`not_computed` 行继续展示原因文本不画虚假条形。
- **Falsifier**：传入 `[{ variable: 'Gross Margin', current: '60%', threshold: 'none', effect: '-15%', unit: '%' }, { variable: 'Starting Cash', current: '600000', threshold: '>= 500000', effect: '+120000', unit: 'EUR' }]` 渲染 `SensitivityTornado`：修复前两行均出现 `x1="168"` 红虚线、`-15%` 柱宽仅 `18` 且文案显示 `-15% %`；修复后不再绘制与数据无关的硬编码红线，不同量纲行不共用虚假比例尺，也不重复拼接单位。

## 复现

1. 用 Node 直接通过 ReactDOMServer 渲染 `packages/bizsim-pack/src/client/surfaces/charts.mjs` 导出的 `SensitivityTornado`：
   ```js
   React.createElement(SensitivityTornado, {
     t: k => k,
     change: [
       { variable: 'Gross Margin', current: '60%', threshold: 'none', effect: '-15%', unit: '%' },
       { variable: 'Starting Cash', current: '600000', threshold: '>= 500000', effect: '+120000', unit: 'EUR' },
     ],
   })
   ```
2. 观察输出 HTML：`Gross Margin`（`threshold: 'none'`）仍绘制 `<line x1="168" ... stroke="var(--dsw-alias-state-error-primary)" stroke-dasharray="3 2">`，柱宽仅 `18`（对比 `Starting Cash` `220`），且数值显示 `-15% %`。

## 本该红的检查

- **断言缺口**：`tests/contracts/cockpit-studio*.spec.mjs` 仅检查 `SensitivityTornado` 渲染出 `<svg>` 与排序，未检查红虚线语义真实性、异量纲行缩放及单位去重。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（移除伪造固定 `x1=168` 阈值线，异量纲行按单位分组或禁用跨单位共用比例尺，并对 `effect` 与 `unit` 去重）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/charts.mjs`
