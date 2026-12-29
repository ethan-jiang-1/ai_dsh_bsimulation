# GOAL — 抖音女装投流退货与复购回本评估

## Objective

在扣完 42% 退货率、逆向运费损与货品折损后，验算抖音女装投流的真实净 CAC、首单真实净利与 6 个月队列回本周期，对比“直接放量”与“先控退货再放量”。

## Intended outcome

给出是否放量投流及退货率止损红线的清晰拍板建议（go / conditional_go / no_go）。

## Success measures

| id | measure | target | horizon | owner |
|---|---|---|---|---|
| SM-1 | 投流队列回本周期 | <= 3 months 且首单不失血 | 未来 6 个月 | 店主 |

## Fixed constraints

| id | constraint | source |
|---|---|---|
| FC-1 | 不接受 6 个月内无法覆盖真实净 CAC 的失血放量 | input/BP.md |

## Decision preferences

| id | preference | tradeoff |
|---|---|---|
| DP-1 | 真实净利回本优先于表面 GMV 跑量 | 宁可先压退货放慢 GMV，也不为虚高表面 ROAS 贴钱 |

## Decision owner

店主

## Non-goals

- 不设计具体短视频脚本与千川投放计划细节
- 不含线下档口批发分销渠道

## Risk posture

balanced

## Run posture

| field | value | source | note |
|---|---|---|---|
| family | underwriting | derived | 退货后首单盈亏与队列回本决定是否放量 |
| evidence | bp_only | declared | 仅依据后台示意口径，缺失长期复购队列显式标出 |
| output | brief | declared | 输出投流与复购回本决策简报 |
