---
status: 已修
opened: 2026-12-25
severity: P1
source: e2e
fix: resume-pending-chat-truth
family: host-contract-assumption
review: agent
reviewed: 2026-12-25
reviewer: subagent:review-resume-ctx
review_note: 独立复核 subagent:review-resume-ctx：BUG-1200 根因/修法/strict-context 测试成立；按复核修正 solo 分组并跑 test:client:whole 46 passed + test:page exit 0。pnpm backlog:prove-red BUG-1200 → RED → GREEN。BUG-1201 为另一契约族（不并组）。
---

# BUG-1200: 「在新建对话中继续回答」未 inject 读取 ctx.conversation，resume draft 永远进不了 composer

## 症状

真实 E2E sandbox（GUI 3133 + Chrome CDP）打开 `case-story-draft` 后点只读复盘栏的「在新建对话中继续回答」：

- 新会话被创建并打开（`sessions.create` → `POST /bizsim/session/enter` mode=bind, takeover=true → `openSession`）。
- 但 `globalThis.__BIZSIM_CLIENT_WARNINGS__` 记录 `resume pending case failed: cannot get property "conversation" without inject`。
- 新会话的 composer 没有 resume draft：用户拿不到继续回答所需的上下文。

契约：`openspec/specs/cockpit/ui/spec.md` 的 "Client plugin activates safely on strict Cordis contexts and cleans up on dispose" 要求不得读取未 inject 的 service 属性；`tests/contracts/dsh-whole-client-decision.vitest.ts` 的 "resume pending HITL inserts the localized draft into the real composer" 要求 draft 进入真实 composer。

## 根因

`packages/bizsim-pack/src/client/contract/viewer-lock.ts` 的 `requestResumeDraft` 先读 `ctx.conversation`，再回退 `ctx.get('conversation')`。客户端插件的 `export const inject`（`registration.tsx`）是 `slots/sessions/sidebarRightTabs/sidebarRight/locale/workspaces`，不含 `conversation`；真实 Cordis context 上读未注入属性会抛 `cannot get property "conversation" without inject`（`node_modules/@deepseek-ai/cordis/src/reflect.ts`）。异常被 `registration.tsx` 的 `resumePendingInChat` `.catch` 吞成 `reportClientWarn`，所以 session 已创建并 bind，但 draft 永远写不进 composer。

boundary：`installReadOnlyViewerComposerLock` 的 conversation 读取已 `ctx.get` 优先，不能回归；所有 `uiWorkspace` 读取都已是 `ctx.get` 优先。可证伪：把 `requestResumeDraft` 改成 `ctx.get('conversation')` 优先后，同一真实点击不再出现该 warning，draft 进入 composer。

## 复现

1. `pnpm dev:gui --e2e` 起 sandbox GUI；Chrome `--headless=new --remote-debugging-port=9333`。
2. 打开案件列表 → 打开 `case-story-draft` → 点「在新建对话中继续回答」。
3. 读 `globalThis.__BIZSIM_CLIENT_WARNINGS__`：`resume pending case failed` / `cannot get property "conversation" without inject`；新会话 composer 无 draft。

本轮探针 `runtime/story-2026-12-25/probe-resume4.ts`（过程）；永久回归见下。

## 本该红的检查

`tests/contracts/dsh-whole-client-decision.vitest.ts` 的 resume 用例把 `ctx.get(name)` 委派给真实 ctx，fake ctx 上 `ctx.conversation` 仍可读；没有一条在「未 inject 的 service 属性会抛错」的 strict Cordis proxy 上调用 `resumePendingCaseInChat`。`cockpit-cases-client.spec.ts` 的 strict proxy 只覆盖 `apply`，不覆盖 resume action。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo
- 不并组: BUG-1201 是同一用户流程里的另一个契约（session mode 分类 / composer 锁，family client-derived-state-stale）；按 bug-fix 方法不并组，另开 change

<!-- 缺陷类与复发判定（`tools/backlog/defect-class.ts` 校验，`修就绪` 起必填）。
     `family` 是**与波次无关的机制 slug**（shell-guard-parsegap，不是 round6-shell-guard-parsegap），
     且必须已登记在 `probes/analyze/defect-families.json` 的 `families` 里。
     `第几轮` 不许自己猜：`pnpm probe:defect-class --card <card-id>` 读台账给出，声明与台账不符即红。
     第 2 轮起必须写 `升格`（或 `局部补丁理由`）；第 3 轮起局部补丁直接拒绝。 -->
- 类别: host-contract-assumption
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/contracts/client-strict-context-matrix.spec.ts
- 局部补丁理由: none: 已升格到 strict-context 矩阵

## 修好判据

- 永久回归: `tests/contracts/client-strict-context-matrix.spec.ts` :: `resumePendingCaseInChat reads conversation through ctx.get on a strict Cordis context and inserts the draft`
- boundary: `tests/contracts/dsh-whole-client-decision.vitest.ts` 的 resume draft 用例保持绿；`installReadOnlyViewerComposerLock` 的 strict conversation read 保持绿。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts tests/contracts/client-strict-context-matrix.spec.ts` -> failed: `cannot get property "conversation" without inject` at `requestResumeDraft` (reverse patch applied)
- 后绿: 同一命令 -> 1 passed
- 变异: `pnpm backlog:prove-red BUG-1200-resume-draft-uninjected-conversation` → RED → GREEN

```diff
diff --git b/packages/bizsim-pack/src/client/contract/viewer-lock.ts a/packages/bizsim-pack/src/client/contract/viewer-lock.ts
index 5b6eeee8..9682b221 100644
--- b/packages/bizsim-pack/src/client/contract/viewer-lock.ts
+++ a/packages/bizsim-pack/src/client/contract/viewer-lock.ts
@@ -331,12 +331,10 @@ function requestResumeDraft(
   draft: string,
 ): void {
   if (!sessions || typeof sessions.binding !== 'function') return
-  // `conversation` is not in the plugin's `inject` list: the strict Cordis
-  // context throws on a direct property read, so go through `ctx.get` first
-  // (same order as the composer lock above).
-  const conversation = ctx && (typeof ctx.get === 'function'
-    ? (ctx.get('conversation') as ClientPluginContext['conversation'])
-    : ctx.conversation)
+  const conversation = ctx && (
+    ctx.conversation
+    ?? (typeof ctx.get === 'function' ? (ctx.get('conversation') as ClientPluginContext['conversation']) : undefined)
+  )
   const input = conversation?.input
   if (!input || typeof input.requestDraftInitialization !== 'function') return
   const binding = sessions.binding(sessionId)
```

## 修复关联

- fix change: `resume-pending-chat-truth`
- `packages/bizsim-pack/src/client/contract/viewer-lock.ts`、`tests/contracts/client-strict-context-matrix.spec.ts`
- 同类扫过：`installReadOnlyViewerComposerLock` 的 conversation 读取已 `ctx.get` 优先；`uiWorkspace` 读取全部 `ctx.get` 优先（本轮全量 grep `ctx.<service>` 只有这两处直接读）。
- `openspec/changes/resume-pending-chat-truth/design.md` 的 UI/UX Contract 与 Delivery Record。
