# BizSim 产品旅程图示（Review Draft）

> 本文是产品研究的可视化 review 材料，不是 UI 实现稿或已批准的行为规范。`[确认]` 是用户已拍板的范围；`[待定]` 需要产品 review；`[现有]` 代表仓库已有机制，不等于本轮重新 live 验证。

## 1. 用户端到端旅程

```mermaid
flowchart TD
  A[DSH Start / 通用 composer] --> B[打开 BizSim guide 或 Cases]
  B --> C[新建推演：说明任务、输入、输出和边界]
  C --> D{输入预检}
  D -->|明确越界或缺材料| E[解释原因 + 改写例子\n不创建 case]
  D -->|有软缺口| F[逐项显示可能缺口与影响\n用户选择继续或补充]
  D -->|机械条件通过| G[Host 创建独立 case]
  F -->|继续| G
  G --> H[目标：写同一 question 到 RUN.md\n状态应由 frame_run 是否存在派生]
  H --> I[注册 DSH workspace\n创建 Lead session 并关联 case]
  I --> J[Lead H0：回显问题/材料/缺口\n人确认、修订或停止]
  J -->|修订| J
  J -->|确认| K[Basis + 来源 + 情景 + 分工评审]
  K --> L[Brief：一屏判断/依据/风险/下一步]
  K --> M[Process：阶段/异常/评审/验证\n默认第二层]
  K --> N[Decision：完整只读案件]
  L --> O{H1 路线}
  N --> O
  M --> O
  O -->|finalize，无候选| P[同一张 H1/H2 人类决策卡\n规则待与 normative spec 核齐]
  O -->|candidates| Q[H1 后形成候选集\n来源与用户确认时点待 review]
  Q --> R[候选验证 PEV-C]
  R --> S[独立 H2 人类决定]
  P --> T[FINAL]
  S --> T
  T --> U[DSH present]
  U --> V[bsim publish 验证并发布]
```

图中最重要的体验约束：

- Start 只解释与分流；H0 在 Lead/case 内完成，不能把宿主通用 composer 变成第二个产品 state owner。
- 建案后需明确提示“案件已创建，下一步是 H0”，`not_ready` 不能表现成失败。
- 业务决定卡在 DSH 原生 `ask_user_question`；Brief/Process/Decision 只读。
- `present` 是交付证据；`publish` 是产品发布状态；两者均不代表业务正确或自动采纳。

## 2. 单方案与候选路径决策分支

```mermaid
stateDiagram-v2
  [*] --> Preflight
  Preflight --> Refused: 越界 / 无材料 / 无单一决策
  Refused --> [*]: 改写后重新开始
  Preflight --> CaseCreated: 机械校验通过
  CaseCreated --> H0Pending: RUN.md question 已写入，frame_run 缺失所以待确认
  H0Pending --> H0Pending: 人在 H0 同卡修订 question/frame
  H0Pending --> Stopped: 人停止
  H0Pending --> Framed: H0 人确认
  Framed --> EvidenceAndScenarios: Basis / 情景 / 评审
  EvidenceAndScenarios --> Reviewed
  Reviewed --> Insufficient: 关键缺口无可核验条件
  Reviewed --> Conditional: 关键缺口 + 可验证且能阻断行动的前置条件
  Reviewed --> Insufficient: 无法验证或无法阻断行动
  Reviewed --> Supported: 无阻断关键缺口
  Insufficient --> H1Stop: H1 stop / 暂停判断
  Conditional --> SingleRoute: H1 选择 finalize（交互映射待核）
  Supported --> SingleRoute: H1 选择 finalize（交互映射待核）
  Conditional --> CandidateRoute: H1 composite answer 确认 candidates set（待核）
  Supported --> CandidateRoute: H1 composite answer 确认 candidates set（待核）
  SingleRoute --> CombinedCard: finalize 路线
  CombinedCard --> HumanDisposition: 一张卡同时记录路线和 disposition
  CandidateRoute --> CandidateSet: 候选草案先提供；H1 answer 确认 comparison set
  CandidateSet --> CandidateValidation: 人确认 set 后全组比较；PEV-C target 另选
  CandidateValidation --> SeparateH2: 选定的 active candidate 过 PEV-C 后独立 H2
  HumanDisposition --> Final: H2 已记录
  SeparateH2 --> Final: H2 已记录
  Final --> Presented
  Presented --> Published: bsim publish 成功
  Published --> [*]
```

### 这张状态图有意标出的待定点

