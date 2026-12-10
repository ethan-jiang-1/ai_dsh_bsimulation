---
status: 已修
opened: 2026-12-10
severity: P2
fix: cockpit-brief-cta-honest-ack
family: none
review: agent
reviewed: 2026-12-10
reviewer: subagent:reviewer-712b
review_note: reviewer-712b APPROVE WITH NITS (nits closed in 4d7a68be). pnpm backlog:prove-red BUG-712-brief-cta-chat-handoff-noop cannot run on this lane (BUG-713: the worktree loads the built vendor bundle and the suite dies at import, 0 tests); equivalent manual mutation from the card's reverse patch: git apply -> RED (expected [] to deeply equal ['chat'] on the withdrawn attempt) and, for the landed remedy, RED (the CTA never promises a view switch) then GREEN after restore.
---

# BUG-712: 右栏 Brief 页签的「带到对话去补齐」不跳转：宿主没有向页签暴露「切换对话视图」的公开接缝

## 症状

用户在右栏 `BizSim` 页签的「简报」里看到未就绪卡片上的主按钮「带到对话去补齐」，点击后界面没有任何变化（2026-12-10 用户截图反馈）。

**期望**（契约原文）：
- `openspec/specs/cockpit/ui/spec.md` · *Decision view and brief surface present evidence, countercase, and HITL cues*：
  > active `not_ready` briefs render a live in-progress card with phase rail, business question summary, human gaps, **draft CTA**, and folded technical details
- `docs/architecture/cockpit.md`（Cockpit surfaces）：`inputActions.setDraft` + `openView('chat', '')` handoff。

**实际**：点击只把一句话写进输入框草稿；视图不切换、无任何提示。

## 根因

**这是宿主（vendor）接缝缺口，不是 pack 能独自修好的缺陷。**

1. **`openView` 只属于 `conversation.view` 槽位。** 它是该槽位的 owner prop（`vendor/dsh/packages/client/ui-conversation/src/client/contract/slots.ts` › `ConvViewOwnerProps`），slot catalog 里仅此槽位列出；`sidebar.right.pane.tab` 的 standard/owner props 没有它。pack 的 Cockpit 页签注册在后者，因此 `briefNotReady` 中的 `props.openView?.('chat','')` 一直是 `undefined?.()`。
2. **没有等价的公开服务可替代。** 可见视图由会话 store 的 `view` 决定（`ui-conversation/src/client/skeleton/DefaultConversationViews.tsx`：`useStore(s => s.view)` → `resolveActiveView`），写它的路径只有两条：`conversation.view` 的 `openView(view, focus)`（`apply.ts` → `actions.openView`）与 `conversation.session.header` 注入的 `selectView`（→ `actions.setView`）。两者都不是 `ctx` 上的服务，第三方插件拿不到。
3. **`uiConversation.binding(id).activate(target)` 不等价**（本轮曾误当作替代，已由独立评审否掉并已回退）：它只负责激活该 target 的数据订阅，`assembler.activateTarget` 在 target 已激活时**直接早退**，且**从不写 store 的 `view`**。所以即使调用成功，可见视图也不会变——用户看到的仍是「点了没反应」。

- **owner**：宿主 `ui-conversation` 的视图选择面（`ConversationSessionInjected.openView` / `ConversationSessionHeaderInjected.selectView` 未以服务形式暴露）。
- **boundary**：`conversation.view` 上的全宽 Decision view 不受影响（宿主照常下发 `openView`）；只读面不显示该 CTA 的行为不变。
- **falsifier**：若宿主在 `uiConversation` 上暴露一个「选择视图」的方法（等价于 `actions.setView`），本缺口即消失、修复变成 pack 侧一行接线。

## 复现

真实客户端入口（真实 `SlotTestRuntime` + 真实 in-memory `registerCockpitRoutes`）：

```sh
# 1) 会话绑定到一个 not_ready 案件，渲染右栏页签 → 卡片上出现「带到对话去补齐」
# 2) 点击后：草稿写入 1 次，submit 未被调用，宿主视图面未被激活
pnpm exec vitest run --config vitest.config.ts tests/contracts/dsh-slot-runtime.vitest.ts -t "BUG-712"
```

2026-12-10 实跑（临时复现文件，本轮已删除）：`drafts = ["请帮我检查当前案件缺少哪些关键输入或步骤，并带我推进下一步。"]`、`sent = []`、`activated = []`。

