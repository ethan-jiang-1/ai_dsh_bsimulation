# GOAL — 社区咖啡店扩张评估

## Objective

判断按计划日均 240 杯销售时，单店能否在 14 个月内收回 85 万元投入，并决定同步开 10 家还是先试点 3 家。

## Intended outcome

输出可验算、保留反对意见且明确停损条件的扩店建议（go / conditional_go / no_go）。

## Success measures

| id | measure | target | horizon | owner |
|---|---|---|---|---|
| SM-1 | 单店静态回本期 | <= 14 months | 开店后 14 个月 | 创始人 |

## Fixed constraints

| id | constraint | source |
|---|---|---|
| FC-1 | 单店静态回本期硬约束不超过 14 个月 | input/BP.md |

## Decision preferences

| id | preference | tradeoff |
|---|---|---|
| DP-1 | 现金安全优先于扩张速度 | 宁可先试 3 家验证复购，也不提前锁定 10 家租约 |

## Decision owner

创始人

## Non-goals

- 不做门店装修风格设计
- 不替代正式税务与融资顾问意见

## Risk posture

balanced

## Run posture

| field | value | source | note |
|---|---|---|---|
| family | underwriting | derived | 单店回本账与缺失周转金决定是否扩店 |
| evidence | bp_only | declared | 仅使用计划书示意数字，不静默补齐缺失项 |
| output | brief | declared | 输出决策简报供创始人审阅 |
