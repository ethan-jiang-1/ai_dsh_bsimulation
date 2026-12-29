# GOAL — 连锁扩店 12 个月现金流与资金谷底评估

## Objective

比较“一次性集中扩 7 家新店”与“先试 3 家达标再扩 4 家”在 12 个月内的逐月现金流轨迹、最低现金谷底与峰值资金缺口，避免账面盈利却现金断链。

## Intended outcome

产出带明确资金谷底红线、停损条件与专家分歧记录的扩店节奏建议（go / conditional_go / no_go）。

## Success measures

| id | measure | target | horizon | owner |
|---|---|---|---|---|
| SM-1 | 全程最低现金余额 | >= 300,000 CNY 安全资金垫 | 未来 12 个月 | 创始人 |

## Fixed constraints

| id | constraint | source |
|---|---|---|
| FC-1 | 扩店期间现金余额不得跌破 30 万元安全垫且不新增高息过桥贷 | input/BP.md |

## Decision preferences

| id | preference | tradeoff |
|---|---|---|
| DP-1 | 资金链不断链优先于抢点位速度 | 宁可分批扩店牺牲前半年营收规模，也不承受资金断流风险 |

## Decision owner

创始人

## Non-goals

- 不替代具体商圈租约法务条款审查
- 不含股权融资稀释结构设计

## Risk posture

balanced

## Run posture

| field | value | source | note |
|---|---|---|---|
| family | underwriting | derived | 扩店期现金谷底与账期滞后决定能否分批扩店 |
| evidence | bp_only | declared | 仅使用计划书示意账本，缺失授信与免租条款显式挂起 |
| output | brief | declared | 输出多期现金流决策简报供创始人拍板 |
