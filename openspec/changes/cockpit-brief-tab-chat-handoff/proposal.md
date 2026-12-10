# Proposal: cockpit-brief-tab-chat-handoff

## Why

右栏 `BizSim` 页签（`sidebar.right.pane.tab`）的「简报」在案件 `not_ready` 时给出主按钮「带到对话去补齐」。点击后只有输入框里多了一句草稿，**界面没有任何变化**：不切换视图、不聚焦、无提示。用户（2026-12-10 截图反馈）因此读不出这个按钮做了什么。

契约要求（`openspec/specs/cockpit/ui/spec.md`，*Decision view and brief surface present evidence, countercase, and HITL cues*）：
> active `not_ready` briefs render a live in-progress card with phase rail, business question summary, human gaps, **draft CTA**, and folded technical details

`docs/architecture/cockpit.md` 对同一 handoff 的定义是 `inputActions.setDraft` + `openView('chat', '')`。

缺陷不在「按钮要不要有」，而在 handoff 的第二半在右栏页签这条路径上从未成立：`openView` 是宿主 `conversation.view` 槽位的 **owner prop**，页签槽位不下发它；pack 侧也没有派生。同一条链路上还有第二处丢弃点：`Brief` 组件调用 `renderCaseStatusOrNotReady` 时没有转发 `openView`（Decision view 那条路由 `decision-studio.tsx` 转发，所以只有页签路径丢两处）。

## 可观察断言

- 入口: 右栏 `BizSim` 页签 →「简报」，一个 `not_ready` 且绑定了 run 的 Lead 会话。
- 看到: 点击「带到对话去补齐」后，会话切回对话视图（聊天输入框可见），输入框里已填好那一次草稿，且没有任何消息被自动发送。
- 反例: 删掉 `registration.tsx` 里 `openView` 的供给（或 `brief.tsx` 里那一行转发），`tests/contracts/dsh-slot-runtime.vitest.ts` 的 `BUG-712: not-ready draft CTA …` 必须重新变红。

## What Changes

- 在 `registration.tsx` 的 CockpitHub 注册处派生 `openView`：经宿主可选的 `uiConversation` 服务（`ctx.get('uiConversation')?.binding(sessionId)?.activate('chat')`）激活对话视图，与 DSH 自带 `client-ui-stats` 同一用法。
- 在 `brief.tsx` 中把 `openView` 转发进 `renderCaseStatusOrNotReady`，使未就绪卡片真正拿到 handoff。
- 新增永久回归（真实 `SlotTestRuntime` + 真实 `registerCockpitRoutes`）：右栏页签点击 CTA 后视图被激活为 `chat`，且未发送；附一条 boundary 用例：宿主没有 `uiConversation` 服务时安全降级为只写草稿。
- 明确不做：不改按钮文案、不改它出现的时机（那是产品决定，单独 card：`_backlog/issues/2026-12-10-cockpit-draft-cta-copy-and-context.md`）；不做自动发送；不碰 `vendor/dsh`；不动全宽 Decision view 的既有 handoff。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: `skip_specs` 修复；`cockpit/ui` 已拥有该行为，未新增或改写任何 requirement 子句（`x-conforms-to: cockpit/ui::Decision view and brief surface present evidence, countercase, and HITL cues`）。

## Impact

- Owner files: `packages/bizsim-pack/src/client/registration.tsx`、`packages/bizsim-pack/src/client/decision/brief.tsx`、`tests/contracts/dsh-slot-runtime.vitest.ts`。
- Compatibility: 纯客户端；无协议、无 schema、无状态文件变化。宿主缺少 `uiConversation` 服务时点击仍写草稿、不抛错（最小测试宿主与 `R-041` 的防御性解析）。
- Acceptance: `pnpm exec vitest run --config vitest.config.ts tests/contracts/dsh-slot-runtime.vitest.ts`（5 passed）；`cockpit-documents.spec.ts`（28 passed）与 `cockpit-client-surfaces.spec.ts`（19 passed，含 BUG-562 只读抑制）；`pnpm typecheck`、`pnpm lint`。

## Decomposition

- source_issue: `BUG-712-brief-cta-chat-handoff-noop`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 一条契约家族（未就绪卡片的 draft CTA handoff），一个 owner 集合，一个 diff。
- not_split_because: 供给点与转发点是同一条链路的两个断点，分开落会让中间态继续是坏的。
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/registration.tsx`（CockpitHub 注册）· `packages/bizsim-pack/src/client/decision/brief.tsx`（转发）
- seam: ui
- bounded question: 右栏页签上的 draft CTA 能否在不碰 composer 覆盖层、不点隐藏 DOM 的前提下，把用户真正带回对话视图？
- adjacent contracts: `cockpit/ui`（draft CTA 呈现与只读抑制）、`platform/host-boundary`（可选服务解析、不接管宿主槽位）、`cockpit-copy`（文案未改，仍双语同键）。
- evidence seam: `tests/contracts/dsh-slot-runtime.vitest.ts`（真实 Cordis 槽位运行时 + 真实 in-memory 路由，即最低能看见「槽位到底给不给 openView」的确定性接缝）。
- not in scope: 文案与出现时机（issue 卡另定）、自动发送、全宽 Decision view 的既有 handoff。
- triggered policies: `openspec/policies/evidence-and-claims.md`（量测与实际跑位）

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `docs/architecture/cockpit.md`（Cockpit surfaces 的 handoff 描述）；修复不新增条目，仅让其描述成立。
- discovery entry: `AGENTS.md` → dev-loop / cockpit surfaces；缺陷卡 `BUG-712`。
- earliest capture layer: 客户端契约测试（`tests/contracts/dsh-slot-runtime.vitest.ts`），即真实槽位运行时本层，无需上升到浏览器 E2E。
