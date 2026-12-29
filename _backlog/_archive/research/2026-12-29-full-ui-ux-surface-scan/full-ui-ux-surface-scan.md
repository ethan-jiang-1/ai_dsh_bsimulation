---
topic: full-ui-ux-surface-scan
intent: 全界面 UI/UX 扫描方法论、视觉走查工具链评估、表层 UI 低级错误与深层 UX 根因分层诊断，以及可直接晋升 Issue/Bug 的 Wave 0–3 修复蓝图
---

# 全界面 UI/UX 缺陷扫描与修复蓝图

> 本文不是“截图流水账”。它把 2026-12-29 对 BizSim 全部注册界面与状态做的实测走查，拆解为**工具链缺口（怎么给 Agent 装上好眼睛）**、**深层 UX / 信息架构 / 工作流问题（UX-01..UX-07）**、**表层 UI 低级错误（UI-01..UI-16）**、**宿主边界（HOST-01..HOST-03）**，并给出严格遵守 `openspec/rejected/cockpit.md`（`R-037`..`R-046`）的 **Wave 0–3 可执行修复计划**。所有原始截图与 JSON 输出均留在已 gitignore 的 `runtime/tmp/ui-scan-2026-12-29/`，`.gitignore` 已补齐 `*.png`/`*.jpg`/`*.jpeg`/`*.webp` 拦截（仅保留 `!docs/assets/*.png`）。

---

## 一、截屏工具链现状与“丝滑眼睛”建设计划（复用 DSH 原生能力）

### 1.1 实测体验：哪里顺畅、哪里绊脚？

- **顺畅的部分**：`probes/e2e/cdp-harness.ts` 的无头 Chrome 启动与 `read_file` 多模态高分读图本身很快且稳定（macOS 下零崩溃，20 屏一轮约 20–50 秒，文字和边缘裁剪像素级清晰）。
- **真正费力、拖慢调界面的 5 个工具链短板**：
  1. **缺少一键全界面扫描入口**：本次不得不现写 3 份一次性临时脚本（`scan-live.ts`、`scan-live-sessions.ts`、`scan-matrix.ts`），重复粘贴同一份 DOM/对比度/文案 Oracle。
  2. **缺少稳定语义定位器**：只能用正则匹配按钮文本（`clickByText`），跨中英文或文案微调就点歪（例如侧栏误点 `推演原理与示例`、手机端漏点 `收起预览`）；应补齐少量稳定的 `data-bsim-surface` / `data-bsim-action` 属性（非视觉侵扰）。
  3. **缺少全页/组件裁剪截图与结构化快照**：原生 CDP 脚本只截了视口高度，长页面（`Decision Desk`、`Specimen`）必须手动分段滚动 3 次；没有自动拼图索引（`gallery.html`），也缺少 Before/After 回归对比。
  4. **夹具断代**：`probes/e2e/journey.ts` 仍依赖被 gitignore 的历史 `0.5.6` 本地夹具，无法在任意机器上零准备铺开 schema 14 的 8 态矩阵。而 `tests/helpers/run.ts` 已经能以 CLI 生成当前版本夹具，只是没接入视觉扫描探针。
  5. **静态门禁盲区**：没有校验 `BIZSIM_TYPED_TOOL_NAMES` 与后端 `packages/bizsim-pack/src/host/*.ts` 注册的工具名是否 1:1 对齐（直接放走了 `bizsim_case`、`bizsim_project`、`bizsim_transition` 3 个新工具）。

### 1.2 DSH 原生已经给了我们什么？（零新依赖！）

核查 `vendor/dsh` 源码后，确认宿主**已经内置了一整套极好用的测试与视觉工具**，无需引入任何新 npm 依赖：

| DSH 原生能力 | 位置 | 本次实证 / 可借鉴点 |
|---|---|---|
| **Playwright（已安装 Chromium 1243）** | `vendor/dsh/apps/web/package.json` | 本次通过 `pw-smoke.ts` 实测 `createRequire('<repo>/vendor/dsh/apps/web/package.json')('playwright')` **10.5s 跑通**：一次拿到 `locator.screenshot()` 精准组件裁剪、`fullPage: true` 整页截图、`emulateMedia({ colorScheme: 'dark' })` 与 **7 行极简 `locator.ariaSnapshot()`** |
| **Web E2E `support.ts` / `scaffold.ts` 范式** | `vendor/dsh/apps/web/tests/` | 借鉴 `watchConsole` 绊线、`collectWindowSurface`（四角+中心 5 点 `elementFromPoint` 遮挡命中检测）、`pinBrowserClock`（冻结相对时间防止 diff 噪声）、`captureStableAria`（结构化无障碍树 diff，比像素 diff 稳得多） |
| **Cordis 运行时 `--inspector`** | `vendor/dsh/packages/experimental/inspector-profile/` | 本次 `scan-matrix.ts` 实测 `fetchInspectorSnapshot` 一次返回 `host` 侧 `849` 个 context / `479` 个 fiber / `maxDepth: 23`（`truncated: false`） |
| **交互录制 Skill** | `vendor/dsh/.agents/skills/record-browser-gif/` | `recordVideo` + `vendor/dsh/.agents/skills/record-browser-gif/scripts/encode_gif.py`，适合复杂动效/拖拽（`WhatIfLab`、`CashflowLab`、手机端抽屉切换）验收 |

