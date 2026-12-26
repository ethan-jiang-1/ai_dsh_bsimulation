# FINAL — 社区咖啡店扩张决策简报（只读示例）

- outcome_kind: revised

<!-- bizsim:brief:start -->

## Decision brief

- brief_digest: 8d98547840edba28b391a8a881e833c70b16d97970a535a67f9f7ef47b24422c
- as_of: 2026-12-26T00:00:00.000Z
- schema: decision-brief/1

### The call

- recommendation: conditional_go
- confidence: medium — 四项单店公式经确定性重算一致，但日均销量仍为假设，复购率与开业周转金缺失。
- owner: 创始人
- clock: 签署新门店租约前
- reversibility: two_way
- review date: 试点满 60 天

### The crux

- [verified] 按计划 240 杯/天需 18.97 个月回本，达不到 14 个月硬约束 — 月毛利扣固定成本仅 44,808 元，14 个月回本至少需要日均 272 杯（比计划多 32 杯）。 (B-01, B-02, B-08, B-09; 创始人/核验试点门店收银流水)
- [verified] 150 杯/天无法覆盖月固定成本 — 盈亏平衡需日均 151 杯，150 杯时月盈余为 -120 元。 (B-03, B-04, B-07, B-08; 财务负责人/复核租约递增与淡季排班成本)

### What would change the answer

| variable | current | threshold | effect | unit | period | source |
|---|---|---|---|---|---|---|
| 日均杯数（B-02） | 240 | <= 150 亏损 / >= 272 达标 | 44808 | CNY/month | monthly | B-02 |
| 每杯售价（B-03） | 26 | 定价下探压缩单杯毛利 | 18.97 | months | per store | B-03 |

### The case against

- dissent cfo: 在 60 天复购率与开业周转金缺失前反对一次开 10 家，否则爬坡期现金缺口被同步放大。 — resolve: 补齐开业前 3 个月现金垫预算与书面批量采购报价。
- red team: 开业促销拉高首月杯数，促销结束后滑落至 150 杯以下导致持续亏损。 — kill: 试点门店连续 30 个非促销营业日均值低于 151 杯立即暂停后续开店。

### What we don't know

- 缺少开业 60 天会员复购率（B-05） (critical) — 无法确认 240 杯/天是否为可持续常态销量。; owner 运营负责人; route evidence:试点店上线会员码跟踪 60 天复购; due 试点第 60 天
- 缺少开业前 3 个月周转金与批量采购正式报价（B-06） (critical) — 静态回本不包含爬坡资金占用与融资成本。; owner 财务负责人; route evidence:向供应商索取书面阶梯报价并核算资金垫; due 签约前

### How this run was made

- inputs: 计划书示意数据 1 份（B-01..B-09，含 2 项显式缺失）
- analysis: 闭式公式确定性验算 + 3 席独立专家评审（分歧保留）
- panel: illustrative; 3 on 1-5
- validation: assessment pass; candidate not_run; conditions none
- not done: 静态回本未计入开业爬坡、税费、融资成本与多期现金流折现；不含真实门店客流抽样。

### Your call

Question: 在当前静态回本约 19 个月、两项关键证据缺失的情况下，是否改为先试点 3 家并设定停损线？

- 先试点 3 家再复评 — 控制现金敞口，60 天后用真实收银数据决定扩店。 (protocol: revise)
- 维持 10 家同步开 — 承担多店同时低于 272 杯或 151 杯的放大亏损风险。 (protocol: adopt)

Recommended: 先试点 3 家再复评

### Provenance

- decisions recorded: DEC-001, DEC-002, DEC-003, DEC-004
- source iteration: 1
- source basis digest: ec1f282e7cbad16cbe87fb6e4aa4b3aecf7b2741f663e1cff43837bb648d6003

<!-- bizsim:brief:end -->

## Decision question

这家社区咖啡店按计划日均 240 杯销售能否在 14 个月内回本？应同步开 10 家还是先试 3 家？

## BP basis and fragile assumptions

单店投入 850,000 CNY（B-01）、售价 26 CNY/杯（B-03）、毛利率 64%（B-04）、月营业 30 天（B-07）、月固定成本 75,000 CNY（B-08）与目标 14 个月（B-09）来自示意计划书。日均 240 杯（B-02）为待验证假设；60 天复购率（B-05）与开业周转金（B-06）标为缺失，不静默补齐。

## Scenario table

| scenario | outputs | delta | trigger |
|---|---|---|---|
| base | 月盈余 44,808 CNY；静态回本 18.97 个月 | 较 14 个月目标多约 4.97 个月 | 连续 30 天日均 < 240 杯 |
| pilot_3_stores | 盈亏平衡 151 杯/天；14 个月目标需 272 杯/天 | 需比计划多卖 32 杯/天 | 试点 60 天复购达标且非促销日均 >= 272 杯 |
| expand_10_stores | 同步开 10 家放大现金敞口 | 批量折扣未报价不计入 | 拿到书面折扣报价并补齐周转金 |

## Key judgments

- D-001：按计划 240 杯静态回本约 18.97 个月，超出 14 个月硬约束。
- D-002：151 杯覆盖固定成本，150 杯月亏损 120 元；14 个月回本至少需 272 杯。
- D-003：B-05 与 B-06 缺失，不能将采购节省提前写入主账。

## Expert panel

三席意见保留分歧（split），未作平均：CFO 反对立即开 10 家（oppose）；运营席有条件支持先试 3 家（conditional）；CMO 支持商圈定价方向但要求验证复购（support）。

## Red team

主要翻盘场景：开业促销掩盖真实需求，促销结束后销量滑落至 150 杯以下导致持续亏损，且 10 家同步爬坡放大现金缺口。

## Risks and triggers

- 停损信号：非促销连续 30 个营业日日均销量低于 151 杯，立即停止新增租约。
- 放量信号：非促销日均稳定高于 272 杯且补齐书面批量报价与周转金预算。

## 90-day actions

1. 第 1–30 天：仅签 3 家试点，建立每日非促销收银与客流口径。
2. 第 31–60 天：跟踪会员复购队列（补齐 B-05）并核对供应商阶梯报价（补齐 B-06）。
3. 第 61–90 天：按实测数据重跑回本账后再拍板是否扩张。

## Evidence map

| claim | basis | judgment | decision | evidence |
|---|---|---|---|---|
| 静态回本 18.97 个月 | B-01, B-02, B-03, B-04, B-07, B-08 | D-001 | DEC-004 | SRC-1 |
| 盈亏平衡 151 / 目标 272 | B-01, B-03, B-04, B-07, B-08, B-09 | D-002 | DEC-004 | SRC-1 |
| 缺失证据不计入节省 | B-05, B-06 | D-003 | DEC-003 | SRC-1 |

## Human decision record

DEC-004（revised）：由创始人记录暂缓同步开 10 家，先试 3 家并补齐缺失证据。

## Open gaps

- B-05：60 天会员复购率（试点期采集）。
- B-06：开业前 3 个月工资租金周转金与批量采购正式报价单（签约前补齐）。
