# Design

## Context

- 触面：DSH 客户端插件平面（client），不涉及 model-visible agent plane。
- 关键事实（评审确认，逐行核对 vendor）：可见对话视图由会话 store 的 `view` 决定；写它的只有 `conversation.view` 的 `openView` 与 `conversation.session.header` 的 `selectView`，二者都不在 `ctx` 上。右栏页签两者都拿不到。
- Checked rejected: `R-037`、`R-038`、`R-041`、`R-042`、`R-046`。R-041：可选服务走 `ctx.get`；R-042：禁隐藏 DOM 点击、禁字面量文案。
- 本轮曾以 `uiConversation.binding().activate()` 冒充跳转并落过一次 commit，被独立评审 BLOCK 后整体回退——`activate` 既不写 store，`activateTarget` 对已激活 target 还直接早退。

## Goals / Non-Goals

**Goals**
- CTA 的承诺与实际能力一致；点击在按下它的面板里可见。
- 不改变全宽 Decision view 上仍然有效的跳转。

**Non-Goals**
- 不伪造视图跳转，不引入第二个导航机制。
- 不动 HITL 并存时的显示规则（issue 卡另行决定）。
- 不动 `vendor/dsh`。

## Decisions

1. **确认状态归面板，不归卡片。** `CockpitHub` 是这一面的真实组件，持有 `draftFilled`；卡片保持纯函数（`b.exports.briefNotReady` 被 Cases 预览、面板、以及多层单测直接调用）。若把 `useState` 放进卡片，`Brief` 的条件调用会让 hook 顺序随状态漂移（本轮实测报 `Rendered more hooks than during the previous render`），且现有 harness 不展开嵌套组件。
2. **只在拿不到 `openView` 时确认。** `props.openView` 存在（Decision view）时继续调用宿主跳转，不显示确认——那里跳转是真的；不存在（右栏页签）时显示「已填入输入框」。
3. **文案改成陈述动作，不陈述去向。** zh「把问题填进输入框」/ en `Fill the question into the composer`；确认文案指出下一步在哪里（「回到左侧对话区发送即可」），与既有 `brief.answerInChat`（「请回到左侧对话区拍板 →」）用词一致。
4. **切案件清空确认。** `CockpitHub` 在 `p?.run?.id` 变化时重置，避免 A 案件的「已填入」留在 B 案件上。

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| not_ready + 无 pending HITL（右栏页签） | 列表可见 | CTA「把问题填进输入框」；点击 → 草稿 + 面板内确认 | 不适用（不同槽位） | 进度页 | 正常 |
| not_ready + 无 pending HITL（全宽 Decision view） | — | 同一卡片；点击 → 草稿 + 宿主跳转到 chat（无确认，因为已跳走） | 同上 | — | 正常 |
| not_ready + pending HITL | 列表可见 | 卡片同时给 AskOptions；CTA 与确认行为不变 | — | 阻塞标识 | 正常 |
| 只读查看器 / Cases 预览 | 列表可见 | 无 CTA（BUG-562 回归保持绿） | 无 CTA | 只读 | composer 锁定 |
| error | 列表可见 | 错误态，无 CTA | 错误态 | 错误态 | 正常 |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `InputActions.setDraft` 可由 `sidebar.right.pane.tab` 取得 | slot catalog 的 standard props 列出 `inputActions: InputActions` | 是：真实 `SlotTestRuntime` 中点击写入 1 次草稿 |
| `openView` 仅为 `conversation.view` owner prop | `ui-conversation/src/client/contract/slots.ts` › `ConvViewOwnerProps` | 是：右栏页签的 props 无此项（本缺陷即由此成立） |
| 会话可见视图来自 store `view` | `skeleton/DefaultConversationViews.tsx`、`stores.ts` | 是：`activate()` 不改可见视图，故放弃该路线 |

- [x] Failure & degraded error paths：无 `draftAck`（Cases 预览、直接调用方）时不渲染确认，也不崩；由既有 28 + 19 条回归覆盖
- [x] Rapid double-click / race concurrency：确认是幂等布尔，重复点击无副作用，且不发送
- [x] 390x820 / 1280x800 无横向溢出：新增只是一个文本节点，不引入布局变化
- [x] Keyboard Enter / Escape：未接管键盘；按钮仍是 `DshButton`

## Alternatives

- **继续用 `activate()` 冒充跳转**：不改可见视图。失败方式：用户症状不变，测试还绿（本轮已被评审抓住）。→ 否。
- **把 `useState` 放进 `briefNotReady`**：条件调用导致 hook 顺序漂移（实测崩溃），且 harness 不展开组件。→ 否。
- **等宿主暴露换视图服务再修**：正确但无期限，界面持续说谎。→ 留给宿主缺口卡。
- Promote to openspec/rejected/: no (a truthfulness fix on one surface; no new rejected route)

## Risks / Trade-offs

- **确认文案可能被读成「没成功」**：措辞明确指向下一步动作（回到左侧对话发送），并把「为什么不在原地发」交给既有 HITL 与只读约定。
- **将来宿主补了接缝**：本设计的 `openView` 分支已经就位——宿主一旦下发，同一按钮自动恢复真跳转且不再显示确认，无需改代码。
- **`draftAck` 作为 props 新增**：类型上可选，所有既有调用点不受影响；`HubSectionViewProps` 与 `BriefPreviewRenderProps` 各加一行。

## Migration Plan

none: 纯客户端；无既有 run、profile、spec 标识迁移。

## Open Questions

none
