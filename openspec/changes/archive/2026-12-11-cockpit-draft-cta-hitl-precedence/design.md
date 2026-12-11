# Design

## Context

- Owner：`packages/bizsim-pack/src/client/decision/brief-not-ready.tsx` 的 draft CTA 渲染分支。
- 插件平面：确定性软件平面（客户端渲染条件）；model-visible agent 平面不变。
- Checked rejected: `pnpm openspec:rejected --cap cockpit/ui` —— R-042（客户端字符串必须走字典、不得伪造 DOM 点击）、
  R-046（`pnpm test` 不得跑真实 Chrome）。本 change 只改渲染条件并复用既有槽位回归，未复活任何已拒绝路线。
- 事实：`vm.pendingHitl` 来自投影的 `ask.hitl`；一个 `intake` 阶段的新案件会自动 offer `frame_run`，
  所以「常规未就绪态」本来就带待答 HITL——这正是两个 CTA 并排的场景。

## Goals / Non-Goals

- Goal: 待答 HITL 存在时，卡片只给一个下一步。
- Goal: 无待答 HITL 的 `not_ready` 态继续提供 draft CTA（「检查缺什么」才是下一步）。
- Non-Goal: 改文案、改 HITL 选项、改只读抑制、自动发送。

## Decisions

**1. 在渲染条件上加前置，而不是删掉 CTA。**
`canDraft && !pendingHitl`：CTA 仍然存在且可达（`simulated` 等无自动待答的阶段），只是不与 HITL 竞争。
删掉 CTA 会让「无待答但有缺口」的状态失去唯一动作，也会让既有回归失去对象。

**2. spec 用 MODIFIED requirement，而不是新增一条独立的 requirement。**
现有子句是「active `not_ready` briefs render … draft CTA」，隐含无条件；本规则是同一句的前置条件，
属于澄清而非新能力。新增 Scenario「One next step while a HITL answer is pending」固化可观察断言。

**3. 原 BUG-712 回归的 fixture 显式移到 `simulated`。**
旧 fixture 依赖 `intake` 的自动 `frame_run` 待答，而新规则恰好在该态隐藏 CTA；把 fixture 移到一个
「仍 not_ready、但无待答 HITL」的真实状态，既保留 CTA 的覆盖，也不靠放宽断言取胜。

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| not_ready + pending HITL | 不变 | 只渲染 HITL 回答路径；**不渲染 draft CTA** | 同 Brief 规则 | 不变 | 可写；不自动写草稿 |
| not_ready, no pending HITL | 不变 | 渲染 draft CTA（现有文案 + 面板内确认） | 同 Brief 规则 | 不变 | 点击写 1 次草稿、不发送 |
| blocked / legacy / ready | 不变 | 不变（既有 BUG-712/562 行为） | 不变 | 不变 | 不变 |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `sidebar.right.pane.tab` 渲染 | `SlotTestRuntime.renderSlot` + 真实 `in-memory` 路由 | 是（回归在同一槽位上驱动） |

- [x] Failure & degraded error paths verified without unhandled rejection（既有 BUG-712 用例覆盖）
- [x] Rapid double-click / race concurrency guarded（既有用例断言重复点击只要写草稿）
- [ ] 390x820 + 1280x800 zero horizontal overflow —— 本次不新增元素，仅在既有按钮位上做减法，未新测
- [ ] Keyboard Enter / Escape focus retention —— 同上，未新增可聚焦元素

## Alternatives

- 删掉 draft CTA（issue 卡的 C 方案）：会让「无待答 HITL 但有缺口」的状态失去唯一动作，且与 R-042 之外的产品意图冲突。
- 在视觉上弱化 CTA（次要按钮）：仍然是两个下一步，只是轻重不同；与「一个下一步」的原则不符。
- 只改文案（BUG-712 已做）：文案已诚实，但结构上仍然竞争。
- Promote to openspec/rejected/: no (this is a clarification of an existing clause, not a rejected route)

## Risks / Trade-offs

- 若某个宿主面永远带待答 HITL，该面的 draft CTA 实际不可见——这正是本规则的目的；`simulated` fixture 保证它未被写成死代码。
- 回归依赖 `state.phase` 注入构造「无待答」状态；phase 语义若变化，fixture 需同步（已在注释中说明理由）。

## Migration Plan

none

## Open Questions

none
