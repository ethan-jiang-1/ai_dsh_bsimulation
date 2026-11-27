---
status: 已结
opened: 2026-11-27
type: Task
review: skipped
reviewed: 2026-11-27
review_note: audit issue closed after all 9 child bugs (BUG-292..BUG-300) were fixed, proved red->green, and archived
---

# Issue: 全量 UX/UI 二轮深水区走查与修复回归验收计划

> 前置走查：[2026-11-27-ux-ui-e2e-audit](../_archive/issues/2026-11-27-ux-ui-e2e-audit.md)（首轮发现 `BUG-281`..`BUG-291` 均已修复并归档）。
> 缺陷立案与分诊规范：[bugs/README](../bugs/README.md) + [bug-fix 方法](../../openspec/methods/bug-fix.md)。

## 问题与期望结果

首轮全量走查产出的 11 张缺陷卡（`BUG-281`..`BUG-291`）已全部修完落库，但两类核心 UX/UI 盲区仍未经过真实 DSH 宿主端到端验证：

1. **11 项修复本身尚未经过真实端到端交互复验与边界压测**：各 Bug 修复主要依赖对应合约单测与更新后的 `probes/` 变更合入；`Cases` 「打开」在有/无挂接会话与失联 `sessionId` 时的分支、`CaseProgressDock` 在「对话 ↔ 决策 ↔ 轨迹」来回切换时的抑制与恢复、左栏 `SessionRowHover` 真正鼠标悬停预览卡、以及更新后的 `journey.mjs` 全集（`J1..J19`）与 `dom-replay --locale en` 尚未在真机浏览器里串联跑通。
2. **历史上从未深测过的「深水区」界面交互与异常路径**：
   - `SessionHeaderChip`（`.bsim-header-popover`）与 `SettingsEntry`（`.bsim-pace-menu`）两个浮层在点击外部、按 `Esc`、极窄/靠边视口下的关闭与焦点行为；
   - `ProcessTab` 的子代理对话跳转（`dsh-resource://subagentchat/session/...`）、真 `blocked` 红色异常置顶、`rework`/`skipped`/`truncated` 日志展现；
   - `Brief` / `DecisionView` 复杂内容组合：`AskOptions` >3 项折叠与展开、`recommended: null`、`recorded` 徽标、多币种 `$` 混排与宽敏感性表横向滚动、`degraded` 降级警报；
   - `Cases` 零工作区冷启动（「选择项目目录」Cancel 取消与误选 `runs/` 拒止）、「新建推演」在多工作区下的默认归属、`malformed` 禁用态；
   - `not_ready` 缺 `FINAL.md` 时点击链接、证据文档（`BASIS` / `SCENARIOS` / `ASSESSMENT` / `PANEL`）与符号链接越权文件在真实宿主预览窗格中的报错体面度；
   - 真实 DSH 设置热切英文（`中文 ↔ English`）后 `_run-settings.json` `locale` 同步回写、真宿主全英右栏（上轮因左栏未展开而漏测）、多轮 `DeliverableTurnCard` 最新回合去重、以及 `/pace` / `/bizsim` 实际选中执行效果；
   - `prefers-reduced-motion: reduce`、纯键盘 `Tab`/`Enter`/`Esc` 全流程无障碍。

**期望结果**：在 `DSH_HOME` 完全隔离环境（绝不触碰 `~/.dsh`、`vendor/dsh` 与端口 `3080`）下，按 **8 大深水维度（B1–B8）× 4 个执行波次** 开展二轮搜索性 UX/UI 走查，**只取证不私修代码——每发现 1 个新缺陷即通过 `pnpm backlog:new bug` 独立建卡**，最终形成完整复验结论与二轮 Defect List。

## 当前情况（二轮截至目前实测进度 & 已立案缺陷）