### 1.3 Wave 0 设计：`pnpm probe:ui-sweep`（把“好眼睛”沉淀下来）

严格遵守 `R-046`（浏览器探针**绝不放进 `pnpm test`**，而是落在 `probes/e2e/` 作为 `show` 面）：

- **新建入口**：`ui-sweep.ts`（拟新建于 `probes/e2e/`；复用 `tests/helpers/run.ts` 夹具生成器 + `probes/e2e/dom-replay-geometry.ts` 纯几何判定器 + `vendor/dsh` 原生 Playwright；若 Playwright 未装则降级到 `cdp-harness.ts`）。
- **双模式**：
  - `--live`（严格只读，复用 `runtime/gui.state` 当前实例）：走查落地页、指南/示例、案件列表与预览、活跃会话（聊天/简报/过程/决策台/`FINAL.md`）。
  - `--matrix`（独立临时 `DSH_HOME`）：自动生成当前 schema 14 全部典型状态（`draft/not_ready`、`hitl-reviewed`、`blocked-retry`、`closed-full`、`cashflow-lab`、`legacy-v7`、`future-v15`、`malformed-brief`、空工作区、`superseded`）。
- **四件套产出（全部写入 `runtime/tmp/ui-sweep/<ts>/`）**：
  1. 组件级裁剪 PNG + 滚动分段 PNG + `*.aria.yml`；
  2. **6 合 1 Oracle JSON**：Console/HTTP/Boot/SSE 异常、横向溢出与容器裁剪（含徽章压扁 `scrollWidth > clientWidth` 与卡片出框）、5 点 `elementFromPoint` 遮挡、WCAG AA 对比度（`4.5:1` 正文 / `3.0:1` 大字）、中文态机器码/CLI 命令泄漏与英文态 CJK 泄漏、跨面标题/标签一致性；
  3. **`gallery.html` 静态索引页**：一屏浏览全部状态 × 亮暗 × 视口并高亮红灯指标，人类和 Agent 都能 10 秒扫完；
  4. **`--compare <baseline-dir>`**：只输出新增/修复的 Oracle 问题与 ARIA 结构 diff，用于修完 UI 后做硬核复验。
- **静态门禁下沉**：在 `tests/contracts/` 新增工具视图覆盖检查（后端 `bizsim_*` 工具名必须全部在前端 `BIZSIM_TYPED_TOOL_NAMES` 注册，否则红灯）。

---

## 二、本次实测覆盖矩阵与诚实边界

| 扫描层 | 覆盖对象 | 结论/数量 |
|---|---|---|
| **Layer 4 静态审计** | 30 个 CSS token、19 个注册槽位、897 对 zh/en 字典、宿主选择器、后端工具名、硬编码颜色、`bizsim-host.jsonl` | token 0 缺失、硬编码颜色 0、zh/en key 897/897 对齐且 0 占位符错配、**发现 3 个新工具无 UI 卡片**、**1 处字典裸 `PEV-C`**、**重启时 5 次 `agent/disposed` 警告** |
| **Layer 1 实时只读（3132）** | 落地页（4 视口+亮暗）、Idea 切换、推演原理页、示例页（上中下+亮暗）、案件列表（6 个真实案件+暗色+390px）、3 个案件预览、4 个活跃会话（聊天/简报/决策台/`FINAL.md` 分屏 1440 & 900） | **28 张高清 PNG**，22 张以上经高分辨率肉眼走查；**未对用户 3132 状态做任何写入** |
| **Layer 2 隔离沙盒矩阵** | 8 态夹具 API 校验（`/bizsim/projection` + `&detail=studio`）+ `--inspector` + 落地页冷启动 + 搜索空态 + `WhatIfLab` 滑块默认/最大 + `Process` 过程 tab 与展开 `技术明细` + `run-settings` API 校验 | **14 步**；查出 `futureV15` 的 `studio` 返回 HTTP 400 且错误标 `legacy: true`、冷启动英文闪屏、`0 模拟 / 0 人工`、`第 iter-1 轮` |
| **Layer 2 Playwright 冒烟** | `quickstart` 组件裁剪 + `ariaSnapshot` + `specimen` 整页 + 暗色 `trust-strip` 裁剪 | 10.5s 一次性全绿，证明 DSH 原生 Playwright 零新依赖可用 |

