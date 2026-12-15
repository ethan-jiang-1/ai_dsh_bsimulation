---
status: 已结
opened: 2026-12-15
type: Feature
review: agent
reviewed: 2026-12-15
reviewer: subagent:reviewer-track-b
review_note: AC1: tests/lib/cockpit/projection-v9.spec.ts; AC2: tests/contracts/situation-engine.spec.ts; AC3: tests/contracts/dsh-whole-client-decision.vitest.ts + tests/contracts/cockpit-surface-parity.spec.ts; AC4: tests/contracts/cockpit-surface-parity.spec.ts; AC5: tests/contracts/cockpit-surface.spec.ts + cockpit-expert-onboarding.spec.ts; AC6: pnpm verify --strict-warnings + pnpm test:coverage + docs/reference/spec-trace.md
---

# Issue: UX v9 决策台：三轴诚实状态派生、六段全周期案卷、DSH 原生协同与自适应简报

> 来源研究：[2026-12-15-decision-desk-middle-states-ux](../research/2026-12-15-decision-desk-middle-states-ux/README.md)（总设计：[decision-desk-middle-states-ux.md](../research/2026-12-15-decision-desk-middle-states-ux/decision-desk-middle-states-ux.md)；状态与 DSH 骨架审计：[2026-12-15-not-ready-state-audit.md](../research/2026-12-15-decision-desk-middle-states-ux/2026-12-15-not-ready-state-audit.md)；能力面审计：[2026-12-15-capability-surface-audit.md](../research/2026-12-15-decision-desk-middle-states-ux/2026-12-15-capability-surface-audit.md)；定稿交互原型：[ux/index.html](../research/2026-12-15-decision-desk-middle-states-ux/ux/index.html)） · 协同底座卡：[2026-12-15-case-pack-recovery-and-hitl-boundary-guards](2026-12-15-case-pack-recovery-and-hitl-boundary-guards.md)

## 问题与期望结果

### 问题

结合 `case-game-agent-park` 源码级审计、`vendor/dsh` 真实 React 宿主骨架核查与后 v8 能力盘点，当前 Cockpit 存在 4 组系统性断点：

