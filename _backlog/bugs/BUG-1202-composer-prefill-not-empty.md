---
status: 已落修
opened: 2026-12-26
severity: P1
source: runtime
fix: composer-placeholder-no-prefill
family: host-contract-assumption
---

# BUG-1202: 空白推演输入框必须为空或仅用浅色 placeholder，不得替用户预填正文

## 症状

- **期望**：空白推演会话的输入框必须为空；若需提示用户怎么写，只能通过浅色 `placeholder`（DSH 原生 `conversation.input.placeholder` 槽位）给出非交互式暗示，不得替用户向输入框写入真实可编辑正文，更不应出现「小老板」等替用户拟定的文本。对照契约：`openspec/specs/cockpit/workspace-ui/spec.md`（Blank Lead Quickstart dock & native composer）与 `vendor/dsh/packages/client/ui-conversation/src/client/contract/slots.ts`（`conversation.input.placeholder`）。
- **实际（2026-12-26 运行态用户报障）**：
  1. 用户打开 `http://127.0.0.1:3132` 后反馈输入框并非空态/浅色提示，而是直接存在已写入内容（且反馈包含「小老板」字样，疑似启动时已在框内）。
  2. 代码初查已确认的同源问题：
     - `packages/bizsim-pack/src/client/intake/quickstart.tsx` 第二张卡「只有一个商业想法」点击时调用 `props.inputActions?.setDraft?.(tr(t, 'intake.draft.noDoc'))`，向输入框直接填入真实正文 `'我有一个商业想法，还没有正式商业计划书。我想评估：'`（`packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts` / `dictionaries-en-intake.ts`）。
     - BizSim 客户端未注册 `conversation.input.placeholder` 槽位，空输入框的浅色提示仍回落为 DSH 宿主默认工程文案（`描述你想要构建的内容，/ 调用指令，@ 文件或对话`）。
  3. 待确认点：全仓检索（`packages/`、`tools/`、`probes/`、`checks/`、`tests/`、`docs/`、`openspec/`、`_backlog/`）及磁盘 `runtime/harness-home/storages/session_projcache/sessions/session-<id>.json`（`turnOutline.draft === ""`）均未搜到「小老板」字面量；需结合用户截图/实际框内文案，排查浏览器 `localStorage` 草稿持久化残留（`vendor/dsh/packages/client/ui-conversation/src/client/draft.ts`）或其它注入路径。

## 根因

- **Trigger**：打开 DSH 原生输入框的空白 Lead 会话，或在 `QuickstartDock`（`packages/bizsim-pack/src/client/intake/quickstart.tsx`）点击第二张卡「只有一个商业想法」/ "Just a business idea"。
- **Mechanism**：
  1. `QuickstartDock` 在点击第二张卡时调用 `props.inputActions?.setDraft?.(tr(t, 'intake.draft.noDoc'))`，向输入框写入真实可编辑正文，而不是保持输入框为空并仅展示浅色占位提示。
  2. `packages/bizsim-pack/src/client/registration.tsx` 未注册 DSH 原生 `conversation.input.placeholder` chain 槽位（`vendor/dsh/packages/client/ui-conversation/src/client/contract/slots.ts`），导致空白 Lead 输入框回落到 DSH 宿主默认工程文案。
  3. 经全仓及 `runtime/harness-home/` 检索，BizSim 零处包含「小老板」字面量；DSH 只读 `vendor/dsh/packages/client/ui-conversation/src/client/input/hub.ts`（`readConversationDraft`）会从浏览器 `localStorage` 恢复按会话持久化的草稿，移除空白态 `setDraft` 预填可确保 BizSim 不再播种会跨刷新残留的可编辑草稿。
- **Boundary**：非 Lead 会话（如 `ptc`）、非空白会话、已绑定案件会话及只读 viewer 会话必须在 `conversation.input.placeholder` 的 `select` 中返回 `null`，保留宿主默认提示；文件夹导入（`importFolderForSession`）继续仅通过 `insertText(refLine, span)` 插入工作区相对路径；活跃/已结案件的草稿引导按钮（`Brief`、`WhatIfLab`、`CashflowLab`）及 `GuidePage` / `cafe-payback` 只读标杆预览不受影响。
- **Falsifier**：回滚修复（恢复 `quickstart.tsx` 中的 `setDraft(tr(t, 'intake.draft.noDoc'))` 并移除 `conversation.input.placeholder` 注册）会使永久回归测试产生断言失败红灯。

## 复现

- **已知代码路径复现**：运行 `bash tools/dev/gui.sh --json` 打开空白 Lead 会话，点击幕僚接待台第二张卡「只有一个商业想法」，可见输入框被写入真实可编辑草稿正文而非保持空态 + 浅色 placeholder；空白态下输入框默认 placeholder 仍为宿主工程文案。
- **待补复现**：启动即见含「小老板」正文的现象尚待用户提供截图或精确文本，以定位是浏览器本地草稿恢复还是其他代码路径。

## 本该红的检查

断言面与入口面：`tests/contracts/cockpit-expert-onboarding.spec.ts` 原先断言点击第二张卡后 `setDraft` 写入 `intake.draft.noDoc`，且 `tests/contracts/dsh-client-contracts.spec.ts` 只检验已注册槽位存在于 `SlotMap` 而未断言空白 Lead 必须注册 `conversation.input.placeholder`，导致空白框预填正文与宿主工程 placeholder 回落未标红。

## 修复编组

- 编组: solo
- 不并组: 活跃缺陷池仅有 BUG-1202 一张卡
- 类别: host-contract-assumption
- 第几轮: 4
- 前提证伪: 此前假定空白引导卡只需不自动提交并通过 `setDraft` 写入可编辑草稿，但未对接 DSH 原生 `conversation.input.placeholder` 槽位，导致输入框被预填可编辑正文且空态回落为宿主工程文案。
- 升格: single-owner
- 升格资产: tests/contracts/cockpit-intake-concierge.spec.ts

## 修好判据

- 永久回归: tests/contracts/cockpit-intake-concierge.spec.ts :: BUG-1202: blank Lead registers conversation.input.placeholder and idea card guides via placeholder without calling setDraft
- 边界: 非 Lead / 非空白 / 已绑案件 / 只读 viewer 会话的 `conversation.input.placeholder` `select` 均返回 `null`；文件夹导入继续调用 `insertText`；活跃案件 `WhatIfLab` / `Brief` / `CashflowLab` 草稿引导按钮保持不变。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "BUG-1202: blank Lead registers conversation.input.placeholder and idea card guides via placeholder without calling setDraft" tests/contracts/cockpit-intake-concierge.spec.ts` -> `AssertionError: apply() must register conversation.input.placeholder` (1 failed, 21 skipped)
- 后绿: 同一命令（及全文件 22/22）-> pass
- 变异: `pnpm backlog:prove-red BUG-1202-composer-prefill-not-empty`（反向补丁见下，仅含 `packages/bizsim-pack/src/client/` 生产改动）

```diff
diff --git b/_backlog/bugs/BUG-1202-composer-prefill-not-empty.md a/_backlog/bugs/BUG-1202-composer-prefill-not-empty.md
index 1aa03fda..47a5a9d1 100644
--- b/_backlog/bugs/BUG-1202-composer-prefill-not-empty.md
+++ a/_backlog/bugs/BUG-1202-composer-prefill-not-empty.md
@@ -1,10 +1,10 @@
 ---
