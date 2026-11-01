# Issue: BizSim 产品定义与决策旅程 — 把三张卡统一成一个用户任务

> 立卡: 2026-10-29 | 状态: 已结 | 类型: Feature

> 收结（2026-11-02）：本卡拥有的交付**已全部归档**——`bizsim-question-checkpoints`、
> `bizsim-candidate-pev`（`run-protocol`，D84/D85）、入口完整性 `case-entry-integrity`（D83），
> 以及 workspace 程序的六个 change（placement/creation/lifecycle/session/entry/launch）。
> 机器可核验的验收面全绿：`pnpm verify` 13 gates、`pnpm test` 817 pass，19 项 intake 矩阵由
> `tests/contracts/cockpit-client.test.mjs` 的 `the entry form covers the preflight-affected intake
> scenarios` 覆盖，首屏三行陈述与「缺项点名」由 `cockpit-first-screen` / `cockpit-client` 契约守住。
>
> **本卡唯一没有、也无法由 agent 完成的，是 L4 的真人面**：`docs/evaluation.md` 的
> 「L4 walkthrough on the workspace entry (2026-11-01 baseline)」三步（选/确认项目目录 →
> 新建评审 → 驱动到 FINAL/present/publish），需要管理者与两位业务同事在场。它不是实现工作，
> 也不该由一张永久开着的卡承载。
>
> 因此本卡按 [evaluation contract](../../../docs/evaluation.md) 收结：**L4 真人面未采集**，
> 已转成可观察触发 [T-023](../../triggers.md)（条件：真人可用；动作：按三步走查、回填下方
> 验收记录、给 L4 面记日期）。`已结` 的含义是「本卡的交付与机器验收完成」，**不是 L4 通过**；
> 代理走查从不替代真人。下方 2026-10-30 → 2026-11-01 的历史状态原样保留。

> 状态（2026-10-30）：两个 change 均已归档，契约层（L0/L1/L3）完成。唯一未完成项是
> `docs/evaluation.md` 的 L4 delivery face——真人走查，因此本卡置 `需要人`。
> 执行人：管理者本人 + 两位业务同事（走查时补记姓名）；视觉证据已采，脚本见 research §11.2.1。

> 状态（2026-10-31）：代理走查（agent，非目标用户）按 5 项对照真实页面，结果 **3 过 + 1 局部 + 1 未过**，
> 低于「5 项过 4 项」——L4 未达标，本卡不得置 `已结`。结构性缺口只有一个：Start/New 首屏没有任务定位、
> 输出承诺与拍板人（P1 未实现），所以第 1 项必挂、第 3 项缺「什么算合格输入」。证据见
> research `2026-10-30-live-observations` §6。修完首屏后仍需真人重跑 5 项。

> 更新（2026-10-31）：缺口已由 `start-new-first-screen` 修复并归档（首屏三行任务陈述 + 缺项提示）。
> 代理重跑 **5 项过 5 项**（第 4 项带 legacy-English 备注），达到「5 项过 4 项」。本卡仍置 `需要人`：
> 只差真人那一遍——按 research §11.2.1 的脚本，看 `runtime/e2e/new-1280-after.png` 与真实 GUI，
> 记录三人原话，再置 `已结` 归档。代理判断不替代真人。

> 状态（2026-11-01）：入口与首屏正被「workspace 即产品边界」程序改写
> （[research](../research/2026-11-01-workspace-as-product/README.md) ·
> [落地计划](../research/2026-11-01-workspace-as-product/landing-plan.md) P4/P5）：新建流程从「问题 + BP」前移为
> 「选/确认项目目录 → 在该目录建 run」。因此**本卡 L4 真人走查的基线随之更新**：P5 之前不按旧基线跑真人那一遍
> （会验证一个即将被替换的流程），本卡保持 `需要人`。新首屏必须保留 D88 的三行任务陈述与缺项提示，
> 这一条已写进 `workspace-entry` 的验收。本卡**不被吸收**进 workspace 程序：它拥有产品定义与 H0/H1/H2 语义，
> workspace 程序只改入口载体与验收基线；两边是支撑关系，不是替代关系。

