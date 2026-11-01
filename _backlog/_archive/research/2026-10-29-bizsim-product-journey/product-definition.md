---
topic: BizSim product definition and decision journey
intent: Unify positioning, intake, case entry, DSH-native workflow, and executive output into one product contract before implementation changes.
---

# BizSim 产品定义与决策旅程研究

- date: 2026-10-29
- note: active research; implementation intentionally paused
- owner: product / UX / cockpit / run protocol
- source issues: `2026-10-28-executive-ux`, `2026-10-29-new-simulation-entry`, `2026-10-29-bizsim-positioning-intake`
- evidence boundary: repository source/spec inspection + delegated static research, **plus** live observations recorded on 2026-10-30 ([live observations](2026-10-30-live-observations.md)): real GUI turn, session auto-link, trace PASS, and the four read-only surfaces under a terminal-blocked route. A real human acceptance (L4) is still outstanding — see §11.2

材料清单、消费者与产出的卡住在[题名页](README.md)；本文只做分析正文。

## 0. 研究结论

BizSim 的唯一核心用户任务应该是：

> **基于已有 BP、方案、预案或业务材料，评审一个具体经营决策，并在明确边界内比较有限的可行路径，帮助决策人决定是否推进、如何修订或何时转向。**

用户提供：

- 一份已有业务材料；
- 一个必须作出的经营选择；
- 已知的时限、成功标准、约束和风险偏好（缺失可以显式带缺口进入 H0）。

BizSim 交付：

- 有边界的 what-if 和有限情景比较，不是预测；
- 条件化的判断和候选路径差异；
- 依据、假设、反方、缺口、责任人和复查触发；
- 一份管理者读得懂的 Decision Brief / FINAL；
- 原生 DSH 决策卡，让人确认目标、路线和最终采纳决定。

最终采纳、修订、替代、拒绝和 FINAL sign-off 都是人的责任。BizSim 的独立评审视角是 AI 证据，不是真人专家意见、董事会投票或成功概率。

### 一句首屏表达

```text
评估一个已有经营方案是否值得推进，并比较有限的可行路径。
BizSim 会说明判断依据、主要风险、缺口和复查条件；最终由你决定。
```

“商业推演”是方法名；“决策台”是体验/交付形态；“Decision Review”是用户任务名。三者不能互相替代。

## 1. 三张 issue 应如何统一

三张 issue 是同一产品问题的三个切面，不应继续各自重新定义产品：

| 切面 | 当前 issue | 真正问题 | 统一后的责任 |
|---|---|---|---|
| 用户读不懂 | `2026-10-28-executive-ux` | 过程、结果、可靠性以工程日志表达 | 定义管理者能读懂的分层表达与验收 |
| 用户不知道怎么开始 | `2026-10-29-new-simulation-entry` | 新问题会复用旧 workspace；入口和 case identity 断开 | 定义新问题/旧案件的导航和创建闭环 |
| 用户不知道交什么 | `2026-10-29-bizsim-positioning-intake` | 表单没有定位、准入、拒绝/软缺口、输出承诺 | 定义产品任务、输入契约和边界 |

统一研究的核心链条：

```text
看懂任务
  -> 提交一个问题 + 一份已有材料
  -> 预检：接受 / 有缺口继续 / 拒绝并改写
  -> 新问题建立独立 case
  -> Lead 首轮 H0 确认目标与边界
  -> Basis / 情景 / 评审 / 验证
  -> Brief / Process / Decision 分层阅读
  -> H1/H2 人类决定
  -> FINAL + present + publish
```

实现仍应按 capability/landing boundary 拆 OpenSpec change；统一研究不是把所有代码塞进一个 change。

## 2. 谁在用，什么时候成功

### 2.1 主要用户

- **决策人**：负责采纳或拒绝经营动作，关心是否值得做、什么条件下做、何时停止。
- **推进人/业务负责人**：提交 BP/方案、补材料、回答 H0/H1，关心材料是否被正确理解。
- **审计/复盘人**：查看依据、缺口、决策记录和交付来源。

一期不把三者拆成三种产品模式；界面默认服务决策人和推进人的共同路径，审计人使用折叠后的过程/技术层。