**诚实边界（本轮未覆盖，需 Wave 0 补齐）**：
- 未发起真实付费 LLM 回合（因此未实测流式推理态的 `ExpertToolCard` 与 `BizSimToolCard` 动态 shimmer）；
- 隔离沙盒脚本未将 `WS` 写入 DSH `workspaceRegistry`，故沙盒中未点开 `draft-notready` / `hitl-reviewed` (>3 选项折叠) / `blocked-retry` / `legacy-v7` / `future-v15` / `malformed-brief` / `cashflow-lab` 的**浏览器渲染态**（但已拿到它们的后端 API 投影结果，见证据账本）；
- 隔离沙盒切换 `en` 语言未找到语言下拉框（`switchedEn: ""`），故 EN 模式渲染走查待 Wave 0 稳定选择器补齐；
- 预览版说明弹窗（DSH 0.2 历史文案）在沙盒新 home 中延迟弹出遮挡了 `m05–m12` 居中区域，但边缘和已暴露区域仍捕获了多条真缺陷。

---

## 三、深层 UX / 信息架构 / 工作流问题（UX-01 ~ UX-07）

表层小错之所以反复出现、用户感觉「离完美还远」，根因在于这 **7 个 UX 结构问题**：

### UX-01：四重信息复读与渐进披露失守（老板打开一个案件，同一句话看 4 遍）
- **现象**：同一个案件的完整问题标题、`有条件进入` 标签、`Trust Strip`、`现在` 进度条同时出现在 ① 聊天流 `DeliverableTurnCard` ② 输入框上方 `CaseProgressDock` ③ 右侧栏 `SurfaceHeader` + `简报` ④ 中间 `决策台`（及 `案件` 右预览）。更糟的是 `简报` 的「当前核验动作」卡片右上角同时塞了 **5 个彩色小标签**（`已会审` / `需要你确认` / `核验项 6/6` / `版本需适配确认` / `4 项关键约束待闭环`），视觉噪音极高。
- **根因**：缺乏「**每面只回答一个问题**」的职责契约：右栏本该是 10 秒快览（Pulse），`决策台` 本该是深读分析，结果两者复用了同一套重型 `TrustStrip` + `现在` 卡片 + 全量标题。
- **方向**：严格分工——**`HeaderChip`** 只给 1 词状态；**`CaseProgressDock`** 只给阶段步进 + 单一 CTA；**右栏 `简报`** 砍掉 5-pill 堆叠与重复全量标题（只留 ≤2 个核心状态）；**`案件` 右预览** 去掉顶部重复标题行（不再出现 `决策台 · <重复问题>`）；**`决策台`** 专注图谱、证据与拍板。

### UX-02：研发 / CLI / 协议语言大面积侵入管理者视图
- **现象**：
  - 案件详情与右栏直接写 **`建议终端命令：bsim accept-pack <run>`**（旁边明明已有可点的 `接受当前版本继续` 按钮！）；
  - 阻塞列表裸吐英文异常：`agent pack compatible_drift (0.6.1 vs 0.7.3)`、`block requested: a human must record block_disposition`；
  - 降级红条暴露内部校验器名：`有内容门禁错误 (crossCheck.scenarios)`；
  - `FINAL.md` 阅读视图顶头把机器锚点 **`<!-- bizsim:brief:start -->`**、`brief_digest: bafd2e...`、`schema: decision-brief/1`、`outcome_kind: adopted`、`recommendation: conditional_go` 原样渲染给经营者；
  - 选项与台账暴露 `(finalize)` / `(candidates)` / `(stop)`、`FEEDBACK.md`、`PEV-C`、`FM-1..FM-7`、`DP-1`、`default-bsim-workspace` 裸目录名。
- **根因**：多个组件把后端**诊断/审计字段**直接渲染进用户主层，违反 `docs/architecture/cockpit-copy.md`「正文译中文、代码进折叠」原则。
- **方向**：主视图只展示人话结论 + 可点击动作；终端命令、英文错误码、digest、HTML 注释、校验器 ID 一律沉入折叠的「技术明细」或由可读 `summaryKey` 翻译渲染；`FINAL.md` 预览默认剥离机器头/注释块（或独立提供干净阅读视图与原文件切换）。

### UX-03：预置示例（Specimen）首屏转化漏斗反客为主
- **现象**：新用户点击「先看推演成品示例」最想看到的是“结论清楚、数字靠谱、能互动试算”，但实测首屏先撞上：
  1. **`本轮对比（第 0 轮 → 第 1 轮）`**：全是 `上轮依据快照缺失`、`M-BREAKEVEN: — → 151 units/day`、`M-NET`、`M-PAYBACK`、`M-TARGET`、`cfo/cmo/ops`；
  2. **敏感性卡片语义错乱 + 单位打架**：`日均杯数 (B-02) [B-02]`（ID 重复 2 遍）、`44808 CNY/month / monthly`（单位重复 + 没千分位）、**`每杯售价 (B-03)` 右侧写 `18.97 months / per store`**（把回本期错标在单价行上）、下面试算区同时混用 `units/day` 和 `cups/day`；
  3. **多处研发自言自语**：每张专家卡重复一遍 `静态内置示例不包含在线子会话记录，真实运行可直达独立盲评对话。`（连刷 3 遍！）、`单项指标 · 不绘对比柱`、`暂无活跃问题卡`、以及**给演示示例挂黄牌 `已收口但尚未正式发布`** + 底部重复出现一遍引导页 3 张说明卡。
