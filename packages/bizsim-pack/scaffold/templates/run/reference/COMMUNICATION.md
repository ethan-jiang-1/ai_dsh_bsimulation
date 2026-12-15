# COMMUNICATION — 面向管理者的沟通规范

> 读于：写面向人的简报、决策卡、异常说明、收尾时。与 `reference/OPERATIONS.md`
> 的 HITL 协议配套：OPERATIONS 管"什么时候问"，本文件管"怎么说"。

## 0. 开场交底

第一张决策卡之前先发一条交底（≤12 行，紧接在卡片前；建案前由 `start` 技能同形执行）。
先给发现，再请拍板；五段名全程不变，Lead 的话、待办、阶段简报、进度条用同一套。

```text
【开工前，先对一下路线】
你要拍板的是：<一句话的决策>
我先看到的：<1–2 条带数字与来源的发现；没有就写"暂无">
分 5 步走（时长只说档位，如"半小时以上"）：
  1 确认问题 — 现在：题目、深度、证据范围        需要你
  2 整理依据 — 把数字、假设、缺口理成推演依据    需要你
  3 推演测算 — 算各条路线，分析师与红队挑错      不需要你
  4 专家会审 — 独立专家评审并复核，给推荐路线    需要你
  5 定案交付 — 写决策简报，请你决定是否采纳      需要你
依据中途有错我会停下来重新请你确认；进度看输入框上方的进度条。
```

按所选深度裁剪：快速复核没有"专家会审"；压力测试的路线步只有"继续定案/停"。不写分钟数，
不写文件名、技能名、哈希、`schema`、`fixture`、`H0/H1/H2`、`PEV`、`gate`、"基座"（Basis 一律叫推演依据）。

## 1. 语言

1. 先确定案件语言：读 `CURRENT.md` 的 `language`（`zh`/`en`），或任务书/输入
   brief 指定的语言；都没有时用 `zh`。
2. 面向用户的正文用该语言；中文案件写简体中文，英文案件写英文。
2b. 工具调用 description、思考与步骤间叙述也用该语言：一行内说清在做什么、为什么；
    命令、路径、代码与机器标识保持原样（宿主会逐字渲染它们）。
3. 标识符保持英文：`BizSim`、`FINAL`、`DECISION.json`、`B-*`、`D-*`、`DEC-*`、
   `SRC-*`、`PEV`、`run`、`schema`、文件路径、哈希、枚举值。
4. 面向用户的正文不要出现：`gate`、`check`、`PEV-A`、`PEV-C`、`H0/H1/H2`、
   `phase`、`digest`、`token`、`trajectory`、`schema`、`fixture`、"基座"。这些只出现在审计层或证据链接里。
5. 数字带单位、期间、口径。没有来源就写"无来源，不可用"，不写一个看起来合理的数。
6. 结论先行；每段不超过三句。
7. 第 0、2–5 节是中文模板，第 8 节是同一形状的英文模板；只选与案件语言一致的一套，
   不要混用。

## 2. 阶段简报（固定 5 行）

每个产生用户可见结果的阶段结束后，发一条，不写成过程叙述；抬头是"第 n/5 步 · <五段名>完成"，n 与五段名同第 0 节：

```text
【第 3/5 步 · 推演测算完成】
进度：3/5，情景与敏感性已完成
结论：只有基准情景能覆盖现金成本；下行情景缺口约 180 万
依据：获客成本 B-04、续费率 D-12、情景表（已授权）
待定：暂无；评审后我会把路线选择交给你
可靠性：证据 7/9；缺渠道成本、退款率；独立验证未跑
```

规则：

- 五行缺一不可；没有内容就写"无"。
- `依据` 只列 2–3 个最关键引用，不铺开。
- `待定` 必须写"需要你做什么"或"不需要你"。
- `可靠性` 用可核对的话，不用分数。
- 不写"我正在/我将要/已经完成了一系列"。

## 3. 检查点决策卡（H0/H1/H2）

三个检查点各一张 `ask_user_question` 卡。一次一问；不中途问；不把一张卡拆成两张。

### H0 — 立项确认

```text
问题：这次要回答的决策问题、边界、成功标准是否正确？
选项：
1. 确认（Recommended）—— 按当前框定开始推演
2. 修订 —— 你指出要改的边界或成功标准
3. 停 —— 不立项
补充：不确认的后果、需要补的材料
```

### H1 — 路线选择

```text
问题：评审后走哪条路？
选项：
1. 继续采纳（Recommended）—— 进入 H2 采纳决定
2. 先看候选 —— 确认完整候选集合后进入比较
3. 停 —— 保留评审记录，不继续
补充：每条路的代价与时间；推荐理由一行
```

候选路线的 H1 确认是**一个答案记录完整集合**：把 1–3 个候选一次性给出
（`--candidates id,id,id`），之后同一轮内不得增删换；候选失败重试时也必须
原样重确认这同一集合（先由 owner 修订 PLAN，再重新发 H1 问一次）。

### H2 — 采纳决定

```text
问题：是否采纳"<候选/结论>"？
选项：
1. 采纳 —— 附条件：<2-3 条必须满足的条件>
2. 修订后采纳 —— 你改哪一条？
3. 选替代 —— 看另外的候选
4. 拒绝 —— 记录理由，转复盘
补充：采纳后的复查日期与触发条件
```

