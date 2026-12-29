# 综合评估

- source_iteration: 1
- source_basis_digest: e8877c396501977611ee159a74256cf3c9051222178c9bd0b471a958c96ccbf8

<!-- bizsim:brief:start -->

## Decision brief

- brief_digest: d4086c3c05ff13bd780ba427817594cef6fa8b9d4c1492ffc9bf8540ed362f4d
- as_of: 2026-12-29T00:00:00.000Z
- schema: decision-brief/1

### The call

- recommendation: conditional_go
- confidence: medium — 分渠道退货与 6 个月队列验算证实：42% 高退货下直接放量首单失血且 6 个月不回本；控退货至 28% 并配合复购可转正，但真实复购队列与退损抽样仍缺失。
- owner: 店主
- clock: 放大千川下月投放预算前
- reversibility: two_way
- review date: 退货治理试跑满 30 天

### The crux

- [verified] 表面 ROAS 2.43 下，42% 退货率把真实净 CAC 推高至约 141 元并导致首单净亏损 — 每笔退货不仅蒸发营收，还额外消耗发出运费、逆向运费与货品折损。 (B-01, B-02, B-03, B-04; 店主/按完结订单口径每周核对净 ROAS 与退损)
- [verified] 42% 退货现况下靠 0.25 复购单在 6 个月内无法回本，必须先控退货再放量 — 将退货压到 28% 并提升复购后，真实净 CAC 明显回落并能跨过保本复购红线。 (B-01, B-02, B-03, B-04; 运营负责人/核验老客复购队列与保本门槛差额)

### What would change the answer

| variable | current | threshold | effect | unit | period | source |
|---|---|---|---|---|---|---|
| 女装退货率（B-02） | 0.42 | <= 0.30 首单减亏转正 | -218141.24 | CNY | month 1-6 | B-02 |
| 控退货后真实净 CAC（B-01） | 120000 | 退货 <= 30% 压低真实净 CAC | 113.89 | CNY | month 1-6 | B-01 |

### The case against

- dissent cfo: 42% 退货率下按表面 ROAS 放大预算只会加速失血，反对现况直接放量。 — resolve: 把退货率压到 30% 以内并补齐退货折损抽样核算。
- red team: 放量拉新引入低匹配泛流量，导致退货率冲上 50% 以上且毛 CAC 同步上涨。 — kill: 连续 7 天实测净 ROAS 低于 1.5 或退货率高于 35% 立即砍半投放。

### What we don't know

- 缺少 90 天真实老客复购队列（B-05） (critical) — 无法确认复购贡献能否按预期填补获客成本。; owner 运营负责人; route evidence:从抖店后台导出按月下单客户留存表; due 放量前
- 缺少退货二次整烫质检折损抽样（B-06） (critical) — 不可再售比例每高 5 个百分点都会直接吞噬首单毛利。; owner 仓储负责人; route evidence:仓库连续 7 天称重盘点退回衣物残次率与整烫费; due 14 天内

### How this run was made

- inputs: 抖音女装投流与退货账本 1 份（B-01..B-06，含 2 项显式缺失）
- analysis: 分渠道无辛普森坍缩验算 + 6 个月二维复购队列与双轴回本 + 3 席独立评审
- panel: illustrative; 4 on 1-5
- validation: assessment pass; candidate not_run; conditions none
- not done: 不含直播间主播坑位费分摊与跨平台自然搜索溢出效应。

### Your call

Question: 现况 42% 退货率下首单亏损且 6 个月无法回本，是否暂缓放量、先做 30 天退货治理再复评？

- 先控退货至 30% 以下再放量 — 止住首单失血，待品控和复购数据验证后再放大预算。 (protocol: revise)
- 维持 42% 退货直接放量 — 每投一轮都在扩大真实净亏损，面临 6 个月不回本风险。 (protocol: adopt)

Recommended: 先控退货至 30% 以下再放量

### Provenance

- decisions recorded: DEC-001, DEC-002, DEC-003, DEC-004
- source iteration: 1
- source basis digest: e8877c396501977611ee159a74256cf3c9051222178c9bd0b471a958c96ccbf8

<!-- bizsim:brief:end -->

## Core conclusion

表面 ROAS 2.43 掩盖了 42% 退货带来的真实净 CAC 飙升与首单失血。建议暂缓放量，先将退货压至 30% 以下并补齐退损与复购实测。

## Human decisions needed

由店主审定是否执行“先治理退货至 30% 以下、再放大千川预算”的修订方案。
