---
topic: decision-desk-middle-states-ux
intent: UX v9 唯一总设计定稿：确立对齐 vendor/dsh 原生骨架、单一三轴正交状态派生、全周期六段决策台案卷、自适应右栏 Brief、后 v8 能力承接与 Issue 晋升映射。
---

# UX v9 定稿设计：全周期状态诚实、DSH 原生协同与可恢复决策台

> **版本立场**：本文是 UX v9 研究的**唯一总设计定稿**（站在 `0.6.5` UX v8 与「先交底」五段路标之上）。它把此前的中间态、全桌面职责、容错恢复与对 `vendor/dsh` 原生能力 / 真实案件日志的实证纠偏收敛为一套自洽蓝图；底层证据分别沉淀在三份正交审计中：[真案全链路取证](2026-12-15-screenshot-state-forensics.md)、[状态与 DSH 骨架审计](2026-12-15-not-ready-state-audit.md)、[能力面审计](2026-12-15-capability-surface-audit.md)；交互定稿原型见 [ux/index.html](ux/index.html)。
> **晋升消费方**：[2026-12-15-case-pack-recovery-and-hitl-boundary-guards](../../issues/2026-12-15-case-pack-recovery-and-hitl-boundary-guards.md)（运行态/CLI/围栏守卫，2 个 `protected` 变更）与 [2026-12-15-ux-v9-decision-desk-and-resilient-cockpit](../../../issues/2026-12-15-ux-v9-decision-desk-and-resilient-cockpit.md)（驾驶舱投影与 UI 重构，3 个 `contract` 变更）。

---

## 0. 背景与核心命题

面向无 IDE / 斜杠指令心智的商业决策者，历史上 UX 打磨长期陷入拉锯的根本原因不是视觉精度，而是长期把三件事混为一谈：**BizSim 治理状态机**、**DSH 宿主渲染与生命周期骨架**、以及 **Agent 与人类各自会犯什么错**。

以截图案件 `case-game-agent-park` 为起点，v8 现状的核心裂缝可归纳为商业决策者的五个拷问：
1. **它真的在跑吗？** 5 天未更新且被门禁与版本漂移阻断的旧案，决策台仍以 `phase !== 'closed'` 显示“正在推进商业推演”。
2. **它在等谁？** 是等模型重试、等人类处置阻塞、等系统修校验，还是已中断？当前顶栏（`未就绪`）、对话进度带（`等你处理`）与决策台（`正在推进`）三面各说各话。
3. **为什么停？** `crux[0].formula_ref` 校验失败被归类为用户缺“关键假设与可证伪条件”，`why`、`owner_file` 与 `next_action` 被藏进折叠区，已产出的 31 条依据、3 个情景、3 位专家评审与试算能力被全部掩盖。
4. **我现在该做什么？** 主按钮一律填充通用排查草稿“请帮我检查当前案件缺少哪些关键输入或步骤…”，既不针对真实阻塞/兼容原因，也不区分当前入口能否执行。
5. **我之前拍过板还算数吗？** 人类在会话里选了“采纳”，Lead 在受阻后将其误写进 `human/FEEDBACK.md`，但 `decisions/DECISIONS.md` 无 H2 记录、`state.json` 仍是 `simulated`——**`accepted=yes, recorded=no, applied=no`** 彻底断层。

因此 UX v9 的总体目标：**在不新增主表面、不新增状态写者、不修改 `vendor/dsh/` 且严守所有 `openspec/rejected/` 护栏的前提下，把三件事拆净，构建状态诚实、DSH 原生协同、全周期连续且跨断点可恢复的商业决策台。**

---

## 1. 全桌面职责分工与 `vendor/dsh` 原生几何对齐

### 1.1 一张案子，三种距离，一条审计线