1. **状态失真、跨面词表分裂与 Store 失效掩盖（R1–R12 / C1–C9）**：[brief-not-ready.tsx](../../../packages/bizsim-pack/src/client/decision/brief-not-ready.tsx) 仅以 `!readonly && phase !== 'closed'` 判定“正在推进”，忽略 `updated_at`、`process.refusals`（pending block request）、`run.status` 与包兼容性；系统校验失败（如 `crux[0].formula_ref`）被归类成用户缺“关键假设”；顶栏 Chip、`CaseProgressDock` 与 `DecisionView` 各自派生给出“未就绪 / 等你处理 / 正在推进”三种相互矛盾的说法；[store.ts](../../../packages/bizsim-pack/src/client/contract/store.ts) 与 [format.ts](../../../packages/bizsim-pack/src/client/contract/format.ts) 在轮询失败时保留旧 `data` 仍返回 `ready`，且 `projectionFingerprint`（漏 `refusals`/`audit`）与 [enhancements.tsx](../../../packages/bizsim-pack/src/client/contract/enhancements.tsx) 的 `watchWorkspaceFiles`（漏 `decisions/`、`human/`、`logs/`、`pev/`）导致 `bsim block`/`check` 后面板不刷新；同时投影缺少 `run.status`、`revision`、`observed_at`、`pack_compat`、`simulation.method`、结构化 `blockers[]`、确认候选集/PEV-C 摘要、研究计划、`source.readiness` 与发布状态。
2. **决策台二元割裂、字段缺失且忽略 DSH 原生底部 `composerSeat` 共存**：`not_ready` 时 `renderCaseStatusOrNotReady()` 隐藏已有依据、来源、情景、专家与方法 `STUDIO_LABS`；就绪态下 [decision-studio.tsx](../../../packages/bizsim-pack/src/client/decision/decision-studio.tsx) 漏渲染了 [brief.tsx](../../../packages/bizsim-pack/src/client/decision/brief.tsx) 携带的 `ValidationConditions`（含阻止 `adopt` 的 `critical + open` 条件 `CND-1..3`）、`crux.status`、`crux.falsifier` 与 `gaps.impact`；此外，在 [ConversationContent.tsx](../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx) 中切换 `对话 ↔ 决策台` 只替换 `<Views />`，底部的 `composerSeat`（DSH 原生交互式 `QuestionComposer` + `InputBar`）始终常驻同屏，决策台无需重画静态选项并把用户切回对话，也不应把 LLM 写入 `human/FEEDBACK.md` 的自由文本误当作权威诊断或人类决定。
3. **右栏 `Brief` 80% 重复 vs DSH 空白历史查看器（`session.blank === true`）隐藏 `<Views />`**：`brief.tsx` 与 `decision-studio.tsx` 大面积重复渲染相同内容，且 `brief.tsx` 的 `onOpenDecision` 按钮回调从未由 [cockpit-hub.tsx](../../../packages/bizsim-pack/src/client/contract/cockpit-hub.tsx) 传入；但 [ConversationHeader.tsx](../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationHeader.tsx) 与 [DefaultConversationViews.tsx](../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/DefaultConversationViews.tsx) 在打开无活跃会话的历史案进入空白只读查看器（`session.blank === true`）时会隐藏顶栏 View Tab 且 `<Views />` 返回 `null`——若不按会话形态区分而把 `Brief` 一刀切瘦成脉冲，历史只读复盘将彻底失明。
4. **同槽组件干扰、术语混用与 `bizsim_*` 工具卡缺位**：`DecisionView` 下 `CaseProgressDock` 自隐但 `ui-goal` 的 `GoalBar` 仍留存于同槽；[ambient.tsx](../../../packages/bizsim-pack/src/client/ambient/ambient.tsx) 的 `DeliverableTurnCard` 与原生 `ui-deliverables` 在交付尾重叠；全界面用“简报”同时指代 `assessment/DECISION.json` 与 `deliverables/FINAL.md`；[tool-views.tsx](../../../packages/bizsim-pack/src/client/expert/tool-views.tsx) 尚未为 `bizsim_calc`、`bizsim_state`、`bizsim_check` 注册原生 `tool.call.toolview` 卡片。

### 期望结果

按 3 个 `contract` 变更渐进落地 UX v9 驾驶舱重构（严格保持零客户写盘、零自建心跳/意图账本、全面复用 `vendor/dsh` 原生能力）：

