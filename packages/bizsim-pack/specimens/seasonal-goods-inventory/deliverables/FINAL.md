# FINAL — seasonal-goods-inventory 决策简报（只读示例）

- outcome_kind: revised

<!-- bizsim:brief:start -->

## Decision brief

- brief_digest: eb017443d3c79fd8db5c3b52074ed2422632d05c412bffa3893470c2d3eb97bf
- as_of: 2026-12-29T00:00:00.000Z
- schema: decision-brief/1

### The call

- recommendation: conditional_go
- confidence: medium — FIFO 实物账龄与供应商预付/应付/应收守恒验算显示，首单减半加滚动追单可显著压降峰值资金占用与季末滞销，但工厂旺季追单锁产与尾货底价协议仍缺失。
- owner: 老板
- clock: 支付工厂首笔 30% 定金前
- reversibility: two_way
- review date: 旺季第 2 个月末动销复盘

### The crux

- [verified] 一次性重仓 3600 件叠加 30% 预付与下游账期，在暖冬下显著抬高峰值净流动资金占用 — 进货早于旺季动销两个月，货值与应收账款同时堆积，而首单减半能明显释放资金池。 (B-01, B-02, B-03, B-04; 老板/按月跟踪在途预付、库存与应收三项占用之和)
- [verified] 一次性压货在季末留下高额高龄滞销库存，而分批补单大幅压缩季末尾货敞口 — 滞销尾货清仓价低于采购成本，直接侵蚀全季商品净利与区间 GMROI。 (B-02, B-03; 采购负责人/第 2 月末按实销进度决定是否触发 1000 件追单)

### What would change the answer

| variable | current | threshold | effect | unit | period | source |
|---|---|---|---|---|---|---|
| 暖冬销量预期与首单量（B-03） | 3600 vs 2000+1000 | 峰值占用 <= 600,000 CNY | 622000 | CNY | month 1-6 | B-03 |
| 季末滞销货值与区间商品净利（B-02） | 180 CNY/unit | 尾货清仓价跌破 145 元即侵蚀全季毛利 | 315000 | CNY | month 1-6 | B-02 |

### The case against

- dissent cfo: 反对在暖冬风险未锁定前一次性下足 3600 件，否则峰值压款与过季尾货双向承压。 — resolve: 首单压在 2000 件以内，并凭前两月实销与锁产函触发追单。
- red team: 第 3 月追单遭遇工厂爆单交期延误至第 6 月，导致追单货到即变过季滞销尾货。 — kill: 工厂不能书面保证 2 个月内交货时，第 3 月宁可放弃追单也不延迟接货。

### What we don't know

- 缺少工厂第 3 月追单产能书面锁单函（B-05） (critical) — 若旺季排产挤兑导致交期翻倍，分批补单策略将失去意义。; owner 采购负责人; route evidence:支付首单定金前在合同中写明 1000 件追单交期违约条款; due 下首单前
- 缺少尾货渠道保底清仓价格协议（B-06） (critical) — 尾货清仓价若从 145 元跌到 100 元，季末亏损会成倍扩大。; owner 销售负责人; route evidence:提前向两家尾货批发行询价并核定最低折价口径; due 旺季第 2 月前

### How this run was made

- inputs: 冬季旺季备货与账期账本 1 份（B-01..B-06，含 2 项显式缺失）
- analysis: 实物守恒 + FIFO 批次账龄 + 多期精确滞后应收 + 供应商资产负债递推 + 3 席独立评审
- panel: illustrative; 4 on 1-5
- validation: assessment pass; candidate not_run; conditions none
- not done: 不含跨季节面料退换协商与区域天气指数保险定价。

### Your call

Question: 暖冬少卖情景下一次性压货 3600 件会大幅抬高峰值压款与尾货风险，是否改为“首单 2000 件 + 锁产后第 3 月追单 1000 件”？

- 采纳首单 2000 件 + 滚动追单 — 显著压缩峰值流动资金占用与季末高龄滞销货值。 (protocol: revise)
- 坚持第 1 月一次压货 3600 件 — 若遇暖冬将承受沉重压款与折价清仓亏损。 (protocol: adopt)

Recommended: 采纳首单 2000 件 + 滚动追单

### Provenance

- decisions recorded: DEC-001, DEC-002, DEC-003, DEC-004
- source iteration: 1
- source basis digest: 55dab13f4f9c5d57e0aff5998888ba27154fc6bdb55a0f39ad65e2f3459c837f

<!-- bizsim:brief:end -->

## Decision question

冬季旺季备货加上 30% 预付、MOQ 起订与 2 期交期，少卖三成会压死多少流动资金？应一次性压足还是分批追单？

## BP basis and fragile assumptions

自有资金上限 600,000 CNY（B-01）、单件成本 180 CNY（B-02）、预付比例 30%（B-04）来自采购账本；暖冬全季销量 2750 件（B-03）为敏感条件项；工厂追单锁产函（B-05）与尾货回收协议（B-06）标为缺失。

## Scenario table

| scenario | outputs | delta | trigger |
|---|---|---|---|
| base | 首单重仓 3600 件，暖冬下峰值压款与季末高龄尾货双高 | 资金压力与清仓风险显著更高 | 峰值占用超 60 万即否决 |
| split_replenish | 首单 2000 件 + 第 3 月追单 1000 件，大幅压缩压款与尾货 | 改善区间 GMROI 并守住现金池 | 第 2 月实销达标且书面锁产后追单 |

## Key judgments

- D-001：一次性重仓 3600 件在暖冬情景下大幅拉高峰值流动资金占用与季末滞销货值。
- D-002：改为首单 2000 件叠加第 3 月追单 1000 件后，峰值压款与滞销库存明显回落。
- D-003：工厂追单产能锁单函与尾货回收底价协议缺失，须先书面确认再发首单。

## Expert panel

三席保留分歧（split）：CFO 反对一次性压足 3600 件（oppose）；运营席有条件支持分批追单（conditional）；销售席同意首单控量防范暖冬压仓（support）。

## Red team

核心翻盘风险：未签锁产函导致第 3 月追单交期延误至季末，新到货直接沦为折价尾货。

## Risks and triggers

- 停损信号：第 2 月末预售低于首单 60% 或工厂无法保证 2 期交货，立即取消追单。
- 放量信号：前两月实销达标且书面锁产，按 MOQ 1000 件精准追单。

## 90-day actions

1. 第 1–15 天：与工厂签署首单 2000 件合同及第 3 月追单交期条款（补齐 B-05）。
2. 第 16–45 天：向两家尾货渠道询定清仓底价（补齐 B-06），推进订货会预收订金。
3. 第 46–90 天：按第 2 月末实销与在库余额重跑备货模型，拍板是否触发追单。

## Evidence map

| claim | basis | judgment | decision | evidence |
|---|---|---|---|---|
| 重仓压货推高峰值资金占用与尾货 | B-01, B-02, B-03, B-04 | D-001 | DEC-004 | SRC-1 |
| 首单减半加追单压降压款与尾货 | B-01, B-02, B-03, B-04 | D-002 | DEC-004 | SRC-1 |
| 锁产与清仓底价缺失前先签协议 | B-05, B-06 | D-003 | DEC-003 | SRC-1 |

## Human decision record

DEC-004（revised）：由老板拍板否决一次性压货 3600 件，改为首单 2000 件叠加书面锁产后的滚动追单。

## Open gaps

- B-05：工厂第 3 月 1000 件追单产能书面锁单函。
- B-06：尾货渠道保底清仓价格协议。
