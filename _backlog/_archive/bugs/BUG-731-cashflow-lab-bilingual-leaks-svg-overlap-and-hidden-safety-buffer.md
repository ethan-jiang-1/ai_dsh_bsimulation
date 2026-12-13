---
status: 已修
opened: 2026-12-13
severity: P1
fix: multi-period-cashflow-contract-hardening
family: multi-period-cashflow-contract-hardening
review: agent
reviewed: 2026-12-13
reviewer: subagent:5aaae149-0335-4cf3-b85c-6abdeb5fa60c
review_note: backlog:prove-red BUG-731-cashflow-lab-bilingual-leaks-svg-overlap-and-hidden-safety-buffer RED then GREEN
---

# BUG-731: CashflowLab leaks untranslated P1/P<N> and English draft keys in zh, overflows SVG Y-axis gutter on 7-digit balances, and hides explicit safety_buffer

## 症状

在中文 (`zh`) Decision Desk 中渲染多期现金流实验台 `CashflowLab` 时存在 4 项可见与几何缺陷：
1. **SVG X 轴硬编码英文简写**：图表面底轴始终显示未本地化的字面量 `>P1<`、`>P12<`（而非本地化的 `第1月`/`第12月` 或 `第1季`/`第4季`）；
2. **中文追问草稿泄漏英文 Snake-case 字段名**：点击“带参数回对话追问”写入输入框的草稿包含英文键名：
   `...当前各策略试算结果：全量直营扩张方案: min_cash=630000 CNY, funding_need=0 CNY, payback=第1月。`；
3. **7 位以上现金金额 Y 轴标签冲出左留白区与折线区重叠**：在 Headless Chrome 实测下，7 位数 `'7,151,000'` 从 `leftX: 4` 延伸至 `rightX: 49`，侵入 `PAD_LEFT = 48` 的绘图区（`overlapPx: 1`），更高金额（千万级或带负号 `-12,500,000`）或更紧桌面分栏网格（`tableWrapClientW: 303` 下 7 列表格 `tableScrollW: 481`，水平溢出 `178px`）进一步加剧拥挤重叠；
4. **隐藏合法的显式 `safety_buffer` 元信息**：当 `bizsim-timeseries/1` 使用合法字段 `safety_buffer: 1500000` 而省略 `safety_buffer_basis_ref` 时，SVG 图表仍绘制黄色安全垫虚线，但顶部元数据条却完全不显示任何“安全垫”数值（`HTML contains 安全垫/1,500,000: false`）。

这违反：
- `CHARTER.md` §10 + `openspec/specs/cockpit/ui/spec.md` §"Every cockpit string is bilingual and key-complete"（零未翻译/工程术语泄漏，中英文全部入字典）；
- `openspec/rejected/cockpit.md` (`R-042`：禁止在 TSX 内硬编码 UI 字面量)；
- `openspec/specs/cockpit/ui/spec.md` §"Decision Studio renders a read-only multi-period cashflow lab via STUDIO_LABS"。

## 根因

`trigger → mechanism → symptom`：
1. Trigger：中文界面打开多期现金流案件的 Decision Studio、点击“带参数回对话追问”，或传入 7+ 位数现金/显式 `safety_buffer` 模型。
2. Mechanism：在 `packages/bizsim-pack/src/client/decision/cashflow-lab.tsx` 中：
   - `CashflowChartSvg` 直接写死 `'P1'` 与 `` `P${totalPeriods}` ``，未复用同一文件中的 `formatPeriodToken`；
   - `buildCashflowDraft` 直接把 `min_cash=`、`funding_need=`、`payback=` 英文标识符拼进回填字符串，未使用已有本地化字典键 `studio.cashflowMinCashCol`/`studio.cashflowFundingCol`/`studio.cashflowPaybackCol`（或独立本地化草稿模板）；
   - `CashflowChartSvg` 写死 `PAD_LEFT = 48` 与左对齐 `<text x={4}>`，未为千分位大数预留动态/紧凑数字格式或足够左内边距；
   - `CashflowLab` 元信息条条件只看 `cashflow.safety_buffer_basis_ref`，忽略了 `evaluated.safety_buffer > 0`（无 `BasisRefChip` 时也应直接展示数值与币种）。
3. Boundary：英文 (`en`) 模式标签与可读性不得退化；`safety_buffer_basis_ref` 存在时须继续渲染 `BasisRefChip`；字典 `ZH` 与 `EN` key 集合必须严格保持对称（`cockpit-surface-parity.spec.ts`）；滑块只读重算与 `what-if` `WhatIfLab` 不受影响。
4. Falsifier：修复以上 4 点并用 Chrome 与 SSR 验证同一用例，则 `>P1<` / `min_cash=` 在 `zh` 下全部消失、Y 轴标签 `rightX <= padLeft`、且无 ref 显式 `safety_buffer: 1500000` 可见。

