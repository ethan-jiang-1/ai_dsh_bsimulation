---
status: 已结
opened: 2026-11-27
type: Task
review: agent
reviewed: 2026-11-26
reviewer: agent
review_note: All 11 audit bugs (BUG-281..BUG-291) fixed, proved RED->GREEN, and archived; AC1: openspec/changes/archive/2026-11-27-cockpit-responsive-layout-polish/tasks.md; AC2: tests/checks/e2e/probes-ia.test.mjs
---

# Issue: 全量 UX/UI 端到端走查与缺陷排查计划

> 前置交付：[2026-11-26-cockpit-native-ux-elevation](../_archive/issues/2026-11-26-cockpit-native-ux-elevation.md)（已完成 3 个 OpenSpec 变更的架构与视觉跃升）。
> 缺陷立案与分诊规范：[bugs/README](../bugs/README.md) + [bug-fix 方法](../methods/bug-fix.md)。

## 问题与期望结果

BizSim Web 驾驶舱刚完成一轮三段式 DSH 原生 UI/UX 重构（视觉令牌与 `ui-primitives` 适配、左栏全宽 `Cases` Master-Detail + 右栏合一 `BizSim` `SegmentedTabs`、对话流常驻感知槽位 + 原生命令/快捷键/一次性自动展开 + 文件变更实时刷新），但目前存在两个明显的验证盲区：

1. **现有实页探针落后于最新信息架构**：[journey.mjs](../../probes/e2e/journey.mjs) 与 [cockpit-shot.mjs](../../probes/e2e/cockpit-shot.mjs) 仍按 Change 2 之前的「右栏四 Tab」选择器编写（尝试点击右栏 guide 的 `案件` / `推演过程` / `推演设置`），无法跑通最新 UI；[dom-replay.mjs](../../probes/e2e/dom-replay.mjs) 也只覆盖 `Decision` 与 `SettingsEntry`，未覆盖左栏 `Cases`、右栏 `SegmentedTabs`、`Process`、5 个常驻感知条及暗色主题矩阵。
2. **人工无法系统走查全量状态组合**：端到端链路跨越多工作区、10+ 种案件生命周期状态、双主题（浅/深）、双语（`zh`/`en`）、多视口宽度（1440 / 1280 / 960 / 390）、原生分屏预览/降级、键盘交互、非 BizSim 会话静默、以及真实模型回合推进（H0 → 简报/H1/H2 → `FINAL`）。仅靠手工点击极易漏测边界状态、竞态与样式割裂。

**期望结果**：建立并执行一套**分层、全覆盖、可重复**的自动化 + 实机浏览器 UX/UI 走查方案（在 `DSH_HOME=runtime/harness-home` 隔离环境下运行，绝不触碰 `~/.dsh` 与端口 `3080`），逐面、逐状态、逐交互走完整个前端与宿主联动路径，**边走查边取证，每发现一个真实问题即通过 `pnpm backlog:new bug` 独立立卡**，最终形成完整缺陷清单与通过面台账。

## 当前情况

- 契约层（[openspec/specs/cockpit/spec.md](../../openspec/specs/cockpit/spec.md)）与静态/单元测试（`cockpit-client.spec.mjs`、`cockpit-surface.spec.mjs`、`cockpit-documents.spec.mjs`、`cockpit-shell.spec.mjs`、`cockpit-settings-client.spec.mjs`）已绿，但多为 Node 侧契约挂载或局部 DOM 快照。
- 实页探针现状（源码已核验）：
  - [dsh-page.mjs](../../probes/e2e/dsh-page.mjs) + [page-replay.mjs](../../probes/e2e/page-replay.mjs)：已在 Change 2/3 同步更新，可验证真实 DSH 页上的 `Decision` 与 `Start` 入口，但仅覆盖单一正常已绑定案件的片段；
  - [journey.mjs](../../probes/e2e/journey.mjs)：覆盖 `J1..J19` 全状态（closed / blocked / reviewed / legacy / not-ready / malformed / symlink / run-set refusal / no-case / quick-review / settings write / corrupt settings / malformed card / current run），但选择器已过时且未覆盖新 UX 特性；
  - [cockpit-shot.mjs](../../probes/e2e/cockpit-shot.mjs)：仍用 `--view cases|process` 去点右栏 guide；
  - [session.mjs](../../probes/e2e/session.mjs) & [decision-signedin.mjs](../../probes/e2e/decision-signedin.mjs)：可驱动真实模型回合，但尚无面向新 UX（自动展开、顶栏胶囊、输入进度条、回合交付卡、左栏悬停预览、H0 建案后界面即时出现）的端到端验收脚本。