- **已完成波次**：
  - Wave 1 正式探针实跑（`dom-replay zh/en`、`dsh-page`、`journey J1..J19`、`cockpit-shot`）；
  - Wave 2b 零工作区冷启动与默认工作区排查；
  - Wave 2a 真宿主深水矩阵（浮层、`Cases -> 打开` 3 分支、`not_ready` 缺失 `FINAL`、`case-symlink` 分屏、`390×844` 窄屏预览）；
  - Wave 3 受控模型测出 `BUG-282`（单案工作区 H0 确认前保持静默通过，见 `runtime/e2e/audit-r2/wave3/02-h0-before-confirm-quiet.png`），后在长时间自动回合中中断。
- **已立案二轮 Bug 卡（9 张：`BUG-292`..`BUG-300`，均已修复并归档）**：
  - 产品 / 宿主界面缺陷（8 张）：[BUG-292](../_archive/bugs/BUG-292-symlink-final-escapes-via-dsh-resource-preview.md)（P1 安全穿透）、[BUG-293](../_archive/bugs/BUG-293-real-default-workspace-still-errors-run-settings.md)（P1 默认工作区误报）、[BUG-294](../_archive/bugs/BUG-294-cases-open-unlinked-or-stale-session-still-blank-hero.md)（P1 未挂接/失效会话仍空白 Hero）、[BUG-295](../_archive/bugs/BUG-295-floating-popovers-ignore-escape-and-outside-click.md)（P1 双浮层无法 Esc/点外关）、[BUG-296](../_archive/bugs/BUG-296-mobile-390px-cases-detail-overlaps-card-button.md)（P1 390px 预览叠压按钮）、[BUG-297](../_archive/bugs/BUG-297-process-subagent-chat-links-dead-server-contract.md)（P2 子代理死契约）、[BUG-298](../_archive/bugs/BUG-298-not-ready-final-link-opens-missing-file-preview.md)（P2 `not_ready` 死链）、[BUG-299](../_archive/bugs/BUG-299-cases-pick-project-stuck-creating-in-web.md)（P2 选目录按钮卡死）；
  - 正式探针失效（1 张）：[BUG-300](../_archive/bugs/BUG-300-e2e-probes-head-regressions-dsh-page-journey-shot.md)（P1 `dsh-page` / `journey J1-J2` / `cockpit-shot`）。
- **尚未跑完的轻量无模型补丁点**（可按需随时 20 秒补查）：`AskOptions >3` + 960px 宽敏感性表 + `degraded` 红条实拍、`ProcessTab` 真 `blocked`/`rework`/`skipped` 截图、真宿主热切英文右栏、多回合 `DeliverableTurnCard` 去重与纯键盘 `Tab` 遍历。

## 未决问题

1. **真实宿主中 `DshMenuSurface` 是否内置全局 dismiss 机制**：需上真 DSH Host 实测点击空白与 `Esc` 才作定论，不靠猜测判断 `SessionHeaderChip` / `SettingsEntry` 弹窗行为。
2. **二轮真模型环节的重点**：首轮已验证单个 H0 建案路径；本轮仅在需要验证「多轮 `DeliverableTurnCard` 只展示最新回合 + 实时增量推演刷新」或复验 `BUG-282`（单案工作区 H0 前不误投影）时发起受控短回合，其余大量组合维持无模型真宿主加速覆盖。

## 下一步

按 **4 个波次（Wave 1 → Wave 4）** 执行，遵循「**发现即 `pnpm backlog:new bug` 报 Bug、本轮不修代码**」纪律：

### 1. 八大深水盲区覆盖矩阵（B1–B8）