## 复现

使用 Vite/esbuild 加载真实 `packages/bizsim-pack/src/client/decision/{decision-studio,cashflow-lab}.tsx` + `ZH` 字典 + `surface.css`/`studio.css`，渲染 12 个月 `opening_cash: 6500000`、`safety_buffer: 1500000`（无 `safety_buffer_basis_ref`）的 `multi-period-cashflow` 模型并在 Headless Chrome（`1280px`、`505px`、`390px`）测量，及触发 `Ask in chat` 按钮回调。

实测观测输出（2026-12-13 Chrome 与 SSR 实测）：
```text
=== CashflowLab ZH SSR audit ===
HTML contains >P1<: true | >P12<: true
HTML contains 安全垫/1,500,000: false
ZH Ask draft: 请基于以下多期现金流敏感性假设调整评估对结论的影响（仅作试算，不修改当前案件记录）：营收达成率=100%, 固定费用系数=100%, 资本开支系数=100%。当前各策略试算结果：全量直营扩张方案: min_cash=630000 CNY, funding_need=0 CNY, payback=第1月。

Chrome @ 1280px: {
  viewportW: 1280,
  docOverflow: false,
  yLabelsOverlapPlotLeft48: [
    { text: '7,151,000', leftX: 4, rightX: 49, padLeft: 48, overlapPx: 1 },
    { text: '0', leftX: 4, rightX: 10.4, padLeft: 48, overlapPx: -37.6 }
  ],
  xLabels: [ { text: 'P1', x: 48, rightX: 59.2 }, { text: 'P12', x: 520, rightX: 537.4 } ],
  tableWrapClientW: 303,
  tableScrollW: 481,
  tableHorizontalScrollPx: 178
}
```

## 本该红的检查

1. `tests/contracts/cockpit-studio.spec.ts` 只检查了汇总表中的 `'第1季'`，未断言中文输出不包含 `>P1<` 或英文 `min_cash=` / `funding_need=` / `payback=`，也未测试仅含显式数字 `safety_buffer` 的场景；
2. `probes/e2e/dom-replay.ts` 完全没有覆盖 `multi-period-cashflow` / `CashflowLab` 的任何 Chrome 视口几何样本。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-724
- 同组: BUG-724
- 不并组: BUG-721/722/723/726 (already fixed in Change 1: host-typed-tools-and-calc-hardening)

## 修好判据

- 永久回归: tests/contracts/cockpit-studio.spec.ts :: CashflowLab localizes SVG axes and zh drafts, displays explicit safety_buffer, and keeps Y-axis labels clear of plot area
- 边界要求：`ZH` 与 `EN` 字典保持 100% key 对称，英文界面清晰完整；`safety_buffer_basis_ref` 存在时继续带 `BasisRefChip` 展示。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "CashflowLab localizes SVG axes and zh drafts, displays explicit safety_buffer, and keeps Y-axis labels clear of plot area" tests/contracts/cockpit-studio.spec.ts` -> failed: `missing bsim-cashflow-lab full-width class`
- 后绿: 同一命令 -> pass (plus Chrome DOM replay `probes/e2e/dom-replay.ts` full `zh` matrix and `probes/e2e/dom-replay.ts --only cashflowLab --locale en` at `390x820` + `1280x800`)
- 变异: `pnpm backlog:prove-red BUG-731-cashflow-lab-bilingual-leaks-svg-overlap-and-hidden-safety-buffer`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/decision/cashflow-lab.tsx
+++ b/packages/bizsim-pack/src/client/decision/cashflow-lab.tsx
@@ -307,7 +307,7 @@
   ] as const
 
   return (
-    <section className={`bsim-card bsim-whatif-lab bsim-cashflow-lab ${studioStyles.studioSection}`}>
+    <section className={`bsim-card bsim-whatif-lab ${studioStyles.studioSection}`}>
       <div className="bsim-card-head">
         <div className="bsim-card-title">
           {tr(t, 'studio.cashflowTitle')}
```

## 修复关联

- `packages/bizsim-pack/src/client/decision/cashflow-lab.tsx`
- `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`
- `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`
- `packages/bizsim-pack/src/client/contract/studio.css`
- `snapshots/surface/assembled.json`
- `tests/contracts/cockpit-studio.spec.ts`
- `probes/e2e/dom-replay.ts`
- `openspec/specs/cockpit/ui/spec.md`
- `openspec/rejected/cockpit.md`