## 未决问题

1. 已按用户要求坚持「只走查取证、不私自改产品或探针代码」原则；现有探针适配缺口已分别立卡为 [BUG-290](../bugs/BUG-290-e2e-probes-stale-four-tab-ia.md) 与 [BUG-291](../bugs/BUG-291-dom-replay-en-stale-nogo-copy.md)。
2. 全量走查已覆盖 D1–D7 及真实模型 H0 → 建案 → 绑定实时同步链路，现存 11 张 `BUG-*` 卡按影响面等待分诊后逐批入池 `openspec:new` 修复。

## 走查执行台账（Wave 1–4 实测结果）

> 隔离运行目录：`runtime/e2e/audit/`（本地 gitignored，未触碰 `~/.dsh`、全局插件、`vendor/dsh` 与端口 `3080`）。

### 1. 已验证通过面（PASS）

- **D1 视觉令牌、双色与双语矩阵**：
  - `node probes/e2e/dom-replay.mjs --locale zh` 通过（296 条字典零键泄露）；
  - Wave 1 无模型 12 组合 DOM 矩阵（`runtime/e2e/audit/wave1/matrix-report.json`）在 `zh`/`en` × `light`/`dark` 下 `No-go`/`Conditional go`/`Go` 颜色对比、相对时间、零键泄露正常；
  - `Wave 3d` 在 DSH 真实 `en` 宿主模式下验证 `document.documentElement.lang === 'en'` 且 `Cases` 主列表含 `0` 条中文泄漏（`runtime/e2e/audit/wave3d/01-en-cases-light.png`）。
- **D2 首屏品牌、Start 页与 `Cases` 过滤搜索**：
  - 左栏 `sidebar.brand.*` 与空白页 `conversation.hero.brand.mark` 罗盘品牌正常，右侧 Start 页仅 1 张带定制罗盘的 `BizSim` 卡片且副标题显示正常（`runtime/e2e/audit/wave2/01-boot-start-dark.png`、`01-boot-start-light.png`）；
  - 既有已打包入口 `dsh-page.mjs` 在独立 `bizsim` profile 下 9/9 checks PASS；
  - `Cases` 分组（`待你决定` / `进行中` / `已关闭`）、`非案件工作区` 计数、状态胶囊筛选、关键词搜索与零匹配空态均正常（`runtime/e2e/audit/wave3c/03b-en-cases-zero-filter.png`）。
- **D3 / D4 右栏合一 `BizSim`、`Process`、`Run settings` 与原生文档分屏**：
  - 右栏 `SegmentedTabs`（`简报` / `过程` / `推演设置`）、深链跳转、`Process` 8 阶段圆点（含 `返工`/`已关闭并交付`/`legacy` 徽标与折叠 `技术明细`）、`custom` 空文本提交拦截均通过；
  - 活跃会话 `DeliverableTurnCard` 点击「分屏预览 FINAL」在真实 DSH 宿主中正确拉起 `ui-sidebar-documentpreview` 分屏（`runtime/e2e/audit/wave3/03-live-final-preview.png`）。