1. **`cockpit-resilient-projection-and-situation-engine`（1/3，`cockpit/projection` + `cockpit/ui`）**：在 [projection.ts](../../../packages/bizsim-pack/src/cockpit/projection.ts)（及共享类型）仅增只读字段：`run.status`、`run.revision`、`observed_at`、`simulation.method`、`pack_compat`（`recorded`/`current`/`accepted`/`recoverable`/`commands`）、确定性 `blockers[]`、确认候选对比集与 PEV-C 摘要、研究计划摘要、`source.readiness`、`publish` 状态（区分 `closed_unpublished` / `accepted_working_view`）及迭代血缘计数；修复 [store.ts](../../../packages/bizsim-pack/src/client/contract/store.ts)、[format.ts](../../../packages/bizsim-pack/src/client/contract/format.ts) 与 [enhancements.tsx](../../../packages/bizsim-pack/src/client/contract/enhancements.tsx)（轮询失败保留快照同时标 `sync_stale` + `last_success_at` 并冻结写引导动作、`no-run` 清缓存、补齐指纹与目录监听）；落地单一三轴正交纯函数 `deriveCaseSituation()`（**轴 1 观察与执行活性**：消费 `store` 新鲜度 + DSH 原生 WebSocket `useSessionStatus`/`ModelRetryNode`/`TurnErrorNode`/`conversationContinuation` + `retry-breaker` 态，绝不写 `<run>/lease`；**轴 2 治理与门禁健康度**：只认确定性 gate/pack 错误码，绝不把 `FEEDBACK.md` Agent 文本当系统诊断；**轴 3 人类决策四阶梯**：`DSH userQuestions ({ active, settled }) ⋈ DECISIONS.md ⋈ state.json` 只读 Join），统一喂给顶栏 Chip、Input Dock、左栏/Cases 状态点、Brief 与决策台。
2. **`decision-desk-six-section-dossier-and-dsh-composer`（2/3，`cockpit/ui`）**：将 [decision-studio.tsx](../../../packages/bizsim-pack/src/client/decision/decision-studio.tsx) 与未就绪分支收敛为全周期六段案卷（`现在 → 结论 → 证据 → 反方与缺口 → 你的决定 → 交付` + 页脚折叠状态凭据与溯源），`not_ready` 下保留已有依据、来源（含 `reference_only`/`evidence_ready`）、情景、专家、研究计划与方法 `STUDIO_LABS` 且严守 `canShowRecommendation` 安全锁；补齐 `ValidationConditions`（含 `critical open` 条件对 `adopt` 的提示）、`crux.status`、`crux.falsifier`、`gaps.impact`、候选对比与 PEV-C verdict、H0/Basis/H1/H2 决策记录及基于 `DSH userQuestions` 的四阶梯意图回执（含 `bsim rerun` 更正血缘提示）；所有待决问答与修复草稿就地协同底部原生 `QuestionComposer`（收起时调 `userQuestionPanels.reveal()` 原地展开）与 `InputBar`，并遵循诚实 CTA（不承诺当前入口做不到的修复）。
3. **`adaptive-brief-commercial-terms-and-typed-toolviews`（3/3，`cockpit/ui`）**：实现右栏 `Brief` **形态自适应**——在活跃会话（`!session.blank`，主画布存在 `决策台` Tab）瘦身为零滚动随行脉冲并清除 [brief.tsx](../../../packages/bizsim-pack/src/client/decision/brief.tsx) 死回调 `onOpenDecision`，在空白历史只读查看器（`session.blank === true`）与 `Cases` 右侧详情预览（[cases.tsx](../../../packages/bizsim-pack/src/client/cases/cases.tsx)）渲染完整只读六段案卷；抑制 `DecisionView` 下的 `GoalBar` 干扰并去除 `DeliverableTurnCard` 与 `ui-deliverables` 双交付卡重叠；全界面中英字典与 [docs/glossary.md](../../../docs/glossary.md) 彻底分离「评估结论（`assessment/DECISION.json`）」与「决策简报（`deliverables/FINAL.md`）」；在 [tool-views.tsx](../../../packages/bizsim-pack/src/client/expert/tool-views.tsx) 为 `bizsim_calc`、`bizsim_state`、`bizsim_check` 注册原生 `tool.call.toolview` 卡片。

## 当前情况

- 已完成 `case-game-agent-park` 源码级核查、[projection.ts](../../../packages/bizsim-pack/src/cockpit/projection.ts)、[store.ts](../../../packages/bizsim-pack/src/client/contract/store.ts)、[view-model.ts](../../../packages/bizsim-pack/src/client/contract/view-model.ts)、[decision-studio.tsx](../../../packages/bizsim-pack/src/client/decision/decision-studio.tsx)、[brief.tsx](../../../packages/bizsim-pack/src/client/decision/brief.tsx)、[cases.tsx](../../../packages/bizsim-pack/src/client/cases/cases.tsx)、[tool-views.tsx](../../../packages/bizsim-pack/src/client/expert/tool-views.tsx) 与 `vendor/dsh` `ui-conversation` / `ui-user-questions` / `user-questions` / `session-persistence-jsonl` 源码对照。
- 交互对照原型 [ux/index.html](../research/2026-12-15-decision-desk-middle-states-ux/ux/index.html) 已以单一 UX v9 定稿形式验证全部 6 组场景与三轴正交状态组合。

## 未决问题