| 表面 | 它负责回答 | 组织方式 | 明确不负责 |
|---|---|---|---|
| **Cases / 案件** & 左栏 | 我现在该看哪个案子？ | 组合筛选 + 单源状态圆点 + 主从预览 | 在列表行里塞整张诊断卡 |
| **对话 (`chat`)** | 正在发生什么？这一步要我回什么？ | **时间顺序**（含 `bizsim_*` 专用工具卡与单份交付卡） | 当作完整深度决策案卷来翻阅 |
| **右栏 Brief** | 现在抬头需要知道什么 / 历史复盘案卷 | **按会话形态自适应**（脉冲 vs 完整只读） | 替代主画布操作或自己写盘 |
| **决策台 (`DecisionView`)** | 这个案子到底怎么判断，我要决定什么？ | **决定顺序**（六段全周期统一案卷） | 私自写 `DECISIONS.md` 或 `state.json` |
| **右栏 Process** | 怎么走到这里、门禁/子代理验证了什么？ | **审计顺序**（阶段、折叠 gate、verdicts、子代理树） | 承接当前决策主叙事或复制 Brief 缺口 |
| **顶栏 Chip / Input Dock** | 有没有人在等？处在哪个阶段？ | 同源环境脉冲 | 给出与决策台矛盾的状态结论 |
| **Settings** | 下一次推演偏好（pace / evidence / output / locale） | 下一次运行偏好 | 改变正在运行中的案件 |

### 1.2 从 `vendor/dsh` 真结构推导出的三条界面定论

1. **`DecisionView` 与底部 `composerSeat` 同屏上下共存（无需把人赶回 `对话` Tab）**：
   核查 [ConversationContent.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx) 第 165–210 行与 [ConversationSession.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationSession.tsx) 第 222–267 行：切换 `对话 ↔ 决策台` 只替换上方 `<Views />` 区域，底部的 **`composerSeat`**（含 `QuestionComposer`、`GoalBar`、`CaseProgressDock`、`InputBar`）始终锚定在视口底部。
   - 因此，当存在待决 `ask_user_question` 时，DSH 原生交互式 `QuestionComposer` 原本就渲染在 `决策台` 正下方：用户看着上方的候选对比、敏感性试算与约束条件，直接在底部原生卡片点击作答，**绝不在决策台重画一套静态 `AskOptions` 并把用户切离决策台**；
   - 若用户点 `X` 临时折叠问答卡，DSH 的 `dismissal` 策略仅隐藏而不丢请求，决策台顶部「现在」带提供一键调用 `ctx.userQuestionPanels.reveal(sessionId, callId)` 原地重新展开；
   - 修复类/续跑类草稿 CTA 调用 `inputActions.setDraft(...)` 就地预填并高亮底部 `InputBar`，不强制切换回 `对话` Tab 破坏阅读上下文。
2. **空白历史只读查看器（`session.blank === true`）隐藏顶栏与 `<Views />` → 右栏 `Brief` 必须自适应**：
   核查 [ConversationHeader.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationHeader.tsx) 第 15–26 行与 [DefaultConversationViews.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/DefaultConversationViews.tsx) 第 32 行：从 `Cases` 打开无活跃可续会话的历史案进入空白只读查看器（`session.blank === true` 且 `conversationPhase === 'blank'`）时，**DSH 会设置 `hideChrome = true` 隐藏整条 `对话 | 决策台` Tab 栏，并让 `<Views />` 直接返回 `null`**——此时主画布根本无法挂载 `DecisionView`。
   - **活跃绑定会话（`!session.blank`，主画布存在 `决策台` Tab）**：右栏 `Brief` 瘦身为零滚动**随行脉冲**（当前处境 + 建议/置信度 + 头号关键数字/未闭环硬顶数 + 引导去看主画布顶栏「决策台」），消除 `brief.tsx` 与 `decision-studio.tsx` 之间约 80% 的重复渲染，并删除 `cockpit-hub.tsx` 从未传入回调的 `props.onOpenDecision` 死按钮；
   - **空白历史只读查看器（`session.blank === true`）与 `Cases` 主从详情预览**：自动渲染完整只读六段案卷，确保历史复盘与只读审阅绝不失明。