- **D5 / D6 常驻感知、快捷交互、真模型 H0 与实时事件同步**：
  - 顶栏 `SessionHeaderChip` + `MenuSurface` 速览弹窗、Composer `SettingsEntry` 与快速档位弹窗、`/bizsim` & `/pace` 命令面板、`Cmd+Opt+Shift+J` 快捷键重开与手动收起尊重、真实模型 H0 `ask_user_question` 确认后自动建案 `case-nordic-desk` 并实时同步顶栏/进度条均实测通过；
  - `Plain Non-BizSim` 普通会话在真实 LLM 回合后，5 个感知槽位全静默且右侧栏维持收起（`runtime/e2e/audit/wave3c/02-live-plain-silence.png`）；
  - `workspaceFiles.changes` 与 `connection/reset` 触发投影实时刷新（`runtime/e2e/audit/wave3/report.json` `W3-07`），全程零浏览器未捕获异常（`exceptions: []`）。

### 2. 已立案缺陷清单（11 张 `BUG-*`）

| 编号 | 级别 | 维度 | 核心问题摘要 |
|---|---|---|---|
| [BUG-281](../_archive/bugs/BUG-281-cases-open-lands-on-blank-hero-without-auto-open.md) | P1 | D2 / D5 | 从 `Cases` 点击「打开」落入「选择工作区 / 未分组」空白 Hero，未挂载顶栏胶囊、`决策`页，且 `useOneShotAutoOpen` 不触发 |
| [BUG-282](../_archive/bugs/BUG-282-new-session-h0-projects-unrelated-single-run.md) | P1 | D6 | 工作区仅有 1 个无关旧案时新建空白会话 Paste BP，H0 建案前误投影该旧案并提前触发简报与自动展开 |
| [BUG-283](../_archive/bugs/BUG-283-sidebar-session-row-mark-missing-reactive-subscription.md) | P1 | D5 / D6 | 会话建案或绑定案件后，左栏 `SessionRowMark` 与 `SessionRowHover` 未响应式出现，需整树重绘才显示 |
| [BUG-284](../_archive/bugs/BUG-284-cases-preview-breaks-on-stale-session-id.md) | P1 | D2 | `Cases` 右画布只读预览按 `sessionId` 查询，挂接会话缺失/过期或改绑后整片简报变空白（只剩一句问题） |
| [BUG-285](../_archive/bugs/BUG-285-default-workspace-run-settings-http-400.md) | P1 | D1 / D3 | DSH 默认工作区 `$DSH_HOME/workspaces/default` 触发 `/bizsim/run-settings` HTTP 400，导致首屏直接显示 `设置 · 未读取` |
| [BUG-286](../_archive/bugs/BUG-286-markdown-currency-dollar-triggers-katex.md) | P1 | D1 / D3 | 简报正文中出现两处 `$` 货币符号（如 `$12k/mo ... $k=0.05$`）会触发宿主 `MarkdownText` KaTeX 误解析并拆碎加粗语法 |
| [BUG-287](../_archive/bugs/BUG-287-decision-view-overlapped-by-progress-dock.md) | P1 | D3 / D5 | 切换全屏 `决策` 视图后，底部 `CaseProgressDock` 半透明叠压并透出下层未决问题正文 |
| [BUG-288](../_archive/bugs/BUG-288-cases-keyboard-accessibility-and-escape-broken.md) | P1 | D7 | `Cases` 卡片缺少键盘可聚焦属性（`Tab` 跳过），选中卡片后按 `Esc` 无法收起右画布预览 |
| [BUG-289](../_archive/bugs/BUG-289-layout-narrow-button-wrap-sticky-footer-overlap.md) | P2 | D7 | 1280/390 下 `Cases` 详情头按钮竖直折行、搜索框过窄（158px 裁字）、粘性页脚错色遮字、分屏窄右栏 `SurfaceHeader` 重叠与 `过程` 截断 |
| [BUG-290](../_archive/bugs/BUG-290-e2e-probes-stale-four-tab-ia.md) | P1 | 探针 | 实页探针 `journey.mjs` 与 `cockpit-shot.mjs` 仍查找旧右栏四 Tab 选择器导致失败 |
| [BUG-291](../_archive/bugs/BUG-291-dom-replay-en-stale-nogo-copy.md) | P2 | 探针 | `probes/e2e/dom-replay.mjs --locale en` 仍断言旧文案 `'No go'` 而非 `'No-go'` |

