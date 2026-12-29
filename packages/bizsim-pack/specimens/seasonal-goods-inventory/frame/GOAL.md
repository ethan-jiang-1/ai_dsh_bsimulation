# GOAL — 冬季旺季备货压款与滞销库存评估

## Objective

在 30% 预付、MOQ 起订、2 个月交期与下游 30 天账期约束下，测算“一次性重仓压货”与“首单减半+滚动追单”在暖冬少卖情景下的峰值净流动资金占用、季末滞销货值与区间毛利回报。

## Intended outcome

给出旺季首单采购量上限与追单触发条件的决策建议（go / conditional_go / no_go）。

## Success measures

| id | measure | target | horizon | owner |
|---|---|---|---|---|
| SM-1 | 峰值净流动资金占用 | <= 600,000 CNY | 旺季 6 个月 | 老板 |

## Fixed constraints

| id | constraint | source |
|---|---|---|
| FC-1 | 备货峰值占用净流动资金不得超过 60 万元自有周转金 | input/BP.md |

## Decision preferences

| id | preference | tradeoff |
|---|---|---|
| DP-1 | 不压死现金与尾货优先于满额吃尽峰值销量 | 宁可承受少量峰值缺货，也不背几十万过季滞销货 |

## Decision owner

老板

## Non-goals

- 不做具体面料款号配比优化
- 不含出口退税与外币汇率对冲

## Risk posture

balanced

## Run posture

| field | value | source | note |
|---|---|---|---|
| family | underwriting | derived | 峰值压款与季末滞销货值决定首单下多少货 |
| evidence | bp_only | declared | 仅使用计划书采购账本，缺失追单锁产与清仓协议显式标出 |
| output | brief | declared | 输出备货周转与压款决策简报 |
