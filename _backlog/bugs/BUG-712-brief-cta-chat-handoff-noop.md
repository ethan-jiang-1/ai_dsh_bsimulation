---
status: 已落修
opened: 2026-12-10
severity: P2
fix: cockpit-brief-tab-chat-handoff
family: none
---

# BUG-712: 右栏 Brief 页签的「带到对话去补齐」不跳转：openView 只在 `conversation.view` 下发，页签从未拿到

## 症状

用户在右栏 `BizSim` 页签的「简报」里看到未就绪卡片上的主按钮「带到对话去补齐」，点击后界面没有任何变化，不知道按钮做了什么（2026-12-10 用户截图反馈）。

**期望**（契约原文）：

- `openspec/specs/cockpit/ui/spec.md` · Requirement *Decision view and brief surface present evidence, countercase, and HITL cues*，Scenario *Brief surface preserves currency signs, explains human gaps, and highlights pending H1/H2*：
  > active `not_ready` briefs render a live in-progress card with phase rail, business question summary, human gaps, **draft CTA**, and folded technical details
- `docs/architecture/cockpit.md`（Cockpit surfaces）对同一 handoff 的定义：
  > draft-only `inputActions.setDraft` + `openView('chat', '')` handoff
- 现有测试已经把「点击 = 写草稿 + 切回对话」当作组件契约：
  `tests/contracts/cockpit-documents.spec.ts` › *clicking CTA switches back to chat view when openView is present*

**实际**：点击只把一句话写进输入框草稿；不切换视图、不聚焦输入框、无任何提示。右栏页签打开时聊天输入框通常不在视野内，所以用户看到的是「点了没反应」。

**范围**：全宽 Decision view（`conversation.view`）上的 `studio.backToChat` / `studio.whatIfAsk` / `brief.answerInChat` 由宿主直接下发 `openView`，不受影响；**唯一受影响的出货面是右栏 Cockpit 页签**（`sidebar.right.pane.tab`，注册在 `packages/bizsim-pack/src/client/registration.tsx` 的 `CockpitHub`）里的 `brief.askInChat`。

## 根因

- **trigger**：在右栏 Cockpit 页签里，对一个 `live_case` 会话渲染 `not_ready` 简报，并点击 `brief.askInChat`。
- **mechanism**：handoff 的「跳转」那一半依赖 prop `openView`。`openView` 是宿主 `conversation.view` 槽位的 **owner prop**（`vendor/dsh/packages/client/ui-conversation/src/client/contract/slots.ts` › `ConvViewOwnerProps`；slot catalog 里仅该槽位列出它），只有注册在 `conversation.view` 上的组件才拿得到。Cockpit 页签注册在 `sidebar.right.pane.tab`，该槽位的 standard/owner props 里没有 `openView`；pack 侧也从未为它派生过（`registration.tsx` / `cockpit-hub.tsx` 全历史无 `openView`，`git log -S openView -- registration.tsx cockpit-hub.tsx shell.tsx` 为空）。于是 `briefNotReady` 里的 `props.openView?.('chat', '')` 是 `undefined?.()`，被可选链静默吞掉，只剩 `setDraft`。
  一句话：**组件把「宿主会给 openView」当成了每个槽位都成立的事实，而它只是 `conversation.view` 的局部事实。** owner：`packages/bizsim-pack/src/client/decision/brief-not-ready.tsx` 的 `briefNotReady`（消费方）+ `registration.tsx` 的 CockpitHub 注册（未供给方）。
- **boundary**（必须不受影响）：
  - 全宽 Decision view（`conversation.view`）：继续使用宿主下发的 `openView`，行为不变。
  - 只读面不显示该 CTA：空白只读查看器（`blank_intake` 被查看 / `readonly_viewer`）与 Cases 主面板的 Brief 预览（`cases.tsx` 以 `readonly: true` 且无 `inputActions` 调用）保持无按钮（BUG-562 的回归 `cockpit-client-surfaces.spec.ts` 必须继续绿）。
  - 点击仍然**只写草稿、不自动发送**。
- **falsifier**：若右栏页签点击后已经发生视图切换（而用户只是没注意到），本卡不成立。复现里对宿主视图激活面的观测为空，已证伪该解释。落地后的反向补丁（去掉接线）应让永久回归重新变红。

## 复现

走真实客户端入口：真实 Cordis `SlotTestRuntime` + 真实 `registerCockpitRoutes`（in-memory）+ 真实 pack 客户端模块，渲染 `sidebar.right.pane.tab` 的 Cockpit 页签。