> 状态（2026-11-01，workspace 程序收口后）：入口与首屏的改写**已经落地并归档**——
> `workspace-placement` / `workspace-creation` / `workspace-lifecycle` /
> `workspace-session` / `workspace-entry` / `workspace-launch` 六个 change 全部
> archived，三张子卡（placement / session / launch）均已结。因此上面那条
> 「P5 之前不按旧基线跑」的闸门**已经到期**：L4 真人走查的基线现在是终态，可以直接跑。
>
> 与旧基线的唯一差别在第一步：**先在页面里选/确认项目目录（或在 `bsim setup` 时用
> `--workspace` 指定），再新建评审**；之后仍是「问题 + BP + 类型 → H0/H1/H2 →
> FINAL/present/publish」。D88 的三行任务陈述仍在同一屏（`cockpit-first-screen` 5 项守住）。
>
> 本卡仍置 `需要人`，原因只有一个：**真人那一遍还没跑**。可核验的机器部分已全绿
> （`pnpm verify` 13 gates、`pnpm test` 794 pass、13/13 spec strict），代理证据不替代真人。

## 问题与期望结果

这张主 issue 统一已有三类产品研究问题：

- `2026-10-28-executive-ux`：管理者理解过程、结果和可靠性；已交付的三个 changes 保留，未完成真人验收由本卡承接。
- `2026-10-29-new-simulation-entry`：原始独立入口 change 已归档；剩余入口完整性由该卡的 `case-entry-integrity` change 拥有，不再表示“没有 case 创建入口”。
- `2026-10-29-bizsim-positioning-intake`：初步定位、输入准入与拒绝/引导研究并入本卡。

本 issue 拥有两个顺序执行的受保护 OpenSpec changes：`bizsim-question-checkpoints` 与 `bizsim-candidate-pev`。入口完整性由相邻的 `2026-10-29-new-simulation-entry` issue 通过 `case-entry-integrity` 独立落地；D81/D83–D85 授权整个三-change set。

这三张卡描述的是同一条断裂旅程，而不是三个独立产品：

```text
用户不知道评审什么
  -> 不知道提交什么
  -> 新问题和旧案件混在一起
  -> 创建后问题还丢失
  -> Lead 不知道从哪里开始 H0
  -> 结果/过程/交付各说一套话
```

BizSim 应统一定位为：

> **面向一个具体经营决策的有界方案评审（Decision Review）。**
> 用户提供已有 BP、方案、预案或业务材料，并说明一个要做的选择；BizSim 在明确边界和证据条件下比较有限可行路径，交付判断、依据、反方、缺口、触发条件和下一步；最终由人决定。

期望不是“再加一个表单”，而是让用户从打开 DSH 到拿到 FINAL 始终知道：

1. 我现在评审什么；
2. 我需要提供什么；
3. 缺什么会怎样；
4. 系统现在做到哪一步；
5. 哪些决定必须由我作；
6. 我最后拿走什么。

## 研究状态

统一研究题：[`2026-10-29-bizsim-product-journey`](../research/2026-10-29-bizsim-product-journey/README.md)（题名页：问题 / 消费者 / 产出的卡 / 材料）

研究文件：

- [主结论与端到端旅程](../research/2026-10-29-bizsim-product-journey/product-definition.md)
- [Review plan 与拍板问题](../research/2026-10-29-bizsim-product-journey/review-plan.md)
- [输入与边界场景矩阵](../research/2026-10-29-bizsim-product-journey/scenarios.md)
- [旅程、状态与责任 Mermaid 图](../research/2026-10-29-bizsim-product-journey/diagrams.md)
- [交互状态原型实验记录](../research/2026-10-29-bizsim-product-journey/experiments.md)
- [待产品拍板项](../research/2026-10-29-bizsim-product-journey/decision-register.md)

本卡的策略和 D81/D84/D85 change set 已批准并进入 OpenSpec planning。Planning artifacts 评审通过后再进入 apply；本阶段不直接改生产实现或 authoritative main specs。

## 当前情况