- **根因**：`Specimen` 直接套用了内部测试/运行态的完整 dossier 组件，缺少面向新用户的 `specimenMode` 呈现裁剪与中文指标/单位格式化层。
- **方向**：Specimen 隐藏空的 0→1 `IterationDiffCard`、隐藏 `暂无活跃问题卡` 与 `已收口但尚未正式发布` 黄牌、把 3 遍专家卡免责合并为顶部单条说明、把 `M-*` / 单位 / 角色名全部翻译并统一千分位与单位口径。

### UX-04：关键工作流断链（决策台底部遮挡 + 会话内设置消失 + 新工具无卡片）
- **现象**：
  - 在 `决策台`（`conversation.view`）里，DSH 宿主底部的聊天输入框浮框直接压在 `结论` 等卡片正文上方；
  - `settings.tsx:295` 明确写了 `if (blank || hookBlank || hasBoundCase) return null` —— 空白页和已绑定案件页**都把左下角 `推演设置` 入口藏起来了**，导致用户进入案件后完全找不到设置入口（只能猜斜杠命令 `/bizsim`）；
  - 第 4 轮刚落地的 3 个 Lead 深度工具 `bizsim_case`、`bizsim_project`、`bizsim_transition` 在客户端 `tool-views.tsx` 里 **0 命中**，真实对话中会回落成难看的原始宿主 JSON 块。
- **根因**：功能增量落地时只补了后端或单个局部规则，没有做跨面端到端入口核验。
- **方向**：给 `决策台` 补充清晰的视觉分隔/渐隐与安全底部留白（不破坏宿主边看边聊能力）；明确并稳定 `推演设置` 在绑定会话里的可达入口（或保留在 `HeaderChip` + 右栏 `过程/简报` 显式入口，去掉误导性的“消失”感）；补齐 3 个深度工具卡片并加 1:1 注册测试门禁。

### UX-05：案件分组与状态语义自相矛盾（伤害用户对系统诚实度的信任）
- **现象**：
  1. `cases.ts:77` 把 `status === 'superseded'` 直接归入「**已关闭**」分组，卡片却显示 `[候选]` 且无「已替代」标记——同一列表下「已关闭」里出现两条**标题一模一样**的咖啡店案件，用户无法区分；
  2. `case-mindsleap-5m`（`closed` 终态）顶部与 dock 仍挂着黄色 **`版本需适配确认`**，点开却**没有任何操作按钮**（因为 `CompatBreakerBanners` 隐藏了终态按钮，但 `situation.ts:64` 忘排除了终态！）；
  3. `case-game-agent-park` 右预览同时写 **`[已测算] [系统推演中]`** 与 **`block requested: a human must record block_disposition`**（`situation.ts:64` 把 `pack_drift` 优先级排在 `blocked` 之前，掩盖了真实阻塞状态）；
  4. `futureV15`（未来 schema 15）在投影 API 里被错误标成 `legacy: true` 且 `detail=studio` 返回 `HTTP 400`；
  5. `过程` tab 顶部写 **`混合：0 模拟 / 0 人工`**，下面明明列着 3 位评审专家，且 `验证` 行写成 `第 iter-1 轮验证`；
  6. `dossier.ledgerTitle` 硬编码 **`4 阶梯人类意图与决策台账`**，实际下面渲染了 **5 行**。
- **根因**：状态推导散落在 `cases.ts`、`situation.ts`、`dossier-sections.tsx`、`projection-enrichment.ts` 四处，各自判断 `closed`/`superseded`/`blocked`/`pack_drift` 优先级不一致。
- **方向**：收口到单一 `deriveCaseSituation` / 状态分类器，让分组名、角标、banner、可执行按钮 100% 同源一致。

### UX-06：分屏与移动端响应式断层（不是“略挤”，是内容被硬切）
- **现象**：
  - **`CaseProgressDock`**：在 `1440px` 活跃会话与 `900px` 分屏下，右侧标签 **`[版本需适配...` / `[有条`** 直接冲出圆角卡片被截断；
  - **`SurfaceHeader`**：分屏打开 `FINAL.md` 后，右侧栏 `有已记录的缺口`（`91px`）被压扁到 **`25px` → `17px`**，只剩一个黄色方框里写着 **`[有]`**；
  - **`FINAL.md` 文档预览分屏（900px）**：顶栏 `操作 ▾` 右边缘被切半；
  - **`Cases` 移动端（390px）**：详情头部 `打开 / 收起预览` 紧贴视口顶部几乎 0px padding，底部英文 `agent pack compatible_drift` 溢出灰色圆角框悬空；
  - **落地页移动端（390px）**：副标题出现难看硬断词 **`理清依 / 据`**；
  - **冷启动首帧英文闪屏（FOUL）**：隔离沙盒新会话打开时整页先闪英文（`New Session` / `Cases` / `No sessions yet`），随后才变中文。