3. **清理两个原生槽位撞车**：
   - `Lead` 挂载的 `tool-goal` 会使 `ui-goal` `GoalBar`（`order: 10`）挂载于 `conversation.input.dock`；当处于 `DecisionView` 时，`CaseProgressDock`（`order: 20`）已主动隐藏（`ambient.tsx:215-217`），应在 `DecisionView` 视图期同样收拢冗余 `GoalBar` 干扰；
   - `ambient.tsx:367-438` 的 `DeliverableTurnCard` 与原生 `ui-deliverables` 同占 `conversation.chat.turnTail`，需收敛为单卡呈现，避免 `FINAL.md` 交付尾部叠出两张重复卡片。

---

## 2. 单一跨面三轴正交处境模型 `deriveCaseSituation()`

现行设计将正交状态维度拍扁成一维列表，一旦真实现场同时发生“5 天无动作 + 包漂移 + 门禁失败 + 关键条件 open + 阶段外未入账回答”，单层优先级列表必然互相遮盖。UX v9 定义全客户端唯一的纯函数派生器 `deriveCaseSituation()`，按 **3 轴正交组合** 输出，同时喂给顶栏 Chip、`CaseProgressDock`、左栏 / `Cases` 圆点、右栏 `Brief` 与 `DecisionView`（彻底根除 R6 / R10 跨面多词表打架，且严守 R9：只读模式只禁止写操作，绝不改变事实诊断）。

### 轴 1：观察与执行活性（Store 新鲜度 + DSH 原生 WebSocket 推送 + 宿主熔断器）

- **`sync_stale`**：客户端轮询失败（修复 `store.ts:228-247` 与 `format.ts:276-289` 掩盖故障的行为）。保留 `last_success_at` 上次快照供对照，**但强警报“同步中断 · 数据可能过期”，并冻结所有决策引导、草稿填充与发送操作**，防止基于过期快照拍板；`no-run` / `no-case` 立即清缓存。
- **`running`**：`useSessionStatus.running === true && agentAvailable === true` 且无活跃模型重试。
- **`retrying`**：DSH `useChat` `ModelRetryNode` 活跃（直接读取 `llm/retry` 的 `retry / maxRetries / delayMs`）或宿主 [retry-breaker.ts](../../../../packages/bizsim-pack/src/host/retry-breaker.ts) 触发连续拒绝（阈值 3）/ 连续失败（阈值 4）预警或熔断。
- **`interrupted`**：`!running` 且最近一轮 `TurnErrorNode` 为 `error | interrupted | aborted | max-tokens`（由 DSH `session-persistence-jsonl` OS 内核 `flock(2)` `session.lock` 保障崩溃后内核瞬时释放锁，[lease.ts](../../../../vendor/dsh/packages/session/session-persistence-jsonl/src/lease.ts)，配合 `conversationContinuation` 提供“从断点继续”，不重做已完成步骤）。
- **`idle`**：`!running` 且最近一轮正常 `completed`（含展示距 `updated_at` 的休眠时长，不再冒充“正在推进”）。
- **`unknown`**：仅限无绑定可续会话、`session.log` 缺失或冷日志不可达场景（诚实承认未知，绝不猜测）。

> **硬约束（`R-019`）**：严禁自建 `<run>/lease.json` 或按轮写的执行心跳文件——既违反禁止 per-turn 写盘原则，也在 LLM 长思考与子代理执行期间无进程维持心跳；全面复用 DSH Gateway WebSocket 实时推送与内核 `flock`。

### 轴 2：治理与门禁健康度（`state.json` + 确定性 Gate / Pack 只读诊断）