- README/CONTEXT/方法文档已经支持 BP → Basis → scenarios → panel/validation → Decision Brief 的治理链，但入口只呈现“问题 + BP + 评审类型”。
- DSH 原生骨架可以承载完整旅程：Start guide、workspace picker/registry、Lead session、原生 `ask_user_question`、Agent Team/subagent、Brief/Process/Decision、`present` 和 `bsim publish`。
- 新建表单的 `question` 目前未传入 `initRun()`，`RUN.md` 仍是 `TBD in H0.`；case 可能已创建但用户问题未持久化，这是已证实的事实缺陷。
- `new-simulation-entry` 已归档，提供唯一 POST case-create route 与 Start/Cases 入口；不新增平行创建路由。它的 race/session-link 完整性由独立入口 issue 持续跟踪。
- P0 分属两个 issue owners、三个 changes：`bizsim-question-checkpoints` 持久化 RUN.md question、派生 H0 pending 并阻断未确认推进；`case-entry-integrity` 验证 preflight、same-slug race 与 case/session handoff；`bizsim-candidate-pev` 之后扩展逐候选验证。
- 现有 Brief/Process/Decision 表面具备部分表达能力，但完整真人 H0–H2、窄屏/暗色和统一场景用户走查仍未完成；operator L4 不是真人业务验收。

## 已确认产品策略与待实现契约

以下 Decision Review 策略已确认；schema、ledger、gate 与批准范围内的 entry preflight/session behavior 仍需分别落实到 `bizsim-question-checkpoints`、`bizsim-candidate-pev` 与 `case-entry-integrity`。不在此 set 内新增 cockpit change。

### 用户任务

```text
已有业务材料 + 一个要作出的经营选择
  -> Decision Review preflight：边界、敏感级别、本地处理说明
  -> 一题一 case，问题写入唯一 RUN.md question，H0 确认后进入 run-protocol
  -> 有界条件评审 / what-if；全组比较与逐项 PEV-C
  -> 依据、反方、缺口、触发条件
  -> 人选择推进、修订、替代、停止或拒绝
```

### 输入

**必须有**：一个单一决策问题、一份已有业务材料、至少一个被评估动作或当前方案。

**最好有**：时限、成功标准、预算/团队/合规/时间约束、决策人、风险偏好、候选路径和来源。

**由 BizSim 提取但必须回显**：claims、numbers、assumptions、gaps、冲突、敏感性、依据链。

### 候选政策

- 用户提供 A/B/C 时，系统只比较用户给的集合，不擅自添加、删除或排序。
- 只有一个方案时，允许单方案评审，但必须明确“未进行候选比较”。
- 只有 H0 获得用户明确授权时，Lead 才能起草有限候选；授权必须可审计，当前如何保存尚未落地。
- H0 同一 answer 中显式授权并留下可审计事实后，Lead 才能起草；草案仍为 draft。H1 单个 answer 确认最多 3 个用户候选的完整 comparison set，baseline/no-action 另计；按统一 criteria/scenarios 比较后，每个已确认候选逐一 PEV-C，全组当前 PLAN revision pass 才可 H2。PEV fail 阻断 H2；owner 修订后该 run 进入 block/H1-reopen handoff，新 H1 answer 必须重确认原完整 set membership（不加/删/换项）、再全组重比和逐项重验。每候选最多两次 retry；耗尽后保持 H2 blocked，交人工复核或另开新 case；此 run 不得 candidate H2/FINAL。当前 production 协议不支持多候选记录/聚合，属于本 change 目标。超出候选上限由用户另选比较集或分批处理，不静默截断。

### 硬拒绝与软引导

硬拒绝：无材料、无可识别单一决策、明确要求预测/概率/Monte Carlo/自动执行、从零生成完整 BP、法律税务审计结论、多个互不相关决策。

软引导：缺时限、成功标准、约束、候选、来源、owner 或数据冲突。可创建并进入 H0，但必须显式缺口和影响，不生成默认数字。关键缺口时不允许无条件 `go`；只有可核验且未满足前能阻断相关行动的前置条件，才可用 `conditional_go`，否则为 `insufficient_evidence`。这是已确认策略；当前 brief schema/readiness/H2 gates 没有完整 enforcement，需由未来 protocol change 实现。

混合请求不自动截断：提示不支持子请求，要求用户确认收窄后再创建。

### 输出与责任

- Brief 第一层：判断、条件、依据、主要风险、反方、关键缺口、可靠性和下一步。
- Process 第二层：阶段、异常、评审/验证、HITL owner、技术明细折叠。
- Decision 第三层：完整只读案件和来源。
- FINAL/present/publish：明确已交付和已发布不是同一状态。
- 情景不是预测；置信不是概率；AI panel 不是真人专家意见；PASS 不是业务正确或人类同意。
- H0/H1/H2 是业务决策 checkpoint；Basis authorization、research approval 和失败升级的交互数量/归属需单独拍板，不能同时承诺“所有人工打扰不超过三次”。

