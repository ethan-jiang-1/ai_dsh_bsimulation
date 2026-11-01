# DSH 原生组合与责任边界

本文记录如何使用 DSH 原生能力，而不是把每个能力都塞进 BizSim 界面。DSH 拥有 session、workspace、Ask 与交付；BizSim 拥有 case 文件、业务状态与 decision ledger。

## 1. 能力分层

| 层 | DSH 原生载体 | BizSim 应表达什么 | 不应表达什么 |
|---|---|---|---|
| 发现/分流 | Start page、right-sidebar guide、brand slots | BizSim 定位、新建问题、打开已有案件 | fork shell、重写通用 composer |
| 输入/建案 | New Simulation form + Host route | question、已有材料、预检结果、独立 case | Client 写 case、把 workspace 当业务状态 |
| 执行入口 | Workspace registry、Lead session/preset | 打开正确 case cwd 和 Lead | 要用户理解 session/workspace/case 的技术差异 |
| 首轮定界 | CURRENT、intake skill、原生 `ask_user_question` | H0 回显问题、目标、范围、缺口并由人确认 | 自动确认、把 preflight 冒充业务判断 |
| 分工执行 | Agent Team、subagents、skills | 分析视角和独立验证 | roster/task board 当业务 ledger、agent 采纳方案 |
| 结果阅读 | sidebar tabs、`conversation.view`、Host projection | Brief 一屏、Process 第二层、Decision 完整只读读本 | cockpit 第二写路径或第二份事实 |
| 决策交互 | Lead conversation 中的原生 Ask 卡 | H0/H1/H2 决定、选项后果、来源 | sidebar 再提交一次决定 |
| 交付 | `present`、deliverables、`bsim publish` | 已交付证据与 published 状态 | present 等同业务采纳或 publish 等同人签字 |
| 长任务控制 | 仅当当前 composition 实际挂载时使用 DSH Goal | 跨轮执行目标 | 取代 case phase、state.json、HITL 或 FINAL |

## 2. 研究中的目标旅程

```text
Start / New Simulation
  -> 输入 question + 已有材料 + 预检
  -> Host 创建独立 case
  -> Workspace 注册已创建路径
  -> Lead session 关联 case id
  -> H0 原生 Ask 确认/修订问题与范围
  -> Basis / scenario / analysis / review
  -> Brief / Process / Decision 只读呈现
  -> H1/H2 路径（具体卡数/候选选择待协议核准）
  -> FINAL -> present -> bsim publish
```

Start 负责定位和预检；H0 在 case cwd 内由 Lead 完成。创建后应说“案件已创建，下一步是 H0 立项确认”，而非“已开始模拟”或把 `not_ready` 显示成失败。

## 3. 数据 owner

| 事实 | 唯一 owner | 读者 | 生命周期/状态 |
|---|---|---|---|
| Proposed / formal question | **已确认目标：** 同一个 `RUN.md## Decision question` 字段 | Lead、CURRENT、Cases、Brief | 表单 question 创建时写 proposed；H0 确认/原位修订后成为 formal；尚未实现 |
| H0 confirmation status | 目标由 `frame_run` ledger 是否确认派生 | `bsim list`、CURRENT、Cases、frame gate | 目标是 ledger 未确认时 pending；当前仍按 question 空白/TBD 判断 |
| H0 frame | `frame/GOAL.md` + `frame_run` decision row | Lead、Basis、用户 | H0 |
| 业务状态 | `state.json` | `bsim`、projection | 唯一写者为 `bsim` |
| BP 内容 | `input/BP.md` + `BP.source.json` | Lead、Basis | init 冻结 |
| DSH 执行证据 | DSH session log | trace、publish、audit | session 生命周期 |
| DSH 导航 | DSH workspace registry | Cases、sidebar、Host | workspace 生命周期；不拥有 BizSim metadata |
| Human decisions | `decisions/DECISIONS.md` | gates、projection、Lead | append-only |
| Brief | `assessment/DECISION.json` | gate、projection、FINAL renderer | simulated/reviewed 起 |
| FINAL 交付 | FINAL + DSH `present` receipt | user、publish | H2 之后 |