- **`unrecoverable_compat`**：`schema` 超出支持范围（如 `< SUPPORTED_SCHEMA_MIN` `v7` 或 `> v12`）或核心状态文件损坏；禁写且显式指明只读边界与新开/迁移前提。
- **`recoverable_pack_drift`**：同 schema 下的包版本 / `digest` 漂移（如 `case-game-agent-park` 的 `0.6.1 → 0.6.5`、`schema v11`）。配合底层放行 [bsim.mjs](../../../../packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs) 的 `accept-pack` / `migrate-case` / `status`，将其定性为**可原地升级恢复**，而不是永久死路。
- **`blocked`**：`state.status === 'blocked'` 或存在未决 `pendingBlockRequest`。**严格只认确定性 gate/host 错误码（`R-021`）**，严禁把 Lead 写入 `human/FEEDBACK.md` 的推测散文当系统权威原因（历史 Agent 手记只可收入折叠附注）。
- **`gate_failed`**：`assessment/DECISION.json` 或 `pev/` 已产出但未通过校验（如 `crux[0].formula_ref` 非注册公式 ID、`DISPOSITION.md` 缺 `## Disposition` 标题、`CND-* critical open` 未闭环等）。明确归因为**推演/系统侧待修**（展示 `why`、`owner_file` 与人话下一步），绝不写成“用户缺业务输入”，并继续展示已有依据与 `STUDIO_LABS`。
- **`artifact_incomplete`**：推演早期尚无简报文件，按真实已达阶段展示已产出的帧/依据。
- **`ready_with_gaps` / `ready`**：所有门禁与结构通过校验，按安全线开放 `vm.recommendation`。
- **`closed_unpublished` / `accepted_working_view` / `superseded`**：终态严格分层，区分未完成 `present` 发布的已结案与已正式发布案 / 被取代迭代。

### 轴 3：人类决策四阶梯（只读 Join：`DSH userQuestions ⋈ DECISIONS.md ⋈ state.json` + 事前提问守卫）

BizSim Lead 已启用 `mode: 'timed'`（600s 转 `continued`）的 `ask_user_question`（[preset.patch.yml](../../../../packages/bizsim-pack/presets/lead/preset.patch.yml) 第 95–99 行），DSH 原生 `userQuestions` 投影（[projection.ts](../../../../vendor/dsh/packages/interaction/user-questions/src/projection.ts) 与 [timed-wait.ts](../../../../vendor/dsh/packages/interaction/user-questions/src/timed-wait.ts)）已跨超时、关标签页与崩溃恢复自动持久保存每条提问的 `callId`、`question.id`、`selected` / `custom`，防重复排队（`REPLY_QUEUED`）且 Agent 无法篡改。

因此**废除“升级 `human/FEEDBACK.md` 当人类意图回执”方案**，将 `human/FEEDBACK.md` 锁进 [egress.ts](../../../../packages/bizsim-pack/src/hitl/egress.ts) 单调写围栏，人类意图阶梯纯粹由 `DSH userQuestions ⋈ DECISIONS.md ⋈ state.json` 只读 Join 派生为 6 态：
- **`no_pending_ask`**：当前无待人决定；
- **`awaiting_human`**：合法阶段待答的协议卡（锚定底部原生 `QuestionComposer`）；
- **`answered_unrecorded`**：`DSH userQuestions.settled` 已捕获回答，但 `DECISIONS.md` 尚无对应 `DEC-*`（展示四阶梯回执：`已提问 → DSH 已捕获回答 → 待落账 DEC → 待生效`，明确卡在哪个 `phase` / `critical` 条件 / 包兼容，绝不显示“已决定”）；
- **`recorded_pending_advance`**：`DEC-*` 已落账，等待 gate / `bsim advance` 推进 `phase`；
- **`applied`**：`state.revision` 与 `phase` 已吸收决定；
- **`superseded_by_rerun`**：`bsim rerun` 已将旧迭代归档至 `history/iter-N`、旧决定明确失效，并标明当前迭代计数与原因。

