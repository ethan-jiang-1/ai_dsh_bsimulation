# GOAL — 餐饮美团 75 折团购抽佣与老客洗客评估

## Objective

精确验算美团 75 折团购在 18% 抽佣与 45% 堂食老客分流洗客下的单单净到手价瀑布、老客侵蚀额与精确闭式保本销量增幅，对比“直接上 75 折通兑券”与“85 折专属套餐隔离老客”。

## Intended outcome

给出是否上线团购及折扣、抽佣与老客分流隔离红线的可执行建议（go / conditional_go / no_go）。

## Success measures

| id | measure | target | horizon | owner |
|---|---|---|---|---|
| SM-1 | 促销后月总净贡献 | >= 122,000 CNY（不低于堂食基准） | 月度促销评估 | 店长/老板 |

## Fixed constraints

| id | constraint | source |
|---|---|---|
| FC-1 | 严禁上线单单负毛利或需要不切实际暴涨销量才能保平的贴钱团购 | input/BP.md |

## Decision preferences

| id | preference | tradeoff |
|---|---|---|
| DP-1 | 守住单单到手净利与老客价格带优先于平台核销单量 | 宁可少卖团购单，也不让堂食老客全被洗成低价券 |

## Decision owner

老板

## Non-goals

- 不含外卖配送起送价与包装费结构调整
- 不含新店开业一次性亏损品宣预算

## Risk posture

balanced

## Run posture

| field | value | source | note |
|---|---|---|---|
| family | underwriting | derived | 净到手价瀑布与老客洗客保本增量决定促销方案 |
| evidence | bp_only | declared | 仅依据门店收银基准账本，缺失真实拉新与复购转化显式挂起 |
| output | brief | declared | 输出定价促销与渠道抽佣决策简报 |