-status: 已落修
+status: 调查中
 opened: 2026-12-26
 severity: P1
 source: runtime
-fix: composer-placeholder-no-prefill
-family: host-contract-assumption
+fix: none
+family: none
 ---
 
 # BUG-1202: 空白推演输入框必须为空或仅用浅色 placeholder，不得替用户预填正文
@@ -21,13 +21,9 @@ family: host-contract-assumption
 
 ## 根因
 
-- **Trigger**：打开 DSH 原生输入框的空白 Lead 会话，或在 `QuickstartDock`（`packages/bizsim-pack/src/client/intake/quickstart.tsx`）点击第二张卡「只有一个商业想法」/ "Just a business idea"。
-- **Mechanism**：
-  1. `QuickstartDock` 在点击第二张卡时调用 `props.inputActions?.setDraft?.(tr(t, 'intake.draft.noDoc'))`，向输入框写入真实可编辑正文，而不是保持输入框为空并仅展示浅色占位提示。
-  2. `packages/bizsim-pack/src/client/registration.tsx` 未注册 DSH 原生 `conversation.input.placeholder` chain 槽位（`vendor/dsh/packages/client/ui-conversation/src/client/contract/slots.ts`），导致空白 Lead 输入框回落到 DSH 宿主默认工程文案。
-  3. 经全仓及 `runtime/harness-home/` 检索，BizSim 零处包含「小老板」字面量；DSH 只读 `vendor/dsh/packages/client/ui-conversation/src/client/input/hub.ts`（`readConversationDraft`）会从浏览器 `localStorage` 恢复按会话持久化的草稿，移除空白态 `setDraft` 预填可确保 BizSim 不再播种会跨刷新残留的可编辑草稿。
-- **Boundary**：非 Lead 会话（如 `ptc`）、非空白会话、已绑定案件会话及只读 viewer 会话必须在 `conversation.input.placeholder` 的 `select` 中返回 `null`，保留宿主默认提示；文件夹导入（`importFolderForSession`）继续仅通过 `insertText(refLine, span)` 插入工作区相对路径；活跃/已结案件的草稿引导按钮（`Brief`、`WhatIfLab`、`CashflowLab`）及 `GuidePage` / `cafe-payback` 只读标杆预览不受影响。
-- **Falsifier**：回滚修复（恢复 `quickstart.tsx` 中的 `setDraft(tr(t, 'intake.draft.noDoc'))` 并移除 `conversation.input.placeholder` 注册）会使永久回归测试产生断言失败红灯。
+<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
+     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它；
+     先查 `pnpm openspec:rejected --domain <domain>`，避免修法复活已拒绝路线。 -->
 
 ## 复现
 
@@ -36,354 +32,48 @@ family: host-contract-assumption
 
 ## 本该红的检查
 
-断言面与入口面：`tests/contracts/cockpit-expert-onboarding.spec.ts` 原先断言点击第二张卡后 `setDraft` 写入 `intake.draft.noDoc`，且 `tests/contracts/dsh-client-contracts.spec.ts` 只检验已注册槽位存在于 `SlotMap` 而未断言空白 Lead 必须注册 `conversation.input.placeholder`，导致空白框预填正文与宿主工程 placeholder 回落未标红。
+<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
+     没有就写 `none: this is a new face`。 -->
 
 ## 修复编组
 
-- 编组: solo
-- 不并组: 活跃缺陷池仅有 BUG-1202 一张卡
-- 类别: host-contract-assumption
-- 第几轮: 4
-- 前提证伪: 此前假定空白引导卡只需不自动提交并通过 `setDraft` 写入可编辑草稿，但未对接 DSH 原生 `conversation.input.placeholder` 槽位，导致输入框被预填可编辑正文且空态回落为宿主工程文案。
-- 升格: single-owner
-- 升格资产: tests/contracts/cockpit-intake-concierge.spec.ts
+<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
+     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
+     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
+- 编组: <solo | cluster>
+- 共同契约: <one sentence; cluster only>
+- 同组: <BUG-xxx, ...; cluster only>
+- 不并组: <BUG-yyy: different contract; optional>
+
+<!-- 缺陷类与复发判定（`tools/backlog/defect-class.ts` 校验，`修就绪` 起必填）。
+     `family` 是**与波次无关的机制 slug**（shell-guard-parsegap，不是 round6-shell-guard-parsegap），
+     且必须已登记在 `probes/analyze/defect-families.json` 的 `families` 里。
+     `第几轮` 不许自己猜：`pnpm probe:defect-class --card <card-id>` 读台账给出，声明与台账不符即红。
+     第 2 轮起必须写 `升格`（或 `局部补丁理由`）；第 3 轮起局部补丁直接拒绝。 -->
+- 类别: <family slug>
+- 第几轮: <n>
+- 前提证伪: <required from round 2: the observation that falsifies the previous premise>
+- 升格: <none | input-space-matrix | fault-matrix | pbt | differential-oracle | mutant | single-owner>
+- 升格资产: <path; required unless 升格 is none>
+- 局部补丁理由: <why this round cannot delete the duplicated fact; required when 升格 is none>
 
 ## 修好判据
 
-- 永久回归: tests/contracts/cockpit-intake-concierge.spec.ts :: BUG-1202: blank Lead registers conversation.input.placeholder and idea card guides via placeholder without calling setDraft
-- 边界: 非 Lead / 非空白 / 已绑案件 / 只读 viewer 会话的 `conversation.input.placeholder` `select` 均返回 `null`；文件夹导入继续调用 `insertText`；活跃案件 `WhatIfLab` / `Brief` / `CashflowLab` 草稿引导按钮保持不变。
+<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
+- 永久回归: <file> :: <test title>
 
 ## 红绿证据
 