**配套事前防线（Tool Seam Guard）**：在 [egress.ts](../../../../packages/bizsim-pack/src/hitl/egress.ts) 对 `ask_user_question` 增加保留决策前缀守卫（`h0_frame`、`basis_authorize`、`h1_review_route`、`h1_candidate_selection`、`h2_disposition`）。普通澄清问答零元数据负担放行；**一旦 Lead 在不允许的 `phase`、`blocked` 态、或 `assessment/DECISION.json` 仍存在 `severity: 'critical' && status === 'open'` 条件（`adoptionGuardsOpen`）时发起保留检查点问答，宿主直接拦截工具调用并给出合法下一步指令**，把错误消弭在发生前。

---

## 3. 决策台跨周期六段案卷模型与词表收口

无论处于 H0 立项、推演中、阻塞、待修门禁、候选对比、H2 待拍板还是终态复盘，决策台不再被 `renderCaseStatusOrNotReady()` 割裂成两张毫无关系的页面，而是**始终使用固定骨架顺序**（各段仅在存在实质内容或明确处境时渲染；「现在」带永远置顶；页脚「溯源与状态凭据」折叠不占六段）：

1. **现在（Now）**：三轴派生处境标题 + 五段进度路标 + 可信度条（`observed_at` / `revision` / 执行态 / 剩余重试）+ 唯一诚实主操作（只能启动当前入口**真正能执行**的过程：原地预填 `InputBar`、唤起底部 `QuestionComposer`、`reveal()` 或明确标注操作者/CLI 恢复路径）。
2. **结论（Conclusion）**：严格受 `canShowRecommendation` 安全线保护（仅 `ready` / `ready_with_gaps` 展示评估推荐与置信度，未过校验绝不泄露预测结论）；同时展示所属 `SimulationMethod` 身份与版本。
3. **证据（Evidence）**：**在 `not_ready` / 门禁待修 / 阻塞时绝不隐藏**——展示依据条目统计、公开来源可信度标注（`reference_only` vs `evidence_ready`，消费服务端已投影字段）、研究计划批次、推演情景矩阵、专家评审团结论光谱与交互式 `STUDIO_LABS`（What-If / 现金流滑块试算）。
4. **反方与缺口（Counter-arguments & Gaps）**：**补齐现行 [decision-studio.tsx](../../../../packages/bizsim-pack/src/client/decision/decision-studio.tsx) 漏渲染的四大关键字段**：`ValidationConditions`（完整列出 `CND-1..N` 及阻塞 `adopt` 的 `critical + open` 条件）、`crux.status`、`crux.falsifier` 与 `gaps.impact`，与反方红队质疑同列。
5. **你的决定（Your Decision）**：H0 / Basis / H1 / H2 承诺记录链 + 候选路线（`C1/C2` 与 `PEV-C` 结论对比）+ `DSH userQuestions` 意图四阶梯回执（含 `bsim rerun` 迭代血缘）；完整选项交互在底部原生 `QuestionComposer` 就地完成。
6. **交付（Delivery）**：区分 `closed_unpublished`（已定案待发布）、`accepted_working_view`（已正式发布 `FINAL.md`）与未到定案阶段（未就绪时不渲染空交付段）。
- **页脚折叠（状态凭据与溯源）**：`run.id`、`phase` / `status` / `revision`、`observed_at`、`pack_compat`（`recorded` vs `current`）、`method`、`logs/checks.md` 确定性错误原文、以及 `human/FEEDBACK.md`（若存在）标注为“Agent 历史手记（非系统诊断）”。

**全界面术语一次收口（同步至 [docs/glossary.md](../../../../docs/glossary.md)）**：彻底结束“简报”一词两用——`assessment/DECISION.json` 一律称为**「评估结论」**，终态 `deliverables/FINAL.md` 独占**「决策简报」**，右栏标签保持「简报 (Brief)」，并把“完成后自动汇总决策简报”等误导承诺全部替换。

---

## 4. 后 v8 能力承接与轻量治理约束