### UX-07：WCAG AA 对比度系统性偏低与排版细节粗糙
- **现象**：实测多个高频文本/标签未达 WCAG AA（`4.5:1`）：
  - 输入框占位符 `.bsim-composer-placeholder` 浅色仅 **`2.13:1`**（几乎看不见）；
  - 成功标签 `.bsim-tag--success`（`已验真`）浅色仅 **`2.09:1`**；
  - 警告标签 `.bsim-tag--warn`（`待补齐` / `含条件假设`）浅色仅 **`2.58:1`**；
  - 信息标签 / 引用芯片 / 激活筛选 pill 浅色仅 **`3.60:1`**；
  - 三级灰文字（时间、分组标题、`负责人`、`决策准则`）浅色 **`3.15–3.71:1`**，深色 `danger` **`3.68:1`**；
  - 主按钮 `.bsim-button--primary`（`打开` / `先看推演成品示例`）浅色 **`3.60–4.23:1`**。
- **根因**：直接把偏亮的 `--dsw-alias-state-*-primary` 当作文字前景放在 `-tertiary` 浅底上，而未选用足够深的语义前景 token 或 `color-mix` 加深（严禁写死 hex，见 `R-042`）。

---

## 四、表层 UI 低级错误与代码缺口台账（UI-01 ~ UI-16）

| ID | 级别 | 现象（证据坐标） | 源码根因定位 | 归属 UX | 可修性 |
|---|---|---|---|---|---|
| **UI-01** | **P0** | `CaseProgressDock` 右侧黄色标签被硬裁成 `[版本需适配` / `[有条`（`12`, `13`, `14`, `14c`） | `src/client/ambient/ambient.tsx:314` + `contract/surface.css:202`（`.bsim-dock-title` 缺 `min-width: 0; flex: 1 1 auto; flex-wrap: wrap`） | UX-06 | 可直接修 |
| **UI-02** | **P0** | 右侧栏 `SurfaceHeader` 状态标签被压扁成 `[有]`（91px→17px，`14b`, `14c`, `m09`） | `contract/surface.css:7`（`.bsim-header-id .bsim-tag` 未设 `flex-shrink: 0`，允许优先压缩状态标签而非副标题） | UX-06 | 可直接修 |
| **UI-03** | **P0** | `FINAL.md` 分屏 900px 裁切 `操作 ▾` 且正文顶头裸露 `<!-- bizsim:brief:start -->` / `brief_digest` / `schema` / `outcome_kind`（`14b`, `14c`） | `cockpit/routes.ts:1128` `/bizsim/final` & `deliverables/FINAL.md` 原文渲染；窄栏 `CaseDocActions` 空间挤压 | UX-02 / UX-06 | 可直接修 |
| **UI-04** | **P0** | `bizsim_case`、`bizsim_project`、`bizsim_transition` 3 个新工具无 UI 工具卡片（静态审计） | `src/client/expert/tool-views.tsx`（`BIZSIM_TYPED_TOOL_NAMES` 仅含 `calc`/`state`/`check`，缺 `src/host/deep-tools.ts` 3 个工具） | UX-04 | 可直接修 |
| **UI-05** | **P0** | `已关闭` 分组混入 `[候选]` 案件且与另一条咖啡店案件完全同名（`08`） | `contract/cases.ts:77`（`isClosedCaseRow` 含 `status === 'superseded'`，卡片未渲染 `已替代` 徽章或区分副标题） | UX-05 | 可直接修 |
| **UI-06** | **P0** | `closed` 案仍显示 `版本需适配确认` 无按钮；`block_requested` 案同时显示 `[系统推演中]`（`09-1`, `14`） | `contract/situation.ts:64`（未排除 `terminal`，且 `pack_drift` 优先级高于 `blocked`） | UX-05 | 可直接修 |
| **UI-07** | **P0** | 老板面板直接显示 `建议终端命令：bsim accept-pack <run>` 与裸英文 `agent pack compatible_drift` / `block requested...` 并溢出圆角框（`09`, `09-1`, `09d`, `12`） | `decision/dossier-sections.tsx:330`（`BlockerAlertList` 裸输出 `b.message`）与 `421-427`（渲染 `dossier.compatCommand`）；`cockpit/projection-enrichment.ts:81,92` | UX-02 / UX-06 | 可直接修 |
| **UI-08** | **P1** | `futureV15`（未来 schema 15）标成 `legacy: true` 且 `detail=studio` 返回 `HTTP 400`（矩阵 API 校验） | `cockpit/projection.ts` / `routes.ts`（未区分 `< min` 历史旧版 与 `> max` 未来新版；`studio` 对超范围返回 400 而非结构化降级） | UX-05 | 可直接修 |
| **UI-09** | **P1** | `Specimen` 首屏出现 `本轮对比（第 0 轮 → 第 1 轮）`、`M-BREAKEVEN`/`M-NET`/`M-PAYBACK`/`M-TARGET`、`cfo/cmo/ops`、3× 免责、`暂无活跃问题卡`、`已收口但尚未正式发布`（`07`, `07b`, `07c`） | `decision/iteration-diff-card.tsx`（直接输出 `m.id`/`p.lens`）；`cockpit/specimen.ts`（未裁剪运行态标签/diff）；`dictionaries-zh.ts:445,461,636` | UX-03 | 可直接修 |
| **UI-10** | **P1** | `敏感性` 行重复 `B-02 [B-02]`、`44808 CNY/month / monthly`、无千分位、`units/day` vs `cups/day` 混用、`每杯售价` 右侧误配 `18.97 months / per store`、`单项指标 · 不绘对比柱`（`m05`） | `decision/charts.tsx` + `specimens/cafe-payback/` 源数据（`label` 内嵌 `(B-02)` 又渲染 `BasisRefChip`，`period` 与 `unit` 拼接重复，数值缺 `Intl.NumberFormat`） | UX-03 | 可直接修 |
| **UI-11** | **P1** | `过程` tab 显示 **`混合：0 模拟 / 0 人工`**、小写 `cfo`/`cmo`/`ops`、`第 iter-1 轮验证`；`技术明细` 排版散落无对齐（`m09b`, `m09c`） | `process/process.tsx:160` + `dictionaries-zh.ts:115`（计数口径与评审席脱节、未调用 `canonicalSeatLabel`、未 strip `iter-` 前缀） | UX-05 | 可直接修 |
| **UI-12** | **P1** | 硬编码 **`4 阶梯人类意图与决策台账`**（实际 5 行）；`(finalize)/(candidates)/(stop)`；`FEEDBACK.md`；`PEV-C`；`crossCheck.scenarios`；`default-bsim-workspace`（`01`, `09b`, `m09`） | `dictionaries-zh.ts:438,444,451`、`decision/dossier-sections.tsx`（动态条数未参数化）、`brief.tsx`（裸输出 `gateErrors`） | UX-02 | 可直接修 |
| **UI-13** | **P1** | `SettingsEntry` 在空白与已绑定会话均返回 `null`（`leftButtons: []`，`12`, `13`, `14`） | `settings/settings.tsx:295`（`if (blank || hookBlank || hasBoundCase) return null`） | UX-04 | 可直接修 |
| **UI-14** | **P1** | `DeliverableTurnCard` 左侧 `BizSimMark` 被压成 2px 黑点（`12`, `13`, `14`） | `ambient/ambient.tsx` + `contract/surface.css`（`.bsim-turn-meta` 缺 `flex-shrink: 0` 给 `<svg>`） | UX-06 | 可直接修 |
| **UI-15** | **P1** | 手机端 390px `Cases` 详情头顶 0px 贴边；落地页副标题硬断词 `理清依 / 据`；Quickstart 卡片 3 句号与 1–2 不统一（`01`, `05`, `09d`） | `contract/surface.css` `@media (max-width: 820px)` padding 与 `word-break: keep-all`；`dictionaries-zh-intake.ts` | UX-06 | 可直接修 |
| **UI-16** | **P1** | 浅/深色 WCAG AA 对比度多处不达标（`2.09:1` ~ `4.23:1`，见证据账本表） | `contract/surface.css` & `contract/studio.css`（直接以 `--dsw-alias-state-*-primary` 做小字号文字前景） | UX-07 | 可直接修 |