### 2.2 业务案成功标准

H0 必须确认或明确标记：

- 一个 decision question；
- objective / intended outcome；
- success measures、target、horizon、owner；
- fixed constraints；
- decision preferences / trade-offs；
- decision owner、non-goals、risk posture；
- top unknowns、研究需求和材料缺口。

缺少这些字段不等于输入必须被拒绝。若缺口仍能让问题被识别，可进入 H0；若缺口是决策关键事实，必须显示 `human_now` / `hard_stop` 路由并限制 recommendation：无条件 `go` 不允许；只有可核验且未满足前能阻断相关行动的前置条件才可表达 `conditional_go`；条件无法核验或无法落实时必须使用 `insufficient_evidence`。这是已确认策略，当前 schema/readiness/H2 gates 尚未完整 enforce。

### 2.3 产品体验成功标准

在真实页面走查中，用户应该：

1. 30 秒内说出“它评估什么、需要什么、交付什么、谁拍板”；
2. 能区分“新建一个问题”和“继续一个案件”；
3. 能解释一个输入为什么被拒绝，或缺什么后仍可继续；
4. 在 Brief 首屏说出判断、依据、主要风险、缺口、下一步；
5. 在 Process 第二层看到阶段和例外，而不是先被 `check/PASS/FAIL` 打断；
6. 知道 Decision/Brief 是只读，回答回到对话中的原生问题卡；
7. 能拿到一份离开 DSH 仍可读的 FINAL / decision pack；
8. 不把推荐误解为预测、真人专家签字或自动采纳。

三人走查 5 项通过 4 项是目标，不是静态代码已经证明的事实。完整 H0-H2 真人走查、暗色/窄屏 live render 仍需实际采集。

## 3. 对外承诺与内部细节

### 3.1 对外说人话

可以说：

- 评审一个已有经营方案和一个具体决策；
- 比较有限的可行路径和条件；
- 把依据、假设、反方、缺口和改变判断的信号说清楚；
- 材料不足会显示缺口，不会自动补数字；
- 结果是 Decision Brief，最终由人决定。

首屏不要求用户先懂：

- `quick_review` / `stress_test` / `decision_review`；
- `B-*` / `SRC-*` / `D-*` / `DEC-*`；
- `PEV-A` / `PEV-C`、Agent Team、preset、phase、schema、digest；
- `check`、`gate`、`PASS`、`FAIL`、session log、trajectory、token、速度。

这些内容属于过程/技术明细/证据链接。标识符在审计层保持英文，但不应成为首屏任务描述。

### 3.2 必须显眼的反误解边界

- 情景是给定假设下的确定性 what-if，不是未来预测。
- 置信度是证据/判断状态的描述，不是成功概率或模型校准概率。
- 独立评审是 AI lenses，不是真人外部专家或董事会投票。
- panel/PEV PASS 是流程证据，不是业务正确性或人类同意。
- 关键缺口不允许无条件 `go`。只有可核验、且未满足前能阻断相关行动的前置条件，才可表达 `conditional_go`；条件不可核验或无法阻断行动时必须使用 `insufficient_evidence`。不允许用置信度或 panel/PEV PASS 绕过缺口。此策略已确认，但当前 brief schema/readiness/H2 gates 尚未完整 enforce guard。
- DSH 壳中的 token、速度、Trajectory 由宿主拥有，BizSim 不承诺隐藏它们；产品层只控制自己的 surfaces。

## 4. 输入契约：三层而不是一个表单

### 4.1 必须有

1. 一个单一经营决策问题，包含要决定的动作或比较。
2. 一份已有 BP、方案、预案、备忘录或相关业务材料。材料不要求格式漂亮，但必须是可读取的业务内容。
3. 至少一个被评估的方案/动作，或问题明确“是否推进当前方案”。

“帮我看看这个 BP”缺少决策；“要不要辞职创业”没有本产品要求的业务材料；两者应友好拒绝并给改写模板。

### 4.2 最好有

- 时限或复查日期；
- 成功标准和指标；
- 预算、团队、合规、时间、不可逆性等约束；
- 风险偏好和决策人；
- 已知候选 A/B/C；
- 关键来源、币种、期间和材料敏感性。