- **候选授权与候选选择不是同一件事。** 已确认：Lead 只能在 H0 获得用户明确授权后起草；未确认授权怎样记录进现有 H0 card/decision ledger。候选最多 3 个用户候选，基准另计。之后 `review_route candidates`、`candidate_selection`、candidate PLAN 和 H2 的所有权/阶段仍需对齐 normative spec、ledger、projection 和 skills。
- **H1/H2 卡数？** `OPERATIONS.md` / synthesize / deliver 说无候选 finalize 时合并为一张卡；`run-protocol` 的通用要求措辞是 H0/H1/H2 每个 checkpoint 一张卡。需以规范和实际 ledger 行为核准，并修正沟通模板，不在本图假装已经解决。
- **Basis authorization 是否第四次打扰？** 它有独立 digest-bound ledger row，且需显式 approve；不能把它当成普通技术细节隐藏。研究需确认它是必要控制确认还是产品决策 checkpoint，并按真实 UI 说明，不作“所有人工打扰最多三次”承诺。
- **关键缺口 recommendation 护栏已确认**：`conditional_go` 必须带可验证前置条件，条件未满足前不得行动；没有可执行条件时 `insufficient_evidence`。当前 validator 只校验 recommendation enum 和部分字段，是否需要新结构/gate 尚未决定。

## 3. DSH 与 BizSim 的事实归属图

```mermaid
flowchart LR
  subgraph DSH[DSH 原生骨架]
    Start[Start guide / Workspace picker]
    Session[Lead Session]
    Ask[ask_user_question 卡]
    Team[Agent Team / Subagents / Skills]
    Log[Session log：执行证据]
    Present[present：交付声明]
  end

  subgraph BizSim[BizSim case：一个业务问题]
    Run[RUN.md 同一 question：待 H0 → H0 确认后正式]
    Goal[frame/GOAL.md：目标/指标/约束/偏好]
    Basis[Basis + SRC ledger]
    Scenarios[Scenario model]
    Decisions[Decision ledger]
    Brief[DECISION.json → Brief/FINAL]
    State[state.json：phase/status\n唯一写者 bsim]
  end

  subgraph Readonly[同一只读投影]
    BriefUI[Sidebar Brief]
    ProcessUI[Sidebar Process]
    DecisionUI[conversation.view Decision]
  end

  Start -->|提交并创建| Run
  Start -->|注册已创建路径| Session
  Session --> Ask
  Ask -->|H0/H1/H2 回答| Decisions
  Session --> Team
  Team --> Goal
  Team --> Basis
  Team --> Scenarios
  Team --> Brief
  Run --> Goal
  Goal --> Basis
  Basis --> Scenarios
  Scenarios --> Brief
  Decisions --> State
  State --> Brief
  Brief --> BriefUI
  Brief --> ProcessUI
  Brief --> DecisionUI
  Session --> Log
  Log -->|trace / publish evidence| State
  Brief --> Present
  Present --> Log
```

### Owner 规则

| 数据/事实 | 唯一 owner | 不要混为 |
|---|---|---|
| H0 前显示的 question | 创建时写入现有 `RUN.md## Decision question`，`frame_run` 缺失时 derived status 为待确认 | 同一字段承载；不是正式确认，也不新增 `REQUEST.json` |
| H0 正式问题 | 同一个 `RUN.md## Decision question`；Lead 依据 H0 回答确认或改写，随后写入 frame_run 决定 | 不另存第二个问题字段；不是会话标题或模型自由推断 |
| 业务 phase/status | `state.json`，仅 `bsim` 写 | 不是 session log 或 React state |
| DSH workspace | 已注册目录的导航/会话容器 | 不是 BizSim case metadata authority |
| 执行事件/工具调用/Ask/Team/Present | DSH session log | 不是业务状态；不能替代 decisions ledger |
| Brief/Process/Decision UI | 同一 Host projection/read store | 三个独立页面状态或三份可写视图 |

## 4. 供 review 的核心问题

1. 单方案评审的 H1/H2 合并卡与现有 normative `run-protocol` 一致吗？若不一致，应该改文档还是明确升级 protocol？
2. candidate route 中，用户在 H0 授权“可起草”，但最终候选集的确认应发生在 H1 的哪一张卡、哪个 ledger row？
3. `conditional_go` 的可验证前置条件应使用现有 `call.conditions[]` 表达，还是需要独立 decision field？是否必须由 gate 检查可验证 owner/evidence？
4. Basis authorization 是一张可见的单独控制卡、还是在 Basis summary 后由人执行的技术授权？无论哪种都不能静默自动 approve。
5. DSH shell 的 Composer、right sidebar 和用户可见 token/trajectory 要如何说明/安排，才能让用户知道回到哪里继续，而不承诺插件能隐藏宿主 UI？
6. 创建失败但 case 已写成/Workspace 注册失败时，哪个恢复动作最清楚？“打开已有案件”是否足够？
7. 目前支持的文本/Markdown、文件大小、敏感性和保存/删除路径，是否应在提交前的帮助区可见？