| 维度 | 重点组件 / 模块 | 必须实测的场景、边界与失败模式 |
|---|---|---|
| **B1 修复实机复验与正式探针全跑** | [journey.mjs](../../probes/e2e/journey.mjs)、[dom-replay.mjs](../../probes/e2e/dom-replay.mjs)、[cockpit-shot.mjs](../../probes/e2e/cockpit-shot.mjs)、[actions.mjs](../../packages/bizsim-pack/src/client/surfaces/actions.mjs) | 1. 实跑新版 `dom-replay --locale zh` & `--locale en`、`dsh-page`、`page-replay`、`cockpit-shot` 与全量 **`journey.mjs` (`J1..J19`)**；<br>2. 复验 `Cases -> 打开`（有活跃挂接会话复用、挂接会话被归档/失联、未挂接草稿案 3 分支）；<br>3. 复验「对话 ↔ 决策 ↔ 轨迹」来回切换下 `CaseProgressDock` 隐现、`SessionRowMark` + **鼠标悬停 `SessionRowHover` 真实卡片**、`默认工作区` `SettingsTab` 与 `SettingsEntry` 无报错态。 |
| **B2 浮层 Popover 关闭、焦点与边缘裁切** | [ambient.mjs](../../packages/bizsim-pack/src/client/surfaces/ambient.mjs)、[settings.mjs](../../packages/bizsim-pack/src/client/surfaces/settings.mjs) | 1. 打开 `SessionHeaderChip` 的 `.bsim-header-popover`：测试点击页面外部空白是否收起、按 `Esc` 是否收起、狭窄窗口是否贴边裁切；<br>2. 打开 composer `.bsim-pace-menu`：测试点击外部 / 按 `Esc` 收起、近底边弹出遮挡、`aria-expanded` 同步与选中后状态刷新。 |
| **B3 `ProcessTab` 子代理跳转与异常态全集** | [process.mjs](../../packages/bizsim-pack/src/client/surfaces/process.mjs) | 1. 构造 `subagents`（`one-shot` + `continuable`）点击打开 `dsh-resource://subagentchat/session/...`，核验真宿主子代理对话侧栏排版与无效 ID 反馈；<br>2. 真宿主浅/深双色实拍：**真 `blocked`（PEV 重试耗尽置顶红色异常 + 红色 `StateDot`）**、`rework`、`skipped`、`n/a`（在进度条隐藏但在过程轨可见）、`truncated` 大日志截断标签、`<details>` 展开前后滚动与间距。 |
| **B4 `Brief` / `DecisionView` 复杂数据与表格压测** | [brief.mjs](../../packages/bizsim-pack/src/client/surfaces/brief.mjs)、[primitives.mjs](../../packages/bizsim-pack/src/client/primitives.mjs)、[dsh-primitives.mjs](../../packages/bizsim-pack/src/client/dsh-primitives.mjs) | 1. **`AskOptions` 全形态**：>3 个选项折叠（`"展开全部 (N)"` ↔ `"收起"`）、无推荐（`"未给出推荐"`）、已记录推荐（`"✓ 已记录"`）、`0` 个选项兜底、超长选项描述换行；<br>2. **混排与压测**：同段多 `$` 币种 + 反引号代码 + 加粗混排；5+ 列超宽敏感性表在 `1280` & `960` 视口下 `.bsim-table-wrap` 横向滚动不撑破布局；>2 条 `dissent`/`red_team` 卡片对比；`degraded`（`p.errors` 非空）顶部红框。 |
| **B5 `Cases` 零工作区冷启动与多工作区竞态** | [cases.mjs](../../packages/bizsim-pack/src/client/surfaces/cases.mjs)、[registration.mjs](../../packages/bizsim-pack/src/client/registration.mjs) | 1. 全新空 `$DSH_HOME` 打开 `Cases`：测试「选择项目目录」**Cancel 取消**（`cases.pickCanceled`、零写盘）、**错选 `runs/`**（拒绝提示）、再选真项目；<br>2. 测试 `Cases` 顶部「新建推演」在 **0 / 1 / 多工作区（混合 Plain + BizSim）** 下的行为；<br>3. 测试 `malformed`（坏 `state.json` 禁用按钮 + `title` 悬停出错信息）、`unreadable:brief`、`intake/not_ready`、`quick_review`、`closedDelivered` 与中/英文分组切换。 |
| **B6 缺失 `FINAL.md`、多文档分屏与越权拦截 UI** | [primitives.mjs](../../packages/bizsim-pack/src/client/primitives.mjs)、[routes.mjs](../../packages/bizsim-pack/src/cockpit/routes.mjs) | 1. 对 `not_ready`（尚无 `FINAL.md`）点击 `FinalLink`，检查真实 DSH 宿主（或 `/bizsim/final` 兜底页）是否优雅提示而非 raw 404/白屏；<br>2. 逐一点击 `BASIS.md` / `SCENARIOS.md` / `ASSESSMENT.md` / `PANEL.md` / `FINAL.md` 检查多文档标签页切换；<br>3. 对指向外部文件的符号链接 `FINAL.md` 在真宿主点击分屏预览，核验 UI 错误提示清晰且零越权内容泄露。 |
| **B7 设置持久态、语言热切换、真英全右栏与斜杠执行** | [enhancements.mjs](../../packages/bizsim-pack/src/client/enhancements.mjs)、[settings.mjs](../../packages/bizsim-pack/src/client/settings.mjs) | 1. `SettingsTab`：`named_human`、`board_memo`、`custom` 空报错 → 填词保存 → 清空回退前值（不波及同页他项）、损坏 `_run-settings.json` 报红且不被覆写；<br>2. 在 DSH 设置弹窗实时切换 `中文 ↔ English`：核验 `_run-settings.json` `locale` 自动回写 + **补齐首轮未截到的真宿主全英右栏（`Brief` / `Process` / `Run settings`）**；<br>3. 实际点击选中 `/pace slow` 与 `/bizsim cases|process` 命令选项验证生效；多回合会话验证 `DeliverableTurnCard` 只在最新回合保留显示。 |
| **B8 键盘全景、Reduced Motion 与视觉对比度** | [shell.mjs](../../packages/bizsim-pack/src/client/shell.mjs)、[style.mjs](../../packages/bizsim-pack/src/client/style.mjs) | 1. 强制 `prefers-reduced-motion: reduce`，检查骨架屏无动画闪烁；<br>2. 全键盘 `Tab` / `Shift+Tab` / `Enter` / `Space` / `Esc` 串联走查（`Cases` 过滤胶囊、`CaseCard`、右栏 `SegmentedTabs`、`<details>`、`Settings` 单选与浮层）；<br>3. 四视口（`1440×900` / `1280×820` / `960×720` / `390×844`）+ 浅/深双色人工目检截图，核查零 console error / uncaught pageerror。 |

