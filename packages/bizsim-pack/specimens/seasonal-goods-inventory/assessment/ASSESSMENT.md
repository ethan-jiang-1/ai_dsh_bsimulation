# 综合评估

- source_iteration: 1
- source_basis_digest: 55dab13f4f9c5d57e0aff5998888ba27154fc6bdb55a0f39ad65e2f3459c837f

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

## Core conclusion

暖冬少卖三成时，一次性压货 3600 件会同时推高峰值资金占用与季末高龄滞销货值。建议改为首单 2000 件加第 3 月锁产追单 1000 件。

## Human decisions needed

由老板确认采纳“首单 2000 件 + 书面锁产后滚动追单”方案并补齐两项缺失协议。
