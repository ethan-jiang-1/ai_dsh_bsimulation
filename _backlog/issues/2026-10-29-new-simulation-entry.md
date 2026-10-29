# Issue: 新建推演入口 — 新问题必须新建 case，而不是在旧 case 里开新会话

> 统一产品旅程研究：[`2026-10-29-bizsim-product-journey`](../research/programs/2026-10-29-bizsim-product-journey/README.md)。本卡继续承载现有 case-entry change；其 question persistence、session link、root/race 边界必须与统一研究对齐，禁止平行定义。

> 立卡: 2026-10-29 | 状态: 已完备 | 类型: Feature

## 问题与期望结果

管理者点“新会话”时，DSH 默认沿用上一个 workspace（通常是一个已经跑完的 case 目录）。BizSim 的右侧栏读的是该目录里的 `DECISION.json` / `state.json`，所以“还没开始跑，右侧就有内容”——那不是本次会话的产出，是旧 case 的已有记录。

根因不是同步，是**入口缺失**：产品没有“新建推演”动作，用户只能用宿主的新会话，于是把“新问题”误放进旧 case。这与“一个 case 回答一个问题”的规则冲突。

期望：一个动作完成“新问题 → 新建 case 目录 → `bsim init` → 注册 workspace → 打开 Lead 会话”。右侧栏随后显示这个新 case 的空态（`not_ready`），而不是上一个 case 的记录。继续案件则走“打开已有案件”，并明确标注“已有记录”。

## 原 change 已实现的范围

`new-simulation-entry` 已新增 Host `POST /bizsim/cases/new` 和 Start/Cases 创建入口；表单收 question、BP、slug、run type，成功后注册 workspace、创建并打开 Lead session。原 change 的 keyless tests 和 live E2E 记录见 `openspec/changes/new-simulation-entry/tasks.md`。本卡不再把以上行为写成“尚未存在”。

这张 issue 继续记录唯一 case-entry owner 和尚未闭合的入口完整性；它不拥有与 `new-simulation-entry` 并行的第二条创建路由。产品定位、输入政策、拒绝/引导、manager journey 及跨能力验收由 `2026-10-29-bizsim-product-journey` 主 issue 统一管理。

## 当前未闭合的 case-entry 缺口

- 表单收集的 question 尚未由 `createCase()` 传入 `initRun()`；新 RUN 仍显示 `TBD in H0.`。P-06 已确定目标为单一 `RUN.md## Decision question` 保存 proposed question，再由 H0 确认/原位修订；H0 pending 必须由 `frame_run` 决策派生。此行为未实现，需与主 issue 的 run-protocol change scope 对齐。
- New Simulation 暴露 `quick_review|stress_test|decision_review` 运行类型；统一研究正在 review 是否让首屏默认 Decision Review，并将执行深度降级为 advanced。首版入口政策由主 issue 拥有，不由本卡重复定义。
- Host 与 Client 已串起 case/workspace/Lead session，但当前 create/open path 没有显式 `bsim session <case> --id <session>` link 的证据；trace/publish 链接闭环需补验。
- `createCase()` 有目标目录检查和失败清理；同 slug 并发/cleanup 所有权仍需审计，不能假定败者清理不会删除胜者创建的目录。
- 当前 change 的验收记录证明 form→case→workspace/session 与新 case not_ready；它不证明 question 已写入 RUN、H0-derived status 或 case/session trace link。
- OpenSpec task 4.3（归档 requirement/spec-trace）仍未完成；当前 change 仍 active，不能把已实现的 route 等同于 active change 已归档。

## 下一步

1. 与 BizSim product-journey 主 issue 对齐 P0：question persistence/H0-derived status、same-slug race、session link、root guard。
2. 在该 owner 下决定 `new-simulation-entry` 的 reconciliation：更新现有 active change，或由主 issue 提出一个明确 carried/adjacent change；不并行重定义 Host create route。
3. 仅在需求/验收稳定后关闭或归档本卡，并保留原 change Delivery Record 和 live E2E 证据。


## 方案与取舍

- **host 建目录 + init，而不是客户端拼目录**：`bsim` 是唯一状态写入口；host 调用它保持“一个写入口”。
- **BP 用内容而非路径**：管理者不该被要求填服务器路径；浏览器读文件内容，host 限定大小写入。
- **不复用旧 case**：一个 case 一个问题；新问题必须新目录。代价是多一个目录，收益是状态、证据、简报不会混。
- **不做“空 case 后补 BP”**：避免 `not_ready` 长期空转和状态歧义。
- **不新增第二状态**：case 目录、`state.json` 仍是唯一权威；workspace 注册只是 DSH 的目录入口。

## 验收标准

- 从 Start 页 3 步内创建一个新 case（问题 + BP + 类型），自动打开 Lead 会话。
- 新 case 目录含 `state.json` / `RUN_RECORD.md` / `input/BP.*`；`bsim status` 可读，phase 为 `intake`。
- 右侧栏显示新 case 的 `not_ready` 空态，不显示上一个 case 的记录。
- 已有 case 不被覆盖；slug 冲突、缺 BP、根目录未配置时拒绝且不留半成品。
- keyless 测试覆盖 host 创建与拒绝路径；live E2E 覆盖入口到会话。

### 未被原 change 验收证明

- `RUN.md## Decision question` 是否保存表单 question，并在 frame_run 未确认时显示 pending。
- 同 slug 并发失败方是否绝不删除成功方创建的 case。
- `state.json#session_id` 是否链接刚创建的 Lead session，并让 trace/publish 证明该 session 驱动 case。

这些跨入 run-protocol/state/trace 的剩余验收由统一 product journey issue 组织；case-create route 仍由本 change 拥有。

## Change map

- change_count: 1
- changes: new-simulation-entry
- why_this_many: 一个入口、一条 host 写路径、一个客户端表单，属于同一可观察行为；拆开会让“创建”与“打开”各自半套。
- not_split_because: 不按 host/客户端/文案拆；初始验收是一条完整路径。后续新增 question/status/session/race 要求先回统一 product-journey issue 协调，不由此卡平行开路由 change。
- landing_order: new-simulation-entry

## 落地关联

- change: `new-simulation-entry` (proposal/tasks and live evidence recorded; active change still has task 4.3 open)
- follow-up: none opened; P0 residuals are listed above and carried for product/change-boundary review by `2026-10-29-bizsim-product-journey`.