### 2. 四波次执行安排

- **Wave 1 — 正式探针全量通关与打包态核验（B1）**：在独立隔离 `DSH_HOME` 运行全部既有探针（`dom-replay zh/en`、`dsh-page`、`page-replay`、`cockpit-shot`、`journey J1..J19`），记录任一失败项。
- **Wave 2 — 深水区无模型真 DSH Host 矩阵实测（B2–B8 核心）**：构造全量极限夹具（`subagents`、真 `blocked`/`rework`/`skipped`/`truncated`、>3 `AskOptions`、超宽敏感表、`degraded`、`named_human`/`custom`/坏 `_run-settings`、`not_ready` 缺 `FINAL`、符号链接逃逸、零工作区冷启动），覆盖浮层 `Esc`/点外关闭、键盘可达性、全英右栏与多视口浅深截屏。
- **Wave 3 — 真模型受控多回合与竞态实测（B1/B2/B7）**：覆盖单案工作区 H0 前后边界（复验 `BUG-282`）、多回合 `DeliverableTurnCard` 自动去重、`workspaceFiles.changes` 磁盘热更新、`/pace` & `/bizsim` 真实选中执行、`SessionRowMark` + 真实悬停 `SessionRowHover` 图文同步。
- **Wave 4 — 全量截图视觉复审、缺陷立卡与总结交付**：逐张用视觉读取核查截图并归纳确认问题，严格使用 `pnpm backlog:new bug --slug ... --severity P0|P1|P2 --title "..."` 立卡（不改业务代码），更新本 issue 台账并汇报完整二轮体检结果。

