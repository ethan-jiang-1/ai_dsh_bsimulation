---
status: 已结
opened: 2026-12-29
type: Feature
review: agent
reviewed: 2026-12-30
reviewer: subagent:73ff1f27-6b53-40cb-bf12-a5ed9c728f95
review_note: AC1: chart-kit.tsx zero-dep --dsw-* primitives + WhatIfLab/CashflowLab on keyed bizsim.studio.lab with buffered dual inputs and conditional_refs; AC2: FunnelCohortLab, InventoryWorkingCapitalLab (NWC polyline + period AP/NWC detail), PricingChannelMixLab (safe dynamic migrationPct cap + Reset recovery) with 3-way 5:5 parity; AC3: tool-views.tsx bizsim_methods (10->11) + program-verified red/green receipt cards + openCockpitTab/openDocument CTAs + LiveBizSimToolCard; AC4: 96/96 zh/en symmetry, 0 #hex, 0 dup, 32 strict gates, 59/59 whole-client, 1949 spec, 726 e2e; AC5: isolated dev GUI live (6/6) + matrix (7/7) + light/dark 5-lab/settings visual inspection 0 issues
---

# Issue: 04 — UX v10 零依赖图表原语、五套互动沙盘与对话验算回执卡（Change 4/4 收官）

> **全局推进顺序（4 Issue ↔ 4 Change 严格 1:1，减负 56%）**：[01 引擎骨架与五引擎内核](2026-12-29-01-engine-spine-and-five-engines-core.md) → [02 Lead 发现与口袋账单问数](2026-12-29-02-lead-discovery-and-pocket-elicitation.md) → [03 UX v10 投影、5 样例与体验台](2026-12-29-03-ux-v10-projection-and-showcase.md) → **`[04 本卡 · 收官]`**
> 来源研究：[2026-12-29-simulation-engine-architecture](../research/2026-12-29-simulation-engine-architecture/README.md)（[UX v10 亲民沙盘与路线图](../research/2026-12-29-simulation-engine-architecture/smb-sandbox-ux-and-roadmap.md) · [三路独立对抗审计台账](../research/2026-12-29-simulation-engine-architecture/adversarial-audit-and-hardening.md) · [离线五页 UX v10 原型](../research/2026-12-29-simulation-engine-architecture/ux/index.html)）

## 问题与期望结果

前 3 个 Change 已落地 5 套引擎的完整后端计算/门禁/生成清单、Lead 发现工具与口袋账单问数、以及 UX v10 投影路由、5 份真样例与 `SlotFactory` `'bizsim.studio.lab.host'`。最后一步需要让 5 套商业沙盘在 **Guide 体验台** 与 **Decision Desk 决策台** 全面可拉动、零重复代码，并让对话流中的工具卡片直观亮出「程序已验算」红绿生死回执，完成整个 UX v10 多引擎沙盘计划的端到端收官。

**期望结果（本卡独占 `cockpit/decision-ui` + `cockpit/live-ui`，1 个 Change 一次收官全 5 套互动沙盘与验算回执卡）**：
1. **共享零依赖可视化原语与 5 套只读互动沙盘全量入驻 `bizsim.studio.lab`（`cockpit/decision-ui`）**：
   - 在 `packages/bizsim-pack/src/client/decision/` 抽出零依赖纯 `--dsw-*`（零 `#hex`、防 `pnpm dup` 告警）原语 `chart-kit.tsx`：`StudioLabShell`（统一标题、方案预设 pill、`BasisRefChip`/`conditional_refs` 溯源、一键挑衅压力按钮、双控滑块+数值直输、重置与只读草稿追问）、`SvgCartesianFrame`（含键盘无障碍指针）、`SvgWaterfallChart`、`SvgStackedAreaBand`；
   - 迁移 `WhatIfLab` 与 `CashflowLab` 并基于 `chart-kit.tsx` 交付 3 套瘦身（~220 行/套）双语互动 Lab，**全部 5 套入驻 keyed `bizsim.studio.lab` 槽位**（淘汰封闭 `STUDIO_LABS` 对象），`DecisionView` 与 `GuidePage` 统一经 `renderFactorySlot('bizsim.studio.lab.host', ...)` 复用，并锁定 **`SharedMethodRegistry === NodeMethodRegistry === bizsim.studio.lab` 三层 5:5 一致性测试**：
     1. `WhatIfLab`（单店保本线 + 驱动滑块 + 回本达标灯）；
     2. `CashflowLab`（多策略现金轨迹 + 资金谷底红带 + 账面盈利现金断链预警）；
     3. `FunnelCohortLab`（`SvgWaterfallChart` 表面 GMV→真利润瀑布 + 单客累计贡献 vs 真实净 CAC 回本交叉线 + 留存热力条 + `reverse_breakeven` 倒推红线徽章）；
     4. `InventoryWorkingCapitalLab`（`SvgStackedAreaBand` 库存+在途预付+应收 vs 资金红线堆叠带 + 断货/滞销预警条）；
     5. `PricingChannelMixLab`（`SvgWaterfallChart` 单单净到手价瀑布 + SKU×渠道毛利矩阵负毛利标红 + 精确闭式保本销量增量仪表）；