缺失时不自动填充。进入 H0 后，缺口应带影响、owner 和 route。

### 4.3 由 BizSim 提取但必须回显

- claims、numbers、assumptions、gaps；
- 冲突数字和来源状态；
- base/alternative 情景；
- 哪些是事实、条件假设、模型推导、待人裁决；
- 结论依赖和什么会推翻它。

## 5. 候选路径政策（用户策略已确认；runtime 未实现完整 enforcement）

候选授权、comparison-set 确认、上限、逐项 PEV-C 与失败恢复的**产品策略**已由用户确认；当前 single active slot 是与目标不符的 production gap。经批准的 checkpoint/card-row mapping 由 `bizsim-question-checkpoints` 实现，版本化 PEV history 与 terminal 转换由 `bizsim-candidate-pev` 实现（两者均已归档）；P-22 的 durable 表达随之落定。

### 5.1 已有候选优先

- 用户提供 A/B/C：BizSim 只比较用户给出的候选，不擅自增加、删除或排序。
- 候选超过产品上限：不静默截断；要求用户选择比较集合或分批建立 case。
- 用户只有一个方案：允许“单方案评审”，默认比较“推进 / 缩小或分阶段 / 暂停或不推进”这类**分析维度**，但这些不是未经授权的业务候选；Brief 必须明确“未进行候选方案比较”。

### 5.2 用户显式授权起草

只有用户在 H0 明确授权“从现有材料中起草有限备选”时，Lead 才能提出候选草案。候选草案必须：

- 标成 `draft`，说明由材料推导而来；
- 说明推导依据和未覆盖部分；
- 必须由用户在进入候选比较前确认、删除或修订；具体 Ask checkpoint 与 ledger carrier 待协议 review；
- 未被人确认的候选不能进入比较、PEV-C 或 H2 采纳对象。

Agent 不得默默生成 A/B/C 再把其中一个当成推荐。若用户不授权，输出可以是单方案的条件评审或“证据不足/不建议推进”，不能伪造比较完整度。

### 5.3 首版比较上限（已确认）

**已确认的产品策略：**每次最多比较 3 个用户候选；基准/不行动路径另计。超出时必须请用户选子集或分批处理，不得静默截断。UI 和改写指引要在提交前显示上限。**该策略已由 `bizsim-candidate-pev`（2026-10-30 归档）落地**：集合行、comparison_round、逐候选 PLAN digest/verdict history、两次 retry 上限与 terminal-blocked、聚合 gate。

## 6. 硬拒绝、软引导、混合请求

### 6.1 硬拒绝只处理产品边界

硬拒绝：

- 没有材料；
- 没有可识别的单一决策动作；
- 明确要求 forecast、probability、Monte Carlo、自动下注/执行；
- 明确要求 BizSim 从零写完整 BP/商业计划；
- 明确要求模型给法律、税务、审计或合规结论；
- 同时塞入多个互不相关的决策。

“明确”只作用于用户 question/选项，不扫 BP 正文中的引用、免责声明或业务背景。分类器不能假装理解委婉语义；边界不确定时进入 H0 并显式标记风险，不要用关键词误杀。

### 6.2 混合请求先让人收窄

例：“评估开店，同时给三年营收预测和税务建议。”

系统不应自动截断为“只评估开店”，而应显示：

- 不支持预测和税务意见；
- 可支持“在给定收入/成本假设下比较开店路径”；
- 请用户确认是否删除不支持子任务；
- 未确认前不建 case。

业务评审中提及法务/税务约束不等于要求 BizSim 提供法律意见，应允许其作为用户给定约束或专业复核缺口。

## 7. DSH 原生分层旅程

```text
Start / Right Sidebar guide
  -> New Simulation: 定位 + 输入例子 + 预检
  -> Host: 新问题 = 新 case；question/BP 一起落盘
  -> Workspace registry + Lead session + explicit case↔session link
  -> Lead first turn: CURRENT -> intake skill -> one H0 ask_user_question card
  -> Agent Team / isolated subagents: run work, not business state
  -> Brief: one-screen decision surface
  -> Process: second-layer phase/evidence/exception view
  -> Decision view: full read-only case
  -> H1/H2 native ask cards: human route/adoption
  -> FINAL -> present -> publish
```

