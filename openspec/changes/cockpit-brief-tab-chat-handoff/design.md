# Design

## Context

- 触面：DSH 客户端插件平面（deterministic software plane 的 client 侧；不含 model-visible agent plane）。
- 相关 owner：`packages/bizsim-pack/src/client/registration.tsx`（槽位注册与可选服务解析）、`packages/bizsim-pack/src/client/decision/brief.tsx`（Brief 渲染入口）、`packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`（CTA 消费方）。
- Checked rejected: `R-037`、`R-038`、`R-041`、`R-042`、`R-046`（`pnpm openspec:rejected --cap cockpit/ui`）。R-041 规定可选服务走 `ctx.get` 而非顶层 `inject`；R-042 禁止隐藏 DOM 点击；R-038/R-037 禁止接管 composer 或写案件文件——本设计均未触碰。

## Goals / Non-Goals

**Goals**
- 右栏页签的 draft CTA 真正把用户带回对话视图，且仍只写草稿、不发送。
- 供给点只有一处，任何当前或未来的页签/面板都能复用它，而不是各自实现跳转。

**Non-Goals**
- 不做自动发送；不改按钮文案；不改它出现的时机（issue 卡另定）。
- 不接管 `conversation.composer`，不自建第二个 composer overlay。
- 不编辑 `vendor/dsh`。

## Decisions

1. **跳转经宿主原生服务，不经 DOM。** 使用 `ctx.get('uiConversation')` 拿到 conversation 服务的 per-session binding，调用 `binding.activate('chat')`——这正是 DSH 自带 `client-ui-stats` 激活自身视图的用法，也是宿主 `activateView` 的落点（`ui-conversation/src/client/apply.ts`）。避免 R-042 的隐藏 DOM 点击与 R-041 的必选 inject。
2. **`openView` 在注册处派生，不要求每个子组件自己拿服务。** `CockpitHub` 已经是一个 `HubSectionViewProps` 容器，由它向下传 `openView`，与全宽 Decision view 的签名保持一致（`(view, arg) => void`），子组件无需知道宿主服务形态。
3. **转发补齐而不是在卡片内部再取一次服务。** `briefNotReady` 已在多处被复用（Cases 预览、Brief 页签、Decision view），在卡片里解析服务会把宿主依赖带进只读预览面；保持「卡片只消费 props，缺了就降级」的既有形状。
4. **未知 view 直接 no-op。** `openConversationView` 只处理 `'chat'`；其它 id 交还给将来真正需要它的调用点，避免悄悄激活一个不存在的 target（宿主 `openView` 本身对未注册 view 也返回早退）。

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake（可写） | 列表可见 | Quickstart dock，无 draft CTA | — | 无案件 | 正常 |
| not_ready + 无 pending HITL（可写） | 列表可见 | **draft CTA 可见；点击 = 写草稿 + 切回 chat** | 同上（宿主原路径） | 进度页 | 正常 |
| not_ready + pending HITL（可写） | 列表可见 | draft CTA 仍可见（时机调整属 issue 卡）；另显 AskOptions 与只读提示 | 同左 | 阻塞标识 | 正常 |
| not_ready（只读查看器 / Cases 预览） | 列表可见 | 无 draft CTA（BUG-562 回归保持绿） | 无 draft CTA | 只读 | composer 锁定 |
| 宿主缺 `uiConversation` | 列表可见 | CTA 仍写草稿；点击不抛错 | 同上 | 正常 | 正常 |
| error（500 / 投影失败） | 错误态 | 错误态，无 CTA | 错误态 | 错误态 | 正常 |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `uiConversation` 服务（`binding(id).activate(target)`） | `@deepseek-ai/dsh` 的 `ui-conversation` 服务，`client-ui-stats` 同用法 | 是：在真实 `SlotTestRuntime` 里 `ctx.provide('uiConversation', …)` 后点击即被调用，且缺省时不抛错 |
| `openView` 为 `conversation.view` owner prop | `ui-conversation/src/client/contract/slots.ts` › `ConvViewOwnerProps`；slot catalog 仅该槽位列出 | 是：`sidebar.right.pane.tab` 的 standard/owner props 无 `openView`（缺陷复现即由此成立） |
| `sidebar.right.pane.tab` 槽位 | `client-ui-sidebar-right` 注册，`TabHookContext` | 是：页签在真实运行时渲染出 CTA 并可点击 |

- [x] Failure & degraded error paths（缺服务 / 投影失败）verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded（activate 幂等：同一 target 重复激活无副作用）
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap（未改布局，仅接线；既有 snapshot 套件覆盖）
- [x] Keyboard Enter / Escape focus retention verified（未接管键盘；CTA 仍由 DshButton 渲染）

## Alternatives

- **在 `briefNotReady` 里直接 `ctx.get('uiConversation')`**：会把宿主服务依赖压进一个被只读预览面复用的卡片，且卡片没有 ctx。失败方式：预览面（Cases、空白查看器）无 ctx，只能再塞一个可选 prop，等于把问题搬家。→ 否。
- **让 `Brief` 自己激活视图、不经 CockpitHub**：同一份逻辑会在 Brief 与 Decision view 各有一份，第二个页面接入时再抄一遍。失败方式：供给点分裂，正是本缺陷的成因。→ 否。
- **沿用 R-042 禁止的隐藏 DOM 点击（点导航里的 chat 标签）**：宿主 markup 变更即静默失效。→ 否，已拒绝路线。
- **在 `Bootstrap`/顶层 inject 加 `uiConversation`**：R-041 明令禁止，最小宿主会整插件不激活。→ 否。
- Promote to openspec/rejected/: no (one wiring fix; it produced no new rejected route, and R-041/R-042 already record the forbidden seams)

## Risks / Trade-offs

- **宿主若重命名或移除 `uiConversation`**：`ctx.get` 返回 undefined，点击退化为「只写草稿」，不崩——但用户会回到「点了没反应」的观感。缓解：boundary 用例把该降级固定为可断言行为；宿主变化由 vendor bump 的 `host-boundary` 检查与 `probe:surface-audit` 暴露。
- **`activate` 与页签自身的前台切换语义**：宿主 `activateView` 已包含「先切导航再切 target」，本实现只调 `activate`，不与宿主竞争。若将来出现只切 target 不切导航的观感问题，属于宿主契约变化，按 vendor gap 记卡，不在本 pack 内补 DOM。

## Migration Plan

none: 纯客户端接线，无既有 run、profile 或主 spec 标识需要迁移。

## Open Questions

none
