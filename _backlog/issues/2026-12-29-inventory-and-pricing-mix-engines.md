---
status: 待落地
opened: 2026-12-29
type: Feature
---

# Issue: 备货周转压款引擎（inventory-working-capital）与定价促销渠道组合引擎（pricing-channel-mix）（Phase 2）

> 来源研究：[2026-12-29-simulation-engine-architecture](../research/2026-12-29-simulation-engine-architecture/README.md)（[引擎规范与五引擎设计](../research/2026-12-29-simulation-engine-architecture/engine-manifest-and-five-engines.md) · [UX v10 亲民沙盘与路线图](../research/2026-12-29-simulation-engine-architecture/smb-sandbox-ux-and-roadmap.md) · [三路独立对抗审计台账](../research/2026-12-29-simulation-engine-architecture/adversarial-audit-and-hardening.md)）

## 问题与期望结果

完成 `what-if`、`multi-period-cashflow` 与 `funnel-cohort` 后，国内中小老板（批零/电商/服装/工厂备货与餐饮/本地生活团购促销）还缺两类高频生死算账内核：
1. **“账面赚了钱，现金全压死在库存和供应商预付款里”**：`multi-period-cashflow` 只有简单应收/应付天数，无法推演多批次先进先出（FIFO）存货价值守恒、采购提前期与起订量（MOQ/倍增步长）、供应商预付款与尾款账期递推、旺季缺货损失、尾货清仓打折损耗，以及周粒度下的多期滞后应收回款；
2. **“美团抽佣 18% + 75 折团购 + 老客转团购，到底要多卖多少新客才不亏、有没有卖一单亏一单的 SKU”**：现有引擎只有单一客单价与单一毛利率，算不了多 SKU × 多渠道抽佣（含美团保底抽佣 `min_commission_per_order` 与平台补贴区分）、有向老客分流迁移（`migrations[]`）与非循环的精确保本增量解。

**期望结果（Phase 2 集齐强烈建议 5 大 SMB 引擎与 5 份 UX v10 真样例）**：
1. **引擎 #4 `inventory-working-capital`（`bizsim-inventory-wc/1`，工件 `scenarios/inventory.json`）**：
   - 显式 `opening_lots[]` 与 **FIFO 存货价值守恒**（`V[t-1] + R_val[t] - COGS_norm[t] - COGS_clr[t] === V[t]`）；
   - 逐期供应商资产负债递推（兼容期初 AP/预付款、提前期 `L=0`、账期 `K=0` 与延迟交货滑块）；
   - **精确多期滞后 AR**：令 `q = floor(ar_days / D)`、`f = (ar_days mod D) / D`，`AR(t) = Σ_{k=0}^{q-1} Rev(t-k) + f * Rev(t-q)`，在 `ar_days <= D` 时与 `multi-period-cashflow` 逐比特一致，周粒度永不爆炸；
   - 主周转指标采用 **周期 GMROI（Horizon GMROI）**（严禁对 6 个月季节品虚夸年化翻倍；分母为 0 严格返 `null`），保留**带符号** `net_working_capital_tied(t)`（不截断账期占优时的负压款），并强制精确 MOQ 守卫 `qty === 0 || (qty >= moq && (qty - moq) % multiple === 0)`；
   - 交付 `ENGINE.md`、过 14 道 `SPECIMEN_GATES` 的 `seasonal-goods-inventory` 样例，以及复用 `chart-kit.tsx`（`SvgStackedAreaBand`）的 ~220 行双语 `InventoryWorkingCapitalLab`（存货+在途预付+应收 vs 资金红线堆叠带 + 断货/滞销预警条）。
2. **引擎 #5 `pricing-channel-mix`（`bizsim-pricing-mix/1`，工件 `scenarios/pricing.json`）**：
   - **统一精确闭式保本增量解（消灭循环依赖与老客联动错误）**：先算迁移后、增客前边际贡献缺口 `Shortfall = CM_base - Σ (Q_base + M_in - M_out) * m_post`，再算增量组合加权边际贡献 `m_inc = Σ α_{s,c} * m_post(s,c)`；按判别状态 `breakeven_status` 诚实输出 `already_accretive`（`Shortfall <= 0`）、`unachievable_negative_margin`（`m_inc <= 0`，增量比返 `null`）或精确闭式解 `Shortfall / (m_inc * Σ Q_base)`；
   - 强制有向迁移边 `migrations[]` 与防负销量守卫 `migrated_out <= base_units * (1 + min(0, volume_lift_ratio))`；支持 `min_commission_per_order`（美团等保底抽佣）、`commission_base: 'pocket' | 'list'` 平台补贴口径区分，全量比例字段统一使用 `*_ratio`；输出 `pm.negative_margin_cell_count.v1`（标红负毛利 SKU×渠道格）并原生支持 `mode: 'reverse_breakeven'`；
   - 交付 `ENGINE.md`、过 14 道 `SPECIMEN_GATES` 的 `meituan-promo-mix` 样例，以及复用 `chart-kit.tsx`（`SvgWaterfallChart`）的 ~220 行双语 `PricingChannelMixLab`（单单净到手价瀑布 + SKU×渠道毛利热力矩阵 + 保本销量增量仪表）。

