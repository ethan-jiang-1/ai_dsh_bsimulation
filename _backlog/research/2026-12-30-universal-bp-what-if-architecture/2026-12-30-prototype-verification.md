---
topic: 2026-12-30-universal-bp-what-if-architecture
intent: 记录统一受治理 What-If 因果引擎最小原型在 3 份跨行业探索型 BP 与 10 项对抗故障注入下的真实执行结果、性能延迟与提炼出的契约边界。
---

# 统一 What-If 因果推演引擎原型验真报告（2026-12-30）

> **执行环境**：零外部运行时依赖纯 TypeScript 原型（通过 `pnpm exec tsx` 实跑于仓外 scratch 目录，未修改 `packages/`、`openspec/` 或 `vendor/dsh/`）。  
> **验真结论**：**3 份截然不同的探索型 BP 全部跑在同一个未改动的统一因果引擎上**，单次求值耗时 **0.13–0.40 ms**（远低于 `<16ms` 交互红线），**10/10 对抗故障注入全部按预期拦截或诚实降级**。

---

## 1. 三份跨行业探索型 BP 实跑结果（同一套引擎零改动）

| 探索型 BP 样例（时间跨度） | 方案对比（最低现金 / 期末 / 关键结果） | 敏感性排行 Top 3（Swing） | 反向求解保底红线（Goal-Seek） | 区间存活概率（固定 `seed=20261230`, `N=2000`） | 单次耗时 |
|---|---|---|---|---|---|
| **BP-1 · 新消费连锁跨城扩张（3 店→10 店，24 月）** | `aggressive_10`：**-20.5 万** / 632.7 万 / 第 19 月回本<br>`staged_pilot`：**+91.4 万** / 506.7 万 / 第 23 月回本 | ① 成熟单店月营收（404.7 万）<br>② 单店装修设备投入（252.0 万）<br>③ 单店月固定房租人工（99.2 万） | 激进铺开要不断流，成熟单店月营收最低须达到 **213,836 CNY/店·月**（32 次二分收敛，残差 `0.0004`） | `aggressive_10`：**16.7%**（P10 `-146.3 万` / P50 `-59.0 万` / P90 `+17.4 万`，首要风险：**单店装修投入 55.1%**）<br>`staged_pilot`：**58.0%**（P10 `-128.4 万` / P50 `+22.6 万` / P90 `+173.9 万`） | `0.402 ms` |
| **BP-2 · AI / B2B SaaS 0→1 新产品立项（前 6 月零收入纯研发，24 月）** | `plg_base`：**-111.7 万** / MRR 69.4 万 / 单月未转正（受阶梯团队成本跃升拖累）<br>`enterprise_pivot`：**+224.3 万** / MRR 84.1 万 / 第 18 月转正 | ① 单客户月订阅客单价（759.2 万）<br>② 上线后月新增付费客户（334.3 万）<br>③ 单客户月算力成本（188.6 万） | 要撑满 24 个月不断流，上线后月新增付费客户最低须达到 **21.12 家/月**（含 `status: missing` 态仍可反算） | `plg_base`：**23.9%**（P10 `-279.3 万` / P50 `-116.5 万` / P90 `+98.8 万`，首要风险：**客单价 86.4%**） | `0.393 ms` |
| **BP-3 · 硬科技制造转型（自建智能产线 vs 外包试产，18 月）** | `self_build`：**-109.4 万** / 期末 418.2 万 / 合格 79,980 件<br>`outsource_first`：**+466.0 万** / 期末 1,030.7 万 / 合格 85,560 件 | ① 稳态月订单需求量（148.4 万）<br>② 产线良品率（130.1 万）<br>③ 厂房折旧与固定人工（80.0 万） | **`unachievable_in_bounds`**：即使良品率做到 **100%**，前期 550 万设备 + 2 个月回款账期仍会在第 5 月断流 | `self_build`：**0.0%**（P10 `-166.0 万` / P50 `-115.9 万` / P90 `-58.6 万`，首要风险：**月订单量 85.5%**）<br>`outsource_first`：**99.0%**（P10 `+199.9 万` / P50 `+365.6 万` / P90 `+433.4 万`） | `0.130 ms` |

