---
status: 调查中
opened: 2026-12-26
severity: P1
source: runtime
fix: none
family: none
---

# BUG-1202: 空白推演输入框必须为空或仅用浅色 placeholder，不得替用户预填正文

## 症状

- **期望**：空白推演会话的输入框必须为空；若需提示用户怎么写，只能通过浅色 `placeholder`（DSH 原生 `conversation.input.placeholder` 槽位）给出非交互式暗示，不得替用户向输入框写入真实可编辑正文，更不应出现「小老板」等替用户拟定的文本。对照契约：`openspec/specs/cockpit/workspace-ui/spec.md`（Blank Lead Quickstart dock & native composer）与 `vendor/dsh/packages/client/ui-conversation/src/client/contract/slots.ts`（`conversation.input.placeholder`）。
- **实际（2026-12-26 运行态用户报障）**：
  1. 用户打开 `http://127.0.0.1:3132` 后反馈输入框并非空态/浅色提示，而是直接存在已写入内容（且反馈包含「小老板」字样，疑似启动时已在框内）。
  2. 代码初查已确认的同源问题：
     - `packages/bizsim-pack/src/client/intake/quickstart.tsx` 第二张卡「只有一个商业想法」点击时调用 `props.inputActions?.setDraft?.(tr(t, 'intake.draft.noDoc'))`，向输入框直接填入真实正文 `'我有一个商业想法，还没有正式商业计划书。我想评估：'`（`packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts` / `dictionaries-en-intake.ts`）。
     - BizSim 客户端未注册 `conversation.input.placeholder` 槽位，空输入框的浅色提示仍回落为 DSH 宿主默认工程文案（`描述你想要构建的内容，/ 调用指令，@ 文件或对话`）。
  3. 待确认点：全仓检索（`packages/`、`tools/`、`probes/`、`checks/`、`tests/`、`docs/`、`openspec/`、`_backlog/`）及磁盘 `runtime/harness-home/storages/session_projcache/sessions/session-97574778-55d1-4fa5-9fe2-0c28022b512f.json`（`turnOutline.draft === ""`）均未搜到「小老板」字面量；需结合用户截图/实际框内文案，排查浏览器 `localStorage` 草稿持久化残留（`vendor/dsh/packages/client/ui-conversation/src/client/draft.ts`）或其它注入路径。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它；
     先查 `pnpm openspec:rejected --domain <domain>`，避免修法复活已拒绝路线。 -->

## 复现

- **已知代码路径复现**：运行 `bash tools/dev/gui.sh --json` 打开空白 Lead 会话，点击幕僚接待台第二张卡「只有一个商业想法」，可见输入框被写入真实可编辑草稿正文而非保持空态 + 浅色 placeholder；空白态下输入框默认 placeholder 仍为宿主工程文案。
- **待补复现**：启动即见含「小老板」正文的现象尚待用户提供截图或精确文本，以定位是浏览器本地草稿恢复还是其他代码路径。

## 本该红的检查

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

<!-- 缺陷类与复发判定（`tools/backlog/defect-class.ts` 校验，`修就绪` 起必填）。
     `family` 是**与波次无关的机制 slug**（shell-guard-parsegap，不是 round6-shell-guard-parsegap），
     且必须已登记在 `probes/analyze/defect-families.json` 的 `families` 里。
     `第几轮` 不许自己猜：`pnpm probe:defect-class --card <card-id>` 读台账给出，声明与台账不符即红。
     第 2 轮起必须写 `升格`（或 `局部补丁理由`）；第 3 轮起局部补丁直接拒绝。 -->
- 类别: <family slug>
- 第几轮: <n>
- 前提证伪: <required from round 2: the observation that falsifies the previous premise>
- 升格: <none | input-space-matrix | fault-matrix | pbt | differential-oracle | mutant | single-owner>
- 升格资产: <path; required unless 升格 is none>
- 局部补丁理由: <why this round cannot delete the duplicated fact; required when 升格 is none>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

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
