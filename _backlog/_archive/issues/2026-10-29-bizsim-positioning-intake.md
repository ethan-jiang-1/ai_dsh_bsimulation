# Issue: BizSim 产品定位与输入准入 — 先把一个决策问题说清楚

> 统一研究入口：[`2026-10-29-bizsim-product-journey`](../../research/programs/2026-10-29-bizsim-product-journey/README.md)。本卡的初步定位与准入分析已并入统一主卡，保持为历史候选，不单独开 implementation change。

> 立卡: 2026-10-29 | 状态: 已结 | 类型: Feature

## 问题与期望结果

用户打开 BizSim 时，目前能看到“新建推演”、BP 输入和几个评审类型，但不知道：

- 这个插件究竟替他解决什么商业问题；
- 什么样的 BP、方案或预案才是合格输入；
- 输出是预测、方案生成、分析报告，还是方案 A/B 的比较；
- 缺数据时会怎样；
- 什么情况下 BizSim 会拒绝或要求补充；
- 最后谁做决定。

现有产品能力其实已经围绕 `BP -> Simulation Basis -> scenarios -> panel/validation -> Decision Brief` 建立，但入口没有把这条主线翻译成用户任务。更严重的是，新入口收集的 question 当前没有写入新 case 的 `RUN.md`，所以核心输入在创建路径中丢失。

期望把 BizSim 明确成：

> **面向一个具体经营决策的有界方案评审：基于一份已有 BP/方案/预案，在明确的边界和证据条件下比较有限候选路径，输出带依据、反方、缺口、触发条件和人工决策卡的 Decision Brief。**

## 当前情况

- README 已定义 BizSim 是 what-if reasoning，不是 forecast，并保留人类最终决定权，但入口没有以此作为首屏承诺。
- 新建表单只收 `question`、BP 和 `runType`，没有解释合格问题、BP 最低内容、输出结构和不适用请求。
- `quick_review`、`stress_test`、`decision_review` 被并列显示为“评审类型”，却没有产品语义。
- `createCase()` 校验 question，但调用 `initRun()` 未传 question；`RUN.md` 仍由默认 `TBD in H0.` 初始化。
- 现有 `new-simulation-entry` change 解决了“新问题创建新 case”的入口问题，但不等于解决了产品 onboarding 和输入准入；其 proposal/tasks 对旧 case session marker 的范围也不一致。
- case 内部已经有 H0 frame、Basis/source ledger、scenario、panel/PEV、Decision Brief 和 H0/H1/H2 人工决策契约，可作为产品说明的事实基础。

详细证据与推荐已合并至 [`bizsim-product-journey` research program](../../research/programs/2026-10-29-bizsim-product-journey/README.md)。

## 未决问题

1. 首版是否把 `decision_review` 设为唯一对外主任务，默认支持“方案是否值得推进 / A/B/C 哪条路径更合理”？推荐是。
2. `quick_review` 和 `stress_test` 是后续用户模式，还是仅作为内部执行强度保留？推荐先不在首屏并列暴露。
3. 输入预检中的“软缺口”是否允许进入 H0，还是在提交前强制补齐？推荐：只对产品边界硬拒绝；内容缺口进入 H0，但必须显式展示影响，不自动补数字。
4. 首屏 intro、输入预检和新建表单是否属于一个 OpenSpec change，还是拆成 onboarding 与 case-creation 两个 change？推荐按能力边界拆：本 issue 先承载定位/准入/引导契约，沿用 `new-simulation-entry` 的 case 创建修复作为相邻落地。

## 下一步

1. 产品确认首版主任务和 `decision_review` 默认语义。
2. 形成一个 OpenSpec change：首屏定位、合格输入说明、硬拒绝/软引导、输出预期和默认入口。
3. 修正 `question` 持久化，并补 `RUN.md`/Cases projection 的行为测试。
4. 修正新 case 创建的目录所有权/并发清理、受保护 root 预检和多 profile root 解析，再统一 `new-simulation-entry` proposal/spec/tasks。
5. 用一个真实 BP 做首屏 -> 输入预检 -> H0 -> Decision Brief 走查；未运行的验证不写成已通过。

## 方案与取舍

### 推荐：决策评审优先

对外主任务固定为：