2. **对话流「程序验算回执卡」（`cockpit/live-ui`）**：
   - 升级 `packages/bizsim-pack/src/client/expert/tool-views.tsx`：新增注册 `bizsim_methods` 卡片（`tool.call.toolview` 槽位计数 `10 → 11`），将 `bizsim_calc` 与 `bizsim_methods` 升级为中英双语「程序已验算」红绿生死 KPI 回执卡，右侧 CTA 严格调用真实公开 API `openCockpitTab(ctx.sidebarRight, 'brief')` 与 `openDocument(sessionId, runPath, 'scenarios/SCENARIOS.md')`（绝不调不存在的 `openView`，绝不做假 DOM 点击）；
   - 同步更新 `tests/contracts/cockpit-client.spec.ts`、`tests/contracts/dsh-plugin-lifecycle.spec.ts`、`tests/contracts/cockpit-studio.spec.ts` 与中英双语词典（若拆分 `dictionaries-zh-methods.ts` 同步更新 `cockpit-client.spec.ts:961` 白名单）。
3. **端到端实机视觉验收与研究目录归档**：
   - 重建 `extension-catalog.generated.md` + client + pack，重启隔离 dev GUI 实跑 `pnpm probe:ui-sweep -- --live` 与 `--matrix` 逐屏目检亮暗双主题 5 引擎沙盘与回执卡截图零回归；
   - 本卡作为研究题最后一张活跃消费者，归档收口后立即执行 `pnpm research:archive 2026-12-29-simulation-engine-architecture` 完成全盘闭环。

## 当前情况

- 本卡为全局 4-Change 1:1 路线图的 **收官棒（Change 4/4）**，依赖 [Issue 03](2026-12-29-03-ux-v10-projection-and-showcase.md) 已交付 5 份真样例、`SlotFactory` `'bizsim.studio.lab.host'` 与 UX v10 体验台壳层。
- 5 套沙盘的全部前端重算逻辑与视觉结构已在离线原型 `ux/app.js` / `ux/frontend.html` / `ux/controls.html` 验证就绪。

## 未决问题

无阻塞性未决问题。

## 下一步

### OpenSpec Change 推进指南（Change 4/4 收官）

- **前置依赖**：[Issue 03](2026-12-29-03-ux-v10-projection-and-showcase.md)（`ux-v10-engine-projection-and-showcase`）已归档。
- **建单命令**：
  `pnpm openspec:new ux-v10-five-labs-and-calc-receipts --issue 2026-12-29-04-ux-v10-five-labs-and-calc-receipts --domain cockpit --count 1`
- **规格预算（严格过门禁）**：
  - `cockpit/decision-ui`：1 `MODIFIED`（扩展 Decision Studio 沙盘要求覆盖全部 5 套 `bizsim.studio.lab` 互动沙盘、零依赖 `chart-kit.tsx` 原语、一键挑衅、双控输入、`conditional_refs` 与三层 5:5 一致性）
  - `cockpit/live-ui`：1 `MODIFIED`（`tool.call.toolview` 覆盖 `bizsim_methods` 并将 `bizsim_calc`/`bizsim_methods` 升级为程序验算回执卡，CTA 绑定 `openCockpitTab` + `openDocument`）
  - 合计：**2 capabilities (`<= 2`)、2 requirements (`<= 4`)、2 blocks (`<= 6`)**，`class: contract`，`seam: ui`。