-- 先红: `pnpm exec vitest run --config vitest.config.ts -t "BUG-1202: blank Lead registers conversation.input.placeholder and idea card guides via placeholder without calling setDraft" tests/contracts/cockpit-intake-concierge.spec.ts` -> `AssertionError: apply() must register conversation.input.placeholder` (1 failed, 21 skipped)
-- 后绿: 同一命令（及全文件 22/22）-> pass
-- 变异: `pnpm backlog:prove-red BUG-1202-composer-prefill-not-empty`（反向补丁见下，仅含 `packages/bizsim-pack/src/client/` 生产改动）
+<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
+- 先红: `pnpm exec vitest run --config vitest.config.ts -t "<test title>" <file>` -> <observed failure>
+- 后绿: 同一命令 -> pass
+- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）
 
 ```diff
-diff --git b/packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts a/packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts
-index c883f147..3df3a212 100644
---- b/packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts
-+++ a/packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts
-@@ -94,8 +94,7 @@ export const EN_INTAKE: Record<string, string> = {
-   'guide.bound3.desc': 'This page shows a static single-store payback walkthrough, not multi-period cash flow or a live case.',
-   'intake.hero.casesLink': 'Cases ({count}) ↗',
-   'intake.hero.pace': 'Pace: {pace}',
--  'intake.placeholder.blank': 'Drop or paste a business plan, or describe your business idea…',
--  'intake.placeholder.idea': 'Describe your business idea: what you plan to build, who buys it, rough budget, and what you want to test…',
-+  'intake.draft.noDoc': 'I have an early business idea without a written plan yet. Here is what I want to evaluate: ',
-   'intake.err.defaultWorkspace': 'Switch to a dedicated BizSim workspace before importing a materials folder.',
-   'intake.err.excel': 'A standalone Excel spreadsheet cannot serve as a business plan; import a folder containing a plan document instead.',
-   'intake.err.legacyOffice': 'Legacy .doc / .ppt binary formats are not supported; save as .docx / .pptx or PDF first.',
-@@ -215,6 +214,9 @@ export const EN_INTAKE: Record<string, string> = {
-   'quickstart.pill.expansion': 'New market expansion',
-   'quickstart.pill.pricing': 'Pricing & unit economics',
-   'quickstart.pill.channel': 'Channel shift stress test',
-+  'quickstart.prompt.expansion': 'Please evaluate new market expansion feasibility and cash-burn guardrails for our business plan (paste or attach BP context below).',
-+  'quickstart.prompt.pricing': 'Please test our pricing tiers, CAC payback, LTV/margin sensitivity, and the key assumptions most likely to flip the decision.',
-+  'quickstart.prompt.channel': 'Please stress-test cash runway, channel ramp timing, and kill criteria if we shift acquisition toward partner channels.',
-   'docActions.menu': 'Actions ▾',
-   'docActions.menuTitle': 'Document actions menu',
-   'docActions.backToBrief': 'Brief',
-diff --git b/packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts a/packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts
-index 01e8dd6f..73c52f93 100644
---- b/packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts
-+++ a/packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts
-@@ -94,8 +94,7 @@ export const ZH_INTAKE: Record<string, string> = {
-   'guide.bound3.desc': '这里只演示静态单店回本推导，不包含多期现金流与正式案件结果。',
-   'intake.hero.casesLink': '历史案件 ({count}) ↗',
-   'intake.hero.pace': '推演节奏：{pace}',
--  'intake.placeholder.blank': '拖入或粘贴商业计划书，或直接说说你的商业想法…',
--  'intake.placeholder.idea': '说说你的商业想法：想做什么、卖给谁、大概投入多少，以及最想验证什么？',
-+  'intake.draft.noDoc': '我有一个商业想法，还没有正式商业计划书。我想评估：',
-   'intake.err.defaultWorkspace': '请先切换到专属商业推演工作区，再导入资料文件夹。',
-   'intake.err.excel': '单张 Excel 表格不能作为独立商业计划书，请改选包含计划书文档的资料文件夹。',
-   'intake.err.legacyOffice': '暂不支持旧版 .doc / .ppt 二进制格式，请先另存为 .docx / .pptx 或 PDF。',
-@@ -215,6 +214,9 @@ export const ZH_INTAKE: Record<string, string> = {
-   'quickstart.pill.expansion': '新市场扩张评估',
-   'quickstart.pill.pricing': '新品定价与毛利测算',
-   'quickstart.pill.channel': '渠道转型与现金流压力测试',
-+  'quickstart.prompt.expansion': '请基于我的商业计划（可直接在此补充或粘贴 BP），做一次新市场扩张可行性与现金流护栏推演。',
-+  'quickstart.prompt.pricing': '请评估当前产品的定价梯度、获客成本回收周期（CAC/LTV）与毛利敏感性，找出最可能改变决策的关键假设。',
-+  'quickstart.prompt.channel': '请模拟从直销转向渠道合伙后的现金流承压情况、关键违约风险与红队翻盘条件。',
-   'docActions.menu': '操作 ▾',
-   'docActions.menuTitle': '文档操作菜单',
-   'docActions.backToBrief': '简报',
-diff --git b/packages/bizsim-pack/src/client/contract/intake-actions.tsx a/packages/bizsim-pack/src/client/contract/intake-actions.tsx
-index 34a3da86..9928e6b5 100644
---- b/packages/bizsim-pack/src/client/contract/intake-actions.tsx
-+++ a/packages/bizsim-pack/src/client/contract/intake-actions.tsx
-@@ -50,10 +50,7 @@ export interface RemoteAgentPresetsLike {
-   } | undefined
- }
- 
--export type ComposerPlaceholderMode = 'default' | 'idea'
--
- const intakeBySession = new Map<string, IntakeState>()
--const composerPlaceholderModeBySession = new Map<string, ComposerPlaceholderMode>()
- let intakeListeners: (() => void)[] = []
- let heroLeadOwner = ''
- let heroLeadState: boolean | null = null
-@@ -73,7 +70,6 @@ function notify(list: readonly (() => void)[]): void {
- export function resetIntakeState(): void {
-   bump(hostDefaultGeneration)
-   intakeBySession.clear()
--  composerPlaceholderModeBySession.clear()
-   intakeListeners = []
-   heroLeadOwner = ''
-   heroLeadState = null
-@@ -193,24 +189,6 @@ export function useIntakeState(sessionId?: string | null): IntakeState | null {
-   return getIntakeState(sessionId)
- }
- 
--export function getComposerPlaceholderMode(sessionId?: string | null): ComposerPlaceholderMode {
--  return sessionId ? (composerPlaceholderModeBySession.get(sessionId) ?? 'default') : 'default'
--}
--
--export function setComposerPlaceholderMode(sessionId: string | null | undefined, mode: ComposerPlaceholderMode): void {
--  if (!sessionId) return
--  const current = composerPlaceholderModeBySession.get(sessionId) ?? 'default'
--  if (current === mode) return
--  if (mode === 'default') composerPlaceholderModeBySession.delete(sessionId)
--  else composerPlaceholderModeBySession.set(sessionId, mode)
--  notify(intakeListeners)
--}
--
--export function useComposerPlaceholderMode(sessionId?: string | null): ComposerPlaceholderMode {
--  useListenerTick(() => intakeListeners, (next) => { intakeListeners = next })
--  return getComposerPlaceholderMode(sessionId)
--}
--
- export function isDshDefaultWorkspacePath(cwd?: string | null): boolean {
-   if (typeof cwd !== 'string' || cwd.trim() === '') return false
-   const parts = cwd.replace(/\\/g, '/').replace(/\/+$/, '').split('/')
-@@ -430,33 +408,6 @@ export function resolveLeadAgentPreset(opts: {
-   return readHostDefaultPreset(remote) === 'lead'
- }
- 
--export function selectBlankLeadPlaceholder(opts: {
--  sessionId: string
--  session?: SessionSummary | null | undefined
--  view?: ProjectionViewState | null | undefined
--  hostDefaultPreset?: string | undefined
--  remote?: RemoteAgentPresetsLike | undefined
--  resolveRemote?: (() => RemoteAgentPresetsLike | undefined) | undefined
--}): string | null {
--  if (!opts.sessionId || !opts.session) return null
--  const allowIntake = canShowBlankIntake({
--    sid: opts.sessionId,
--    propSession: opts.session,
--    hookSession: opts.session,
--    cwd: opts.session.cwd,
--    view: opts.view,
--  })
--  if (!allowIntake) return null
--  const isLead = resolveLeadAgentPreset({
--    propSession: opts.session,
--    hookSession: opts.session,
--    hostDefaultPreset: opts.hostDefaultPreset,
--    remote: opts.remote,
--    resolveRemote: opts.resolveRemote,
--  })
--  return isLead ? opts.sessionId : null
--}
--
- export function useSessionBlankMeta(props: {
-   sessionId?: string | undefined
-   session?: SessionSummary | undefined
-diff --git b/packages/bizsim-pack/src/client/contract/surface.css a/packages/bizsim-pack/src/client/contract/surface.css
-index 8ca73c14..abc831ab 100644
---- b/packages/bizsim-pack/src/client/contract/surface.css
-+++ a/packages/bizsim-pack/src/client/contract/surface.css
-@@ -202,7 +202,6 @@ span:has(> [data-slot="conversation.hero.brand.mark"] [data-bizsim-hero-mark]) +
- .bsim-v7-card:hover:not(:disabled) { border-color: var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
- .bsim-v7-card:focus-visible { outline: 1.5px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
- .bsim-v7-card--primary { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }
--.bsim-v7-card--active { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }
- .bsim-v7-card-title { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600; line-height: 1.35; color: var(--dsw-alias-label-primary); }
- .bsim-v7-card-desc { font-size: 11.5px; line-height: 1.4; color: var(--dsw-alias-label-secondary); }
- .bsim-hero-options { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; max-width: 100%; }
-diff --git b/packages/bizsim-pack/src/client/intake/quickstart.tsx a/packages/bizsim-pack/src/client/intake/quickstart.tsx
-index 75b2b42b..6ccf923a 100644
---- b/packages/bizsim-pack/src/client/intake/quickstart.tsx
-+++ a/packages/bizsim-pack/src/client/intake/quickstart.tsx
-@@ -13,12 +13,10 @@ import {
-   isGatingIngestNotice,
-   resetIntakeState,
-   resolveLeadAgentPreset,
--  setComposerPlaceholderMode,
-   setHeroLeadActive,
-   setIntakeError,
-   setOptionalRemote,
-   setQuickstartGuideActive,
--  useComposerPlaceholderMode,
-   useIntakeState,
-   usePresetViewSubscriptions,
-   useSessionBlankMeta,
-@@ -220,7 +218,6 @@ function renderCueBanner(props: {
-   excelWarn: boolean
-   hasDoc: boolean
-   hasDraft: boolean
--  ideaActive: boolean
- }): ReactElement | null {
-   const { t, intake, sid, isDefaultWs, defaultWsName } = props
-   if (intake && (intake.status === 'picking' || intake.status === 'importing')) {
-@@ -286,27 +283,9 @@ function renderCueBanner(props: {
-   if (props.hasDraft && !props.hasDoc) {
-     return <div className="bsim-intake-cue"><span>{tr(t, 'intake.cue.ideaOnly')}</span></div>
-   }
--  if (!props.hasDraft && !props.hasDoc && props.ideaActive) {
--    return <div className="bsim-intake-cue"><span>{tr(t, 'intake.cue.ideaOnly')}</span></div>
--  }
-   return null
- }
- 
--export function ComposerPlaceholder(props: {
--  t?: Translator | undefined
--  sessionId?: string | undefined
--  matched?: string | undefined
--}): ReactElement {
--  const t: Translator = props.t ?? (k => k)
--  const sid = props.sessionId || props.matched || ''
--  const mode = useComposerPlaceholderMode(sid)
--  return (
--    <span className="bsim-composer-placeholder" data-bizsim-placeholder={mode}>
--      {tr(t, mode === 'idea' ? 'intake.placeholder.idea' : 'intake.placeholder.blank')}
--    </span>
--  )
--}
--
- export function QuickstartDock(props: {
-   t?: Translator | undefined
-   sessionId?: string | undefined
-@@ -345,8 +324,6 @@ export function QuickstartDock(props: {
-     : null
- 
-   const intake = useIntakeState(sid)
--  const placeholderMode = useComposerPlaceholderMode(sid)
--  const ideaActive = placeholderMode === 'idea'
-   const isDefaultWs = isDshDefaultWorkspacePath(cwd)
-   const defaultWsName = useDefaultWorkspaceName(isDefaultWs)
- 
-@@ -422,7 +399,6 @@ export function QuickstartDock(props: {
-     excelWarn,
-     hasDoc: isLead ? hasDoc : false,
-     hasDraft: isLead ? (hasDraft && !RESUME_CASE_DRAFT_RE.test(draft)) : false,
--    ideaActive: isLead ? ideaActive : false,
-   })
- 
-   if (!cueNode && !showEmptyGuide) return null
-@@ -481,9 +457,8 @@ export function QuickstartDock(props: {
-               : null}
-             <button
-               type="button"
--              className={ideaActive ? 'bsim-v7-card bsim-v7-card--active' : 'bsim-v7-card'}
--              aria-pressed={ideaActive}
--              onClick={() => { setComposerPlaceholderMode(sid, ideaActive ? 'default' : 'idea') }}
-+              className="bsim-v7-card"
-+              onClick={() => { props.inputActions?.setDraft?.(tr(t, 'intake.draft.noDoc')) }}
-             >
-               <span className="bsim-v7-card-title">{tr(t, 'intake.v7.ideaTitle')}</span>
-               <span className="bsim-v7-card-desc">{tr(t, 'intake.v7.ideaDesc')}</span>
-diff --git b/packages/bizsim-pack/src/client/registration.tsx a/packages/bizsim-pack/src/client/registration.tsx
-index f7e0cf5e..a0350f18 100644
---- b/packages/bizsim-pack/src/client/registration.tsx
-+++ a/packages/bizsim-pack/src/client/registration.tsx
-@@ -20,19 +20,11 @@ import { openCaseDocument } from './contract/dsh-primitives.tsx'
- import { installHeadlessLocaleSync, mountEnhancements } from './contract/enhancements.tsx'
- import { openCockpitTab } from './contract/format.ts'
- import { BizSimHeroMark } from './contract/helpers.tsx'
--import {
--  ImportFolderEntry,
--  importFolderForSession,
--  resetIntakeState,
--  selectBlankLeadPlaceholder,
--  subscribeHostDefaultPreset,
--  type ImportFolderOptions,
--} from './contract/intake-actions.tsx'
-+import { ImportFolderEntry, importFolderForSession, resetIntakeState, type ImportFolderOptions } from './contract/intake-actions.tsx'
- import { chipNode } from './contract/primitives.tsx'
- import { resetSettings } from './contract/settings.ts'
- import { injectSurfaceStyles } from './contract/shell.tsx'
--import { cwdKey, onStoreData, resetStore, store } from './contract/store.ts'
--import { subscribeViewSessions } from './contract/viewer-lock.ts'
-+import { resetStore } from './contract/store.ts'
- import type { ClientPluginContext } from './contract/types.ts'
- import { Brief } from './decision/brief.tsx'
- import { briefNotReady, isUnreadableBrief } from './decision/brief-not-ready.tsx'
-@@ -40,14 +32,13 @@ import { DecisionView } from './decision/decision-studio.tsx'
- import { renderFullDossier } from './decision/dossier-sections.tsx'
- import { CaseDocActions } from './doc-actions/doc-actions.tsx'
- import { registerExpertToolViews, registerTypedToolViews } from './expert/tool-views.tsx'
--import { ComposerPlaceholder, HeroOptionsEntry, QuickstartDock, resetQuickstartState } from './intake/quickstart.tsx'
-+import { HeroOptionsEntry, QuickstartDock, resetQuickstartState } from './intake/quickstart.tsx'
- import { createGuide, GuideFooter, GuidePage, GUIDE_ID } from './intake/guide.tsx'
- import { ProcessTab } from './process/process.tsx'
- import { SettingsEntry, SettingsTab } from './settings/settings.tsx'
- 
- export function apply(ctx: ClientPluginContext): void {
-   const t = ctx.locale.bind(NS)
--  let tearingDown = false
-   const guide = createGuide(() => (typeof ctx.get === 'function' ? ctx.get('layout') : ctx.layout) as ClientPluginContext['layout'])
-   const workspaces = ctx.workspaces ?? (typeof ctx.get === 'function' ? (ctx.get('workspaces') as ClientPluginContext['workspaces']) : undefined)
-   const openSelected = (workspaceId: string, runPath: string, options?: Record<string, unknown>): Promise<unknown> => (
-@@ -103,7 +94,6 @@ export function apply(ctx: ClientPluginContext): void {
-     const disposeComposerLock = installReadOnlyViewerComposerLock(ctx, t)
-     const disposeLocaleSync = installHeadlessLocaleSync(ctx, localeId)
-     return () => {
--      tearingDown = true
-       if (typeof disposeLocaleSync === 'function') disposeLocaleSync()
-       if (typeof disposeComposerLock === 'function') disposeComposerLock()
-       if (typeof disposeGuard === 'function') disposeGuard()
-@@ -395,45 +385,6 @@ export function apply(ctx: ClientPluginContext): void {
-     ))
-   )), 'bizsim: quickstart dock')
- 
--  ctx.effect(() => ctx.slots.inject('conversation.input.placeholder', () => {
--    const registerPlaceholder = (): (() => void) => ctx.slots.register({
--      name: 'conversation.input.placeholder',
--      priority: -1,
--      locale: NS,
--      select: (owner: { sessionId?: string }) => {
--        const sid = typeof owner.sessionId === 'string' ? owner.sessionId : ''
--        if (!sid) return null
--        const list = ctx.sessions?.list && typeof ctx.sessions.list.getSnapshot === 'function'
--          ? ctx.sessions.list.getSnapshot()
--          : null
--        const session = list?.byId?.[sid] ?? null
--        const key = cwdKey({ sessionId: sid, cwd: session?.cwd }, session?.cwd ?? '')
--        const view = key ? (store[key] ?? null) : null
--        return selectBlankLeadPlaceholder({
--          sessionId: sid,
--          session,
--          view,
--          resolveRemote: resolveHostRemote,
--        })
--      },
--    }, (props: Record<string, unknown>) => <ComposerPlaceholder {...props} t={t} />)
--    let dispose = registerPlaceholder()
--    const refresh = (): void => {
--      if (tearingDown) return
--      dispose()
--      dispose = registerPlaceholder()
--    }
--    const unsubPreset = subscribeHostDefaultPreset(refresh)
--    const unsubView = subscribeViewSessions(refresh)
--    const unsubData = onStoreData(refresh)
--    return () => {
--      unsubData()
--      unsubView()
--      unsubPreset()
--      dispose()
--    }
--  }), 'bizsim: composer placeholder')
--
-   registerExpertToolViews(ctx, { ns: NS, t, openResource, openDocument })
-   registerTypedToolViews(ctx, { ns: NS, t })
+<reverse patch of the fix; must apply to HEAD>
 ```
 
 ## 修复关联
 
