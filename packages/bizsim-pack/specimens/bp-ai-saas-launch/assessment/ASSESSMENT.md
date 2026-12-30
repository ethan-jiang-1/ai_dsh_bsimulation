# 综合评估

- source_iteration: 1
- source_basis_digest: 356f4f1f737a38590246e9e0f6a92c3796cf4d1317a3393d480c2a6e02c512b1

<!-- bizsim:brief:start -->

## Decision brief

- brief_digest: 771abf3a9908cae9e6c2f4faaf14073db2cd1b3e00dc53706fd4bf026e918149
- as_of: 2026-12-30T00:00:00.000Z
- schema: decision-brief/1

### The call

- recommendation: conditional_go
- confidence: medium — PLG 自助路线单点即跌至 -111.7 万元且 24 个月内单月未转正（不断流把握仅 24.0%）；大客户路线可将现金谷底稳在 +224.3 万元，建议先签种子大客户验证后再定编制扩张。
- owner: 创始人
- clock: 启动第 7 个月市场投放与扩招前
- reversibility: two_way
- review date: 内测上线后 90 天

### The crux

- [verified] PLG 路线最低现金 -111.7 万元，不断流把握 23.9% — 客户跨过 40/120 阶梯后团队固定成本跃升，吞噬新增毛利。 (B-01, B-03, B-07, B-08; 财务负责人/追踪上线首季付费转化与招聘节奏)
- [verified] 大客户路线最低现金 224.3 万元，PLG 保底需月增 21.1 家 — 高客单低流失显著降低获客规模需求与阶梯扩容冲击。 (B-04, B-05, B-06; 创始人/通过种子大客户签约实测)

### What would change the answer

| variable | current | threshold | effect | unit | period | source |
|---|---|---|---|---|---|---|
| PLG 方案最低现金水位 | 6000000 | >= 0 CNY | -1116712.0924 | CNY | 24 month | B-01 |
| PLG 方案不断流把握 | 2000 trials | >= 0.6 | 0.2395 | ratio | 24 month | B-05 |
| PLG 不断流月新增保底 | 16 | >= 21.1 | 21.1171 | customer/month | monthly | B-03 |

### The case against

- dissent cfo: 反对在未验证自然转化率前按 PLG 预期提前扩招至增长期团队费档位。 — resolve: 改以大客户种子签约验证作为扩招门槛，冻结非关键岗位。
- red team: 早期 AI 工具尝鲜流失偏高叠加 40/120 客台阶跃升团队费，MRR 上涨却持续亏现金。 — kill: 上线 90 天内月流失率 > 7% 或付费转化率不支持月增 >= 15 家时立即转向高客单定制试点。

### What we don't know

- 缺少真实付费转化率试点数据（B-11） (critical) — 直接决定上线后月新增能否触达 21.1 家保底线。; owner 产品负责人; route evidence:开放内测付费候补并记录真实转化率; due 上线前 30 天
- 缺少大客户年度签约周期实测（B-12） (critical) — 若采购审批过长将拉长研发后零现金流窗口。; owner 创始人; route evidence:访谈 10 家目标客户核实立项与付款流程; due 第 5 个月前

### How this run was made

- inputs: 探索型计划书示意数据 1 份（B-01..B-12，含 2 项显式缺失）
- analysis: 统一因果 what-if v2 确定性验算（含多期递推、敏感排行、保底反算与固定种子波动区间）+ 3 席独立专家评审（分歧保留）
- panel: illustrative; 3 on 1-5
- validation: assessment pass; candidate not_run; conditions none
- not done: 未计入年付预收款现金优势、融资金额稀释及私有化驻场实施人力差异。

### Your call

Question: 是否暂缓 PLG 扩招节奏，先用研发后期 90 天验证 5 家高客单种子客户再敲定主路线？

- 先验证高客单种子路线 — 守住 600 万现金安全垫（基准最低 +224.3 万元），避开阶梯人力陷阱。 (protocol: revise)
- 按原 PLG 路线满编推进 — 承担 24.0% 不断流把握与 24 个月未转正风险。 (protocol: adopt)

Recommended: 先验证高客单种子路线

### Provenance

- decisions recorded: DEC-001, DEC-002, DEC-003, DEC-004
- source iteration: 1
- source basis digest: 356f4f1f737a38590246e9e0f6a92c3796cf4d1317a3393d480c2a6e02c512b1

<!-- bizsim:brief:end -->

## Core conclusion

PLG 自助路线单点即跌至 -111.7 万元且 24 个月内单月未转正（不断流把握仅 24.0%）；大客户路线可将现金谷底稳在 +224.3 万元，建议先签种子大客户验证后再定编制扩张。

## Human decisions needed

是否暂缓 PLG 扩招节奏，先用研发后期 90 天验证 5 家高客单种子客户再敲定主路线？