- **内部红→绿执行节拍**：
  1. Milestone A：抽出 `chart-kit.tsx` + 迁移 `WhatIfLab`/`CashflowLab` 至 `bizsim.studio.lab` + `DecisionView` 改调 `renderFactorySlot`；
  2. Milestone B：落地 `FunnelCohortLab`、`InventoryWorkingCapitalLab`、`PricingChannelMixLab` + 5:5 三层一致性测试 + 双语词典 100% 键对称；
  3. Milestone C：升级 `tool-views.tsx`（`bizsim_calc` + `bizsim_methods` 回执卡）+ 更新 `dsh-plugin-lifecycle.spec.ts` / `cockpit-client.spec.ts`；
  4. Milestone D：重建 client/pack + 重启隔离 dev GUI 实跑 `pnpm probe:ui-sweep -- --live` / `--matrix` 人工目检截图。
- **收口命令（原子归档 Change + 关闭本卡 + 归档研究目录）**：
  1. 跑 `pnpm test:client:whole` + `pnpm verify:closeout` → `pnpm closeout -- --review-packet ux-v10-five-labs-and-calc-receipts` + 独立子代理双轴审查；
  2. 运行 `pnpm closeout -- --apply ux-v10-five-labs-and-calc-receipts --issue 2026-12-29-04-ux-v10-five-labs-and-calc-receipts --review agent --reviewer subagent:<id> --note "AC1: ...; ...; AC5: ..."`；
  3. 运行 `pnpm research:archive 2026-12-29-simulation-engine-architecture`（最后一张消费者卡归档完毕，整目录迁入 `_backlog/_archive/research/`），全盘 4/4 收官！

## 方案与取舍

核查 `openspec/rejected/cockpit.md` 与 `openspec/rejected/platform.md`：
- **严守 `R-001` / `R-003` / `R-037` / `R-038` / `R-042` / `R-046`**：零改 `vendor/dsh/`、零第三方图表包、纯内存只读滑块、不动原生 composer、零 `#hex`、无假 DOM 点击、`probe:ui-sweep` 仅留在 `probes/e2e/` 不进 `pnpm test`。
- **用 `chart-kit.tsx` 复用原语把 5 套 Lab 收口于单一 Change**：`SvgWaterfallChart` 复用给 `funnel-cohort` + `pricing-channel-mix`，`SvgStackedAreaBand` 复用给 `inventory-working-capital` + `multi-period-cashflow`，`StudioLabShell` 统一壳层，彻底避免 `pnpm dup` 重复代码红灯，并一次完成全部 5 套沙盘与回执卡的视觉联合复验。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/decision-ui`, `openspec/specs/cockpit/live-ui`
- 入口: BizSim Decision Studio（5 套互动沙盘）、Guide 体验台（统一 `renderFactorySlot`）、对话流 `tool.call.toolview`（`bizsim_calc` 与 `bizsim_methods` 回执卡）、`pnpm probe:ui-sweep`
- 看到: 全部 5 套沙盘通过 keyed `bizsim.studio.lab` 统一在 Guide 体验台与 Decision Studio 实时 `<16ms` 重算、支持一键挑衅压力试算与双控输入、`conditional_refs` 溯源标注清晰；对话流 `bizsim_calc`/`bizsim_methods` 呈现中英双语程序验算回执卡且一键跳转简报与情景表；亮暗双主题 WCAG AA 对比度达标
- 反例: 任一注册引擎在 `bizsim.studio.lab` 缺失（三层 5:5 校验失败）；任一 Lab 或 SVG 含 `#hex` 色值、双语缺键、非词典字面量中文或触发 `pnpm dup` 告警；`tool.call.toolview` 调用不存在的 `openView` 或漏注册 `bizsim_methods`；滑块拖动触发磁盘写入
- 证据面: `tests/contracts/cockpit-studio.spec.ts`、`tests/contracts/cockpit-client.spec.ts`、`tests/contracts/cockpit-expert-onboarding.spec.ts`、`tests/contracts/dsh-plugin-lifecycle.spec.ts`、`tests/contracts/dsh-whole-client-decision.vitest.ts`、`tests/contracts/dsh-whole-client-intake-expert.vitest.ts`、`pnpm test:client:whole`、`pnpm verify:closeout`、`pnpm probe:ui-sweep`
- 明确不做: 不修改 `vendor/dsh/`；不引入第三方图表库；不在驾驶舱写案件文件；不提交任何 `.png` 截图文件