### 7.1 Start / New Simulation

- DSH Start 页面仍由宿主控制；BizSim 不 fork shell、不把通用 composer 改成产品 onboarding。
- 右侧 guide capsule 和 Cases header 是已有入口；新入口首屏必须包含定位、最低输入、输出、非目标、例子和“新建问题/继续案件”的区分。
- slug、run type、内部枚举降为高级/技术设置；默认 `decision_review`，不让用户先选执行深度。

### 7.2 Host / Workspace / Session

- Host 创建 case、写 BP、初始化 run；Client 只注册已存在目录和打开 Lead session。
- `state.json` 是 case 业务状态唯一写者；workspace registry 只是导航；session log 只是执行证据。
- 创建完成后必须显式设置 `state.json#session_id`，否则 trace/publish 可能无法证明本次 Lead session 驱动了 case。
- proposed question 写入现有 `RUN.md## Decision question`；Cases/CURRENT 按 H0 ledger 是否已确认显示“待 H0 确认”或正式问题。H0 改写时更新同一字段；不新增 `REQUEST.json`。
- 这与当前 `run-protocol` 将任何非占位 RUN.md 文本当正式 question 的约定有冲突：未来 change 必须同时定义 derived confirmation status，并覆盖 `bsim list`、CURRENT、Cases projection 和 frame gate；H0 缺少 `frame_run confirm` 时必须禁止推进。
- workspace 注册失败应告诉用户“case 已创建，可从打开已有案件/选择工作区恢复”，不能把已创建的 case 显示成完全失败。

### 7.3 Lead / H0

- 新 case 打开后不把 `not_ready` 当错误；给清楚的 next action：“回到对话，开始立项确认”。
- Lead 读取 `CURRENT.md` 和 entry skill，H0 以原生 `ask_user_question` 确认目标、范围、缺口和研究计划。
- 已确认策略要求候选草拟必须先有用户显式 H0 授权；但当前 `frame_run` 只有 `confirm|revise|stop`，授权 carrier/card wording 尚待协议设计。不得将 H0 默认确认或推荐选项预选解释成授权。
- 普通缺口不在阶段中反复打断；决策关键缺口显示 `human_now` / `hard_stop`。
- Basis authorization 要么定义为同一 H0/Basis 控制动作的一部分，要么明确它是额外的证据授权，不得一边宣称只有三次打断一边无声增加第四次业务确认。

### 7.4 Brief / Process / Decision / FINAL

- Brief 是默认管理者视图：判断、条件、反方、缺口、可靠性、下一步、待人决定。
- Process 是需要时打开的第二层：阶段叙事、异常优先、HITL owner、技术明细折叠。
- Decision 是完整只读读本；三者共用一个 projection/store，不保存第二份事实、不提供答题按钮。
- H1/H2 统一按 run type/route 定义卡数：候选路径才有独立 H2；无候选路径的 H1/H2 合并规则必须在文档、prompt 和 UI copy 中一致。
- FINAL 只能在 H2 后；`present` 是交付证据，`publish` 是产品闭合，不把 closed 说成 published。

## 8. 分层拒绝与引导话术

| 场景 | 结果 | 用户看到的动作 |
|---|---|---|
| 只有 BP，没有问题 | 不创建 | “请补一个要作出的选择”，给问题模板 |
| 只有一句话，没有材料 | 不创建 | “请附已有方案/预案/业务材料”，不从零写 BP |
| 问题 + 材料，但缺时限/指标/约束 | 允许 H0 | 显示缺口、影响、owner/route，不填数 |
| 明确预测/概率/Monte Carlo | 不创建 | 给确定性情景改写模板 |
| 混合支持/不支持任务 | 暂不创建 | 拆出支持子任务，请用户确认收窄 |
| 一个方案、无备选 | 允许单方案 | 明示“未比较候选”，只有用户授权才起草备选 |
| 用户给 A/B/C | 允许比较 | 保留用户集合，不擅自增加/删除/排序 |
| 候选过多 | 暂不创建或要求分批 | 让用户选择比较集合，不静默截断 |
| BP 数字冲突 | 可创建但条件/阻塞 | 标冲突，不平均、不自动选；关键冲突转 human/hard stop |
| 要求法律/税务/审计结论 | 不创建该子任务 | 允许把专业结论当约束/待复核，不替法务作结论 |

