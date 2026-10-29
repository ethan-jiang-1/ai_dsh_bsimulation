# DSH 原生组合与责任边界

这份记录回答“充分利用 DSH”具体意味着什么。原则不是把 DSH 的每个能力都塞进 UI，而是让每种能力落在它原本拥有的责任上。

## 1. 能力分层

| 层 | DSH 原生载体 | BizSim 应表达什么 | 不应表达什么 |
|---|---|---|---|
| 发现/分流 | Start page、right-sidebar guide entry、brand slots | BizSim 是什么、开始新问题、打开已有案件 | 不 fork shell，不替宿主改通用 composer |
| 输入/建案 | BizSim New Simulation form + Host route | proposed question、已有材料、预检结果、创建独立 case | Client 不写 case，不把 workspace registry 当业务状态 |
| 执行入口 | Workspace registry、`uiWorkspace.startSession/openSession`、Lead preset | 新问题进入正确 case cwd 和 Lead | 不让用户自己理解 session/workspace/case 的技术区别 |
| 首轮定界 | Lead preset、case `AGENTS.md`/`CURRENT.md`、bundled intake skill、原生 `ask_user_question` | H0 回显问题、目标、范围、缺口，交给人确认 | 不自动确认、不把 preflight 当业务判断 |
| 分工执行 | Agent Team teammates、isolated panelist/validator subagents、skills | 过程中的不同视角和独立验证 | 不把 roster/task board 当业务 ledger，不让 agent 采纳方案 |
| 结果阅读 | `sidebar.right.pane.tab`、`conversation.view`、共享 Host projection/store | Brief 一屏、Process 第二层、Decision 完整只读读本 | 不在 cockpit 内回答 HITL，不保存第二份事实 |
| 决策交互 | 原生 `ask_user_question` card + Lead conversation | H0/H1/H2 选项、后果、推荐/不推荐理由、owner | 不在 sidebar 放第二个“提交决定”按钮 |
| 交付 | `present`、deliverables turn tail、FINAL link、`bsim publish` | 文件已交付、是否 published、交付证据 | 不把 present 等同业务采纳或 publish 等同人签字 |
| 长任务控制 | DSH Goal（若当前组合实际挂载）、Lead goal/tool、session log | 跨轮继续处理的执行目标 | 不替代 case phase、state.json、HITL 或 FINAL |

## 2. 推荐的原生旅程

```text
[Start guide / New Simulation]
  |
  | 1. 用户先看懂定位，输入 question + material
  v
[Ephemeral preflight]
  |-- blocked --> [rewrite guidance; no case]
  |-- gaps ----> [show gaps; user may continue]
  |-- ready ---> [host create]
  v
[Host creates case]
  |  case dir + BP + proposed request + initRun
  v
[Workspace register]
  |  workspaces.create(path)
  v
[Lead session]
  |  sessions.create / uiWorkspace.openSession
  |  bsim session <case> --id <session> must link evidence
  v
[Lead H0]
  |  CURRENT -> intake skill -> ask_user_question
  |  H0 writes formal RUN question + frame + human decision row
  v
[Agent work]
  |  Basis -> scenarios -> lenses -> panel/PEV as run type requires
  |  ordinary gaps stay visible; no hidden defaults
  v
[Read surfaces]
  |  Brief / Process / Decision consume one projection
  v
[H1/H2]
  |  Lead asks native cards; bsim writes decision ledger
  v
[FINAL -> present -> publish]
```

### 为什么不把所有东西放在 Start

Start 是宿主的导航/空会话入口，不是 BizSim 的业务 state owner。把完整 H0、Basis 或候选编辑器塞进 Start 会造成：

- 还没创建 case 就出现第二份输入状态；
- 用户无法区分“提交材料”和“确认正式问题”；
- DSH 的 session/workspace lifecycle 被绕开；
- 复用已有 DSH workspace/session 的路径变复杂。

Start/New 只需要解释和预检；H0 由 Lead 在 case cwd 中完成。

### 为什么不把 H0 自动发送成一条普通 prompt

