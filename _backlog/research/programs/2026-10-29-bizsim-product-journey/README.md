---
topic: BizSim product definition and decision journey
intent: Unify positioning, intake, case entry, DSH-native workflow, and executive output into one product contract before implementation changes.
---

# BizSim 产品定义与决策旅程研究

- date: 2026-10-29
- status: active research; implementation intentionally paused
- owner: product / UX / cockpit / run protocol
- source issues: `2026-10-28-executive-ux`, `2026-10-29-new-simulation-entry`, `2026-10-29-bizsim-positioning-intake`
- evidence boundary: repository source/spec inspection and delegated static research; no fresh live Web/model/BP walkthrough in this program yet

## Research Files

- [Input and boundary scenarios](scenarios.md)
- [DSH-native composition and ownership](dsh-composition.md)
- [Review diagrams: journey, state branches, owners](diagrams.md)
- [Review plan, delivery slices and questions](review-plan.md)
- [Prototype experiments and findings](experiments.md)
- [Product decisions pending](decision-register.md)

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

候选授权、comparison-set 确认、上限和逐项 PEV-C 的**产品策略**已由用户确认；不要将它们误认为当前 active-candidate/PEV 协议已支持完整集合；当前单 active slot 是未实现的 gap，不是目标策略。H0/H1 的 card-to-ledger mapping、草案生成/展示时点、每候选 PLAN digest/PEV result 存储与失败恢复还需协议 owner review，详见 [decision register P-19/P-20](decision-register.md)。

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

**已确认的产品策略：**每次最多比较 3 个用户候选；基准/不行动路径另计。超出时必须请用户选子集或分批处理，不得静默截断。UI 和改写指引要在提交前显示上限。**当前运行协议的 active-candidate/PEV 路径尚未实现 3 项 comparison set 或 max-3 gate；逐项 PEV-C 的 PLAN digest/verdict 绑定仍缺方案，见 P-20。**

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

## 10. 待用户 Review 的协议与实施决策

P-01 至 P-10、P-12、P-15、P-16 的用户策略已确认；它们尚未全部落到 schema/gates/CLI/UI。尚待核的兼容、权限、卡数/ledger mapping、case/change owner、逐项 PEV-C/recovery、privacy 与 DSH host surface 问题分别列于 [decision-register.md P-11、P-13、P-14、P-17–P-21](decision-register.md) 和 [review-plan.md](review-plan.md)。

输入准入矩阵有 16 个 intake 场景；critical recommendation 的三个单独 guard 场景是 #17–19，不能把它们合并漏测。

## 11. Change decomposition recommendation

先不要把三张 issue 各自开成独立产品 change。研究完成后建议按真实 capability boundary 重新决定：

- **Case entry / identity**：新问题、新 case、question persistence、workspace/session link、root/race hardening；与现有 `new-simulation-entry` 合并/更新。
- **Decision Review intake**：定位、预检、硬拒绝/软缺口、候选政策、默认入口；归 `cockpit`，必要时与 case entry 同一 landing 但不同 review boundary。
- **Manager surfaces / protocol language**：Brief/Process/Decision 分层、H0/H1/H2/Basis authorization 口径、FINAL/present/publish 表达；已有 executive UX 三个 changes 只在未完成 live acceptance 的地方补缺。

不按文件、前端/后端或 agent 人数拆分；每个 change 要能独立验收并有自己的 evidence seam。N > 3 时回到研究重新收缩。

## 12. 证据边界

本研究基于仓库 README、CONTEXT、OpenSpec specs、BizSim client/host/presets、pinned DSH client docs/source 和五个静态 delegated reviews。当前 live page 的 Client slot occupants/props 未完成确认（Inspect 查询超时），Goal UI 在当前 Config 目录显示 `absent`，Team UI 是否启用也未确认。没有把历史 Delivery Record、operator L4、通用 DSH screenshots 当作本轮真人 UX 证明。

下一步是把三张 issue 的交叉内容按上面的统一契约整理成一张主 issue，并将本研究拆成可实施但彼此不重复的 OpenSpec change；在产品拍板前不改运行代码。