- none（关于意图三分载体改用 `DSH userQuestions`、拒绝文件心跳改用 DSH 推送与内核 `flock`、右栏 `Brief` 按 `session.blank` 自适应、以及 `Cases` 历史打开因 DSH `<Views />` 返回 `null` 而由 `Brief`/`Cases` 预览兜底等全部 15 项设计裁决均已在来源研究 §5 定论）。

## 下一步

按 `## Change map` 顺序依次通过 `pnpm openspec:new` 开立、落地、验证并归档 3 个 `contract` 变更（依赖包兼容恢复或需联调测试的部分与协同底座卡衔接，全部完成后关闭并归档本卡及来源研究线程）。

## 方案与取舍

> 已核查禁区与挂起条件：`openspec/rejected/platform.md`（`R-001`）、`openspec/rejected/run.md`（`R-019`、`R-021`）、`openspec/rejected/cockpit.md`（`R-037`、`R-038`、`R-040`、`R-041`、`R-042`、`R-045`）、`openspec/rejected/repo.md`（`R-049`）与 [openspec/triggers.md](../../../openspec/triggers.md)（`T-029`、`T-030` 当前未触发，无需上游 bump）。

1. **严守 `R-019` 与 `R-021`：零自建 `<run>/lease` 心跳，零采信 `FEEDBACK.md` 自由文本**：活性仅消费客户端 Store 新鲜度 + DSH 原生 Gateway WebSocket 推送（`useSessionStatus`、`ModelRetryNode`、`TurnErrorNode`、`conversationContinuation`）+ OS 内核 `flock(2)` [lease.ts](../../../vendor/dsh/packages/session/session-persistence-jsonl/src/lease.ts) 与宿主 `retry-breaker`；阻塞定性仅认确定性 gate/host 错误码；人类意图直接由 DSH `userQuestions` 投影只读 Join。
2. **严守 `R-037` 与 `R-038`：零客户端写盘、零覆盖 `conversation.composer`**：客户端绝不直接写入案卷或扫描工作区 `runs/`；决策台保留与底部常驻 `composerSeat` 上下共存的 DSH 原生几何，通过 `ctx.userQuestionPanels.reveal()` 与 `inputActions.setDraft()` 原地协同，不画双份选项卡、不强行踢回 `对话` Tab。
3. **右栏 `Brief` 按 `session.blank` 自适应，淘汰“全局一刀切瘦身”或“盲目切历史案去 `DecisionView`”**：因 DSH 在 `session.blank === true` 时隐藏顶栏 Tab 且 `<Views />` 返回 `null`，唯有活会话（`!session.blank`）瘦身为零滚动脉冲、空白历史只读查看器与 `Cases` 预览保留完整只读六段案卷，才能兼顾随行轻读与历史不失明。
4. **严守 `R-040`、`R-041` 与 `R-042`**：可选 DSH 服务严格经 `ctx.get(...)` 防御解析，零顶层必需 `inject` 膨胀、零伪造 DOM 点击、零硬编码 hex 色值、零字典外 CJK 字面量，中英词典键集 100% 对称。

## 验收标准