### 3. 显式未完全实机覆盖的边界（诚实声明）

- **真实宿主 `en` 模式下活跃会话右栏（`Brief` / `Process` / `Run settings`）**：Wave 1 DOM 矩阵与 Wave 3d `Cases` 已验证英文文案零中文泄漏，但 `wave3d` 中因左栏闭合工作区点击展开时序问题未切入活跃会话的英文右栏，仅静态/DOM 矩阵覆蓋，未在真实宿主右栏截到英文图。
- **真实 `blocked` PEV 失败案件的运行态 `Process` 红色异常置顶**：合成夹具中 `case-blocked` 因缺少 `steps.*.status === 'blocked'` 字段而在 Wave 2b 按 `verified` 态渲染；真实 `blocked` 样式已在 Wave 1 DOM 矩阵/单测覆蓋，尚未在真实宿主右栏 `Process` 中单独截得红态跑道图。
- **空工作区引导（「选择项目目录」Cancel/错选 `runs/` 提示）与真实损坏 `_run-settings.json` 保留原文件内容**：由现有单测与静态审查覆盖，本次未专门起全新空 `$DSH_HOME` 实拍弹窗交互。

## 方案与取舍

采用分层收敛策略，将走查立项的全部 11 张缺陷卡（`BUG-281`..`BUG-291`）按「后端与归属守卫 → 客户端状态与路由 → 渲染与可访问性/布局 → E2E 探针契约对齐」顺序收口为 10 个独立可验证、可独立 `backlog:prove-red` 的 OpenSpec 变更（其中探针同步 `BUG-290` + `BUG-291` 按同域同契约合并为一个 cluster 变更），逐一落实「先红回归单测 → 最小修复 → 变绿 → `prove-red` 证明 → 归档关闭」。

## 验收标准

- AC1: 走查产出的产品侧 9 张缺陷（`BUG-281`–`BUG-289`）全部完成修复、`pnpm backlog:prove-red` 红绿验证与 OpenSpec 归档，客户端 bundle 重构且类型与契约单测全绿。
- AC2: 探针侧 2 张缺陷（`BUG-290`、`BUG-291`）同步至最新左栏 `Cases` + 右栏合一 `BizSim` 分段 Tab 与双语字典文案，完成 `pnpm backlog:prove-red` 与实机 `dom-replay`（`zh` / `en` / `dark`）验证并归档。

## Change map

- change_count: 0
- changes: none
- why_this_many: none: all 11 audit findings were fixed, proved RED->GREEN, and archived via BUG-281 through BUG-291

## 落地关联

- AC1: `openspec/changes/archive/2026-11-27-cockpit-responsive-layout-polish/tasks.md`（以及前置 8 个已归档修复：`2026-11-27-session-single-run-ownership-guard`、`2026-11-27-default-workspace-settings-handling`、`2026-11-27-ambient-sidebar-reactive-cache`、`2026-11-27-cases-open-activation-and-auto-open`、`2026-11-27-cases-preview-by-run-path`、`2026-11-27-markdown-currency-dollar-escape`、`2026-11-27-decision-view-dock-isolation`、`2026-11-27-cases-keyboard-accessibility`）
- AC2: `tests/checks/e2e/probes-ia.test.mjs`、`openspec/changes/archive/2026-11-27-e2e-probes-unified-ia-sync/tasks.md`

## 落地关联

- change: none (none: all 11 audit findings were fixed, proved RED->GREEN, and archived via BUG-281 through BUG-291)