```sh
pnpm exec vitest run --config vitest.config.ts tests/contracts/dsh-slot-runtime.vitest.ts -t "BUG-712"
```

（永久回归即复现：`BUG-712: not-ready draft CTA … hands the user back to the chat view`。本轮曾用临时文件 `dsh-whole-client-zz-repro-712.vitest.ts` 实跑，已并入上述文件并删除。）

步骤：`initRun` 建一个 `quick_review` 案件（无 `assessment/DECISION.json` → `not_ready`）→ 会话 `blank:false`、绑定该 run（`workingDirectory.get()` 返回 run 目录）→ 挂载 pack → 渲染页签 → 找到文案为「带到对话去补齐」的按钮 → `click()`。

2026-12-10 实跑输出（路径已缩写）：

```text
REPRO tab text  : …是否按当前问题与边界启动推演？…在对话里回答；这里只读…带到对话去补齐技术明细（原始缺失字段）
REPRO drafts    : ["请帮我检查当前案件缺少哪些关键输入或步骤，并带我推进下一步。"]
REPRO sent      : []
REPRO activated : []
AssertionError: CTA hands off to the chat view: expected [] to deeply equal [ 'chat' ]
```

失败原因就是被断言的契约（未切换视图），不是夹具：按钮已渲染、草稿已写入。夹具要点（永久回归沿用）：会话需 `blank:false`，且 in-memory 宿主的 `workingDirectory.get()` 须返回 run 目录，否则路由返回 `{"code":"no-run"}`，页签落到「还没有打开案件」，复现不到该按钮。

## 本该红的检查

P2，仍回答：

- **entry**：`tests/contracts/cockpit-documents.spec.ts` 用手写的 `openView: (view, arg) => views.push(...)` 直接调用 `briefNotReady`，断言标题自己写着 *when openView is present*。它证明的是「给了 openView 就会调用」，绕开了「真实槽位到底给不给」这个接缝。
- **assertion**：`tests/contracts/dsh-slot-runtime.vitest.ts` 挂了真实页签，但对 `tabView` 只断言 `container` 为真值，没有点任何东西。
- 两处合起来：组件契约有测、真实入口有挂，但没有任何一面断言「挂载后的页签能把人带回对话」。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: `pnpm backlog:status` 当前无其他 live 卡。机制扫描（同一 primitive `props.openView?.('chat', '')`）共 4 处调用：`brief-not-ready.tsx`（`brief.askInChat`，本卡）、`decision-studio.tsx` 的 `studio.whatIfAsk` 与 `studio.backToChat`、`brief.tsx` 的 `brief.answerInChat`。后三处只在 `conversation.view` 的 DecisionView 树内渲染，宿主在那里下发 `openView`，不是本缺陷的活体同类，有意不改。

## 修好判据

- 永久回归: `tests/contracts/dsh-slot-runtime.vitest.ts` :: BUG-712: not-ready draft CTA in the right-sidebar Brief tab hands the user back to the chat view
  - 真实页签上点击后，宿主视图激活面被以 `'chat'` 调用；草稿写入一次；`submit` 未被调用。
- boundary（同一文件内保持绿）：
  - 只读 / 空白查看器仍不渲染该 CTA（沿用 `cockpit-client-surfaces.spec.ts` › BUG-562）。
  - 宿主缺少 `uiConversation` 服务（最小测试宿主）时点击不抛错，仍写草稿（安全降级）。
  - `tests/contracts/cockpit-documents.spec.ts` 现有两条 CTA 断言不变。