## Change map

- change_count: 1
- changes: ux-v10-five-labs-and-calc-receipts
- why_this_many: 本卡严格独占 `cockpit/decision-ui` + `cockpit/live-ui` 两个 capability（2 `MODIFIED` requirements，严守 `MAX_DELTA_CAPABILITIES = 2` 与 `MAX_DELTA_REQUIREMENTS = 4`），一次落地共享图表原语、5 套互动沙盘全量入驻 `bizsim.studio.lab` 与对话验算回执卡，收官全盘 UX v10。
- not_split_because: 5 套 Lab 共用同一 `chart-kit.tsx` 与 `bizsim.studio.lab` 槽位契约，合入 1 个 Change 可一次完成三层 5:5 一致性锁定与单轮 `probe:ui-sweep` 视觉验收，省去 3 轮重复视觉复验与归档开销。
- landing_order: 4/4（全局收官棒，承接 [Issue 03](2026-12-29-03-ux-v10-projection-and-showcase.md)；关闭本卡后立即 `pnpm research:archive 2026-12-29-simulation-engine-architecture`）

## 验收标准

- AC1: 抽出零依赖纯 `--dsw-*`（零 `#hex`）原语 `chart-kit.tsx`（`StudioLabShell`、`SvgCartesianFrame`、`SvgWaterfallChart`、`SvgStackedAreaBand`），迁移 `WhatIfLab` 与 `CashflowLab` 至 keyed `bizsim.studio.lab` 槽位，并在 `DecisionView` 与 `GuidePage` 统一经 `renderFactorySlot('bizsim.studio.lab.host', ...)` 渲染（支持双控输入与 `conditional_refs` 溯源标注）。
- AC2: 基于 `chart-kit.tsx` 落地 3 套双语瘦身互动沙盘——`FunnelCohortLab`（GMV→真利润瀑布、单客累计贡献 vs 净 CAC 交叉回本、留存热力条、倒推红线徽章）、`InventoryWorkingCapitalLab`（资金占用堆叠带、断货/滞销预警条）、`PricingChannelMixLab`（单单净到手价瀑布、SKU×渠道毛利矩阵标红、精确闭式保本增量仪表），5 套全部支持一键挑衅压力试算并锁定三层 5:5 一致性测试。
- AC3: 升级 `tool-views.tsx` 新增 `bizsim_methods` 卡片（槽位计数 `10 → 11`），将 `bizsim_calc` 与 `bizsim_methods` 渲染为双语「程序已验算」红绿 KPI 回执卡，CTA 严格调 `openCockpitTab(ctx.sidebarRight, 'brief')` 与 `openDocument(sessionId, runPath, 'scenarios/SCENARIOS.md')`，同步更新 `cockpit-client.spec.ts` 与 `dsh-plugin-lifecycle.spec.ts`。
- AC4: 中英双语字典键 100% 对齐、零非词典 CJK 字面量、零 `#hex` 色值、零 `pnpm dup` 告警；重建 `extension-catalog.generated.md` + client + pack 后全量通过 `pnpm test:client:whole` 与 `pnpm verify:closeout`。
- AC5: 重启隔离 dev GUI 实跑 `pnpm probe:ui-sweep -- --live` 与 `--matrix` 目检亮暗双主题 5 引擎体验台、推演设置、决策沙盘与回执卡无布局/对比度回归；本卡关闭后立即归档研究目录 `2026-12-29-simulation-engine-architecture`。

## 落地关联

- change: `ux-v10-five-labs-and-calc-receipts` (archived 2026-12-30)