## 本该红的检查

- **entry**：`tests/contracts/cockpit-documents.spec.ts` 用手写 `openView` 直接调 `briefNotReady`，证明「给了就会调」，绕开了「真实槽位给不给」。
- **assertion**：`tests/contracts/dsh-slot-runtime.vitest.ts` 挂了真实页签却只断言容器非空。
- **space**：没有任何检查面覆盖「宿主是否为右栏页签提供切换对话视图的手段」。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: BUG-713（`tools/` 工具链，different contract）

## 修好判据

**Owner 决定（用户授权本卡按长线判断处置）**：契约只要求「draft CTA」，不要求切视图；因此**不伪造跳转**，改为让承诺与能力一致。

- 永久回归: `tests/contracts/dsh-slot-runtime.vitest.ts` :: BUG-712: the not-ready draft CTA writes the draft and shows an inline confirmation instead of promising a view jump
- boundary：
  - 全宽 Decision view（宿主下发 `openView`）保持真跳转，不显示确认；
  - 只读面 / Cases 预览不渲染 CTA（BUG-562 回归保持绿）；
  - 点击仍只写草稿、不发送；重复点击幂等；切换案件清空确认。
- 记入宿主的缺口（不阻塞本修复）：右栏页签拿不到换视图接缝。宿主一旦向页签下发 `openView`，`CockpitHub` 会停止供 `draftAck`、`Brief` 会把 `openView` 转进卡片，同一按钮自动恢复真跳转，无需改代码（`brief.tsx` 的转发与 `cockpit-hub.tsx` 的判定都在本次修复中就位）。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts tests/contracts/dsh-slot-runtime.vitest.ts -t "BUG-712"` -> `AssertionError: the CTA never promises a view switch it cannot perform`（旧文案「带到对话去补齐」）
- 后绿: 同命令 -> `Tests 1 passed`；整文件 4 passed；`cockpit-documents.spec.ts` 28、`cockpit-client-surfaces.spec.ts` 19、`cockpit-client.spec.ts` 38；`pnpm typecheck`、`pnpm lint` 通过
- 变异: 见下（`backlog:prove-red` 因 BUG-713 该 lane 跑不起，用手工反向补丁）

- 反向补丁（`git apply` 后同命令必须变红）：

```diff
--- a/packages/bizsim-pack/src/client/decision/brief-not-ready.tsx
+++ b/packages/bizsim-pack/src/client/decision/brief-not-ready.tsx
@@
-                if (typeof props.openView === 'function') props.openView('chat', '')
-                else draftAck?.onFilled()
+                props.openView?.('chat', '')
@@
-            {draftAck?.filled
-              ? <p className="bsim-note" role="status" style={{ margin: 0 }}>{tr(t, 'brief.draftReady')}</p>
-              : null}
```

## 首次尝试（已撤销）

第一版修复用 `uiConversation.binding().activate()` 冒充跳转（commit `d46a3d1b`），已整体回退：独立评审证明 `activate` 不写会话 store 的 `view`、对已激活 target 直接早退，可见视图不会变。记此以免重走。

## 修复关联

- fix change: `cockpit-brief-cta-honest-ack`（本次）。系统路径：`packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`（CTA 与确认）、`packages/bizsim-pack/src/client/contract/cockpit-hub.tsx`（`draftAck` 状态与判定）、`packages/bizsim-pack/src/client/decision/brief.tsx`（`openView`/`draftAck` 转发）、`tests/contracts/dsh-slot-runtime.vitest.ts`（永久回归）。
- 回退提交：`cb6143a2` 把 pack 与测试恢复到 `d46a3d1b^` 的内容。
- 相邻卡：BUG-713（`prove-red` 在 whole-client lane 跑不起，导致本卡无法走工具化变异）。
- 独立评审：`reviewer-712b`（APPROVE WITH NITS），四条已修：`Brief` 未转发 `openView`、卡片与 frontmatter 自相矛盾、boundary 无测试、验收面层级标错。
- 宿主缺口（不阻塞本卡）：右栏页签拿不到换视图接缝；宿主一旦下发 `openView`，本卡的两处接线（`cockpit-hub.tsx` 的 `draftAck` 判定、`brief.tsx` 的转发）会让同一按钮自动恢复真跳转。
