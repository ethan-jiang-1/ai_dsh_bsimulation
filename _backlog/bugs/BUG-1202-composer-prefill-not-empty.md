---
status: 修就绪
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

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `pnpm exec vitest run --config vitest.config.ts -t "<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