| 后 v8 能力 | 投影层动作（只读） | UX 落点 | 说明 |
|---|---|---|---|
| **推演方法身份与 `STUDIO_LABS`** | 主投影增加 `simulation.method`（`label`/`version`） | 决策台头部/结论/证据、Process 头；无数据时明示“方法数据未就绪” | `not_ready` 下保留 lab 可试算 |
| **候选确认集与 PEV-C** | 返回确认候选比较摘要与各候选 `PEV-C` verdict | 决策台「你的决定」候选对比表 + 右栏 Process PEV 区 | 保留候选名进 H1/H2 叙事 |
| **研究计划与来源可信度** | 投影 `research/plan.json` 摘要；客户端类型保留 `source.readiness` | 决策台「证据」与来源徽标（`evidence_ready` / `reference_only`） | 保持只读，不搬运 URL 列表 |
| **包兼容与发布终态** | 投影 `pack_compat`、`run.status`、`publish` 态 | 「现在」带、状态凭据、Cases 卡片与决策台「交付」段 | 与 `bin/bsim.mjs` 白名单打通形成可恢复路径 |
| **Typed Tools（`bizsim_*`）** | 复用 [typed-tools.ts](../../../../packages/bizsim-pack/src/host/typed-tools.ts) 已有结构化输出 | [tool-views.tsx](../../../../packages/bizsim-pack/src/client/expert/tool-views.tsx) 注册 `bizsim_calc` / `bizsim_state` / `bizsim_check` 专用卡 | 失败如实显示，不新开服务 |

**表面契约防线（零新门禁上限风险）**：遵循仓库既有流程，在 `openspec` `proposal.md` 与能力语义审校环节明确每个新能力的可观测落点（哪个面/段 + 哪个只读投影字段，或明确 `agent-only`），不额外增加绕开或突破 `checks/gates/` 门禁上限的独立审批文件。

---

## 5. 已定设计裁决表（全 15 项裁定一览）

| 编号 | 设计议题 | 定稿裁决 | 约束与护栏依据 |
|---|---|---|---|
| **D1** | 意图 / 决定 / 生效三分 | **成立；载体用 DSH `userQuestions` 投影**，废除并封锁 Agent 写 `human/FEEDBACK.md` | `R-021` · `R-023` |
| **D2** | 防越级 H2 提问与自然对话权衡 | **仅对保留决策前缀 `question.id` 在 `egress.ts` 做阶段/`blocked`/`adoptionGuardsOpen` 守卫**，普通澄清零负担 | `R-017` |
| **D3** | 执行活性与中断证据 | **零新状态文件**；全消费 DSH WebSocket 推送 + OS 内核 `flock` `session.lock` + `retry-breaker.ts` | `R-019` |
| **D4** | 读取失效保鲜策略 | 保留上次快照供参考 + 强顶栏 `sync_stale` 警报 + **冻结全部引导/草稿/拍板按钮**；`no-run` 清缓存 | `R-037` |
| **D5** | 包版本漂移与 PEV 误报归属 | 0.6.5 已修 `BUG-750` 误报（现案仅剩 `DISPOSITION` 缺标题）；`bin/bsim.mjs` 白名单放行 `accept-pack`/`migrate-case`/`status` | 独立 CLI/围栏底座 Issue |
| **D6** | 跨文件崩溃撕裂（`commit_id`） | **降级暂缓**，维持现行 `writeTransaction` 进程内回滚与 G19/G20 故障注入矩阵 | 避免过度复杂化 |
| **D7** | 决策更正路线 | 沿用现有原子 `bsim rerun`，仅在投影与决策台暴露迭代血缘提示 | `R-020` |
| **D8** | 截图真案人类“采纳”意图定性 | 定性为**阶段外未入账意图**（`simulated` 且 `CND-1..3 critical open` 必拒 `adopt`），修包兼容与门禁后重走合法 H1→H2 | `R-017` |
| **D9** | 右栏 `Brief` 是否瘦身 | **形态自适应**：`!session.blank` 活会话瘦成零滚动脉冲；`session.blank === true` 与 `Cases` 预览保留完整只读案卷 | `DefaultConversationViews` |
| **D10** | 决策台六段结构与原生底栏关系 | 固定六段 + 补齐 4 个缺失字段（`ValidationConditions`、`crux.status/falsifier`、`gaps.impact`），**与底部 `composerSeat` 上下协同不切走** | `ConversationContent` · `R-038` |
| **D11** | 决策记录 vs 右栏 `Process` 分工 | `决策台` 讲「人类承诺了什么与前置条件」，`Process` 讲「阶段/门禁/子代理如何验证」 | 职责正交 |
| **D12** | 从 `Cases` 点开案件的默认落点 | DSH 空白历史查看器隐藏 `<Views />`，故活跃案进对话壳，历史只读由 `Cases` 右侧详情窗与右栏 `Brief` 完整承载 | `ConversationHeader` |
| **D13** | 「评估结论」vs「决策简报」术语 | 随驾驶舱切片 3 全量字典与 [docs/glossary.md](../../../../docs/glossary.md) 一次分离清零 | `R-042` |
| **D14** | 能力“表面契约”治理落点 | 并入既有 OpenSpec `proposal` 语义审校，不另起审批流或增加新常驻文档账本 | `R-047` · `R-049` |
| **D15** | 历史真案三处实证纠偏 | ① 纠正 PEV 宿主镜像误判；② 纠正 `formula_ref` 历史误判；③ 捕获 `FEEDBACK` 写围栏漏洞与 `Skill` H1/H2 混淆 | [真案取证](2026-12-15-screenshot-state-forensics.md) |

