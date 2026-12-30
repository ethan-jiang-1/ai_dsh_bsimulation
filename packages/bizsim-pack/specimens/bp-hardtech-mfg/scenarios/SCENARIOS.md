# 情景推演 — 硬科技制造转型（自建智能产线 vs 外包试产）

## Driver Tree

| driver_id | formula / relation | input_basis_refs | output | unit | time_scope | sensitivity |
|---|---|---|---|---|---|---|
| D-CORE | unified causal what-if v2 DAG (rd-milestone-runway) | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | see Formula Ledger | mixed | 18 month | high |

## Derived Metrics

| metric_id | formula | formula_ref | input_basis_refs | output | unit | time_scope |
|---|---|---|---|---|---|---|
| min_cash | min(ending_cash) | calc.causal_eval.v2 | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | -1094000 | CNY | 18 month |
| total_good_units | sum(good_units) | calc.causal_eval.v2 | B-03, B-04, B-05 | 79980 | unit | 18 month |
| ending_cash_18m | ending(ending_cash) | calc.causal_eval.v2 | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | 4182440 | CNY | 18 month |

## Scenario Matrix

| scenario | purpose | key_drivers | outputs | sensitivity | trigger | human_owner | no_alternative_reason |
|---|---|---|---|---|---|---|---|
| base | 重投 550 万自建智能产线 | 建线排期、2 个月账期滞后、良品率 | min_cash=-1094000; total_good_units=79980; ending_cash_18m=4182440 | 即使良率拉到 100% 仍于第 5 月断流 | 未获 >= 200 万过桥资金前禁止签设备合同 | 创始人 |  |
| outsource_first | 先外包试产保住现金并验证大单 | 零建线 CapEx、成熟外包良率 92% | min_cash=4660000 (delta +5754000); total_good_units=85560 (delta +5580); ending_cash_18m=10306680 (delta +6124240) | 最低现金 +466.0 万元，存活率 99.0% | 连续 2 季度稳定 PO 订单 >= 6,000 件再启自建 | 创始人 |  |

## Formula Ledger

| 节点 | 人话算式 | 单位 | 基准输出 | 依据来源 | 暂估标记 |
|---|---|---|---|---|---|
| 项目可用资本金 | 输入(B-01) | CNY | 8000000 | B-01 | 无 |
| 分期设备建线投入 | 分期排期输入 | CNY/month | 0 | B-02 | 无 |
| 稳态月订单需求量 | 输入(B-03) | unit/month | 6200 | B-03 | B-03 |
| 调试停机零产出 | 输入(B-04) | unit/month | 0 | B-04 | 无 |
| 产线良品率 | 输入(B-05) | ratio | 0.86 | B-05 | B-05 |
| 含税出厂结算单价 | 输入(B-06) | CNY/unit | 340 | B-06 | 无 |
| 小批量物料单价 | 输入(B-07) | CNY/unit | 215 | B-07 | 无 |
| 中批量物料单价 | 输入(B-08) | CNY/unit | 185 | B-08 | 无 |
| 大批量物料单价 | 输入(B-09) | CNY/unit | 165 | B-09 | 无 |
| 厂房折旧与固定人工 | 输入(B-10) | CNY/month | 260000 | B-10 | 无 |
| 调试后月投产原料件数 | 第 4 期起取 稳态月订单需求量，此前取 调试停机零产出 | unit/month | 6200 | B-03, B-04 | B-03 |
| 当月合格交付件数 | 调试后月投产原料件数 × 产线良品率 | unit/month | 5332 | B-03, B-04, B-05 | B-03, B-05 |
| 当月开票应收营收 | 当月合格交付件数 × 含税出厂结算单价 | CNY/month | 1812880 | B-03, B-04, B-05, B-06 | B-03, B-05 |
| 2个月账期实际回款 | 2 期前的 当月开票应收营收 | CNY/month | 1812880 | B-03, B-04, B-05, B-06 | B-03, B-05 |
| 阶梯物料单位成本 | 按 调试后月投产原料件数 分档(≤4000:小批量物料单价 / ≤8000:中批量物料单价 / 以上:大批量物料单价) | CNY/unit | 185 | B-03, B-04, B-07, B-08, B-09 | B-03 |
| 当月原料投产支出 | 调试后月投产原料件数 × 阶梯物料单位成本 | CNY/month | 1147000 | B-03, B-04, B-07, B-08, B-09 | B-03 |
| 当月回款扣原料差额 | 2个月账期实际回款 − 当月原料投产支出 | CNY/month | 665880 | B-03, B-04, B-05, B-06, B-07, B-08, B-09 | B-03, B-05 |
| 当月经营净现金 | 当月回款扣原料差额 − 厂房折旧与固定人工 | CNY/month | 405880 | B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | B-03, B-05 |
| 当月总净现金变动 | 当月经营净现金 − 分期设备建线投入 | CNY/month | 405880 | B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | B-03, B-05 |
| 月末账上现金 | 上期值(初始=项目可用资本金) + 当月总净现金变动 | CNY | 4182440 | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | B-03, B-05 |
| 18个月最低现金水位 | min(月末账上现金) | CNY | -1094000 | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | B-03, B-05 |
| 18个月累计合格产量 | sum(当月合格交付件数) | unit | 79980 | B-03, B-04, B-05 | B-03, B-05 |
| 第18个月期末现金 | ending(月末账上现金) | CNY | 4182440 | B-01, B-02, B-03, B-04, B-05, B-06, B-07, B-08, B-09, B-10 | B-03, B-05 |