“创建并开始”可以打开 Lead session，也可以在产品确认后发起一个明确的非决策性启动提示，但不能替用户回答 H0。原生 `ask_user_question` 的价值在于：

- 选项和后果可见；
- 回答可进入 session log；
- H0 的 owner/decision provenance 可由 `bsim decide` 记录；
- 用户可以修订/停止，不会被自动推进。

若自动发起 H0，文案要说“开始立项确认”，不能说“已经开始模拟”。

## 3. 事实 owner 与写入 owner

| 事实 | 唯一 owner | 读者 | 生命周期 |
|---|---|---|---|
| proposed question / 原始提交 | case `input/REQUEST.json`（若拍板采用） | Lead、审计、用户 | 创建时写一次 |
| 正式 decision question | `RUN.md## Decision question` | CURRENT、Cases、Lead、Brief | H0 确认时写入；后续遵循 run protocol |
| H0 frame | `frame/GOAL.md` + decision ledger | Lead、Basis、用户 | H0 |
| 业务状态 | `state.json` | bsim、projection | bsim 唯一写者 |
| BP 内容 | `input/BP.md` + `BP.source.json` | Lead、Basis | init 冻结 |
| DSH execution evidence | DSH session log | trace/publish/audit | session 生命周期 |
| DSH navigation | workspace registry | Cases、sidebar、host | workspace 生命周期 |
| Brief | `assessment/DECISION.json` | gate、projection、FINAL renderer | simulated/reviewed onward |
| Human decisions | `decisions/DECISIONS.md` | gate、projection、Lead | append-only |
| FINAL delivery | `deliverables/FINAL.md` + present record | user、publish | H2 onward |

原始 proposed question 若被 H0 改写，不应覆盖正式 `RUN.md`，否则无法解释“用户提交的问题”和“人确认后的问题”之间的差异。若团队不愿增加 `REQUEST.json`，至少要在研究决策中明确：原始提交不是审计事实，创建响应只保存 case id，正式问题以 H0 为准。

## 4. 右侧栏的正确信息架构

### Brief

第一屏只回答：

- 现在判断什么；
- 依据/条件是什么；
- 最大反方/风险是什么；
- 关键缺口是什么；
- 下一步需要谁做什么。

新 case 的 `not_ready` 不应只说“简报还没准备好”，而应说：

```text
案件已创建。
下一步：回到 Lead 对话，开始立项确认；确认问题和边界后，BizSim 才会开始整理依据。
```

### Process

第二层回答：

- 当前阶段和阶段产出；
- 哪个异常需要人处理；
- 哪些评审/验证已经发生；
- 哪些部分不适用；
- 技术 gate 明细（默认折叠）。

### Decision

完整只读版本：

- 保留所有候选/情景（在上限内）；
- 显示来源、D-ID、DEC-* 和正式问题；
- 显示“无候选比较”或“候选草案未确认”等状态；
- 不提供写入或回答控制。

## 5. DSH 能力的当前证据边界

已由 pinned DSH source/docs 和 BizSim source 证实：

- `sidebar.right.tab.guide.entry` / `sidebar.right.pane.tab` / `.title` 可用于 native guide + tab；
- `conversation.hero.workspace`、workspace picker、`uiWorkspace.startSession/openSession` 可表达 workspace/session 起点；
- `conversation.view` 可表达 Decision read view；
- `ask_user_question` 是原生问题卡，BizSim skills 已依赖它；
- Agent Team/subagent/preset/skill 适合执行分工和隔离评审；
- `present` 是 path-only deliverable declaration，publish 仍需 `bsim` 与 session evidence；
- `workspace.toast` 可承载创建/注册失败的恢复说明。

本轮不能声称已 live 验证：

- 当前 GUI 的实际 slot occupants/props（Client Inspect 查询超时）；
- 当前 profile 是否启用 Agent Team UI；
- Goal UI 是否可见（Config 目录显示相关 entry absent）；
- 新用户完整 H0-H2、Brief/Process/FINAL/publish 旅程。

因此实现 plan 中要把静态契约和 live acceptance 分开列，不能以“注册成功”声称“用户看见且理解”。