另记录：静态审计发现 **32 个潜在未引用字典 key**（如 `new.submitting`、`quickstart.pill.*` 等，待 Wave 3 做精确动态引用复核后清理）；`cases.tsx` 的 `decision_review` 案例 `09` 预览中同时露出了 `DP-1`、`FM-1..FM-7`、`PEV-C`（源自 `ASSESSMENT.md` / `DECISION.json` 模型输出与 `dossier.candidatesTitle`）。

---

## 五、宿主 / 运行时边界项（HOST-01 ~ HOST-03，不直接改 `vendor/dsh`）

| ID | 现象 | 归属 | 说明与处置策略 |
|---|---|---|---|
| **HOST-01** | 重启瞬间 5 次 `agent/disposed listener threw: TypeError: Cannot read properties of undefined (reading 'catch')`（2026-12-28/29 日志） | `vendor/dsh` 或某已装载插件的 `agent/disposed` 监听（`bizsim-pack/src/` 内 **0 处**注册 `agent/disposed`） | 在 `vendor/dsh/packages/core/agent/src/index.ts:600` 捕获记录；需隔离逐个禁用插件定位并上报宿主 issue（遵守 vendor 只读铁律） |
| **HOST-02** | `Decision Desk`（`conversation.view`）底部始终挂载 DSH 宿主 `composerSeat`（`12c`） | `vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx:209` | 宿主刻意保留以支持“边看边聊”；本仓应在 `.bsim-view--wide` 改善底部留白、滚动遮罩/清晰分隔（不强行 `display: none` 隐藏宿主输入框，以免破坏 `R-038` / 边看决策台边拍板体验） |
| **HOST-03** | 隔离新 home 弹出的「预览版说明」文案仍写 `0.2 版本`；冷启动首帧英文闪屏（`m02`） | `vendor/dsh` 宿主默认文案与客户端 locale 注入时序 | `0.2 版本` 文案属宿主包，不在插件侧覆盖；冷启动首帧可在 Wave 0 / 上游同步时持续观测 |

