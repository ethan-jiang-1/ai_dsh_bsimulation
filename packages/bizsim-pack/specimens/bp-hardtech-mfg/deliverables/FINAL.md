# FINAL — 硬科技制造转型（自建智能产线 vs 外包试产）（只读示例）

- outcome_kind: revised

<!-- bizsim:brief:start -->

## Decision brief

- brief_digest: 9311c3b4c8c9d797b9879fd6c740218e9c87e6f7af9628d0e15cd886697ac1eb
- as_of: 2026-12-30T00:00:00.000Z
- schema: decision-brief/1

### The call

- recommendation: no_go
- confidence: high — 反向保底求解直接揭穿了“靠抓良率就能自建”的幻觉：就算良率做到 100%，550 万设备 + 2 个月回款账期仍会在第 5 月断流（存活把握 0.0%）。建议否决立即自建，改为先外包试产。
- owner: 创始人
- clock: 支付 300 万元首批设备定金前
- reversibility: two_way
- review date: 外包试产满 6 个月

### The crux

- [verified] 自建产线最低现金 -109.4 万元，存活把握 0.0% 且良率反算无解 — 设备重投发生在调试停机期，加上 2 个月账期滞后导致第 5 月结构性穿底。 (B-01, B-02, B-05; 财务负责人/重谈客户付款节点或融资过桥)
- [verified] 先外包试产将最低现金抬升至 466.0 万元 — 省去 550 万前期重资产投入并用成熟代工良率加速首单现金回笼。 (B-08, B-10, B-12; 运营负责人/核实代工厂正式书面报价)

### What would change the answer

| variable | current | threshold | effect | unit | period | source |
|---|---|---|---|---|---|---|
| 自建产线最低现金水位 | 8000000 | >= 0 CNY | -1094000 | CNY | 18 month | B-01 |
| 自建产线不断流把握 | 2000 trials | >= 0.6 | 0 | ratio | 18 month | B-05 |

### The case against

- dissent cfo: 坚决反对在 800 万元资本金且 2 个月账期未缩短前支付 550 万元自建线款项。 — resolve: 改为先外包试产验证客户 PO 与代工报价，待现金缓冲达标再启动自建。
- red team: 前期 3 个月零产出 + 2 个月回款滞后 + 550 万重投三重叠加，良率做到 100% 仍会断流。 — kill: 一旦未获得预付款书面条款就启动设备签约，立即亮红灯叫停。

### What we don't know

- 缺少头部客户验收付款书面条款（B-11） (critical) — 账期哪怕延长 1 个月都会进一步放大现金缺口。; owner 销售负责人; route evidence:推进关键客户确认验收标准与付款周期; due 签约前
- 缺少外包代工厂产能锁定报价（B-12） (critical) — 决定外包试产阶段的真实毛利与交付节奏。; owner 采购负责人; route evidence:获取两家成熟代工厂书面加工报价; due 30 天内

### How this run was made

- inputs: 探索型计划书示意数据 1 份（B-01..B-12，含 2 项显式缺失）
- analysis: 统一因果 what-if v2 确定性验算（含多期递推、敏感排行、保底反算与固定种子波动区间）+ 3 席独立专家评审（分歧保留）
- panel: illustrative; 3 on 1-5
- validation: assessment pass; candidate not_run; conditions none
- not done: 未计入设备折旧抵税、政府技改补贴及代工知识产权保护法律成本。

### Your call

Question: 是否否决当前立即自建 550 万智能产线方案，改为先轻资产外包试产跑通订单？

- 先外包试产保现金 — 最低现金升至 +466.0 万元，存活把握超 99%。 (protocol: revise)
- 强行启动自建产线 — 结构性资金穿底（存活把握 0.0%）。 (protocol: reject)

Recommended: 先外包试产保现金

### Provenance

- decisions recorded: DEC-001, DEC-002, DEC-003, DEC-004
- source iteration: 1
- source basis digest: f8e30234b25d2dfa3ad1c1b89a2dbd36947b8e1daa78ec8941a2ff371dc78237

<!-- bizsim:brief:end -->

## Decision question

800 万资本金，应在良率未稳时重投 550 万自建产线，还是先轻资产外包试产保住现金？

## BP basis and fragile assumptions

核心建线投入、阶梯物料成本与 2 月账期滞后已建模；订单量与良率暂估，客户付款条款与代工报价缺失。

## Scenario table

| scenario | outputs | delta | trigger |
|---|---|---|---|
| base | min_cash=-109.4 万元; total_good_units=8.0 万元; ending_cash_18m=418.2 万元 | 基准方案 | 未获 >= 200 万过桥资金前禁止签设备合同 |
| outsource_first | min_cash=466.0 万元; total_good_units=8.6 万元; ending_cash_18m=1030.7 万元 | min_cash=+575.4 万元; total_good_units=+5,580 CNY; ending_cash_18m=+612.4 万元 | 连续 2 季度稳定 PO 订单 >= 6,000 件再启自建 |

## Key judgments

- D-001：自建产线最低现金 -109.4 万元、不断流把握 0.0%，且良率反算至 100% 仍无解
- D-002：先外包试产将最低现金抬至 +466.0 万元，大幅降低重资产错配风险
- D-003：客户付款书面条款与代工锁定报价缺失，试产前须补齐 B-11 与 B-12

## Expert panel

split — CFO 坚决反对立即自建产线（存活把握 0.0%）；运营席有条件支持外包试产；CMO 支持先用外包交付抢跑客户 PO。

## Red team

前期 3 个月零产出 + 2 个月回款滞后 + 550 万重投三重叠加，良率做到 100% 仍会断流。

## Risks and triggers

- 停损信号：一旦未获得预付款书面条款就启动设备签约，立即亮红灯叫停。
- 放量信号：获得书面客户约束性 PO 订单 >= 6,000 件/月且补足 200 万以上流动资金缓冲

## 90-day actions

1. 第 1–30 天：暂停设备首付款审批，向 2 家代工厂取得正式产能与阶梯加工报价（B-12）。
2. 第 31–60 天：与关键客户敲定验收标准与预付款/账期书面条款（B-11）。
3. 第 61–90 天：以外包试产批次交付拿到首批真实回款，稳定订单后再重评自建或融资。

## Evidence map

| claim | basis | judgment | decision | evidence |
|---|---|---|---|---|
| 自建产线最低现金 -109.4 万元、不断流把握 0.0%，且良率反算至 100% 仍无解 | B-01, B-02, B-05, B-10 | D-001 | DEC-004 | SRC-1 |
| 先外包试产将最低现金抬至 +466.0 万元，大幅降低重资产错配风险 | B-03, B-06, B-08 | D-002 | DEC-004 | SRC-1 |
| 客户付款书面条款与代工锁定报价缺失，试产前须补齐 B-11 与 B-12 | B-11, B-12 | D-003 | DEC-004 | SRC-1 |

## Human decision record

DEC-004（revised）：否决立即重投 550 万自建产线，改为先外包试产并补齐付款条款与代工报价。

## Open gaps

- B-11：缺少头部客户验收付款书面条款（B-11）（签约前）。
- B-12：缺少外包代工厂产能锁定报价（B-12）（30 天内）。