- `AC1`: 只读投影（[projection.ts](../../../packages/bizsim-pack/src/cockpit/projection.ts) 与 `cockpit/projection` 契约）返回 `run.status`、`run.revision`、`observed_at`、`simulation.method`、`pack_compat`、确定性 `blockers[]`、确认候选对比/PEV-C 摘要、研究计划、`source.readiness` 与发布状态，且保持字节级只读并同步扩展 `tests/contracts/` 投影契约验证。
- `AC2`: 客户端 [store.ts](../../../packages/bizsim-pack/src/client/contract/store.ts)、[format.ts](../../../packages/bizsim-pack/src/client/contract/format.ts) 与 [enhancements.tsx](../../../packages/bizsim-pack/src/client/contract/enhancements.tsx) 在轮询失败保留快照时正确标注 `sync_stale` + `last_success_at` 并冻结写引导按钮、`no-run` 清空缓存、指纹包含 `refusals`/`audit`、`watchWorkspaceFiles` 覆盖 `decisions/`、`human/`、`logs/`、`pev/`；纯函数 `deriveCaseSituation()` 的 3 轴正交矩阵在单测中全覆盖，且顶栏 Chip / Dock / Brief / 决策台 / Cases 状态标签完全同源一致。
- `AC3`: `DecisionView` 渲染统一全周期六段案卷与页脚折叠凭据，补全 `ValidationConditions`（含 `critical open` 条件说明）、`crux.status`、`crux.falsifier`、`gaps.impact`、候选/PEV-C 与 DSH `userQuestions` 意图四阶梯回执；`not_ready` 下可见已有证据、研究与方法 `STUDIO_LABS` 且严守 `canShowRecommendation` 安全线；待决卡片与草稿 CTA 原地协同 `composerSeat`（支持 `userQuestionPanels.reveal()`）且经全量 66+ 插件客户端测试与响应式验证通过。
- `AC4`: 右栏 `Brief` 在 `!session.blank` 会话呈现零滚动脉冲（移除死回调 `onOpenDecision`），在 `session.blank === true` 与 [cases.tsx](../../../packages/bizsim-pack/src/client/cases/cases.tsx) 预览保留完整只读六段案卷，通过客户端契约与页面回放测试验证历史查看器信息完整无失明。
- `AC5`: `DecisionView` 下抑制无关 `GoalBar`、`DeliverableTurnCard` 不与 `ui-deliverables` 双卡重叠；中英词典与 [docs/glossary.md](../../../docs/glossary.md) 彻底分离「评估结论」与「决策简报」；[tool-views.tsx](../../../packages/bizsim-pack/src/client/expert/tool-views.tsx) 注册 `bizsim_calc`、`bizsim_state`、`bizsim_check` 工具卡并覆盖错误/参数/结果渲染回归；`390×820` 与 `1280×800` 明暗主题零溢出。
- `AC6`: 更新 `openspec/specs/cockpit/` 与 [docs/reference/spec-trace.md](../../../docs/reference/spec-trace.md)，实跑 `pnpm build:pack && pnpm verify --strict-warnings && pnpm test && pnpm test:client:whole && pnpm test:bilingual` 全绿并完成全部 3 个变更归档。

## Change map

- change_count: 3
- changes: cockpit-resilient-projection-and-situation-engine, decision-desk-six-section-dossier-and-dsh-composer, adaptive-brief-commercial-terms-and-typed-toolviews
- carried_by: none
- why_this_many: 只读投影扩列与客户端 Store 保鲜/三轴状态引擎（`cockpit/projection` + `cockpit/ui`）、主画布全周期六段决策台与底部原生 `composerSeat` 协同（`cockpit/ui`）、以及右栏自适应 `Brief`/Cases 预览、词表分离、槽位去重与 `bizsim_*` 工具卡（`cockpit/ui`）分属数据底座与两层互补 UI 交付面，拆为 3 个 `contract` 变更严守每变更 <= 2 个 capability 与单卡 `change_count <= 3`（`R-049`），且每个切片均可独立验证、独立归档与安全回滚。
- not_split_because: 变更 1 一次性提供全部下游视图共用的只读投影扩展、监听指纹补齐与单一三轴状态派生 `deriveCaseSituation()`；变更 2 聚焦主画布 `DecisionView` 全周期六段案卷与底部原生交互栏闭环；变更 3 聚焦侧栏 `session.blank` 自适应、同槽去重、双语词表分离与 `bizsim_*` 原生工具卡收口。
- landing_order: 1. cockpit-resilient-projection-and-situation-engine -> 2. decision-desk-six-section-dossier-and-dsh-composer -> 3. adaptive-brief-commercial-terms-and-typed-toolviews

## 落地关联

- change: `cockpit-resilient-projection-and-situation-engine` (archived 2026-12-15)
- change: `decision-desk-six-section-dossier-and-dsh-composer` (archived 2026-12-15)
- change: `adaptive-brief-commercial-terms-and-typed-toolviews` (archived 2026-12-15)