-- fix change: `composer-placeholder-no-prefill`（commit `710c75f6`）
-- 落地路径: `packages/bizsim-pack/src/client/contract/intake-actions.tsx`、`packages/bizsim-pack/src/client/intake/quickstart.tsx`、`packages/bizsim-pack/src/client/registration.tsx`、`packages/bizsim-pack/src/client/contract/surface.css`、`packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`、`packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`
-- 回归测试: `tests/contracts/cockpit-intake-concierge.spec.ts`、`tests/contracts/cockpit-expert-onboarding.spec.ts`、`tests/contracts/cockpit-client.spec.ts`、`tests/contracts/dsh-whole-client-intake-expert.vitest.ts`、`docs/reference/spec-trace.md`
-- 已扫过并有意保留的同类位置: `ImportFolderEntry`（文件夹导入继续经 `insertText` 插入相对路径）；活跃/已结案件 `Brief` / `WhatIfLab` / `CashflowLab` 显式草稿按钮；DSH 只读 `vendor/dsh/packages/client/ui-conversation/src/client/input/hub.ts`（不改 vendor）
+<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
+     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
diff --git b/docs/reference/spec-trace.md a/docs/reference/spec-trace.md
index bbbd18c7..88d9cd51 100644
--- b/docs/reference/spec-trace.md
+++ a/docs/reference/spec-trace.md
@@ -91,7 +91,7 @@ block instead of scanning the whole table.
 | cockpit/workspace-ui | Cases hub lists, groups, previews, and opens cases read-only | `tests/contracts/cockpit-cases-client.spec.ts` :: CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale |
 | cockpit/workspace-ui | Case session binding, viewer retirement, and new-case entry stay isolated | `tests/contracts/cockpit-cases-client.spec.ts` :: clicking New session after Cases view open does not reuse run-bound blank viewer |
 | cockpit/workspace-ui | Client tracks sync freshness, watches case state files, and derives uniform three-axis situations | `tests/contracts/situation-engine.spec.ts` :: deriveCaseSituation maps every stage, owner, and fault axis deterministically and freezes actions when sync_stale or disconnected |
