# Issue: BizSim 产品定义与决策旅程 — 把三张卡统一成一个用户任务

> 立卡: 2026-10-29 | 状态: 推敲中 | 类型: Feature

## 问题与期望结果

目前有三张相关 issue：

- `2026-10-28-executive-ux`：管理者看不懂过程、结果和可靠性；
- `2026-10-29-new-simulation-entry`：新问题会复用旧 workspace，缺少独立 case 入口；
- `2026-10-29-bizsim-positioning-intake`：用户不知道 BizSim 评审什么、要交什么、缺信息怎么办。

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

统一 research program：[`2026-10-29-bizsim-product-journey`](../research/programs/2026-10-29-bizsim-product-journey/README.md)

研究文件：

- [主结论与端到端旅程](../research/programs/2026-10-29-bizsim-product-journey/README.md)
- [Review plan 与拍板问题](../research/programs/2026-10-29-bizsim-product-journey/review-plan.md)
- [输入与边界场景矩阵](../research/programs/2026-10-29-bizsim-product-journey/scenarios.md)
- [旅程、状态与责任 Mermaid 图](../research/programs/2026-10-29-bizsim-product-journey/diagrams.md)
- [交互状态原型实验记录](../research/programs/2026-10-29-bizsim-product-journey/experiments.md)
- [待产品拍板项](../research/programs/2026-10-29-bizsim-product-journey/decision-register.md)

本卡在产品拍板前保持 `推敲中`，不直接打开新的实现 change。研究明确但尚未批准的内容写成推荐，不当成已经生效的契约。

## 当前情况

- README/CONTEXT/方法文档已经支持 BP → Basis → scenarios → panel/validation → Decision Brief 的治理链，但入口只呈现“问题 + BP + 评审类型”。
- DSH 原生骨架可以承载完整旅程：Start guide、workspace picker/registry、Lead session、原生 `ask_user_question`、Agent Team/subagent、Brief/Process/Decision、`present` 和 `bsim publish`。
- 新建表单的 `question` 目前在 `createCase()` → `initRun()` 之间丢失，`RUN.md` 仍是 `TBD in H0.`；这是事实缺陷，不应由文案掩盖。
- 当前 active `new-simulation-entry` 已提供 POST case-create route 与 Start/Cases 入口；本 issue 不再描述其为“没有创建能力”。
- 未闭合的 P0：question 尚未持久化到 RUN.md、pending 未按 frame_run 派生；new-case failure cleanup 的 same-slug/race ownership 未证明；Client 开 Lead session 后没有已验证的 case↔session `bsim session` link。
- 现有 Brief/Process/Decision 表面具备部分表达能力，但完整真人 H0–H2、窄屏/暗色和统一场景用户走查仍未完成；operator L4 不是真人业务验收。

## 已确认产品策略与待实现契约

以下 Decision Review 策略已确认；schema、ledger、gate、UI 与 live acceptance 仍需后续批准的 OpenSpec changes。

### 用户任务

```text
已有业务材料 + 一个要作出的经营选择
  -> 有界条件评审 / what-if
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
- H0 授权后草案仍是 draft；H1 answer 确认最多 3 个用户候选的完整 comparison set，baseline/no-action 另计；按统一 criteria/scenarios 比较后，每个已确认候选逐一 PEV-C，全组 pass 才可 H2。当前 single-active-candidate/PEV-C 生产协议未实现这个逐项集合；任何失败项都阻断 H2，revision/retry 或显式移除规则待 P-20。超出上限由用户选子集/分批处理，不静默截断。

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
- `2026-10-29-new-simulation-entry`：继续作为现有 case-entry change 的实现载体；其 question persistence、root/race、session link 需与本卡统一，不再由另一个入口 change 平行定义。
- `2026-10-29-bizsim-positioning-intake`：其初步定位和输入研究并入本卡的 program；在本卡拍板前不单独开新的 positioning implementation change。

## 下一步

1. Review `review-plan.md` 和 Mermaid 图；已确认的策略不重开。Review `decision-register.md` 仍待决定的 P-11、P-13、P-14、P-17、P-18、P-19、P-20、P-21：question compatibility、Basis consent、refusal/sensitivity、change ownership、privacy/retention、card-ledger mapping、PEV-C iteration/recovery 与 DSH host surfaces。
2. 核对 `new-simulation-entry` 当前 active change 与本研究的 case-entry owner，修正重复/遗漏的 proposal、tasks 和 spec。
3. 依据 OpenSpec capability/landing/review boundaries 决定最少的 changes，不按文件、前后端或 agent 数拆分。
4. 先修 P0 事实链：proposed question、case root/race、session link、H0 next action；再做首屏/预检；最后做 manager surfaces 和真人走查。
5. 收集一次真实 BP + 真人 H0/H1/H2 + Brief/Process/FINAL/present/publish 证据；未采集的检查保持明确未执行。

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
- `scenarios.md` 的 16 个 intake 场景和 3 个 recommendation-critical/guard 场景（共 19）均有明确预期 outcome；真人测试的最少 live case 数由 P-14/验证计划确定，并覆盖主路径、混合请求、候选授权+逐项 PEV-C、关键缺口/guard、冲突和敏感声明。
- `proposed_question`、BP digest、case identity、正式 H0 question、Cases projection、Lead session link 的 owner 和生命周期不冲突；创建问题不再丢失。
- 新问题不会复用旧 case；旧案件继续路径不混入新问题；失败创建不破坏既有或并发成功 case。
- Brief/Process/Decision/FINAL 的层级表达一致；主视图不以 `check/PASS/FAIL` 作为业务叙事；HITL 仍只在原生对话卡中回答。
- 候选路线对已确认的 comparison set 统一 criteria/scenarios 并排比较；每个候选须绑定独立 PLAN revision/digest 与可追溯 PEV-C history；H2 要求 comparison set 每项的当前 PLAN revision 均有 pass。缺少 verdict、任一非 pass 或失败恢复未按已批准协议记录，都不能进入 H2。任何 PEV fail 都阻断 H2、不得静默略过；P-20 尚待确定失败项的责任人/重试上限，以及用户能否显式移出比较集和 H2 后果。H2 answer 前用户对全组作最终 disposition。
- 真人走完目标 run，记录 H0/H1/H2（按最终 checkpoint policy）、Brief、Process、FINAL、present、publish 的实际证据；operator 证据与 human 证据分开标注。

## Change map

- change_count: pending
- changes: none
- why_this_many: 三张 issue 的 capability、landing 和 review 边界尚未在研究/产品拍板前收敛；先用一张统一主卡和 research program 保持一个产品问题。
- not_split_because: 不按 UI、host、preset、skill、测试、文档或 agent 并行度拆；先确定唯一 case-entry owner、intake owner 和 manager-surface landing boundaries。
- landing_order: research -> product decisions -> case-entry reconciliation -> intake contract -> manager surfaces -> live acceptance

## 落地关联

- change: none (unified research and product decision pending)
