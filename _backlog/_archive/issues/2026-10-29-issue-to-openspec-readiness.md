# Issue: 补清 issue 到 OpenSpec change 的内容准备与审查方法

> 立卡: 2026-10-29 | 状态: 已结 | 类型: Task

## 问题与期望结果

现有 `issues-to-openspec` 方法规定了转换入口、0/1/N change 边界、capability 选择、审批和 change 形状，但没有把“issue 写到什么程度才容易形成高质量 OpenSpec artifacts”说透。需求与验收虽是入口条件，issue 的用户结果、验收标准如何变成 proposal、delta spec、design 和 tasks，主要依赖执行者临场判断。

期望在现有方法内补上精简的 readiness 与映射指导：实施者能区分已确认事实、假设和未决判断；能把可观察结果和验收意图追溯到 spec scenarios 及验证任务；并能在必要信息缺失时停回 backlog，而不是把假设写成合同。继续使用本仓的 OpenSpec change 流程，不新增 Proposed note 或其他流程层。

## 当前情况

- 本仓唯一 intent-to-contract 方法是 `_backlog/methods/issues-to-openspec.md`；change 通过 `pnpm openspec:new` 生成，并由 BizSim 自定义 schema 与 `pnpm openspec:check` 约束。
- Backlog issue 已要求记录问题与期望结果、验收标准和 Change map；方法已有 Stop conditions，但未定义这些内容到各 artifact 的转换/审查对应关系。
- OpenSpec proposal、specs、design、tasks 的职责和格式已在 `openspec/schemas/bizsim/schema.yaml` 与 templates 中定义；缺口在 issue 准备到这些既有产物的内容衔接，而非新增 artifact 或变更 schema。
- 借鉴相邻项目的需求澄清、证据调查和可执行验收思想；不采用其 Proposed note 载体、生命周期或路由方式。

## 未决问题

无影响本次范围或验收的未决问题。OpenSpec artifact 内容以本仓 `bizsim` schema 为准；官方 OpenSpec 通用说明只作交叉校准。

## 下一步

更新 `_backlog/methods/issues-to-openspec.md`，明确转换准备门槛、issue 内容到 artifacts 的映射、未决项处理和提交 change 前的语义审查；在 `docs/decisions.md` 增加一行 durable process decision 并链接本 change design。保持现有 change cardinality、capability 表、审批、schema、模板、gate 与实现流程不变。

## 方案与取舍

- **在现有 bridge 方法补 readiness 与 artifact 映射**：让已有入口条件可执行，并让维护规则有唯一 owner。
- **不新建 Proposed note / 提案队列 / 中间载体**：BizSim 已用 backlog issue 与 OpenSpec change 承载意图和规范；增加载体会复制事实并引入新的生命周期。
- **不改 schema、模板或 gate**：本次问题是转换指导不足，不是现有 artifact 形状或机械校验失效；不为语义判断增加不可靠门禁。
- **不复制相邻仓的具体流程**：只借鉴确认需求、区分证据与判断、让验收可判定的思想；下游仍完全遵循 BizSim OpenSpec。

## 验收标准

- 方法明确 issue 转换前应具备的最小内容：可观察问题/结果、范围与明确不做、验收办法、capability owner/change 边界，以及已确认事实、假设、未决判断的区分。
- 方法说明 issue 中的问题、结果、验收意图分别如何进入 BizSim proposal、delta spec scenarios、design 和验证任务；不要求逐段复制，也不把实现细节写成行为合同。
- 方法给出可执行的未决项分流：会改变行为、范围、审批或验收的选择未确认时停止并回 backlog；可查事实先调查；不改变合同的技术取舍归 design 并记录依据。
- 方法给出提交前的语义审查项，至少检查问题/范围/规模、requirement 与 scenario 的可追溯和可判定性、重要失败/边界情形、验证覆盖，以及未把假设冒充已确认要求。
- 文本明确只借鉴相邻仓的准备思想，不引入 Proposed note、notes 生命周期、第二审批或新 backlog 状态；现有 0/1/N、capability 和 protected approval 规则保持原样。
- 本变更只改 `_backlog/methods/issues-to-openspec.md` 与 `docs/decisions.md`（一条 decision index）；`pnpm verify`、`pnpm test`、`pnpm openspec:check` 通过，且明确报告实际执行结果。

## Change map

- change_count: 1
- changes: `issue-to-openspec-readiness`
- why_this_many: 一个 owner 方法中的内容准备与审查指导，是同一条 issue-to-change bridge 的文档行为，不涉及产品能力或其他可独立落地的契约。
- not_split_because: 不按准备门槛、映射、审查清单或文档章节拆分；它们共同定义一次转换的输入质量。
- landing_order: issue-to-openspec-readiness

## 落地关联

- change: `issue-to-openspec-readiness` (archived 2026-10-30)
- 归档触发器复核 (2026-10-30): T-001, T-003, T-006–T-012, T-014, T-017–T-021 均不触发；本项只补 issue→OpenSpec 文档准备规则，不改变产品行为、run/case 状态或部署能力。
