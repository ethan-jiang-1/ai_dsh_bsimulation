# FINAL — meituan-promo-mix 决策简报（只读示例）

- outcome_kind: revised

<!-- bizsim:brief:start -->

## Decision brief

- brief_digest: 1f741bb27a19d0cd0f0f45791d4aa26301aacf952c7b3bbf80569c24f03b5e0e
- as_of: 2026-12-29T00:00:00.000Z
- schema: decision-brief/1

### The call

- recommendation: conditional_go
- confidence: medium — 单单净到手价瀑布与精确闭式保本增量验算表明：无门槛 75 折通兑因 45% 老客洗客直接倒贴；改为 85 折午市专属隔离套餐可转正，但真实拉新占比与二次原价复购仍缺失。
- owner: 老板
- clock: 签约上线美团团购活动前
- reversibility: two_way
- review date: 午市套餐试跑满 14 天

### The crux

- [verified] 美团 75 折通兑券叠加 18% 抽佣与 45% 老客洗客，直接蒸发 35,550 元老客贡献并拉低总净利 — 100 元标价打 75 折为 75 元，扣 13.5 元抽佣、38 元货本与 2 元核销耗材后单份仅剩 21.5 元（堂食原价 61 元）。 (B-01, B-02, B-03, B-04; 老板/在 POS 端标记老会员核销比例防止洗客失控)
- [verified] 75 折团购保本销量涨幅极高（+82.67%），改做 85 折午市专属套餐可把保本增量压回可达区间 — 通过时段与菜品隔离把老客洗客降到 15% 并收窄折让与抽佣后，午市增量单即可覆盖洗客损并实现净增长。 (B-01, B-02, B-03, B-04; 店长/14 天核销复盘对比堂食原价单量变化)

### What would change the answer

| variable | current | threshold | effect | unit | period | source |
|---|---|---|---|---|---|---|
| 堂食老客洗客比例（B-04） | 0.45 | <= 0.15 方可控住老客利润侵蚀 | 35550 | CNY | monthly | B-04 |
| 团购折扣与保本销量增幅（B-01） | 85 折午市专属 | 月总净贡献 >= 122,000 CNY 基准线 | 130580 | CNY | monthly | B-01 |

### The case against

- dissent cfo: 坚决反对 75 折全时段通兑团购：保本需要总销量暴涨 80% 以上，现实中几乎必然越卖越亏。 — resolve: 下架通兑方案，改推 85 折工作日午市专属套餐并严控老客分流 <= 15%。
- red team: 服务员为图省事主动引导堂食老客扫码买团购券，导致老客洗客率冲破 60% 直接击穿月利润。 — kill: 上线 7 天内堂食原价订单同比下滑超过 20% 立即暂停团购链接。

### What we don't know

- 缺少美团团购真实新客拉新占比（B-05） (critical) — 如果来的全是老客，任何团购折让都是纯利润让渡。; owner 店长; route evidence:上线前两周用会员手机号比对团购核销新老客比例; due 试跑第 14 天
- 缺少团购客二次原价堂食转化率（B-06） (critical) — 决定团购引流是“一次性羊毛党”还是可持续留存客户。; owner 营销负责人; route evidence:发放入会满减券追踪 60 天原价堂食回头率; due 试跑第 60 天

### How this run was made

- inputs: 餐饮美团团购与堂食基准账本 1 份（B-01..B-06，含 2 项显式缺失）
- analysis: 单单净到手价瀑布 + 有向零和老客迁移 + 无假设漂移闭式保本涨幅 + 3 席独立评审
- panel: illustrative; 4 on 1-5
- validation: assessment pass; candidate not_run; conditions none
- not done: 不含团购客加点酒水饮料连带毛利与平台广告竞价推广费。

### Your call

Question: 75 折无门槛通兑因 45% 老客洗客需要销量暴涨超 80% 才保平，是否改为“85 折工作日午市专属套餐”试跑 14 天？