```text
一个经营决策 + 一份已有 BP/方案/预案 + 有限候选路径
    -> 有界 what-if + 证据/反方/缺口
    -> Decision Brief
    -> 人工 disposition
```

理由：这是用户提出的真实问题，也是仓库已有 Candidate、PEV-C、H2 disposition 和 FINAL 契约能表达的结果。若首版只做 `quick_review`，虽然 pipeline 更轻，但会把“方案 A/B 哪个更值得推进”降级成不受支持的隐含需求。

### 输入准入

**硬拒绝并引导改写**：

- 没有 BP/方案材料；
- 不是一个具体经营决策或方案评审；
- 要求预测、Monte Carlo、自动下注或必然结果；
- 要求从零生成完整 BP/商业计划；
- 要求法律、税务、审计或合规意见；
- 一次提交多个互不相关问题；
- 没有任何可识别的被评估方案或动作。

**软引导，不默默补齐**：

- 缺决策时点/复查日期；
- 缺成功标准；
- 缺预算、团队、合规、时间等约束；
- 没有候选 A/B/C；
- BP 中数字缺来源、冲突或关键资料缺失。

软引导可进入 H0，但必须将缺口、影响、负责人或复查路径显示出来。产品 gate 只判断结构和可识别边界，不用机器给 prose 打分。

### 输出承诺

Decision Brief 第一屏必须让用户能回答：

1. 当前更支持推进、条件推进、不推进、修订还是替代？
2. A/B/C 各自在哪些条件下成立，主要风险是什么？
3. 结论依赖哪些 `B-*`、来源和假设？
4. 反方和 red team 认为最可能失败的地方是什么？
5. 缺什么、谁补、何时复查？
6. 哪个触发条件会让结论改变？
7. 当前需要哪一个人工决定？

不承诺预测、唯一正确答案或自动采纳。

### 明确不做

- 不把 BizSim 做成通用聊天/写作入口；
- 不把它做成 forecast、概率引擎或 Monte Carlo 工具；
- 不做自动业务决策或自动执行；
- 不从零生成完整商业计划；
- 不给法律、税务、审计、投资保证；
- 不把 cockpit 变成第二个写入或 HITL 回答通道；
- 不在首屏暴露没有解释的三个 run type；
- 不在本 issue 中新增第二份 case 状态或新的数据权威。

## 验收标准

- 首屏/新建入口明确写出 BizSim 的定位、输入期待、输出期待、人类决策边界和至少一个合格示例。
- 用户能区分“新建一个问题”和“继续已有案件”；已有入口仍使用现有 workspace/session 机制。
- 对无 BP、无可识别决策、预测/法律税务审计/从零写方案等请求，界面给出友好拒绝和改写模板，不创建 case。
- 对缺时点、成功标准、约束、候选路径或来源的输入，界面给出可理解的缺口提示；不得自动填入默认数字或宣称完整结论。
- 默认入口语义只承诺 `decision_review`；`quick_review` / `stress_test` 不再作为没有解释的并列选项，或者每个选项明确写出它会多/少产生什么。
- 已提交的 decision question 在新 case 的 `RUN.md`、Cases projection 和后续 H0 中保持一致，不再显示 `TBD in H0.` 或 `(H0 pending)`。
- 两个同 slug 创建请求中，失败请求不得删除成功请求创建的 case；受保护 root 和 profile/root 歧义在任何写入前拒绝。
- keyless tests 覆盖至少：合格输入、硬拒绝、软引导、question 持久化、失败清理、同 slug 并发或所有权保护；静态检查不能替代真实 UI 走查。
- 真实走查能在 30 秒内说出“它评估什么、需要什么、产出什么、谁拍板”。

## Change map

- change_count: 0
- changes: none
- why_this_many: 本卡的定位/准入分析已被统一 research program 和 `2026-10-29-bizsim-product-journey` 主 issue 接管；本卡不拥有独立实现 change。
- not_split_because: 不把同一产品问题复制成平行实现入口；后续 change 从统一主 issue 按 capability/landing/review boundary 决定。
- landing_order: superseded by unified product journey

## 落地关联

- change: none (superseded by the unified `2026-10-29-bizsim-product-journey` research and issue; no implementation change was opened from this duplicate card)