## 当前情况

- 本卡依赖 Phase 0A/0B 与 Phase 1 归档完成（证明开闭骨架、`SlotFactory`、`chart-kit.tsx` 与 `reverse_breakeven` 模式已跑通）。
- 两套引擎的关键数值边界（`M-01` 精确闭式保本增量 `+78.58%` 不随猜测值漂移、`M-04` 周粒度滞后 AR / Horizon GMROI `3.19` / 带符号 NWC / FIFO 价值守恒 / 精确 MOQ 守卫）均已在 [adversarial-audit-and-hardening.md](../research/2026-12-29-simulation-engine-architecture/adversarial-audit-and-hardening.md) 与 `ux/app.js` 经 Node 确定性断言验证通过。

## 未决问题

无阻塞性未决问题。全部 5 大引擎集齐后，随本卡最终 Change 归档一并按规范归档已无活跃消费者的研究目录 `2026-12-29-simulation-engine-architecture`（`pnpm research:archive`）。

## 下一步

1. 待 Phase 1 归档后，按 `## Change map` 依次开启并归档 2 个 OpenSpec Change：
   - `1/2`：`inventory-working-capital-engine`（`artifacts/scenarios` + `cockpit/decision-ui`）
   - `2/2`：`pricing-channel-mix-engine`（`artifacts/scenarios` + `cockpit/decision-ui`）
2. Change `2/2` 归档时同步关闭本卡，重建 `extension-catalog.generated.md` 与 client/pack，完成全量 5 引擎 + 5 样例 `verify:ci` 终验，并归档消费完毕的研究目录 `2026-12-29-simulation-engine-architecture`。

## 方案与取舍

核查 `openspec/rejected/artifacts.md`、`openspec/rejected/cockpit.md` 与 `openspec/triggers.md`：
- **严守 `R-032` / `R-033`**：两套引擎均为纯确定性封闭公式与会计守恒检验，所有比例字段强制 `*_ratio`（`[0,1]`）且币种严守 ISO 代码（`CNY`/`USD`/`EUR`，禁 `"¥"`），绝不做隐式年化翻倍或静默单位换算。
- **严守 `R-003` / `R-037` / `R-042`**：两个前端 Lab 复用 `chart-kit.tsx` 零依赖原语（纯 `--dsw-*` 零 `#hex`），严格只读内存试算，中英双语键 100% 对称。
- **为何分为两个独立 Change 而非合并**：`inventory-working-capital`（库存 FIFO + 供应商账期 + 滞后 AR）与 `pricing-channel-mix`（多 SKU×渠道抽佣 + 有向分流 + 闭式保本增量）拥有完全独立的数学内核、守恒门禁、样例与 Lab；单 Change 一引擎可严格守住 `MAX_DELTA_REQUIREMENTS = 4` 与 `test:mutants` 独立突变击杀。
- **不扩展至按需 #6/#7 或蒙特卡洛**：产能阶梯（`capacity-step-cost`）、合伙分账（`deal-waterfall`）留待真实用户需求触发，概率分布继续挂起于 `T-003`。

## OpenSpec 落点

