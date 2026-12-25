---
status: 修就绪
opened: 2026-12-25
severity: P1
source: e2e
fix: resume-session-mode-truth
family: client-derived-state-stale
---

# BUG-1201: 「在新建对话中继续回答」新建的空白 run-bound 会话被锁成 readonly，composer 仍不可用

## 症状

同一个点击后，新会话确实被打开（`data-conversation-session` 是新 session id），但：

- `[role=textbox]` 仍 `aria-disabled="true"`，`data-placeholder` 是「当前为历史案件只读复盘模式…」；
- 页面仍渲染「历史案件 · 只读复盘」横幅和「在新建对话中继续回答」按钮；
- 用户无法在“新对话”里发消息继续回答——横幅又给同一个按钮，形成循环。

契约：`openspec/specs/cockpit/ui/spec.md` 的 "Case session binding..." 把 blank 且 bound 的会话定义为 transient read-only viewer；`tests/contracts/cockpit-view-model.spec.ts` 固定 blank+run-bound → readonly_viewer。但 `resumePendingCaseInChat` 新建的正是一个 blank 的 lead session，再 `session/enter` bind 到 run。

## 根因

`resumePendingCaseInChat` 用 `sessions.create` 建 blank lead session，再 `POST /bizsim/session/enter {mode:'bind', takeover:true}` 把 workingDirectory 指到 run。`deriveSessionMode` 对 `blank && isRunBoundWorkingDir(wd, cwd)` 一律返回 `readonly_viewer`；`sessionCapabilities('readonly_viewer').lockComposer === true`；`installReadOnlyViewerComposerLock.sync()` 对每个 blank summary 用这个 predicate，所以新会话的 composer 被锁。draft 即使插入也发不出去。

boundary：Cases「打开」产生的 transient viewer 仍必须只读；未绑 run 的 blank_intake 新会话仍必须可写。

## 复现

同 BUG-1200 的点击（`pnpm dev:gui --e2e` → 打开 `case-story-draft` → 点「在新建对话中继续回答」）；之后读 `[role=textbox]` 的 `aria-disabled` / `data-placeholder`，页面仍是「历史案件 · 只读复盘」横幅。
本轮探针 `runtime/story-2026-12-25/probe-resume4.ts`。

## 本该红的检查

`tests/contracts/dsh-whole-client-decision.vitest.ts` 的 resume 用例只断言 draft 进入 `ctx.conversation.input`，没断言同一 session 的 composer 没有被 `installReadOnlyViewerComposerLock` 锁住（`aria-disabled` / composerBlock）。view-model 用例固定了 blank+run-bound→readonly_viewer，但没有「resume 出来的会话必须可编辑」这一行。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo
- 不并组: BUG-1200 是同一用户流程里的另一个契约（strict-context service 读，family host-contract-assumption）；按 bug-fix 方法不并组，另开 change

<!-- 缺陷类与复发判定（`tools/backlog/defect-class.ts` 校验，`修就绪` 起必填）。
     `family` 是**与波次无关的机制 slug**（shell-guard-parsegap，不是 round6-shell-guard-parsegap），
     且必须已登记在 `probes/analyze/defect-families.json` 的 `families` 里。
     `第几轮` 不许自己猜：`pnpm probe:defect-class --card <card-id>` 读台账给出，声明与台账不符即红。
     第 2 轮起必须写 `升格`（或 `局部补丁理由`）；第 3 轮起局部补丁直接拒绝。 -->
- 类别: client-derived-state-stale
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/contracts/client-strict-context-matrix.spec.ts
- 局部补丁理由: none: 已升格到 session-mode 输入矩阵

## 修好判据

- 永久回归: `tests/contracts/client-strict-context-matrix.spec.ts` :: `resume session mode matrix keeps a blank resumed session editable while a viewer stays locked`
- boundary: `tests/contracts/cockpit-view-model.spec.ts` 的 blank+run-bound→readonly_viewer 分类保持；Cases 打开的 viewer 仍被锁。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `pnpm exec vitest run --config vitest.config.ts -t "<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- fix change: `resume-pending-chat-truth`
- `packages/bizsim-pack/src/client/contract/{viewer-lock,view-model}.ts`、`tests/contracts/client-strict-context-matrix.spec.ts`
- 同类扫过：`deriveSessionMode` 的 3 个调用点（view-model 主视图、intake-actions、viewer-lock 锁）都读同一个 blank+run-bound 判据。
