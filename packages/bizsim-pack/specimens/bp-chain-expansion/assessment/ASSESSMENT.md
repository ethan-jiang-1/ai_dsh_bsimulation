# 综合评估

- source_iteration: 1
- source_basis_digest: 6bb99692aee9865395404b2cdd435980d6d4030e2fd3d066854db41f545660c8

<!-- bizsim:brief:start -->

## Decision brief

- brief_digest: 09166ffccf83c0e2a87b368aac3b97a8778a1936a679c31f2c769a02812bfddc
- as_of: 2026-12-30T00:00:00.000Z
- schema: decision-brief/1

### The call

- recommendation: conditional_go
- confidence: medium — 激进铺开 10 店单点即出现 -20.5 万元现金缺口，叠加合理波动不断流把握仅 16.7%；改用先试点 3 家再扩可将最低现金抬至 +91.4 万元，建议先试点并锁定关键前提。
- owner: 创始人
- clock: 签署二期 4 家门店租约前
- reversibility: two_way
- review date: 试点满 6 个月

### The crux

- [verified] 激进方案单点最低现金为 -20.5 万元，不断流把握仅 16.7% — 前 4 个月集中建店与 2 个月爬坡延迟叠合，造成第 6 月左右资金穿底。 (B-01, B-03, B-04, B-09; 财务负责人/复核异地装修报价与银行授信)
- [verified] 先试点再扩把最低现金提升至 91.4 万元，保底线约 21.4 万元/店·月 — 分批开店让首批新店先度过爬坡期并产生正现金流。 (B-05, B-06, B-07; 创始人/用试点店非促销流水核验)

### What would change the answer

| variable | current | threshold | effect | unit | period | source |
|---|---|---|---|---|---|---|
| 激进方案最低现金水位 | 4500000 | >= 0 CNY | -204600 | CNY | 24 month | B-01 |
| 激进方案不断流把握 | 2000 trials | >= 0.6 | 0.167 | ratio | 24 month | B-05 |
| 不断流单店月营收保底线 | 200000 | >= 213836 | 213836.478 | CNY/(store*month) | monthly | B-05 |

### The case against

- dissent cfo: 反对在未锁定装修总包和冷链运费的情况下 4 个月连开 7 家新店。 — resolve: 改走先试点 3 家方案，并补齐书面装修总包与冷链报价。
- red team: 跨城装修超支 15%–25% 叠加新城市客流打折，导致资金在爬坡空窗期断流。 — kill: 任一试点店装修超支 > 15% 或连续 2 个月成熟营收 < 17 万元时立即冻结二期开店。

### What we don't know

- 缺少跨城选址人流实测（B-10） (critical) — 无法确认新城市能否达标 21.4 万元保底线。; owner 市场负责人; route evidence:完成目标商圈工作日与周末踩点实测; due 签约前
- 缺少异地冷链供应链正式报价（B-11） (critical) — 若运费吞掉 3–5 个百分点毛利将直接压穿现金缓冲。; owner 供应链负责人; route evidence:索取冷链供应商书面阶梯报价单; due 试点第 60 天

### How this run was made

- inputs: 探索型计划书示意数据 1 份（B-01..B-11，含 2 项显式缺失）
- analysis: 统一因果 what-if v2 确定性验算（含多期递推、敏感排行、保底反算与固定种子波动区间）+ 3 席独立专家评审（分歧保留）
- panel: illustrative; 3 on 1-5
- validation: assessment pass; candidate not_run; conditions none
- not done: 未包含银行授信利息、加盟费收入与税负递延，也未采集真实城市客流抽样。

### Your call

Question: 是否放弃 4 个月激进铺满 10 店，改为先试点 3 家并在验证营收与冷链毛利后再开二期 4 店？

- 改为先试点 3 家再扩 — 最低现金升至 +91.4 万元，可控验证新城市客流与冷链毛利。 (protocol: revise)
- 维持 4 个月激进铺开 — 承担仅 16.7% 不断流把握与前期资金穿底风险。 (protocol: adopt)

Recommended: 改为先试点 3 家再扩

### Provenance

- decisions recorded: DEC-001, DEC-002, DEC-003, DEC-004
- source iteration: 1
- source basis digest: 6bb99692aee9865395404b2cdd435980d6d4030e2fd3d066854db41f545660c8

<!-- bizsim:brief:end -->

## Core conclusion

激进铺开 10 店单点即出现 -20.5 万元现金缺口，叠加合理波动不断流把握仅 16.7%；改用先试点 3 家再扩可将最低现金抬至 +91.4 万元，建议先试点并锁定关键前提。

## Human decisions needed

是否放弃 4 个月激进铺满 10 店，改为先试点 3 家并在验证营收与冷链毛利后再开二期 4 店？