### 三个极具说服力的发现（单点平均算账根本看不出来）
1. **BP-1 平均值谬误铁证**：单点看 `aggressive_10` 仅缺口 20.5 万（看似小事），但一旦叠加装修超支与新城市客流折损，**不断流把握暴跌到 16.7%**，而 `staged_pilot` 把存活率拉升到 **58.0%**。
2. **BP-2 阶梯成本吞噬陷阱**：`plg_base` 做到 69.4 万 MRR 却因客户跨过 `40 / 120` 阶梯触发固定团队费跃升导致现金流持续吃紧，反而高客单低流失的 `enterprise_pivot` 安全得多。
3. **BP-3 诚实反算揭穿幻想**：传统思维容易误以为“把良品率抓上去自建产线就行”；反向求解直接亮红灯——**在回款到达前资金早已见底，靠良率根本无解**，先外包试产把存活率从 `0.0%` 抬到 `99.0%`。

---

## 2. 十项对抗故障注入实测结果（10/10 PASS）

| 编号 | 故障注入场景 | 实测结果 | 真实报错/返回摘要 |
|---|---|---|---|
| **F1** | 当期循环引用（`a → b → a`） | **PASS（拒绝）** | `[cycle] within-period cycle detected among nodes: a, b (use prev()/lag() for cross-period feedback)` |
| **F2** | 混合币种相加（`CNY + USD`） | **PASS（拒绝）** | `[dim] node "s" (add operands): expected "CNY", got "USD"` |
| **F3** | 缩放/模糊单位（`万元`，`R-033`） | **PASS（拒绝）** | `[dim] node "a": ambiguous or scaled unit "万元" refused (R-033)` |
| **F4** | 速率与存量相加（`CNY/month + CNY`） | **PASS（拒绝）** | `[dim] node "s" (add operands): expected "CNY/month", got "CNY"` |
| **F5** | 异构实体相加（`customer + store`） | **PASS（拒绝）** | `[dim] node "s" (add operands): expected "customer", got "store"` |
| **F6** | `status: "missing"` 依据漏入正向计算 | **PASS（拒绝）** | `[basis] node "new_cust_per_mo" (B-003) has status "missing" and cannot enter forward calc` |
| **F6b** | 同一 `missing` 节点走反向求解 Goal-Seek | **PASS（求解）** | `21.1171 customer/month` |
| **F7** | 核心杠杆 `vital_lever > 12`（V-1 防 50 变量陷阱） | **PASS（拒绝）** | `[struct] vital_lever count 13 exceeds cap 12 (V-1 guard: 50-driver trap)` |
| **F8** | 固定种子 `seed=20261230` 蒙特卡洛两次重跑 | **PASS（逐比特一致）** | `deepEqual(run1, run2) === true` |
| **F9** | 不可达成的 Goal-Seek（求 1 亿最低现金） | **PASS（诚实无解）** | `status: "unachievable_in_bounds", solved_value: null, achieved_value: -1094000` |
| **F10** | 红队漏项审计（V-2：删掉 BP-2 流失率节点） | **PASS（立刻抓出）** | `ok: false, missing: [churn]` |

---

## 3. 原型实跑暴露并提炼进 Issue 01 的契约要点

1. **复合无量纲速率单位**：真实 SaaS 流失率写为 `ratio/month`，量纲解析器须将 `ratio` / `scalar` 视为无量纲因子参与乘除（例如 `customer * (ratio/month) = customer/month`）。
2. **`schedule` 排期输入与 `if_period_gte` 不可或缺**：跨期分批 CapEx、分批开店、前 N 月纯研发零收入、产线调试延迟全靠 `schedule` + `if_period_gte` 自然表达，无需写死任何行业代码。
3. **`prev()` / `lag()` 无环拆解必须显式纳入契约**：允许跨期读取 `stock` 上期值与任意节点滞后值，并把它们排除出当期拓扑排序边，但**保留**在 `basis_refs` / `conditional_refs` 血缘闭包里，确保暂估标记永不丢失。
4. **未实测项诚实声明**：本报告为**确定性原型与故障注入证据**，**未运行带模型凭证的真实大模型轨迹实测**（LLM 编写因果图的一次成功率与零读源码率归入 [Issue 01](../../_archive/issues/2026-12-30-01-bp-lock-engine-and-skills.md) / [Issue 03](../../issues/2026-12-30-03-retire-legacy-engines-and-guide-extension.md) 的 `probe:trajectory` 验收门）。

## 4. 零黑话交互体验原型

直接用浏览器离线打开本目录 [ux/index.html](ux/index.html)（仅 `ux/index.html` + `ux/demo.js`，零外部依赖，支持浅/深色切换），即可在同一套极简界面里切换上述 3 份截然不同的探索型 BP 并亲手拉滑块、点「⚡ 最坏情况试一下」、看「不断流把握 XX%」与透明中文算式账本。