*(注：日志里 2,121 条 `POST /bizsim/run-settings 400 EPERM` 确认为 `2026-12-16` 工作区迁出 `~/Documents` 前的历史残留，非当前问题。)*

---

## 六、可执行修复路线图（Wave 0 → Wave 3）

### 负向约束红线检查（`openspec/rejected/cockpit.md`）
- **`R-037`**：任何优化不得在浏览器端写案例文件或扫描 `runs/`；`FINAL.md` 阅读优化优先走只读投影/安全渲染层。
- **`R-038`**：不劫持 `conversation.composer`（`overlay: true`），不强行移除宿主 `composerSeat`。
- **`R-039`**：不新增独立建案表单。
- **`R-042`**：**严禁硬编码 hex 颜色**（对比度修复全部用 `--dsw-*` token 或 `color-mix`）、严禁在组件内写死中英文文案。
- **`R-046`**：`ui-sweep.ts` 留在 `probes/e2e/`（`show` 面），绝不放进 `pnpm test`；确定性几何与覆盖检查下沉到 `dom-replay` 与 `tests/contracts/`。

### Wave 0 — 先把“眼睛”装丝滑（预计 0.5–1 天 · 0 产品行为改动）
- **目标**：以后改任何界面都能 **一条命令扫全部状态 + 自动比对 Before/After**。
- **能力归属**：维护面 `probes/e2e/` + 测试层 `tests/contracts/`（`skip_specs: true` 或独立 tooling issue）。
- **交付物**：
  1. `ui-sweep.ts`（拟新建于 `probes/e2e/`，`pnpm probe:ui-sweep -- --live | --matrix [--compare <dir>]`），直接复用 `vendor/dsh/apps/web/package.json` 的 Playwright + `tests/helpers/run.ts` 当前 schema 14 夹具生成器（同时顺手修复 `futureV15`、`hitl-reviewed`、`cashflow-lab` 夹具以合法 CLI 通过），自动输出组件裁剪 PNG、`*.aria.yml`、6 合 1 Oracle JSON 与 `gallery.html`；
  2. 为关键区域补稳定定位属性 `data-bsim-surface` / `data-bsim-action`（替代脆弱文本正则点击）；
  3. 同步解决 `scan-matrix.ts` 暴露的「沙盒未注册 `workspaceRegistry` / 预览弹窗未自动确认」问题；
  4. 在 `tests/contracts/` 加一条快测试：断言后端 `BIZSIM_DEEP_TOOL_NAMES` ∪ `BIZSIM_TYPED_TOOL_NAMES` ⊆ 前端 `BIZSIM_TYPED_TOOL_NAMES`。
- **AC**：`pnpm probe:ui-sweep -- --live` 与 `--matrix` 均可无手工介入跑通，生成 `gallery.html`、`report.json` 与 `*.aria.yml`，并能准确复现本报告的 UI-01..UI-16 基线。

### Wave 1 — P0 硬错误、截断穿模、状态矛盾与缺失工具卡清零（预计 1–1.5 天）
- **覆盖问题**：`UI-01`, `UI-02`, `UI-04`, `UI-05`, `UI-06`, `UI-08`, `UI-14`, `UI-15`（部分）。
- **能力归属**：`cockpit/live-ui`、`cockpit/workspace-ui`、`cockpit/projection`。
- **关键改动（Before → After）**：
  - `ambient.tsx` + `surface.css`：`.bsim-dock-title` 允许换行/合理截断，`.bsim-turn-meta > svg` 与 `.bsim-header-id .bsim-tag` 强制 `flex-shrink: 0`（宁可截断问题副标题，绝不压扁状态徽章到 `[有]`）；
  - `expert/tool-views.tsx`：为 `bizsim_case`、`bizsim_project`、`bizsim_transition` 注册专用紧凑型 `BizSimToolCard`（含中文动作摘要、图标与成功/失败状态）；
  - `contract/cases.ts` + `cases/case-card.tsx`：`isClosedCaseRow` 与分组逻辑区分 `已关闭` vs `已替代（superseded）`，并给同名案件追加简洁区分副标/slug；
  - `contract/situation.ts`：`terminal`（`closed`/`superseded`）不再触发可恢复的 `pack_drift` 警示；将 `blocked` 优先级排在 `compatible_drift` 之前，消除 `[系统推演中] + block requested` 自相矛盾；
  - `cockpit/projection.ts` + `routes.ts`：区分 `legacy (< min)` 与 `future_unsupported (> max)`，不再把 v15 标成 `legacy: true` 且 `detail=studio` 返回结构化降级而非 `HTTP 400`；
  - `surface.css`：修复 390px `Cases` 详情顶栏安全间距与溢出容器、副标题 `word-break: keep-all`防 `依 / 据` 硬断词、统一 Quickstart 标点。
- **回归防线**：补充 `dom-replay-geometry.ts` 检查（`900px` 分屏、`1440px` 活跃 dock、`390px` 手机端不允许任何 `.bsim-tag` 宽度 < 内容宽度或冲出卡片框）；`pnpm probe:ui-sweep` 对比 Wave 0 基线。