- 改为 85 折午市专属套餐试跑 — 隔离晚市原价老客，把老客分流压至 15% 以内换取真实午市增量。 (protocol: revise)
- 坚持上线 75 折全时段通兑 — 老客大量转券导致单单净贡献腰斩，月总利润面临倒贴风险。 (protocol: adopt)

Recommended: 改为 85 折午市专属套餐试跑

### Provenance

- decisions recorded: DEC-001, DEC-002, DEC-003, DEC-004
- source iteration: 1
- source basis digest: cb1ed51e34cc3a8cb6f17867204cd4653c6e9cac0b97f59acc222be82d296bd2

<!-- bizsim:brief:end -->

## Decision question

餐饮上美团 75 折团购（18% 抽佣）又被 45% 老客转团购洗客，销量要涨多少才保平？应上通兑券还是专属午市套餐？

## BP basis and fragile assumptions

堂食双人餐标价 100 CNY（B-01）、月销 2000 份（B-02）、变动成本 38 CNY（B-03）来自收银台账；老客转团购洗客比例 45%（B-04）为关键条件项；真实新客占比（B-05）与二次原价转化率（B-06）标为缺失。

## Scenario table

| scenario | outputs | delta | trigger |
|---|---|---|---|
| base | 堂食原价单份净贡献 61 元，月总净贡献 122,000 元 | 基准线 | 堂食低于 1800 份评估引流 |
| meituan_75 | 75 折+18%抽佣单份仅剩 21.5 元，45% 洗客拖垮总净利，保本需暴涨 +82.67% | 净贡献显著倒贴 | 老客分流 > 20% 立即下架 |
| combo_fenced | 85 折午市专属套餐+15%低洗客，利用闲时产能实现净增益 | 净贡献正向增长 | 试跑 14 天老客分流 <= 15% 续期 |

## Key judgments

- D-001：美团 75 折通兑叠加 18% 抽佣与 45% 老客洗客，单份净贡献跌至 21.5 元，月总净贡献较堂食基准明显倒贴。
- D-002：改为 85 折午市专属套餐并将老客分流压至 15% 后，可利用午市闲时产能实现净贡献正增长。
- D-003：团购真实新客占比与二次原价转化率缺失，须在前两周收银实测核验。

## Expert panel

三席保留分歧（split）：CFO 坚决反对 75 折通兑（oppose）；运营席有条件支持午市专属套餐（conditional）；营销席同意以差异化时段套餐换真实增量（support）。

## Red team

核心翻盘风险：店员主动推荐堂食老客现买团购券核销，使洗客比例飙升至 60% 以上彻底打穿利润。

## Risks and triggers

- 停损信号：上线 7 天内原价堂食单量下滑超 20%，立即下架团购链接。
- 放量信号：试跑 14 天实测老客分流 <= 15% 且新客占比 >= 50%。

## 90-day actions

1. 第 1–14 天：仅上线工作日午市 85 折专属套餐，收银端实测新老客核销比例（补齐 B-05）。
2. 第 15–60 天：向核销新客发放满减入会券，追踪二次原价堂食回头率（补齐 B-06）。
3. 第 61–90 天：按真实拉新与复购数据重跑定价与渠道组合，决定是否长期保留。

## Evidence map

| claim | basis | judgment | decision | evidence |
|---|---|---|---|---|
| 75 折通兑洗客严重且保本涨幅过高 | B-01, B-02, B-03, B-04 | D-001 | DEC-004 | SRC-1 |
| 85 折午市专属隔离套餐实现净增益 | B-01, B-02, B-03, B-04 | D-002 | DEC-004 | SRC-1 |
| 实测新客占比与复购前限期试跑 | B-05, B-06 | D-003 | DEC-003 | SRC-1 |

## Human decision record

DEC-004（revised）：由老板拍板否决 75 折全时段通兑团购，改以 85 折午市专属套餐试跑 14 天并监控老客分流。

## Open gaps

- B-05：美团团购核销真实新客拉新占比。
- B-06：团购客 60 天内二次原价堂食转化率。