question 规则的实现前提：修改 `createCase -> initRun` 的持久化；`readQuestion()`、`bsim list`、CURRENT、Cases projection 与 frame gate 一致地从 `frame_run` 派生 pending。OpenSpec 当前规范要求 `bsim init` 写 pending question、H0 再写 exact question，且仅空白/placeholder 才显示 `(H0 pending)`。已决定不新增 `REQUEST.json`，旧研究稿中该文件方案失效。原始表单文本是否另保留在 DSH Session log 作执行 provenance 尚待确认，但不能新增第二个 case question authority。

建立 session 后必须用 `bsim session <case> --id <session>` 关联 case 和 session；workspace registry 是导航，session log 是执行证据。若 workspace 注册失败但 case 已创建，要提供恢复路径，不显示成无副作用的“创建失败”。

## 4. HITL 和候选流程现状

以下是源码/spec 对照，不是已批准产品卡片设计：

- H0 `frame_run` 的现有选项是 `confirm|revise|stop`；没有候选草拟授权字段。已确认的 P-07 要求在同一个 H0 Ask answer 中取得明确授权并留下可审计事实、不增加单独授权 Ask；具体 answer/card schema、ledger row 和 session provenance 如何承载仍待协议实现设计。
- H1 `review_route` 在 `reviewed`，选项为 `finalize|candidates|stop`。候选路线只允许 `decision_review`。
- `candidate_selection` 的规范和 ledger phase 是 `reviewed`，选项为 `select|build_alternatives|revise`；CLI 可记为 human 或 operator。candidate skill 先创建 candidate PLAN，再要求 select/revise，但没有说明与已确认的 H1 完整 comparison-set answer 如何对齐；当前 owner/schema 不足以证明该选择来自用户。
- cockpit `pendingHitl()` 却只在 phase=`candidates` 时提示 `candidate_selection`；该提示 phase 与 CLI/spec 允许写入的 `reviewed` 不一致。
- Candidate skill 当前在 H1 route 后建 PLAN，随后 PEV-C、`validated` 和独立 H2。已确认的 P-08 要求 H1 answer 确认完整 comparison set，并按统一 criteria/scenarios 比较所有项、再逐项 PEV-C；待解决的是候选 PLAN 何时形成/展示、H1 answer/card 如何映射完整 set，以及从单 active PLAN 转为版本化逐候选 PEV history/aggregate gate。
- 通用 `run-protocol` 说 H0/H1/H2 各一个 Ask card；OPERATIONS/synthesize/deliver 说无候选 finalize 时 H1/H2 合并一张卡，二者仍不一致。已确认无候选 H2 应支持 `adopt|revise|alternative|reject`，但 CLI 目前只允许 `adopt`，而 deliver skill / FINAL enum 表示四种 disposition 都可用；H1/H2 answer/card-to-ledger mapping 由 P-19 统一。
- Basis digest authorization 是独立 decision row/gate。Gate 验 digest/phase/option，不证明真的有用户回答；Lead 配置的 Ask timeout 可能返回 pending，pending 不是同意。

因此不能对用户声称目前已有一致的“三次打扰”流程，也不能把 `candidate_selection` projection 显示成可执行的人类决定。候选路由方案 A/B/C 的预览图见 [candidate-routing-options.svg](candidate-routing-options.svg)；跟踪的 Mermaid 协议图和决策边界见 [diagrams.md](diagrams.md)、[review-plan.md](review-plan.md) 与 [decision-register.md](decision-register.md)。

## 5. 只读结果层

### Brief

默认先答五件事：现在判断什么、依据/条件是什么、最大反方/风险是什么、关键缺口是什么、下一步需要谁做什么。新 case 的 `not_ready` 要说清“下一步开始 H0”，不能只说“Brief 未准备好”。

### Process

第二层显示阶段、异常、HITL owner、评审/验证是否发生、不适用步骤；机器 gate 明细默认折叠。

### Decision

完整只读案件与来源；显示已确认候选、未确认候选草案或“未进行候选比较”；不提供写入或回答控制。

## 6. 静态能力证据和未完成的 live 验收

静态 source/docs 表明：BizSim 使用 guide/tab、workspace/session、`conversation.view`、原生 `ask_user_question`、Agent Team/subagent/skills、`present` 和 `bsim publish`。本轮未 live 验证当前 GUI slot occupants/props，Goal UI 是否挂载、Agent Team UI 是否启用，以及新人能否走完 H0-H2/Brief/Process/FINAL/publish。不得把注册成功、静态测试或 simulated operator 说成用户看见、理解或真人验收通过。