## 三张旧 issue 的关系

- `2026-10-28-executive-ux`：保留已落地 changes 和未完成真人验收的历史记录；后续 manager surfaces 以本卡研究结论为准。
- `2026-10-29-new-simulation-entry`：原始入口 change 已归档；该卡的 `case-entry-integrity` follow-up 唯一拥有 POST create route 的 preflight/race/session-link 行为。本卡的 `bizsim-question-checkpoints` 拥有 question/H0 pending/auth 与 Ask-row semantics，`bizsim-candidate-pev` 拥有多候选 validation lifecycle，不复制创建路由。
- `2026-10-29-bizsim-positioning-intake`：其初步定位和输入研究并入本卡的 program；在本卡拍板前不单独开新的 positioning implementation change。

## 方案与取舍

- **三个 protected changes、两个 issue owners。** `case-entry-integrity` 由入口 issue 拥有，只加固唯一 `/bizsim/cases/new` path 的 preflight/data notice、question payload handoff、race-safe create 与 case/session recovery；不添加第二 create route，也不写 H0 decision semantics。`bizsim-question-checkpoints` 与 `bizsim-candidate-pev` 由本卡依序拥有，分别落 RUN question/H0/Basis/checkpoint rows，以及完整 set/PLAN/PEV history/retry terminal state/gates。每项最多四条 requirement blocks，引用 D81 set approval 与各自 D83/D84/D85 decision line。
- **不先开 cockpit change。** brief/process/decision 已有只读 projection 与 renderer；P20 只改变 run contract 和 gate。若后续验收要求展示 per-candidate history/H2 block reason，再基于该消费者开窄 cockpit change。
- **失败恢复固定。** PEV fail 阻断 H2 和进入 validated；owner 修订 PLAN 并产生新 digest 后，系统允许有条件地从 candidates 回到 reviewed，由 root Lead 用新 H1 Ask 重确认原完整 set membership，再重比/重验全组；不允许增删/替换比较项。每候选最多两次 retry；耗尽才持久化 `blocked` terminal state，交人工复核或另开新 case；本 run 无 H2/FINAL。`candidates`→`reviewed` 的 gate/row precondition 和 counters 是 P-22 implementation mapping，不改既定策略。

## 下一步

1. **变更集已闭合：剩余 0 个 change。** 本卡拥有的 `bizsim-question-checkpoints`、`bizsim-candidate-pev` 已归档；入口与交付面由 workspace 程序的六个 change 交付（三张子卡均已结）。`pnpm verify` 13 gates、`pnpm test` 794 pass、13/13 spec strict 全绿。**没有新的 OpenSpec change 要为本卡开启——剩下的是验收，不是实现。**
2. **真人 L4（唯一未完成项，已转触发 [T-023](../../triggers.md)）**：条件满足时按 [docs/evaluation.md](../../../docs/evaluation.md) 的「L4 walkthrough on the workspace entry」三步走——选/确认项目目录（取消必须零写入）→ 新建评审（D88 三行陈述仍在）→ 驱动到 FINAL/present/publish。30 秒三问、每步证据、operator 与 human 分开标注。
3. **不再开 change**：机器面已全绿；跑完走查后回填验收记录、给 L4 面记日期，并在 T-023 上写 resolved。
4. 若走查暴露实现缺陷：**另开 bug 卡**（缺陷有独立泳道），不在本卡里顺手改代码；若暴露的是产品判断变化，先改 `docs/decisions.md` 再开 change。

## 验收记录（真人走查后填写；截至 2026-11-02 未采集）

状态：**L4 真人面未采集**。本卡按交付收结，走查由触发 [T-023](../../triggers.md) 承接；
下表保留原样，供执行人回填后再给 L4 面记日期。

| 项 | 值 |
|---|---|
| 日期 | —（未采集） |
| 参与者（三人姓名） | — |
| 30 秒三问：评审什么 / 需要什么 / 交付什么与谁拍板 | — |
| 入口三步：选目录成立 / 取消零写入 / D88 陈述在首屏 | — |
| H0 / H1 / H2 三张决策卡 | — |
| FINAL / present / publish | — |
| 证据路径（截图、session、case 目录） | — |
| 偏差与结论 | — |