## 方案与取舍

- **先跑全既定探针，再专打「首轮盲区 × 极限边界」**：不再重复堆砌首轮已经通过的基础静态单测，而把有限浏览器实机预算集中在 **1) 11 个 Bug 修复后的真宿主回归链路**，与 **2) 浮层 dismiss、子代理聊天资源、极端排版、`not_ready` 缺失链接、冷启动拒止流、真宿主全英右栏、多回合卡片去重、纯键盘遍历** 这些历史上从未实际跑通的交互接缝。
- **严守只读报告原则与隔离底线**：严格隔离在 `runtime/e2e/audit-r2/` 与临时 `$DSH_HOME` 下执行，绝不修改 `~/.dsh`、`vendor/dsh`、`3080` 端口或产品源码。

## 验收标准

- **AC1（首轮 11 项修复实机闭环复验）**：`dom-replay --locale zh|en`、`dsh-page`、`page-replay`、`cockpit-shot` 与 `journey.mjs`（`J1..J19`）全部完成实跑并留存明确 pass/fail 记录；`BUG-281`..`BUG-289` 关键用户路径在真宿主复测留证。
- **AC2（B2–B8 历史盲区 100% 实测落盘）**：浮层交互、子代理预览、真 `blocked`/`rework`/`skipped`/`truncated` 过程页、>3 `AskOptions`/宽表/`degraded`、零工作区引导、缺 `FINAL.md`/越权符号链接、坏 `_run-settings`/语言热切全英右栏、多轮交付卡与纯键盘/`reduced-motion` 均有真实运行日志与截图产出（存入 gitignored `runtime/e2e/audit-r2/`）。
- **AC3（问题零遗漏独立建单）**：二轮发现的每一个真实 UX/UI 缺陷、边界失灵或视觉破版均通过 `pnpm backlog:new bug` 独立立卡定级，含精确复现步骤与模块级根因线索。
- **AC4（诚实结构化体检报告）**：交付二轮走查全景报告，明确区分已通过项、新发现 Bug 卡、以及（若存在）受环境所限未触达的边界。

## Change map

- change_count: 0
- changes: none
- why_this_many: none: 二轮走查产出的 9 张缺陷卡（`BUG-292`..`BUG-300`）均已分别独立建修复 change、完成 `prove-red` 并归档；三轮补查已接续立案于 Wave 3 issue。
- not_split_because: 走查任务本身不直接产出代码 change，交付物为独立 Bug 卡与审计结论。
- landing_order: n/a

## 落地关联

- change: none (9 child bugs BUG-292..BUG-300 landed and archived independently)
- AC1: `probes/e2e/dsh-page.mjs`, `probes/e2e/cockpit-shot.mjs` (`BUG-300` archived at `_backlog/_archive/bugs/BUG-300-e2e-probes-head-regressions-dsh-page-journey-shot.md`)
- AC2: `tests/contracts/cockpit-documents.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs` (`BUG-292`..`BUG-299` archived under `_backlog/_archive/bugs/`)
- AC3: `_backlog/_archive/bugs/BUG-292-symlink-final-escapes-via-dsh-resource-preview.md`..`BUG-300` (`BUG-292`..`BUG-300` independently filed, proved red-green, and archived)
- AC4: `_backlog/_archive/bugs/BUG-300-e2e-probes-head-regressions-dsh-page-journey-shot.md` and Wave 3 follow-up issue `_backlog/issues/2026-11-27-ux-ui-round3-unvisited-surfaces-audit.md`
