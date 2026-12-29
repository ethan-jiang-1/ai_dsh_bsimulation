# FINAL — chain-expansion-cashflow 决策简报（只读示例）

- outcome_kind: revised

<!-- bizsim:brief:start -->

## Decision brief

- brief_digest: 2e10f36256000af476cddc09f9116189b9255edaadb4e2842304aa7a1ce34b1c
- as_of: 2026-12-29T00:00:00.000Z
- schema: decision-brief/1

### The call

- recommendation: conditional_go
- confidence: medium — 12 个月逐期现金守恒验算清晰揭示“盈利却断链”风险：一次性急扩跌破零线，分批扩店全程守住安全垫，但免租期与授信缺口仍待核实。
- owner: 创始人
- clock: 签署新店租约与装修合同前
- reversibility: two_way
- review date: 首期 3 店开业满 90 天

### The crux

- [verified] 一次性急扩 10 店虽全年账面盈利，但在前 4 个月现金跌破 0 元断链 — 前 3 个月集中支出 280 万元 CapEx 叠加 45 天回款滞后，形成明显峰值融资缺口。 (B-01, B-02, B-03, B-04; 创始人/按月复核装修付款节点与商场回款日历)
- [verified] 分批扩店（先 3 后 4）并压回 20 天账期可全程守住 30 万元安全垫 — 分散 CapEx 并用首期经营净现金流反哺二期建设，最低现金维持在安全垫之上。 (B-01, B-02, B-04, B-05; 财务负责人/签约前落实商场 20 天回款条款)

### What would change the answer

| variable | current | threshold | effect | unit | period | source |
|---|---|---|---|---|---|---|
| 结算账期与扩店节奏（B-04） | 45 days / 急扩 | 现金低于 300,000 CNY 安全垫 | -1864200 | CNY | month 1-12 | B-04 |
| 单店月营收达成率（B-05） | 160000 | 营收低于计划 80% 需延后二期 | 1551933.33 | CNY | month 1-12 | B-05 |

### The case against

- dissent cfo: 明确反对在无授信批复下前 3 个月集中投放 280 万 CapEx，否则第 3–4 月直接断链。 — resolve: 改为先 3 后 4 分批节奏并锁定商场回款账期不超过 20 天。
- red team: 新店开业爬坡慢于预期同时商场押款拖长至 60 天，导致二期启动时再次触及安全垫红线。 — kill: 账上可用现金跌破 40 万元或首期 3 店连续两月未达预期营收 80% 时立即暂停二期签约。

### What we don't know

- 缺少新店商场免租期书面补充协议（B-06） (critical) — 若无免租期，装修期房租将直接抬升前两月现金流出。; owner 拓展负责人; route evidence:签约前向招商方索取盖章免租期确认函; due 签约前
- 缺少银行授信批复额度（B-07） (critical) — 没有备用额度时一切谷底缺口只能靠自有现金硬扛。; owner 财务负责人; route evidence:明确以自有现金 30 万元为硬红线并向银行询证备用额度; due 二期启动前

### How this run was made

- inputs: 多期连锁扩店账本 1 份（B-01..B-07，含 2 项显式缺失）
- analysis: 12 个月逐期现金守恒与账期滞后验算 + 3 席独立专家评审
- panel: illustrative; 4 on 1-5
- validation: assessment pass; candidate not_run; conditions none
- not done: 未计入企业所得税分期预缴与门店闭店违约金，不含真实商场客流抽样。

### Your call

Question: 一次性急扩 10 店会在第 3–4 月现金断链，是否改为“先开 3 家试点、达标后再扩 4 家”并严守 30 万元安全垫？

- 采纳分批扩店（先 3 后 4） — 全程守住 30 万元安全垫，靠首期正现金流滚开二期。 (protocol: revise)
- 坚持一次性急扩 10 店 — 必须先补足外部过桥资金，否则面临爬坡期资金断链。 (protocol: adopt)

Recommended: 采纳分批扩店（先 3 后 4）

### Provenance

- decisions recorded: DEC-001, DEC-002, DEC-003, DEC-004
- source iteration: 1
- source basis digest: a04c57e59e48c915e3bbfca50412fa2de977ef266f2b19d2d63c121d1e2bad13

<!-- bizsim:brief:end -->

## Decision question

从 3 家店扩到 10 家店，未来 12 个月账面盈利时现金流会不会在爬坡期断链？应一次性急扩还是分批扩店？

## BP basis and fragile assumptions

期初现金 1,800,000 CNY（B-01）、安全垫 300,000 CNY（B-02）、单店 CapEx 400,000 CNY（B-03）来自计划书；45 天账期（B-04）与单店月营收 160,000 CNY（B-05）为待验证条件项；免租期协议（B-06）与银行授信（B-07）标为缺失。

## Scenario table

| scenario | outputs | delta | trigger |
|---|---|---|---|
| base | 前 3 月急投 280 万 CapEx，谷底跌破 0 元出现断链缺口 | 违反 30 万安全垫约束 | 现金低于 30 万元暂停签约 |
| staged_pilot | 先 3 后 4 分批投入并压账期至 20 天，全程守住安全垫 | 消除断链风险并实现回本 | 首期 3 店满 90 天现金流转正放行二期 |

## Key judgments

- D-001：一次性急扩 10 店虽全年盈利，但在爬坡期现金跌破安全垫并出现断链缺口。
- D-002：改为分批扩店并将账期压至 20 天后，全程守住安全资金垫且年末正向回笼。
- D-003：免租期补充协议与银行授信批复缺失，签约前不得计入缓冲假设。

## Expert panel

三席保留分歧（split）：CFO 反对一次性急扩（oppose）；运营席有条件支持分批扩店（conditional）；CMO 看好区域密度但同意以现金安全为先（support）。

## Red team

核心翻盘风险：新店爬坡慢于预期叠加商场账期拉长，导致二期启动时再次触及 30 万红线。

## Risks and triggers

- 停损信号：任意月份预测可用现金低于 30 万元，立即冻结新增租约。
- 放量信号：首期 3 店开业满 90 天稳定正现金流且书面落定免租期与 20 天账期。

## 90-day actions

1. 第 1–30 天：仅签首期 3 店，谈定 20 天联营回款与书面免租期（补齐 B-06）。
2. 第 31–60 天：逐周监控首期门店实际回款与毛利，同步向银行询证备用授信（补齐 B-07）。
3. 第 61–90 天：按实测现金余额重跑 12 个月现金轨迹后决定二期 4 店启动时点。

## Evidence map

| claim | basis | judgment | decision | evidence |
|---|---|---|---|---|
| 一次性急扩谷底断链 | B-01, B-02, B-03, B-04, B-05 | D-001 | DEC-004 | SRC-1 |
| 分批扩店守住安全垫 | B-01, B-02, B-03, B-04, B-05 | D-002 | DEC-004 | SRC-1 |
| 缺失协议不计入缓冲 | B-06, B-07 | D-003 | DEC-003 | SRC-1 |

## Human decision record

DEC-004（revised）：由创始人拍板否决一次性急扩，采纳先 3 后 4 分批扩店并锁定 30 万元现金安全垫。

## Open gaps

- B-06：新店商场免租期书面补充协议。
- B-07：银行授信批复额度与提款条件。