### Wave 2 — 老板语言净化、`FINAL.md` 阅读态与 `Specimen` 转化重塑（预计 1–1.5 天）
- **覆盖问题**：`UI-03`, `UI-07`, `UI-09`, `UI-10`, `UI-11`, `UI-12`。
- **能力归属**：`cockpit/decision-ui`、`cockpit/projection`（及 `artifacts/decision-brief` 若调整 `FINAL.md` 展示策略）。
- **关键改动（Before → After）**：
  - `dossier-sections.tsx`：`BlockerAlertList` 改为按 `b.kind` / 结构化字段渲染中文摘要，原始英文 `b.message` 与 `bsim accept-pack <run>` 全部收进折叠「技术明细」（GUI 已有 `接受当前版本继续` 按钮时主层不再显示 CLI 命令）；`crossCheck.scenarios` 降级提示改为人话；
  - `dictionaries-zh.ts`：清除硬编码 `4 阶梯`（动态或中性标题 `决策回执台账`）、`FEEDBACK.md`（改为 `会话备注`）、`PEV-C`（改为 `独立复核`）、`(finalize)/(candidates)/(stop)` 英文动作码；
  - `specimen.ts` + `iteration-diff-card.tsx` + `charts.tsx` + `specimens/cafe-payback/`：
    - 示例模式隐藏空 0→1 `IterationDiffCard`、`暂无活跃问题卡`、`已收口但尚未正式发布` 黄牌；合并 3 遍专家卡免责为顶部单条；
    - 全面接入 `canonicalSeatLabel(t, p.lens)` 修复 `cfo/cmo/ops`；修复 `process.tsx` 中 `0 模拟 / 0 人工` 与 `第 iter-1 轮`；
    - 清除 `B-02 [B-02]` 重复 ID、`44808 CNY/month / monthly` 重复单位、`units/day` 与 `cups/day` 不一致、补千分位格式化，修正 `每杯售价` 敏感性行错配 `18.97 months / per store` 的语义问题；
  - `/bizsim/final` & `FINAL.md` 预览体验：提供干净的「管理者阅读版」呈现（隐藏 `<!-- bizsim:brief:start -->`、`brief_digest`、`schema`、`outcome_kind` 等机器块，保留切换原始文档入口）。
- **回归防线**：扩展 `tests/contracts/cockpit-client.spec.ts` 与 `ui-sweep` 文案扫描器（断言中文态主视图不含 `bsim accept-pack`、`compatible_drift`、`block_disposition`、`M-PAYBACK`、`iter-`、`<!-- bizsim:`）。

### Wave 3 — UX 减噪、视觉层级重构、对比度达标与设置入口补齐（预计 1–1.5 天）
- **覆盖问题**：`UI-13`, `UI-16`, `UX-01`, `UX-04`, `UX-07`（+ 核查清理 32 个潜在废弃字典 key）。
- **能力归属**：`cockpit/workspace-ui`、`cockpit/decision-ui`、`cockpit/live-ui`。
- **关键改动（Before → After）**：
  - **四面职责去重**：右栏 `简报` 去掉与顶栏重复的长标题和 5-pill 圣诞树堆叠（只留核心判断 + 唯一主状态 + 单一行动建议）；`案件` 右预览去掉重复的 `决策台 · <全量问题>` 标题行；`决策台` 给底部宿主 `composerSeat` 增加清晰视觉过渡与充足滚动余量；
  - **设置可达性**：重新审视 `settings.tsx:295` 隐藏策略——让用户在绑定案件会话里也能通过稳定显式入口（如右栏副标题/菜单或精简工具栏图标）直达 `推演设置`；
  - **WCAG AA 对比度达标（遵守 `R-042`）**：系统性调整 `surface.css` / `studio.css` 的标签前景、占位符、三级文字和主按钮前景（使用更深的语义 token 或 `color-mix(in srgb, <token> 75%, var(--dsw-alias-label-primary))`），确保浅/深双主题下主要文本 ≥ `4.5:1`、大字与控件边界 ≥ `3.0:1`。
- **回归防线**：将浅/深双主题关键对比度阈值写入 `ui-sweep` 6 合 1 Oracle，并保留 `dom-replay` 作为 CI 兜底。

---

## 七、推荐推进顺序

1. **先做 Wave 0（装好 `pnpm probe:ui-sweep`）**——用今天的基线验证它能自动标红全部已知问题；
2. **紧接着 Wave 1 → Wave 2 → Wave 3** 按 3 个独立且小步可验收的 OpenSpec Change 推进（遵守「一次一个活跃 Change」规则，每波结尾跑 `pnpm probe:ui-sweep -- --compare` + `read_file` 肉眼复核 Before/After 截图）。

详细原始证据、静态审计数字、对比度实测表与逐屏走查记录见同目录 [2026-12-29-scan-evidence-ledger.md](2026-12-29-scan-evidence-ledger.md)。
