---
topic: 2026-12-30-universal-bp-what-if-architecture
intent: 复盘 BizSim 推演引擎从通用 What-If 滑向垂类小买卖算账器的历史拐点，重新确立「面向探索型 BP、以透明因果赢得说服力」的产品北极星与四层架构边界，并盘点 12-30 既有资产的去留。
---

# 产品北极星重校准：从「日常小买卖算账器」回归「探索型 BP 通用推演助手」

> **性质声明**：本研究材料为非权威讨论记录，仅用于厘清产品定位、技术取舍与既有资产转轨方案；不直接授权改动运行态代码或 `openspec/` 契约。

---

## 1. 演进复盘与病灶定位

回溯仓库真实历史记录，推演引擎的抽象层级在两个月内经历了一次明显的偏航：

| 时期与历史锚点 | 当时的定位与核心设计 | 抽象层级 |
|---|---|---|
| **2026-10-22**（`2026-10-22-deterministic-calculator` · [simulation-method.md](../../../docs/architecture/simulation-method.md)） | **BP in, falsifiable decision brief out**。围绕 `推演依据 (B-*) → 驱动因子树 → Scenarios → 少量通用封闭公式`，靠程序杜绝模型心算（[R-032](../../../openspec/rejected/artifacts.md#r-032)），决策价值来自红队证伪、多席专家独立分歧与人类 H0/H1/H2 拍板。 | **纯通用方法论** |
| **2026-12-13**（[extensible-bizsim-framework-and-agent-legibility.md](../../_archive/research/2026-12-13-extensible-bizsim-framework-and-agent-legibility/extensible-bizsim-framework-and-agent-legibility.md)） | 提出「治理不变核 + 正交模拟范式」，列举的候选范式全部跨行业通用：确定性 What-If、多期动态现金流、蒙特卡洛风险分布（[T-003](../../../openspec/triggers.md)）、多主体博弈（Wargame）、阶段门期权决策树（[T-009](../../../openspec/triggers.md)）。 | **通用决策科学范式** |
| **2026-12-26**（`2026-12-26-unit-payback-closed-formulas`） | 为配合咖啡店单店样例交互滑块，在 `what-if.ts` 塞入 4 条门店单店回本公式，开始向特定生意形态写死公式。 | **出现垂类倾斜** |
| **2026-12-29 / 12-30**（[2026-12-29-simulation-engine-architecture](../../_archive/research/2026-12-29-simulation-engine-architecture/README.md)） | 为追求中小老板 10 秒看懂且受限于 `R-032`，将抖音投流退货复购（`funnel-cohort`）、冬装 MOQ 备货压款（`inventory-working-capital`）、美团团购抽佣分流（`pricing-channel-mix`）直接升格为与 `what-if` / `multi-period-cashflow` 平起平坐的 #3/#4/#5 核心引擎。 | **严重混层：垂类算账器占据核心引擎位** |

### 两个根本病灶

1. **产品定位错位（Daily Ops ≠ Exploratory BP）**
   - 抖音投 10 万退货 42% 赚不赚钱、冬装起订 2,000 件压多少货、美团上 75 折团购划不划算，属于**已经跑顺的日常经营算账（Daily Ops）**。熟生意老板对这些参数心里有数，用 Excel 五分钟即可拍板；它们本质上不是“推演”，更配不上 BizSim 的重型治理体系（红队、多席专家盲审、独立 Validator PEV、H0/H1/H2 人工门禁）。
   - BizSim 真正服务的对象是**面向未来、有突破、往前探索的 Business Plan**——新业务 0→1 立项、商业模式转型、新市场/出海、重资本建产线/扩城、并购/融资押注。探索型 BP 的共同特征是“没有走过这条路、关键参数多为未知区间、需要助手帮决策者看穿因果结构与生死边界”。
   - 把三个小买卖计算器放在主舞台（设置页、体验台、`start/SKILL.md` 问数示例），会直接带偏产品心智，让真正带着前沿/转型 BP 来的用户觉得格局错位。

2. **底层引擎抽象混层（病根其实早在旧 `multi-period-cashflow` 就已埋下）**
   - **旧 `what-if` 根本不通用**：[what-if.ts](../../../packages/bizsim-pack/src/shared/what-if.ts) 中只有 9 条写死的一行公式（5 条早期 SaaS 算式 + 4 条咖啡店单店算式），连「单价 − BOM − 渠道费 − 履约 − 阶梯人力」都表达不了。正是这 9 条死公式逼得后续不断靠“加垂类引擎”打补丁。
   - **旧 `multi-period-cashflow` 也不是纯通用引擎**：[multi-period-cashflow.ts](../../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts) 预设了一套标准贸易/门店财务科目（`revenue` / `gross_margin` or `cogs` / `fixed_opex` / `variable_spend` / `capex` / `ar_days` / `ap_days`），且每期营收/费用全靠 LLM 手填数组，缺乏由上期状态滚出下期结果的因果递推。面对前 18 个月无收入的 AI/硬科技研发 BP、双边平台冷启动 BP 或金融/并购 BP，这套模板同样别扭。
   - 同时，把“单期（`what-if`）”和“多期（`multi-period-cashflow`）”人为劈成两套互斥引擎，开启了“按财务表形状切引擎”的斜坡——从那一刻起，后面滑向抖音、备货、美团三套小买卖算账器几乎是顺理成章的。

---

## 2. 重新定调产品北极星：以「说服力」为核心

BizSim 的核心追求不是“功能有多复杂”，也不是“强行把界面做简陋”，而是**做完一次推演后，结果真正让人信服**。

对一份探索型 BP 而言，真正有说服力的辅助必须回答五个连贯的问题：

1. **为什么是这个结论？** — 不是黑盒给出一段漂亮话，而是把透明、可检查的因果关系链摊在决策者面前。
2. **这件事到底是怎么回事？** — 哪些数字是已核实事实，哪些是有界暂估假设，哪些是完全未知的缺口，三者物理隔离、一眼分清。
3. **成立靠哪几个前提，动哪一个会死？** — 用敏感性龙卷风和一键压力挑衅，直接亮出盘面最脆弱的 2–3 个死穴。
4. **不知道未来数字时，底线在哪里？** — 不逼人瞎猜不存在的转化率或复购率，直接反向求解“至少要做到多少才成立”，让决策者凭经验判断做不做得到。
5. **多假设同时波动时，有多大概率活下来？** — 克服单点预测的平均值谬误，用不确定性区间和达标概率呈现真实风险。

> **定调一句话**：**BizSim 是帮人推演「面向未来、往前探索的 Business Plan」的高说服力助手，不是日常小买卖计算器。核心引擎应当极少、极纯、彻底与行业解耦；具体商业逻辑（无论现金流、研发烧钱、SaaS 增长还是开店/投流）作为透明可审查的模型跑在通用引擎上，由红队、多席专家和人去挑刺证伪。**

### 2.1 双面架构原则（Two-Face Principle：专业复杂留后台，零黑话呈现给普通人）

传统工具（Excel + `@RISK` / Causal / Vensim）并非数学上做不到，而是**把建模复杂度（空白画布、公式语法、概率分布名、统计术语）全部甩给了使用者**，导致只有过分专业的人才会用、一般决策者根本用不起来。

BizSim 的核心壁垒在于**把专业厚度与使用门槛彻底劈开**：
- **背面（Agent + 确定性引擎扛下 100% 专业难度）**：由智能体与确定性因果图完成强量纲代数校验、无环拓扑、多期存量-流量递推、龙卷风敏感性、反向二分求解与固定种子联合抽样；
- **正面（普通决策者 10 秒看懂、直接验证的 4 句人话）**：
  1. **先看怎么算出来的** — 展开小学算式级中文表达式 + 三色依据来源（已核实 / 暂估 / 缺口），不露 `DAG` / `basis_digest`；
  2. **最怕哪 3 件事出错？** — 自动挑出 Top 3–5 根最致命的可调杠杆滑块与影响排行，不露 `Tornado`；
  3. **不知道能做到多少？看保底红线** — 直接反算“至少要做到多少才不断流/不亏损”，不露 `Goal-Seek`；
  4. **拿不准区间时，有多大把握活下来？** — 直白报出“不断流把握 XX%”、最顺/正常/最背现金谷底与“最值得先花小钱摸清哪 1 件事”，不露 `Monte Carlo` / `Triangular` / `Spearman`。

---

## 3. 新的四层干净架构边界

将一切非正交的行业科目与求解视角归位后，系统边界收敛为四层：

```text
+-----------------------------------------------------------------------+
|  层 1 · 治理不变核 (Governance Kernel)                                  |
|  bsim 单写者 · 推演依据 (B-*/SRC-*) · 红队证伪 · 独立专家分歧 · PEV      |
|  H0/H1/H2 人工拍板 · DECISION.json -> FINAL.md 唯一终局交付              |
+-----------------------------------+-----------------------------------+
                                    |
+-----------------------------------v-----------------------------------+
|  层 2 · 单一默认通用引擎：统一 What-If 因果推演引擎                       |
|  覆盖 85%–90% 探索型 BP：单期(T=1) 与多期递推(T=3..60) 同一套因果图       |
|  内置 4 大分析视角（无需切引擎）：                                       |
|    ① 方案对比与滑块试算   ② 自动敏感性龙卷风                              |
|    ③ 未知假设反向求解(Goal-Seek)   ④ 区间不确定性仿真(Monte Carlo)        |
+-----------------------------------+-----------------------------------+
                                    |
+-----------------------------------v-----------------------------------+
|  层 3 · 领域建模蓝图层 (Blueprints & Specimens, 非核心引擎)              |
|  标准多期现金流 / SaaS 增长 / 硬科技研发跑道 / 跨城扩张 / (可选专项运营参考) |
|  提供参考骨架与红队漏项核查表，绝不占据顶层核心引擎位                        |
+-----------------------------------+-----------------------------------+
                                    |
+-----------------------------------v-----------------------------------+
|  层 4 · 远期正交扩展位 (按 Trigger 触发，绝不预造)                        |
|  仅保留数学结构与因果图本质异构的 2 类独立范式：                           |
|    • decision-tree（阶段门实物期权：决策×概率分叉 + 逆向归纳 + VOI）       |
|    • wargame（多方博弈：对手动态反制收益矩阵 + 稳健策略）                   |
+-----------------------------------------------------------------------+
```

之所以**现阶段只需要 1 个统一 What-If 引擎**：
- **多期推演 / 爬坡 / 现金流**不是另一个引擎，只是 What-If 的**时间维度（`T=N` + 上期状态引用 `prev()`）**；
- **蒙特卡洛不确定性（[T-003](../../../openspec/triggers.md)）**也不是另一个引擎，只是**跑在同一份 What-If 模型上的概率求解模式**（用户不该在立项时二选一“选 What-If 还是选蒙特卡洛”）；
- **行业财务结构**更不是引擎，只是帮助在 What-If 上搭规范模型的**蓝图模板**。

---

## 4. 2026-12-30 既有落地资产盘点（留什么 vs 调什么）

12-30 落地的工程底座扎实且通用，完全没有白费；需要纠偏的是**顶层定位与部分前台体验**：

### 4.1 完整保留的通用基础设施
- **开闭内核与 20 处硬编码清零**：`SimulationMethod` 三层同构注册、跨引擎投影/简报核对/面板摘要/重跑快照/diff 已解耦，为未来真正正交的 `decision-tree` / `wargame` 留好了干净接缝。
- **自说明发现与防越界机制**：`ENGINE.md` 生成器（[method-manifests.ts](../../../tools/build/method-manifests.ts)）、Lead 静态 `sim-engines` Skill、`bizsim_methods` 第 8 工具（[typed-tools.ts](../../../packages/bizsim-pack/src/host/typed-tools.ts)）与审批硬锁 `bsim method set`（[method-set.ts](../../../packages/bizsim-pack/src/lib/method-set.ts)）均直接复用。
- **前端槽位与零依赖可视化基座**：DSH `SlotFactory`（`bizsim.studio.lab.host`，[registration.tsx](../../../packages/bizsim-pack/src/client/registration.tsx)）与纯 `--dsw-*` 的 [chart-kit.tsx](../../../packages/bizsim-pack/src/client/decision/chart-kit.tsx)（双控滑块、瀑布图、堆叠带、一键挑衅、草稿回流）直接服务统一 What-If Studio。
- **少数据问数与倒推方法论**：「不知道未来数字时绝不硬猜，直接倒推成立底线 + 红黄绿灯诚实降级」对探索型 BP 同样是绝配（仅需将问数话术从“进货价/退货/定金”回调为面向探索型 BP 的通用关键前提）。

### 4.2 需要回收/纠偏的错位资产与实测 UX 缺口
- **抽象位错位**：
  - [funnel-cohort.ts](../../../packages/bizsim-pack/src/shared/methods/funnel-cohort.ts)、[inventory-working-capital.ts](../../../packages/bizsim-pack/src/shared/methods/inventory-working-capital.ts)、[pricing-channel-mix.ts](../../../packages/bizsim-pack/src/shared/methods/pricing-channel-mix.ts) 三个垂类日常算账引擎不应继续占据顶层核心引擎位。
  - [multi-period-cashflow.ts](../../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts) 长期应收敛为统一 What-If 之上的「标准多期现金流建模蓝图」。
  - [settings.tsx](../../../packages/bizsim-pack/src/client/settings/settings.tsx) 目前将 5 个互斥引擎卡直接推给用户选择，且徽章显示 `formulaCount`（工程词），偏离了统一 BP 推演体验。
- **12-30 代码实测发现的既有 UX 与验证缺口**（转轨时须一并收口）：
  1. [guide.tsx](../../../packages/bizsim-pack/src/client/intake/guide.tsx) 首屏仍为旧咖啡店静态三栏文字，切到其他样例时页眉/标题/横幅仍硬编码咖啡店文案（严重串台），且缺少“用这套模型推演我的 BP”转化按钮；词典仍残留“静态单店回本 / 随下一里程碑升级”过时描述。
  2. [tool-views.tsx](../../../packages/bizsim-pack/src/client/expert/tool-views.tsx) 对话流 `bizsim_calc` 回执卡机械截取 JSON 前 2 个英文原始键，缺中文指标名、暂估黄牌和核心生死线提炼。
  3. [inventory-wc-lab.tsx](../../../packages/bizsim-pack/src/client/decision/inventory-wc-lab.tsx) 的红线被绑成 `sum.peak_working_capital_tied`（随自己跑的峰值线），失去撞线预警意义。
  4. 4 份新样例各自残留 20 个脚手架 `*.template.*` / `ANSWERS.example.json` / `bin/bsim.cmd` 文件（合计 80 个多余文件）。
  5. 12-30 全部 4 个 Issue 均在无凭证环境下收口，`probe:trajectory` 全程 `BLOCKED`，**零真实大模型轨迹实测**验证选型、问数与零读源码效果（`T-034`）。