- capability: `openspec/specs/artifacts/scenarios`, `openspec/specs/cockpit/decision-ui`
- 入口: `bsim init --method inventory-working-capital|pricing-channel-mix`、`bsim calc`、`bsim check --gate scenario`、Guide 5 引擎沙盘体验台与 Decision Studio（`InventoryWorkingCapitalLab` / `PricingChannelMixLab`）
- 看到: 不改核心管线即可陆续挂载第 4 与第 5 引擎，UX v10 体验台与推演设置自动集齐全部 5 套可互动真样例；周粒度高账期备货不再算爆 AR、6 个月季节品不虚夸年化 GMROI、负 NWC 保持守恒；团购促销保本增量解不随用户猜测新客增幅漂移、保底抽佣与负毛利单元格精确标红
- 反例: FIFO 价值守恒被破坏或 MOQ 非整倍采购未被拦截；周粒度 `ar_days = 14` 算出负回款或超过累计营收的 AR；促销保本涨幅随 `newLiftPct` 变动或漏判 `unachievable_negative_margin`；`migrated_out` 导致负销量；任一新增 Lab 引入 `#hex` 色值、双语缺键或触发 `pnpm dup` 告警
- 证据面: `tests/lib/method/simulation-methods.spec.ts`、`tests/lib/cockpit/specimen.spec.ts`、`tests/contracts/cockpit-studio.spec.ts`、`tests/contracts/cockpit-client.spec.ts`、`tests/contracts/dsh-whole-client-decision.vitest.ts`、`pnpm test:client:whole`、`pnpm test:mutants`、`pnpm verify:ci`、`pnpm probe:ui-sweep`
- 明确不做: 不修改 `vendor/dsh/`；不实现蒙特卡洛（`T-003`）、产能阶梯（#6）或合伙分账（#7）；不做跨案件组合对比（`T-006`）；不改动已归档历史样例

## Change map

- change_count: 2
- changes: inventory-working-capital-engine, pricing-channel-mix-engine
- why_this_many: 两套引擎的数学契约、守恒门禁、真样例与前端沙盘完全正交，一引擎一 Change 严格满足 `MAX_DELTA_CAPABILITIES = 2` 与 `MAX_DELTA_REQUIREMENTS = 4` 并确保每套引擎独立通过红绿测试与突变击杀。
- not_split_because: 同一引擎的共享数学内核、Node 门禁、`ENGINE.md`、真样例与前端 Lab 共享同一 schema 契约，必须作为单个原子交付落地。
- landing_order: 1. `inventory-working-capital-engine`（`artifacts/scenarios` + `cockpit/decision-ui`） → 2. `pricing-channel-mix-engine`（`artifacts/scenarios` + `cockpit/decision-ui`）

## 验收标准

- AC1: 引擎 #4 `inventory-working-capital`（`bizsim-inventory-wc/1`）零改核心管线完成三层挂载与 `ENGINE.md` 生成，严格校验 `opening_lots[]` FIFO 存货价值守恒、逐期供应商资产负债递推、多期滞后 AR（周/月粒度永不爆炸且 `ar_days <= D` 时与 `multi-period-cashflow` 逐比特一致）、非年化 Horizon GMROI（零分母返 `null`）、带符号 `net_working_capital_tied(t)` 及精确 MOQ 守卫，并通过突变测试。
- AC2: `seasonal-goods-inventory` 样例通过全部 14 道 `SPECIMEN_GATES` 并接入 UX v10 体验台；基于 `chart-kit.tsx`（`SvgStackedAreaBand`）交付 ~220 行双语 `InventoryWorkingCapitalLab`（资金占用堆叠带 + 断货/滞销预警条 + 一键挑衅试算）。
- AC3: 引擎 #5 `pricing-channel-mix`（`bizsim-pricing-mix/1`）零改核心管线完成三层挂载与 `ENGINE.md` 生成，严格校验统一精确闭式保本增量解 `Shortfall / (m_inc * Σ Q_base)` 与三态 `breakeven_status`（不随输入猜测增幅漂移）、有向 `migrations[]` 与防负销量守卫、`min_commission_per_order` 保底抽佣、`commission_base` 口径、`*_ratio` 单位约束、`pm.negative_margin_cell_count.v1` 及 `mode: 'reverse_breakeven'`，并通过突变测试。
- AC4: `meituan-promo-mix` 样例通过全部 14 道 `SPECIMEN_GATES` 并接入 UX v10 体验台；基于 `chart-kit.tsx`（`SvgWaterfallChart`）交付 ~220 行双语 `PricingChannelMixLab`（单单净到手价瀑布 + SKU×渠道毛利矩阵标红 + 保本增量仪表 + 一键挑衅试算）。
- AC5: 全部 5 引擎 + 5 样例在 `extension-catalog.generated.md`、`GET /bizsim/methods`、`GET /bizsim/specimens`、UX v10 体验台与推演设置全量呈现，中英双语键 100% 对齐，无 `#hex` 与 `pnpm dup` 告警，`pnpm verify:ci`、`pnpm test:client:whole` 与 `pnpm probe:ui-sweep` 全绿；本卡关闭时同步归档研究目录 `2026-12-29-simulation-engine-architecture`。