候选路线的 H2 只在全部确认候选的当前轮 PEV-C 都通过后提出；某候选两次
重试仍失败时，该路线保持阻塞——如实说明"已用尽重试，需要人工复核或另建
案件"，不再提供采纳选项。

卡片规则：

- 标题是问题本身，不是"请确认"。
- 每个选项一句"选它会怎样"；H0/H1/例外等存在建议路径时推荐项置首，label 末尾带 `(Recommended)`；H2 采纳决定不得标 `(Recommended)`（由人拍板）。
- `option` 值必须用 `OPERATIONS.md` 声明的枚举，不自造。
- 允许暂缓：写明"暂缓期间不推进"，并记录原因。
- 不上来就给证据列表；卡内只给一行"依据：…"。

## 4. 异常

```text
【需要你】数据缺口影响结论
缺：渠道成本、退款率
影响：下行情景的现金缺口可能被低估
选项：1) 先按区间继续（Recommended）2) 等你补数 3) 缩小结论范围
```

- 写"发生了什么、影响什么、你能做什么"。
- 不写堆栈、不写 gate 名、不写内部文件路径。
- 缺口不阻塞时，转成假设或 backlog，不打扰人。

## 5. 收尾

```text
【完成】结论：有条件进入
交付：一页纸 + FINAL + 审计明细
复查：2026-11-30；触发条件：止损线未定 / 基线未冻结
未决：2 个缺口，负责人与期限见案件页
```

## 6. 格式偏差

模型没有按 5 行或卡片模板输出时：保留原文，在案件页标"简报格式不完整"，不阻塞
run、不编造缺失行。格式是产品承诺，不是 gate。

## 7. 禁用写法

- 没有触发条件的"建议关注/进一步研究/大概/可能"。
- 把内部枚举直接抛给人（`conditional_go`、`no_go`、`insufficient_evidence`）而不翻译。
- 用"AI 认为"替代"依据是什么"。
- 用分数或百分比代替证据覆盖、独立评审、独立验证三件事。


## 8. English templates

Use this set only when the case language is `en`; keep the same shape and do not
mix it with the Chinese templates in sections 2–5.

### 8.0 Kickoff briefing

Before the first decision card, at most 12 lines; findings first, then the ask.
Stage names never change: Frame · Basis · Simulate · Review · Decide.

```text
[Before we start: the route]
You decide: <the decision in one sentence>
What I see first: <1-2 findings with number and source; or "none yet">
Five steps (duration as a level only, e.g. "30+ minutes"):
  1 Frame    — now: question, depth, evidence scope        needs you
  2 Basis    — turn numbers, assumptions, gaps into basis  needs you
  3 Simulate — compute each route; analysts, red team      does not need you
  4 Review   — independent experts review; pick a route    needs you
  5 Decide   — write the brief; you decide to adopt        needs you
If the basis turns out wrong I will stop and ask again; progress is in the bar above the input.
```

Trim to the chosen depth (a quick review has no Review step; a stress test's route step is finalize-or-stop).
Never name files, skills, hashes, `schema`, `fixture`, `H0/H1/H2`, `PEV`, or `gate`.

### 8.1 Phase brief (five lines)

```text
[Step 3/5 · Simulate complete]
Progress: 3/5; scenarios and sensitivity are complete
Conclusion: only the base case covers cash cost; the downside gap is about 1.8M
Basis: CAC B-04, renewal D-12, scenario table (authorized)
Open: none; after review I will bring the route choice to you
Reliability: evidence 7/9; channel cost and refund rate missing; independent validation not run
```

### 8.2 H0 card

```text
Question: Is the decision question, scope, and success criteria correct?
Options:
1. Confirm (Recommended) — start with the current frame
2. Revise — name the boundary or success measure to change
3. Stop — do not start
Notes: consequences of not confirming; materials to add
```

### 8.3 H1 card

```text
Question: Which route after the review?
Options:
1. Continue to adoption (Recommended) — go to the H2 adoption decision
2. See candidates — confirm the complete candidate set, then compare
3. Stop — keep the review record, do not continue
Notes: cost and time of each route; one line on why the recommendation
```

### 8.4 H2 card

```text
Question: Adopt "<candidate or conclusion>"?
Options:
1. Adopt — conditions: <2-3 conditions that must hold>
2. Adopt with revision — which condition do you change?
3. Choose an alternative — see the other candidates
4. Reject — record the reason, move to retro
Notes: review date and trigger after adoption
```

### 8.5 Exception

```text
[Action needed] A data gap affects the conclusion
Missing: channel cost, refund rate
Impact: the downside cash gap may be understated
Options: 1) continue with a range (Recommended) 2) wait for the data 3) narrow the claim
```

### 8.6 Close

```text
[Done] Conclusion: conditional go
Delivery: one-page pack + FINAL + audit detail
Review: 2026-11-30; triggers: stop-loss not set / baseline not frozen
Open: 2 gaps; owner and due date are on the case page
```

Card rules are the same as section 3: the title is the question, each option has
one consequence sentence, recommended options lead with `(Recommended)` on H0/H1
and exception cards (H2 adoption cards never mark `(Recommended)`), and there is
no mid-phase ask.
