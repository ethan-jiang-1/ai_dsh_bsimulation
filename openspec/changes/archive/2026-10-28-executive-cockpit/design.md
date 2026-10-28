# Design

## Context

`src/cockpit/projection.mjs` 已经返回 run、readiness、brief、missing、process、ask、provenance、audit、final。`src/cockpit/process.mjs` 已经解析 `logs/checks.md` 并做 `aggregateGates`（attempts/fails/last），还解析 HITL 台账、verdicts、PEV 目录。数据足够，缺陷在呈现：

- `processDocument` 把 `gate + result` 直接拼进阶段行。
- `briefDocument` 只渲染推荐、理由、负责人、3 条 crux、ask。
- `decisionDocument` 用 `variable/current/threshold/effect` 和 `dissent ... resolve ...` 这类审计语言。
- `Cases` 按更新时间排序，没有"待你决定"。

本 change 在投影层加派生，在渲染层改信息层级，不新增状态。

## Goals / Non-Goals

**Goals**

- 一屏可靠性一行，数字可核对、缺数据可降级。
- 过程页主视图是阶段叙事，gate 代码进折叠明细。
- Brief 首屏包含反方、缺口、可靠性、下一步。
- 案件页先给"待你决定"。

**Non-Goals**

- 不改 `state.json`、不改 gate、不改 HITL 选项。
- 不做一页纸导出（C3）。
- 不改宿主壳的 token/速度/Trajectory。
- 不遮蔽宿主的 `ask_user_question`/`present` 工具卡。
- 不自动切换 `conversation.view`（`activate` 不能可靠选视图）。

## Decisions

### D1 — reliability 是投影派生，不写进 brief

`projection.reliability` 从 `basis/basis.json`、`panel/verdicts/*.json`、`pev/*/iter-*/VALIDATE.md` 计算。它不进入 `DECISION.json`，因此不改变 `brief_digest`，也不要求旧案件补字段。

分三段，各自独立降级：

| 段 | 来源 | 缺数据 |
|---|---|---|
| evidence | `basis.json` 的 B-* 总数/可用/冲突 | `未统计` |
| panel | verdict 文件数 + verdict 分布 | `未跑` |
| validation | 最新 `validation_verdict` | `未跑` |

### D2 — 阶段状态由"最后结果 + 未解决异常 + 人工决策"判定

| 状态 | 判定 |
|---|---|
| `完成` | 该阶段 gate 最后一条 PASS，或阶段在当前 phase 之前且无未解决异常 |
| `返工` | 有 FAIL 但后续有 PASS，且无未解决异常 |
| `进行中` | 当前 phase，gate 未全 PASS，且无人工待决 |
| `阻塞` | 最后 FAIL 且无后续 PASS/人工裁决，或 `refusals[]` 非空 |
| `待走` | 当前 phase 之后 |
| `不适用` | `quick_review` 的 panel/PEV 阶段 |

负责人优先取该阶段最近一条 `DEC-*` 的 owner；没有则留空。

### D3 — 技术明细是审计层，不删除

主视图去掉 gate 名称；`<details>` 保留每个 gate 的 attempts/fails/last 与时间。审计人仍能回溯，管理者不被默认打扰。

### D4 — Brief 首屏有信息预算

最多 3 条 crux、2 条反方、3 个缺口；超出进 Decision 全页。理由：首屏是 glance，不是报告。可靠性一行固定格式，数字可点开。

### D5 — 案件分组只看"是否需要你"

`ask.hitl` 非空 → `待你决定`；`phase === closed` → `已关闭`；其余 → `进行中`。不按更新时间混排；组内按更新时间倒序。空态给两个入口。

### D6 — 不新增视图，不改宿主

沿用三个 sidebar tab 与一个 `conversation.view`。不注册新的 `conversation.chat.node`、不替换工具卡、不 fork 壳。

## Alternatives

- **前端直接解析 `logs/checks.md`**：否决。投影层已有 `aggregateGates`，再解析一次会产生两套口径。
- **把 reliability 写进 `DECISION.json`**：否决。它是派生数据，写入会改变 `brief_digest`，并让旧案件必须迁移。
- **主视图隐藏所有校验信息**：否决。审计需要可回溯；折叠比删除诚实。
- **按更新时间排序案件**：否决。管理者先看需要自己动作的，不是最新的。
- **把阶段状态做成新的 state 字段**：否决。状态是投影的读时判断，写进 state 会制造第二权威。

## Risks / Trade-offs

- **旧案件没有 reliability**：逐段显示"未统计/未跑"，不整块报错；C2 的测试覆盖缺文件。
- **首屏信息密度**：用预算（3/2/3）和折叠控制；走查验证 30 秒可读。
- **阶段状态口径**：以 `checks.md` 最后一条为准；`返工` 与 `阻塞` 的边界用"是否有后续 PASS 或人工裁决"判定，测试覆盖。
- **分组口径**：`待你决定` 依赖 `pendingHitl`；如果 HITL 记录与 state 不一致，以投影的 `pendingHitl` 为准，并在 `errors[]` 保留不一致。
- **颜色**：状态词始终存在，颜色只做辅助；暗色与黑白打印可读。

## Migration Plan

- 无状态迁移，无 schema 变更。
- 旧案件：`reliability` 缺段降级；`process.stage_state` 缺数据时按 gate 最后结果推断；Brief 缺 dissent/gaps 时显示"无已记录"。
- 回滚：还原投影与渲染文件；不涉及数据。