-| cockpit/workspace-ui | Blank Lead Quickstart dock and case document actions stay scoped and draft-only | `tests/contracts/cockpit-expert-onboarding.spec.ts` :: QuickstartDock enforces 4-guard isolation (Lead/default Lead, blank, no case, empty draft) and guides via placeholder without prefilling draft |
+| cockpit/workspace-ui | Blank Lead Quickstart dock and case document actions stay scoped and draft-only | `tests/contracts/cockpit-expert-onboarding.spec.ts` :: QuickstartDock enforces 4-guard isolation (Lead/default Lead, blank, no case, empty draft) and only sets draft |
 | platform/deployment | Setup validates the profile and records an installed deployment | `tests/cli/setup.e2e.ts` :: setup records a deployment and leaves the profile patch byte-identical |
 | platform/deployment | Doctor reports environment readiness and data inventory | `tests/cli/setup.e2e.ts` :: doctor passes a clean setup and fails a missing pack or a one-of-two conflict |
 | platform/deployment | Case creation writes atomically under the workspace run set | `tests/cli/case-creation.e2e.ts` :: init refuses an invalid slug before it creates a run set |
diff --git b/packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts a/packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts
index c883f147..3df3a212 100644
--- b/packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts
+++ a/packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts
@@ -94,8 +94,7 @@ export const EN_INTAKE: Record<string, string> = {
   'guide.bound3.desc': 'This page shows a static single-store payback walkthrough, not multi-period cash flow or a live case.',
   'intake.hero.casesLink': 'Cases ({count}) ↗',
   'intake.hero.pace': 'Pace: {pace}',
-  'intake.placeholder.blank': 'Drop or paste a business plan, or describe your business idea…',
-  'intake.placeholder.idea': 'Describe your business idea: what you plan to build, who buys it, rough budget, and what you want to test…',
+  'intake.draft.noDoc': 'I have an early business idea without a written plan yet. Here is what I want to evaluate: ',
   'intake.err.defaultWorkspace': 'Switch to a dedicated BizSim workspace before importing a materials folder.',
   'intake.err.excel': 'A standalone Excel spreadsheet cannot serve as a business plan; import a folder containing a plan document instead.',
   'intake.err.legacyOffice': 'Legacy .doc / .ppt binary formats are not supported; save as .docx / .pptx or PDF first.',
@@ -215,6 +214,9 @@ export const EN_INTAKE: Record<string, string> = {
   'quickstart.pill.expansion': 'New market expansion',
   'quickstart.pill.pricing': 'Pricing & unit economics',
   'quickstart.pill.channel': 'Channel shift stress test',
+  'quickstart.prompt.expansion': 'Please evaluate new market expansion feasibility and cash-burn guardrails for our business plan (paste or attach BP context below).',
+  'quickstart.prompt.pricing': 'Please test our pricing tiers, CAC payback, LTV/margin sensitivity, and the key assumptions most likely to flip the decision.',
+  'quickstart.prompt.channel': 'Please stress-test cash runway, channel ramp timing, and kill criteria if we shift acquisition toward partner channels.',
   'docActions.menu': 'Actions ▾',
   'docActions.menuTitle': 'Document actions menu',
   'docActions.backToBrief': 'Brief',
diff --git b/packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts a/packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts
index 01e8dd6f..73c52f93 100644
--- b/packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts
+++ a/packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts
@@ -94,8 +94,7 @@ export const ZH_INTAKE: Record<string, string> = {
   'guide.bound3.desc': '这里只演示静态单店回本推导，不包含多期现金流与正式案件结果。',
   'intake.hero.casesLink': '历史案件 ({count}) ↗',
   'intake.hero.pace': '推演节奏：{pace}',
-  'intake.placeholder.blank': '拖入或粘贴商业计划书，或直接说说你的商业想法…',
-  'intake.placeholder.idea': '说说你的商业想法：想做什么、卖给谁、大概投入多少，以及最想验证什么？',
+  'intake.draft.noDoc': '我有一个商业想法，还没有正式商业计划书。我想评估：',
   'intake.err.defaultWorkspace': '请先切换到专属商业推演工作区，再导入资料文件夹。',
   'intake.err.excel': '单张 Excel 表格不能作为独立商业计划书，请改选包含计划书文档的资料文件夹。',
   'intake.err.legacyOffice': '暂不支持旧版 .doc / .ppt 二进制格式，请先另存为 .docx / .pptx 或 PDF。',
@@ -215,6 +214,9 @@ export const ZH_INTAKE: Record<string, string> = {
   'quickstart.pill.expansion': '新市场扩张评估',
   'quickstart.pill.pricing': '新品定价与毛利测算',
   'quickstart.pill.channel': '渠道转型与现金流压力测试',
+  'quickstart.prompt.expansion': '请基于我的商业计划（可直接在此补充或粘贴 BP），做一次新市场扩张可行性与现金流护栏推演。',
+  'quickstart.prompt.pricing': '请评估当前产品的定价梯度、获客成本回收周期（CAC/LTV）与毛利敏感性，找出最可能改变决策的关键假设。',
+  'quickstart.prompt.channel': '请模拟从直销转向渠道合伙后的现金流承压情况、关键违约风险与红队翻盘条件。',
   'docActions.menu': '操作 ▾',
   'docActions.menuTitle': '文档操作菜单',
   'docActions.backToBrief': '简报',
diff --git b/packages/bizsim-pack/src/client/contract/intake-actions.tsx a/packages/bizsim-pack/src/client/contract/intake-actions.tsx
index 34a3da86..9928e6b5 100644
--- b/packages/bizsim-pack/src/client/contract/intake-actions.tsx
+++ a/packages/bizsim-pack/src/client/contract/intake-actions.tsx
@@ -50,10 +50,7 @@ export interface RemoteAgentPresetsLike {
   } | undefined
 }
 
-export type ComposerPlaceholderMode = 'default' | 'idea'
-
 const intakeBySession = new Map<string, IntakeState>()
-const composerPlaceholderModeBySession = new Map<string, ComposerPlaceholderMode>()
 let intakeListeners: (() => void)[] = []
 let heroLeadOwner = ''
 let heroLeadState: boolean | null = null
@@ -73,7 +70,6 @@ function notify(list: readonly (() => void)[]): void {
 export function resetIntakeState(): void {
   bump(hostDefaultGeneration)
   intakeBySession.clear()
-  composerPlaceholderModeBySession.clear()
   intakeListeners = []
   heroLeadOwner = ''
   heroLeadState = null
@@ -193,24 +189,6 @@ export function useIntakeState(sessionId?: string | null): IntakeState | null {
   return getIntakeState(sessionId)
 }
 
-export function getComposerPlaceholderMode(sessionId?: string | null): ComposerPlaceholderMode {
-  return sessionId ? (composerPlaceholderModeBySession.get(sessionId) ?? 'default') : 'default'
-}
-
-export function setComposerPlaceholderMode(sessionId: string | null | undefined, mode: ComposerPlaceholderMode): void {
-  if (!sessionId) return
-  const current = composerPlaceholderModeBySession.get(sessionId) ?? 'default'
-  if (current === mode) return
-  if (mode === 'default') composerPlaceholderModeBySession.delete(sessionId)
-  else composerPlaceholderModeBySession.set(sessionId, mode)
-  notify(intakeListeners)
-}
-
-export function useComposerPlaceholderMode(sessionId?: string | null): ComposerPlaceholderMode {
-  useListenerTick(() => intakeListeners, (next) => { intakeListeners = next })
-  return getComposerPlaceholderMode(sessionId)
-}
-
 export function isDshDefaultWorkspacePath(cwd?: string | null): boolean {
   if (typeof cwd !== 'string' || cwd.trim() === '') return false
   const parts = cwd.replace(/\\/g, '/').replace(/\/+$/, '').split('/')
@@ -430,33 +408,6 @@ export function resolveLeadAgentPreset(opts: {
   return readHostDefaultPreset(remote) === 'lead'
 }
 
-export function selectBlankLeadPlaceholder(opts: {
-  sessionId: string
-  session?: SessionSummary | null | undefined
-  view?: ProjectionViewState | null | undefined
-  hostDefaultPreset?: string | undefined
-  remote?: RemoteAgentPresetsLike | undefined
-  resolveRemote?: (() => RemoteAgentPresetsLike | undefined) | undefined
-}): string | null {
-  if (!opts.sessionId || !opts.session) return null
-  const allowIntake = canShowBlankIntake({
-    sid: opts.sessionId,
-    propSession: opts.session,
-    hookSession: opts.session,
-    cwd: opts.session.cwd,
-    view: opts.view,
-  })
-  if (!allowIntake) return null
-  const isLead = resolveLeadAgentPreset({
-    propSession: opts.session,
-    hookSession: opts.session,
-    hostDefaultPreset: opts.hostDefaultPreset,
-    remote: opts.remote,
-    resolveRemote: opts.resolveRemote,
-  })
-  return isLead ? opts.sessionId : null
-}
-
 export function useSessionBlankMeta(props: {
   sessionId?: string | undefined
   session?: SessionSummary | undefined
diff --git b/packages/bizsim-pack/src/client/contract/surface.css a/packages/bizsim-pack/src/client/contract/surface.css
index 8ca73c14..abc831ab 100644
--- b/packages/bizsim-pack/src/client/contract/surface.css
+++ a/packages/bizsim-pack/src/client/contract/surface.css
@@ -202,7 +202,6 @@ span:has(> [data-slot="conversation.hero.brand.mark"] [data-bizsim-hero-mark]) +
 .bsim-v7-card:hover:not(:disabled) { border-color: var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
 .bsim-v7-card:focus-visible { outline: 1.5px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
 .bsim-v7-card--primary { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }
-.bsim-v7-card--active { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }
 .bsim-v7-card-title { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600; line-height: 1.35; color: var(--dsw-alias-label-primary); }
 .bsim-v7-card-desc { font-size: 11.5px; line-height: 1.4; color: var(--dsw-alias-label-secondary); }
 .bsim-hero-options { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; max-width: 100%; }
diff --git b/packages/bizsim-pack/src/client/intake/quickstart.tsx a/packages/bizsim-pack/src/client/intake/quickstart.tsx
index 75b2b42b..6ccf923a 100644
--- b/packages/bizsim-pack/src/client/intake/quickstart.tsx
+++ a/packages/bizsim-pack/src/client/intake/quickstart.tsx
@@ -13,12 +13,10 @@ import {
   isGatingIngestNotice,
   resetIntakeState,
   resolveLeadAgentPreset,
-  setComposerPlaceholderMode,
   setHeroLeadActive,
   setIntakeError,
   setOptionalRemote,
   setQuickstartGuideActive,
-  useComposerPlaceholderMode,
   useIntakeState,
   usePresetViewSubscriptions,
   useSessionBlankMeta,
@@ -220,7 +218,6 @@ function renderCueBanner(props: {
   excelWarn: boolean
   hasDoc: boolean
   hasDraft: boolean
-  ideaActive: boolean
 }): ReactElement | null {
   const { t, intake, sid, isDefaultWs, defaultWsName } = props
   if (intake && (intake.status === 'picking' || intake.status === 'importing')) {
@@ -286,27 +283,9 @@ function renderCueBanner(props: {
   if (props.hasDraft && !props.hasDoc) {
     return <div className="bsim-intake-cue"><span>{tr(t, 'intake.cue.ideaOnly')}</span></div>
   }
-  if (!props.hasDraft && !props.hasDoc && props.ideaActive) {
-    return <div className="bsim-intake-cue"><span>{tr(t, 'intake.cue.ideaOnly')}</span></div>
-  }
   return null
 }
 
-export function ComposerPlaceholder(props: {
-  t?: Translator | undefined
-  sessionId?: string | undefined
-  matched?: string | undefined
-}): ReactElement {
-  const t: Translator = props.t ?? (k => k)
-  const sid = props.sessionId || props.matched || ''
-  const mode = useComposerPlaceholderMode(sid)
-  return (
-    <span className="bsim-composer-placeholder" data-bizsim-placeholder={mode}>
-      {tr(t, mode === 'idea' ? 'intake.placeholder.idea' : 'intake.placeholder.blank')}
-    </span>
-  )
-}
-
 export function QuickstartDock(props: {
   t?: Translator | undefined
   sessionId?: string | undefined
@@ -345,8 +324,6 @@ export function QuickstartDock(props: {
     : null
 
   const intake = useIntakeState(sid)
-  const placeholderMode = useComposerPlaceholderMode(sid)
-  const ideaActive = placeholderMode === 'idea'
   const isDefaultWs = isDshDefaultWorkspacePath(cwd)
   const defaultWsName = useDefaultWorkspaceName(isDefaultWs)
 
@@ -422,7 +399,6 @@ export function QuickstartDock(props: {
     excelWarn,
     hasDoc: isLead ? hasDoc : false,
     hasDraft: isLead ? (hasDraft && !RESUME_CASE_DRAFT_RE.test(draft)) : false,
-    ideaActive: isLead ? ideaActive : false,
   })
 
   if (!cueNode && !showEmptyGuide) return null
@@ -481,9 +457,8 @@ export function QuickstartDock(props: {
               : null}
             <button
               type="button"
-              className={ideaActive ? 'bsim-v7-card bsim-v7-card--active' : 'bsim-v7-card'}
-              aria-pressed={ideaActive}
-              onClick={() => { setComposerPlaceholderMode(sid, ideaActive ? 'default' : 'idea') }}
+              className="bsim-v7-card"
+              onClick={() => { props.inputActions?.setDraft?.(tr(t, 'intake.draft.noDoc')) }}
             >
               <span className="bsim-v7-card-title">{tr(t, 'intake.v7.ideaTitle')}</span>
               <span className="bsim-v7-card-desc">{tr(t, 'intake.v7.ideaDesc')}</span>
diff --git b/packages/bizsim-pack/src/client/registration.tsx a/packages/bizsim-pack/src/client/registration.tsx
index f7e0cf5e..a0350f18 100644
--- b/packages/bizsim-pack/src/client/registration.tsx
+++ a/packages/bizsim-pack/src/client/registration.tsx
@@ -20,19 +20,11 @@ import { openCaseDocument } from './contract/dsh-primitives.tsx'
 import { installHeadlessLocaleSync, mountEnhancements } from './contract/enhancements.tsx'
 import { openCockpitTab } from './contract/format.ts'
 import { BizSimHeroMark } from './contract/helpers.tsx'
-import {
-  ImportFolderEntry,
-  importFolderForSession,
-  resetIntakeState,
-  selectBlankLeadPlaceholder,
-  subscribeHostDefaultPreset,
-  type ImportFolderOptions,
-} from './contract/intake-actions.tsx'
+import { ImportFolderEntry, importFolderForSession, resetIntakeState, type ImportFolderOptions } from './contract/intake-actions.tsx'
 import { chipNode } from './contract/primitives.tsx'
 import { resetSettings } from './contract/settings.ts'
 import { injectSurfaceStyles } from './contract/shell.tsx'
-import { cwdKey, onStoreData, resetStore, store } from './contract/store.ts'
-import { subscribeViewSessions } from './contract/viewer-lock.ts'
+import { resetStore } from './contract/store.ts'
 import type { ClientPluginContext } from './contract/types.ts'
 import { Brief } from './decision/brief.tsx'
 import { briefNotReady, isUnreadableBrief } from './decision/brief-not-ready.tsx'
@@ -40,14 +32,13 @@ import { DecisionView } from './decision/decision-studio.tsx'
 import { renderFullDossier } from './decision/dossier-sections.tsx'
 import { CaseDocActions } from './doc-actions/doc-actions.tsx'
 import { registerExpertToolViews, registerTypedToolViews } from './expert/tool-views.tsx'
-import { ComposerPlaceholder, HeroOptionsEntry, QuickstartDock, resetQuickstartState } from './intake/quickstart.tsx'
+import { HeroOptionsEntry, QuickstartDock, resetQuickstartState } from './intake/quickstart.tsx'
 import { createGuide, GuideFooter, GuidePage, GUIDE_ID } from './intake/guide.tsx'
 import { ProcessTab } from './process/process.tsx'
 import { SettingsEntry, SettingsTab } from './settings/settings.tsx'
 
 export function apply(ctx: ClientPluginContext): void {
   const t = ctx.locale.bind(NS)
-  let tearingDown = false
   const guide = createGuide(() => (typeof ctx.get === 'function' ? ctx.get('layout') : ctx.layout) as ClientPluginContext['layout'])
   const workspaces = ctx.workspaces ?? (typeof ctx.get === 'function' ? (ctx.get('workspaces') as ClientPluginContext['workspaces']) : undefined)
   const openSelected = (workspaceId: string, runPath: string, options?: Record<string, unknown>): Promise<unknown> => (
@@ -103,7 +94,6 @@ export function apply(ctx: ClientPluginContext): void {
     const disposeComposerLock = installReadOnlyViewerComposerLock(ctx, t)
     const disposeLocaleSync = installHeadlessLocaleSync(ctx, localeId)
     return () => {
-      tearingDown = true
       if (typeof disposeLocaleSync === 'function') disposeLocaleSync()
       if (typeof disposeComposerLock === 'function') disposeComposerLock()
       if (typeof disposeGuard === 'function') disposeGuard()
@@ -395,45 +385,6 @@ export function apply(ctx: ClientPluginContext): void {
     ))
   )), 'bizsim: quickstart dock')
 
-  ctx.effect(() => ctx.slots.inject('conversation.input.placeholder', () => {
-    const registerPlaceholder = (): (() => void) => ctx.slots.register({
-      name: 'conversation.input.placeholder',
-      priority: -1,
-      locale: NS,
-      select: (owner: { sessionId?: string }) => {
-        const sid = typeof owner.sessionId === 'string' ? owner.sessionId : ''
-        if (!sid) return null
-        const list = ctx.sessions?.list && typeof ctx.sessions.list.getSnapshot === 'function'
-          ? ctx.sessions.list.getSnapshot()
-          : null
-        const session = list?.byId?.[sid] ?? null
-        const key = cwdKey({ sessionId: sid, cwd: session?.cwd }, session?.cwd ?? '')
-        const view = key ? (store[key] ?? null) : null
-        return selectBlankLeadPlaceholder({
-          sessionId: sid,
-          session,
-          view,
-          resolveRemote: resolveHostRemote,
-        })
-      },
-    }, (props: Record<string, unknown>) => <ComposerPlaceholder {...props} t={t} />)
-    let dispose = registerPlaceholder()
-    const refresh = (): void => {
-      if (tearingDown) return
-      dispose()
-      dispose = registerPlaceholder()
-    }
-    const unsubPreset = subscribeHostDefaultPreset(refresh)
-    const unsubView = subscribeViewSessions(refresh)
-    const unsubData = onStoreData(refresh)
-    return () => {
-      unsubData()
-      unsubView()
-      unsubPreset()
-      dispose()
-    }
-  }), 'bizsim: composer placeholder')
-
   registerExpertToolViews(ctx, { ns: NS, t, openResource, openDocument })
   registerTypedToolViews(ctx, { ns: NS, t })
 
```

## 修复关联

- fix change: `composer-placeholder-no-prefill`（commit `710c75f6`）
- 落地路径: `packages/bizsim-pack/src/client/contract/intake-actions.tsx`、`packages/bizsim-pack/src/client/intake/quickstart.tsx`、`packages/bizsim-pack/src/client/registration.tsx`、`packages/bizsim-pack/src/client/contract/surface.css`、`packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`、`packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`
- 回归测试: `tests/contracts/cockpit-intake-concierge.spec.ts`、`tests/contracts/cockpit-expert-onboarding.spec.ts`、`tests/contracts/cockpit-client.spec.ts`、`tests/contracts/dsh-whole-client-intake-expert.vitest.ts`、`docs/reference/spec-trace.md`
- 已扫过并有意保留的同类位置: `ImportFolderEntry`（文件夹导入继续经 `insertText` 插入相对路径）；活跃/已结案件 `Brief` / `WhatIfLab` / `CashflowLab` 显式草稿按钮；DSH 只读 `vendor/dsh/packages/client/ui-conversation/src/client/input/hub.ts`（不改 vendor）