---

## 6. 向 `_backlog/issues/` 的晋升映射（5 个垂直切片 → 2 张 `待落地` Issue）

| Issue 卡（状态：`待落地`） | 规划 OpenSpec 变更（`landing_order`） | 审批级别 | 承载本设计章节与核心交付 |
|---|---|---|---|
| **[case-pack-recovery-and-hitl-boundary-guards](../../issues/2026-12-15-case-pack-recovery-and-hitl-boundary-guards.md)** | `1. pack-compat-entry-and-decision-idempotency`（`run/lifecycle` + `run/protocol`） | `protected` | `bin/bsim.mjs` 兼容透传白名单（`accept-pack`/`migrate-case`/`status`）；`bsim decide --call-id` 幂等；同步 `contracts.ts` 状态联合 |
| 同上 | `2. feedback-write-fence-and-checkpoint-ask-guard`（`agent/orchestration` + `run/protocol`） | `protected` | `human/FEEDBACK.md` + `deliverables/FINAL` 变体进写围栏；`ask_user_question` 保留前缀事前提问守卫；修正 `start/SKILL.md` 与 `COMMUNICATION.md` |
| **[ux-v9-decision-desk-and-resilient-cockpit](../../../issues/2026-12-15-ux-v9-decision-desk-and-resilient-cockpit.md)** | `1. cockpit-resilient-projection-and-situation-engine`（`cockpit/projection` + `cockpit/ui`） | `contract` | 只读投影扩列；`store.ts`/`format.ts`/`enhancements.tsx` `stale` 保鲜与监听指纹补盲；统一三轴派生 `deriveCaseSituation()` + DSH 推送协同 |
| 同上 | `2. decision-desk-six-section-dossier-and-dsh-composer`（`cockpit/ui`） | `contract` | 全周期六段决策台；补回 `ValidationConditions` 等 4 字段；`not_ready` 保留证据与 `STUDIO_LABS`；与底部原生 `QuestionComposer`/`reveal()`/`InputBar` 协同 |
| 同上 | `3. adaptive-brief-commercial-terms-and-typed-toolviews`（`cockpit/ui`） | `contract` | 右栏 `Brief` 按 `session.blank` 自适应 + `Cases` 预览增强；`GoalBar` 与双交付卡去重；「评估结论/决策简报」分离；`bizsim_*` 三张工具卡 |