## 9. 现有实现断点与优先顺序

### P0：先保证事实不丢

1. `question` 从 client → route → `createCase` → `initRun` → `RUN.md` → Cases projection → H0 全链持久化；补行为测试。
2. 新 case 创建前 root/protected path/profile ambiguity 先校验；修 request-owned cleanup 和 same-slug race。
3. 成功创建后显式关联 case 与 Lead session；注册失败提供恢复路径。

### P1：再让用户第一次看懂并提交正确任务

1. Start/New 首屏定位、例子、输入三层、输出承诺、非目标、Decision Review 默认。
2. preflight 只对明确产品边界拒绝；混合请求让人确认收窄；软缺口可进入 H0。
3. 明确候选来源、上限和单方案路径，避免 agent 偷造 A/B/C。

### P2：最后统一运行中的表达和验收

1. 统一 H0/Basis/H1/H2 卡数与沟通文案，解释 Basis authorization 是否额外打断。
2. Brief/Process/Decision/FINAL 的首屏层级和闭合/发布语言。
3. 做一次真实 BP、真人 H0/H1/H2、1280/390/暗色走查；不把 operator L4 或静态测试当真人 UX 证据。

## 10. 已批准的 change set 与剩余实现映射

P-01–P-21 的产品策略及 change set 已确认；只剩 P-22 的实现映射：retry history/round identity 的持久化形状、terminal-blocked state 与 `blocked`→新 H1 transition。不得重新询问产品行为或更改批准的 change set。

场景矩阵为 16 个 intake + 3 个 recommendation/guard scenarios（共 19），必须保留完整覆盖。

## 11. Change decomposition

D81/D83–D85 批准三项 protected changes、两条 issue owners，均不增加新的 case-create route：

- **`bizsim-question-checkpoints`**（本主 issue）：`run-protocol`，4 项以内；RUN question/H0 confirm+authorization、Basis digest Ask、H0/H1/H2 card-to-ledger contract。
- **`case-entry-integrity`**（`2026-10-29-new-simulation-entry`）：`cockpit` + `deployment`，4 项以内；现有 Decision Review entry preflight/notice、question payload handoff、race-safe create 与 recoverable case/session linkage。
- **`bizsim-candidate-pev`**（本主 issue，depends on `bizsim-question-checkpoints`）：`run-protocol` + `run-gates`，4 项以内；complete comparison set identity、per-candidate PLAN/PEV history、H1 reconfirm after revision、two retries、terminal block and aggregate gates.

现有 cockpit Brief/Process/Decision 保持只读消费者，不新增第三 cockpit change。若将来有独立的 per-candidate display acceptance，再另行批准 UI change。

## 11.1 实现落地状态（2026-10-30）

三件 protected changes 的实际落地：

| change | 状态 | 证据 |
|---|---|---|
| `bizsim-question-checkpoints` | **已归档** `2026-10-30-bizsim-question-checkpoints` | RUN question 持久化 + 显式 H0 confirm 派生 pending（含 legacy 全 schema 边界）、同答候选授权 provenance、Basis 独立 Ask（skill 契约）、无候选 H2 四态；`pnpm test` 全绿 |
| `case-entry-integrity` | **已归档** `2026-10-30-case-entry-integrity` | 预检/披露/敏感度阻断、payload 交接、原子 claim（pid 存活回收死残留、绝不删已提交 case）、client 挂接态、session 自动挂接；**live E2E 实证**：真实 GUI 轮次 + 自动挂接 + `bsim check --gate trace` PASS（`runtime/e2e/live-link-proven.json`） |
| `bizsim-candidate-pev` | **已归档** `2026-10-30-bizsim-candidate-pev` | 完整集合行（1–3、replay/成员变更拒绝）、comparison_round、逐候选 PLAN/PEV 历史与 owner 头、revision 门控的同集重确认、两次 retry 上限 + terminal-blocked、聚合 gate 逐成员完整性、critical guard 阻断 adopt、compass/投影阻塞态说真话；L4 人类验收见 §11.2（change 本身已按 L0/L1/L3 证据归档） |