## 明确不做

- 不做 forecast、成功概率、Monte Carlo；
- 不自动采纳、执行或替人签字；
- 不从零生成完整 BP；
- 不给法律、税务、审计或投资保证；
- 不在 cockpit 增加第二写入/回答路径；
- 不 fork DSH shell、不复制 session log、不新增第二状态权威；
- 不让 agent 默默发明候选并把它包装成用户选择；
- 不把静态测试、历史截图或 simulated-operator L4 说成人类 UX 验收。

## 验收标准

- 用户在首次使用走查中能在 30 秒内说出评审任务、合格输入、输出和拍板人。
- `scenarios.md` 的 16 个 intake 场景和 3 个 recommendation-critical/guard 场景（共 19）均有明确预期 outcome；入口 preflight 实现至少以这 19 项矩阵做 keyless decision table 验证，确保受影响的 creation/refusal 分支覆盖。真人 live case 数仍由验证计划确定，并覆盖主路径、混合请求、候选授权+逐项 PEV-C、关键缺口/guard、冲突和敏感声明。
- `proposed_question`、BP digest、case identity、正式 H0 question、Cases projection、Lead session link 的 owner 和生命周期不冲突；创建问题不再丢失。
- 新问题不会复用旧 case；旧案件继续路径不混入新问题；失败创建不破坏既有或并发成功 case。
- Brief/Process/Decision/FINAL 的层级表达一致；主视图不以 `check/PASS/FAIL` 作为业务叙事；HITL 仍只在原生对话卡中回答。
- 候选路线对已确认的 comparison set 统一 criteria/scenarios 并排比较；每个候选须绑定独立 PLAN revision/digest 与可追溯 PEV-C history；H2 要求 comparison set 每项的当前 PLAN revision 均有 pass。缺少 verdict、任一非 pass 或失败恢复未按已批准协议记录，都不能进入 H2。任何 PEV fail 都阻断 H2、不得静默略过；owner revision 后须新 H1 重确认完整 set、重跑全组 compare/PEV-C，每候选最多两次 retry，超限进入持久化 terminal-blocked，无 H2/FINAL；只可人工复核或另建 case。H2 answer 前用户对全组作最终 disposition。
- 真人走完目标 run，记录 H0/H1/H2（按最终 checkpoint policy）、Brief、Process、FINAL、present、publish 的实际证据；operator 证据与 human 证据分开标注。

## Change map

- change_count: 2
- changes: `bizsim-question-checkpoints`, `bizsim-candidate-pev`
- why_this_many: The protected run-protocol envelope is split into two reviewable landings under the four A/M requirement ceiling: question/H0/Basis/checkpoint row ownership first; complete candidate-set/PEV history, retry terminal state, and run-gates enforcement second.
- not_split_because: Both changes modify the existing `run-protocol` capability and land in sequence: H1 complete-set confirmation/ledger rows are prerequisite data for candidate validation. Entry integrity is separately owned by `2026-10-29-new-simulation-entry`; existing cockpit surfaces stay read-only and unchanged.
- landing_order: `bizsim-question-checkpoints` -> `case-entry-integrity` validates the shared payload/identity boundary -> `bizsim-candidate-pev`

## 落地关联

- change: `new-simulation-entry` (archived 2026-10-29; original entry baseline)
- change: `case-entry-integrity` (archived 2026-10-30 as `2026-10-30-case-entry-integrity`; owned by `2026-10-29-new-simulation-entry`, protected approval D83)
- change: `bizsim-question-checkpoints` (archived 2026-10-30)
- change: `bizsim-candidate-pev` (archived 2026-10-30)
- issue: `2026-11-01-workspace-placement` / `2026-11-01-workspace-session` / `2026-11-01-workspace-launch`（入口与交付面的载体；三张卡均已结）
- change: `workspace-placement`、`workspace-creation`、`workspace-lifecycle`、`workspace-session`、`workspace-entry`、`workspace-launch`（2026-11-01 archived；本卡 L4 的新基线由这六个 change 交付）
- change: none（收结 2026-11-02：本卡无剩余实现；L4 真人面未采集，改由评估契约 + 触发 T-023 跟踪）