- 修法约束（已查 `pnpm openspec:rejected --cap cockpit/ui`）：必须走宿主原生服务（`ctx.get('uiConversation')?.binding(sessionId)?.activate('chat')`，与 `client-ui-stats` 同一用法），不得用隐藏 DOM 点击（R-042）；`uiConversation` 按可选服务经 `ctx.get` 解析，不进顶层 `inject`（R-041）。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts tests/contracts/dsh-slot-runtime.vitest.ts -t "BUG-712"` -> `AssertionError: the CTA activates the chat view through the host conversation service: expected [] to deeply equal [ 'chat' ]`（`Tests 1 failed | 1 passed`：boundary 用例当时就是绿的）
- 后绿: 同一命令 -> `Tests 2 passed | 3 skipped`；整文件 `Tests 5 passed`；`cockpit-documents.spec.ts` 28 passed、`cockpit-client-surfaces.spec.ts` 19 passed；`pnpm typecheck` / `pnpm lint` 通过
- 变异: `pnpm backlog:prove-red BUG-712-brief-cta-chat-handoff-noop` —— **当前跑不起**：工具在一次性 worktree 里加载了 vendor 构建件，suite import 即崩（0 test）。工具链缺陷已单独立卡 [BUG-713](../bugs/BUG-713-prove-red-whole-client-lane-vendor-source.md)。变异证据由手工等价实验代替（2026-12-10 实跑，`git apply` 卡内反向补丁 → 跑 → `git checkout --` 还原）：
  - 手工红：在未修的树上跑同一命令 → `expected [] to deeply equal [ 'chat' ]`；
  - 手工绿：修复后同命令 → `Tests 2 passed`；
  - 反向补丁见下；`git apply` 后同命令 → `Tests 1 failed | 1 passed`（红于同一契约断言），`git checkout --` 还原后 → `Tests 2 passed`。

**第二个丢弃点**（同一机制的第二处断点，非第二个根因）：`Brief` 组件调用 `renderCaseStatusOrNotReady` 时也漏了 `openView`——Decision view 那条路由 `decision-studio.tsx` 转发，所以只有右栏页签这条路径丢两处。两处同属「handoff 从注册处到未就绪卡片」这一条链路，一并修、同一个回归覆盖。

```diff
diff --git a/packages/bizsim-pack/src/client/decision/brief.tsx b/packages/bizsim-pack/src/client/decision/brief.tsx
index 89e8b48a..c183ecfe 100644
--- a/packages/bizsim-pack/src/client/decision/brief.tsx
+++ b/packages/bizsim-pack/src/client/decision/brief.tsx
@@ -151,7 +151,6 @@ export function Brief(props: BriefProps): ReactElement {
     sessionId: props.sessionId,
     openDocument: props.openDocument,
     inputActions: props.inputActions,
-    openView: props.openView,
     onResumePendingCase: props.onResumePendingCase,
   }) ?? briefDocument({
     t,
diff --git a/packages/bizsim-pack/src/client/registration.tsx b/packages/bizsim-pack/src/client/registration.tsx
index 0b691aa8..851e3eb4 100644
--- a/packages/bizsim-pack/src/client/registration.tsx
+++ b/packages/bizsim-pack/src/client/registration.tsx
@@ -124,18 +124,6 @@ export function apply(ctx: ClientPluginContext): void {
   const resumePendingInChat = (runPath: string | null, hitl: { type: string; question: string }): Promise<unknown> => (
     resumePendingCaseInChat(ctx, runPath, hitl, t)
   )
-  // BUG-712: `openView` is an owner prop of `conversation.view` only; the cockpit
-  // tab (`sidebar.right.pane.tab`) never receives it from the host. Derive the
-  // chat handoff from the optional `uiConversation` service (R-041: ctx.get, not
-  // top-level inject) so every tab surface shares one supply point.
-  const openConversationView = (sessionId: string | undefined, view: string): void => {
-    if (!sessionId || view !== 'chat') return
-    const uiConversation = (typeof ctx.get === 'function' ? ctx.get('uiConversation') : undefined) as
-      | { binding?: (id: string) => { activate?: (target: string) => void } | undefined }
-      | undefined
-    const binding = typeof uiConversation?.binding === 'function' ? uiConversation.binding(sessionId) : undefined
-    if (binding && typeof binding.activate === 'function') binding.activate(view)
-  }
 
   ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => (
     ctx.slots.register({ name: 'sidebar.right.pane.tab', key: ID }, (props: Partial<CockpitHubProps>) => (
@@ -148,7 +136,6 @@ export function apply(ctx: ClientPluginContext): void {
         openResource={openResource}
         onUseDefaultWorkspace={switchToDefaultWorkspace}
         onResumePendingCase={resumePendingInChat}
-        openView={(view: string) => { openConversationView(props.sessionId, view) }}
         BriefComponent={Brief}
         ProcessComponent={ProcessTab}
         SettingsComponent={SettingsTab}
```

## 修复关联

- fix change: 待 `openspec:new`（拟 `--conforms-to cockpit/ui::Decision view and brief surface present evidence, countercase, and HITL cues`，修复不新增契约）。
- 待改系统路径：`packages/bizsim-pack/src/client/registration.tsx`（CockpitHub 注册处供给 `openView`）。
- 扫过且有意留下的同类位置：见「修复编组 · 不并组」。
- 关联但**不属于本卡**（非契约违反，需产品决定，另开 issue）：① 按钮文案「带到对话去补齐」用户读不懂；② 复现显示该按钮会与待回答的 HITL 选项并排出现，而预填的话术（“检查缺少哪些关键输入”）与真实下一步（回答 HITL）不对应。