实证产物（gitignored，本机）：`runtime/e2e/live-link-proven.json`（会话时序与自动挂接）、`runtime/e2e/pev-live-walkthrough.json`（真实 case 的重试全生命周期）、`runtime/e2e/cases.png` 与 `turn.png`（真实 GUI 截图）。

## 11.2 待办：L4 人类交付验收（唯一未完成项）

契约层（L0/L1/L3）已全部落地并归档；剩下一项属于 `docs/evaluation.md` 的 **L4 delivery** face，只能由真人完成：

- **做什么**：`node probes/e2e/acceptance-setup.mjs` 生成阻塞态真实案件（已预置 `runs/case-acceptance`），在 GUI 的 BizSim 案件中查看该行标签、打开案件看下一步提示、再试 `bsim decide … candidate_disposition` 确认被拒；然后回答一句：**这些提示对管理者是否可懂**。
- **为什么不能自动化**：`4.4b` 要的是“人理解了”这一判断；数据面（HTTP 投影 `hitl=blocked`）、像素面（`runtime/e2e/cockpit-blocked.png` 显示「已阻塞」）、契约（client 测试）都已具备，唯独判断需要一个真人。
- **另有一条更完整的 L4 形态**（可选，成本更高）：用真实 BP 从 H0 走到 published，覆盖 H0/H1/H2 与交付。

### 11.2.1 进展（2026-10-31）：视觉面已采，只差真人判断

- **已采**：过程页 1280×820 与 390×844（暗色）三张，主视图 `check:`/`PASS`/`FAIL` token 均为 0，
  窄屏未塌。命令、产物与边界见 [`2026-10-30-live-observations.md`](2026-10-30-live-observations.md) §5。
  这一项从「未观察」变成「有证据」；暗色是这个 build 的默认主题（媒体模拟不生效，两张 1280 字节相同）。
- **仍未采**：真人理解判断。下面是 15 分钟脚本，三人各自独立做一遍：

```sh
source dev/env.sh
node probes/e2e/acceptance-setup.mjs                    # 复用已备好的 runs/case-acceptance
node probes/e2e/cockpit-shot.mjs --workspace runs/case-acceptance --view process \
  --out runtime/e2e/process-walkthrough.png             # 或直接开 GUI 看同一页
```

  对照 `product-definition` §2.3 的 5 项，逐项记「过 / 不过」与原话：

  1. 30 秒内说出：它评估什么、需要什么、交付什么、谁拍板。
  2. 能区分「新建一个问题」和「继续一个案件」。
  3. 能解释一个输入为什么被拒绝，或缺什么之后仍可继续。
  4. Brief 首屏说出判断、依据、主要风险、缺口、下一步。
  5. 过程第二层看到阶段与例外，而不是先被 `check/PASS/FAIL` 打断。

  5 项过 4 项即达标；把三人原话追加到 `2026-10-30-live-observations.md` §5，再把
  `_backlog/_archive/issues/2026-10-29-bizsim-product-journey.md` 置 `已结` 并归档。
- **仍未做**：真实 BP 从 H0 到 published 的更完整形态（可选）。

## 12. 证据边界

本研究基于仓库 README、CONTEXT、OpenSpec specs、BizSim client/host/presets、pinned DSH client docs/source 和五个静态 delegated reviews。当前 live page 的 Client slot occupants/props 未完成确认（Inspect 查询超时），Goal UI 在当前 Config 目录显示 `absent`，Team UI 是否启用也未确认。没有把历史 Delivery Record、operator L4、通用 DSH screenshots 当作本轮真人 UX 证明。

已批准的三-change implementation map 与证据边界见上文；planning artifacts 正在按 source issue owners 生成。生成/评审阶段不改生产代码或 authoritative main specs。
