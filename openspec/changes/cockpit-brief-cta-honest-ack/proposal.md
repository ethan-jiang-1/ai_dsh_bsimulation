# Proposal: cockpit-brief-cta-honest-ack

## Why

右栏 `BizSim` 页签（`sidebar.right.pane.tab`）的「简报」在案件 `not_ready` 时给出主按钮「带到对话去补齐」。点击后只有输入框里多了一句草稿，**界面没有任何变化**（2026-12-10 用户截图反馈：读不懂、按了不知道发生什么）。

独立评审已证：宿主只为 `conversation.view` 槽位下发 `openView`，右栏页签拿不到；`uiConversation.binding().activate()` 不是等价物（它不写会话 store 的 `view`，target 已激活时还直接早退）。所以这个按钮在当前宿主上**无法兑现「跳到对话」**。

契约只要求「draft CTA」（`openspec/specs/cockpit/ui/spec.md`：*active `not_ready` briefs render … draft CTA …*），并没有要求切换视图。因此修复方向是让按钮**诚实**：只承诺它能做到的事（把问题填进输入框），并且让点击在它发生的面板里有可见结果。

## 可观察断言

- 入口: 右栏 `BizSim` 页签 →「简报」，一个 `not_ready` 且绑定 run 的 Lead 会话。
- 看到: 按钮写着「把问题填进输入框」；点击后输入框得到那条草稿，卡片上出现「已填入输入框。回到左侧对话区发送即可。」，没有任何消息被发送。
- 反例: 把 `briefNotReady` 里的 `draftAck?.onFilled()` 删掉（或让按钮文案退回「带到对话去补齐」），`tests/contracts/dsh-slot-runtime.vitest.ts` 的 `BUG-712: the not-ready draft CTA …` 必须变红。

## What Changes

- 文案诚实化：`brief.askInChat` zh「把问题填进输入框」/ en `Fill the question into the composer`；新增 `brief.draftReady`（zh/en 成对）。
- 右栏页签上点击后给**面板内可见确认**（`role="status"` 的一段提示），由 `CockpitHub` 持有 `draftAck` 状态并在切换案件时清空。
- 全宽 Decision view（宿主确实下发 `openView`）**保持原有跳转**；只有拿不到 `openView` 的面才显示确认。
- 新增永久回归：真实 `SlotTestRuntime` + 真实 `in-memory` 路由下，右栏点 CTA → 写入 1 次草稿、不发送、文案不再承诺跳转、确认文案出现。
- 明确不做：不伪造视图跳转；不改 HITL 并存时的显示规则（那是产品问题，见 issue 卡）；不碰 `vendor/dsh`；不自动发送。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: `skip_specs` 修复；`cockpit/ui` 已拥有该行为（`x-conforms-to: cockpit/ui::Decision view and brief surface present evidence, countercase, and HITL cues`），未新增或改写 requirement 子句。

## Impact

- Owner files: `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`、`packages/bizsim-pack/src/client/decision/brief.tsx`、`packages/bizsim-pack/src/client/contract/cockpit-hub.tsx`、`packages/bizsim-pack/src/client/contract/types.ts`、`packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`、`packages/bizsim-pack/src/client/contract/dictionaries-en.ts`、`tests/contracts/dsh-slot-runtime.vitest.ts`。
- Compatibility: 纯客户端；无协议、schema、状态文件变化。没有 `openView` 的面（Cases 只读预览）不渲染 CTA，行为不变。
- Acceptance: `dsh-slot-runtime.vitest.ts`、`cockpit-documents.spec.ts`、`cockpit-client-surfaces.spec.ts`、`cockpit-client.spec.ts` 全绿；`pnpm typecheck`、`pnpm lint`。

## Decomposition

- source_issue: `BUG-712-brief-cta-chat-handoff-noop`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 一条契约家族（未就绪卡片的 draft CTA 承诺与实际能力一致），一个 owner 集合，一个 diff。
- not_split_because: 文案、状态、回归是同一条「承诺/能力一致」规则的三面，分开落会留下「文案已诚实但点击仍无反馈」的中间态。
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`（CTA 与确认）· `packages/bizsim-pack/src/client/contract/cockpit-hub.tsx`（面板持有 ack 状态）
- seam: ui
- bounded question: 在宿主不提供换视图接缝的右栏页签上，这个 CTA 能不能既保留有用的动作（写草稿），又不再暗示一个做不到的结果？
- adjacent contracts: `cockpit/ui`（draft CTA 与只读抑制）、`cockpit-copy`（双语同键）、`platform/host-boundary`（不接管宿主槽位、不伪造宿主行为）。
- evidence seam: `tests/contracts/dsh-slot-runtime.vitest.ts`（真实槽位运行时 + 真实路由），即唯一能看见「这个槽位到底给不给 openView」的确定性接缝。
- not in scope: 模糊/移除该 CTA；HITL 并存时的显示规则；任何 `vendor/dsh` 改动。
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/ui/spec.md`（draft CTA 的 requirement 就是这一行为的权威；`docs/architecture/cockpit.md` 的 `openView` 描述只适用于 `conversation.view`，本次未改它，因为它描述的不是这个面）
- discovery entry: `AGENTS.md` → cockpit surfaces；缺陷卡 `BUG-712`。
- earliest capture layer: 客户端契约测试（`tests/contracts/dsh-slot-runtime.vitest.ts`）。
