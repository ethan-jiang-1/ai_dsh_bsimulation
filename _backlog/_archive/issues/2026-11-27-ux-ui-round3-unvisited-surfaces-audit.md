---
status: 已结
opened: 2026-11-27
type: Task
review: skipped
reviewed: 2026-11-27
review_note: All 9 Wave 3 bugs (BUG-301..BUG-309) fixed, prove-red verified, live Chrome E2E verified, and archived
---

# Issue: 全量 UX/UI 三轮未触及盲区与修复全集回归走查计划

> 前置走查：
> - 一轮走查：[2026-11-27-ux-ui-e2e-audit](./2026-11-27-ux-ui-e2e-audit.md)（`BUG-281`..`BUG-291` 均已修复并归档）
> - 二轮走查：[2026-11-27-ux-ui-deep-coverage-audit](./2026-11-27-ux-ui-deep-coverage-audit.md)（`BUG-292`..`BUG-300` 均已修复并归档）
> - 缺陷立案与分诊规范：[bugs/README](../../bugs/README.md) + [bug-fix 方法](../../../openspec/methods/bug-fix.md)

## 问题与期望结果

前两轮走查立项的全部 20 张缺陷卡（`BUG-281`..`BUG-300`）已在 `HEAD` 全部修完，但以下三类高风险 UX/UI 盲区尚未在真实 DSH 宿主上完成系统化端到端穿透检查：

1. **二轮 9 项修复（`BUG-292`..`BUG-300`）的全集实机闭环与二阶接缝尚未跑通**：
   - 最新修好的正式探针（[dsh-page.mjs](../../probes/e2e/dsh-page.mjs)、[page-replay.mjs](../../probes/e2e/page-replay.mjs)、[dom-replay.mjs](../../probes/e2e/dom-replay.mjs)、[cockpit-shot.mjs](../../probes/e2e/cockpit-shot.mjs) 与全量 [journey.mjs](../../probes/e2e/journey.mjs) `J1..J19`）尚未做一次干净串联通关；
   - `BUG-292..299` 修补了 `finalExists` 门控、`Default` 工作区识别、`openCase` 传入 `workspaceId` 与等待右侧栏挂载、双浮层 `Esc`/点外关闭、`390px` 移动端抽屉、子代理对话资源链接、`10s` 目录选择器超时，但相邻接缝（如 `EvidenceFooter` 除 `FINAL` 外的 4 个证据文档符号链接防穿透、`.bsim-pace-toggle` 原生按钮焦点回归、`Cases -> 打开` 连点快切、真实子代理日志渲染与缺失反馈）均未经历真机对抗测试。
2. **二轮显式遗留的深水区表面尚未实机触达**：
   - `AskOptions` >3 项折叠与 `recommended: null`/`0` 项兜底、`DecisionView` 5+ 列超宽敏感性表在 `960px` 下横向滚动与 `degraded` 顶部红条；
   - `ProcessTab` 真 `blocked` 置顶红条、`rework`/`skipped`/`n/a`、`>200` 行 `logs/checks.md` 截断条、`scope`/`hitl`/`pev.items` 全组合；
   - 真实 DSH 宿主下热切 `中文 ↔ English` 后的全英右栏（`Brief` / `Process` / `Run settings`）、损坏 `_run-settings.json` 不被静默覆写、`custom` 清空回退前值不波及邻近单选；
   - 受控真模型多回合 `DeliverableTurnCard` 最新去重、`/pace` 与 `/bizsim` 实选执行、全键盘遍历及 `prefers-reduced-motion: reduce`。
3. **前两轮完全未列入盘点的历史空白 UI/UX 表面**：
   - **发布态 Tarball 冷启动安装、插件元信息与 Preset 宿主 UI**：按 [安装手册.md](../../_dist/安装手册.md) 与 [README.md](../../README.md) 使用 `dsh plugin add` 从头安装 `_dist` tarball（`_dist/dsh-bizsim-pack-0.5.6.tgz`），核查插件列表标题/简介（[zh.json](../../packages/bizsim-pack/locale/zh.json) / [en.json](../../packages/bizsim-pack/locale/en.json)）与 `icon.svg`，以及 [lead](../../packages/bizsim-pack/presets/lead/preset.patch.yml) 等 5 个 Preset 在 DSH 下拉器中的中英文一致性和排序；
   - **误入 `runs/` 根目录 (`RunSetState`) 与 `legacy` v8 案件完整宿主视角**：直接把 `runs/` 作为工作区打开时的右栏/左栏/全屏提示，与真实 `legacy` 案件全套界面；
   - **`/bizsim/final` 独立标签页兜底渲染与会话生命周期竞态**：浏览器新标签页直接打开 `/bizsim/final`（纯 `text/markdown; charset=utf-8` 文本响应）的观感与 UTF-8 渲染、`Cases` 的 `"当前"` 徽标在快切会话后的同步、归档/删除当前活跃会话后感知槽位退场、页面 `Reload` 与多标签并发一致性、以及 `Cmd+Opt+Shift+J` 在不同聚焦区域的开关表现。

**期望结果**：在 `DSH_HOME` 完全隔离环境（绝不触碰 `~/.dsh`、`vendor/dsh` 与端口 `3080`）下，按 **8 大盲区维度（C1–C8）× 4 个执行波次（Wave 1–Wave 4）** 开展三轮搜索性 UX/UI 走查；**严守只测不私修代码原则，每发现 1 个真实缺陷即通过 `pnpm backlog:new bug` 独立立案**，交付带截图与实跑日志的客观体检结论。

## 当前情况

**Wave 1–4 实机走查与发现缺陷全集修复均已完成**；共发现、修复、完成 `prove-red` 并归档 **9 个真实缺陷**（[`BUG-301`](../bugs/BUG-301-cases-open-view-blank-session-hijacks-new-session.md) .. [`BUG-309`](../bugs/BUG-309-process-blocked-stamps-all-phases.md)，其中 P1 4 个、P2 5 个）：

### 一、Wave 1–4 执行台账（C1–C8 全维度核验结果）

| 维度 | 执行项 | 实测结论 | 关键证据（`runtime/e2e/audit-r3/`） |
|---|---|---|---|
| **C1 正式探针** | `dom-replay --locale zh` / `en` / `zh --dark` | **PASS**（298/298 字典、0 泄漏） | `wave1/dom-{zh,en,zh-dark}.png` |
| **C1 正式探针** | `dsh-page.mjs` | **PASS**（9/9） | `wave1/dsh-page/report.json` |
| **C1 正式探针** | `cockpit-shot.mjs` & `journey.mjs` (`J1..J19`) | **12/19 PASS + 发现产品/探针缺陷** | `wave1/journey/report.json` → **立案 `BUG-301`, `BUG-302`** |
| **C1 二阶接缝** | `BUG-292/298` `BASIS.md` 外部符号链接穿透阻断 | **PASS**（`/bizsim/projection` 400 `G18` 拦截，无外泄） | `wave4/report.json` (`C1.ev-symlink-projection-and-missing-final`) |
| **C1 二阶接缝** | `BUG-293` `<Documents>/deepseek-harness/default-workspace` + 档位点选 | **PASS** | `wave2/03-default-doc-ws-pace-click.png` |
| **C1 二阶接缝** | `BUG-294` `Cases -> 打开` 自动拉起右栏 | **FAIL（回归）** | `wave2/06`, `wave2b/02` → **立案 `BUG-303`** |
| **C1 二阶接缝** | `BUG-295` `.bsim-pace-menu` / `.bsim-header-popover` `Esc` + 点外关闭 + 焦点回原 | **PASS** | `wave2`, `wave3b/05-header-popover-open.png` |
| **C1 / C8** | `BUG-296` `390×844` / `768×1024` 抽屉 + 纯键盘 `Enter`/`Esc` | **PASS** | `wave2/15`, `wave2/16`, `wave3b/report.json` |
| **C1 二阶接缝** | `BUG-297` `subagentchat://` 缺失日志分屏行为 | **FAIL（静默空白无报错）** | `wave2b/07` → **并入 `BUG-306`** |
| **C1 二阶接缝** | `BUG-299` `0-ws` `选择项目目录`（无头 Chrome 秒拒取消与状态文案） | **PASS** | `w2d-pick-timeout.mjs`（立即显示「正在选择目录…」后收敛为「已取消，没有写入任何内容」） |
| **C2 安装与 Preset** | Tarball 冷启动（`dsh --profile bizsim` + `plugin add <tgz>` + `bsim doctor` + Plugins UI + `0-ws`） | **PASS**（其中 `_dist/dsh-bizsim-pack-0.5.6.tgz` 为旧 commit 构建，当前源码现场 `npm pack` 冷装全部通过） | `wave2c/01-tarball-plugins-loaded.png` |
| **C2 Preset 宿主 UI** | Composer Preset 下拉框（`zh` / `en`） | **FAIL**（全中文描述 + 4 个子代理预设混排暴露，EN 下仍全中文） | `wave2/01`, `wave4b/03-en-preset-dropdown.png` → **立案 `BUG-304`** |
| **C3 异常与错误态** | 误入 `runs/` (`RunSetState`) / `legacy` v8 / 损坏 `state.json` | **PASS** | `wave2/04`, `wave2/12`, `wave2/13`, `wave2/15`, `wave2/17` |
| **C3 `CaseCard` 误报** | `state.json` 正常但 `decisions/DECISIONS.md` 损坏 | **FAIL**（界面仍硬编码报「state.json 无法读取」） | `wave4/01-cases-bad-decisions-copy.png` → **立案 `BUG-308`** |
| **C4 `Decision` 与兜底页** | `AskOptions` >3 折叠 / `recommended: null` / 多 `$` 公式 / `degraded` 红条 / `960px` 宽表 / `/bizsim/final` | **PASS**（另分屏窄栏下 Tab 折行与 Header 标题截断为 UI 瑕疵） | `wave3b/02`, `wave4c/02-decision-960px-wide-table.png`, `wave2/22`; 窄栏破版 → **立案 `BUG-305`** |
| **C5 `ProcessTab`** | `need attention` / `>200` checks（221 条）/ `F-001..F-003` Findings | **部分 FAIL**（221 条与 Findings 正确渲染，但存在 `closed` 误标「已关闭并交付」及 `blocked` 群发 8 阶段告警） | `wave4c/05`, `wave4/02`, `wave2b/05` → **立案 `BUG-306`, `BUG-309`** |
| **C6 设置与双语** | 损坏 `_run-settings.json` 不覆写 / `custom` 清空回退 / 热切 `English` 后右栏全 Tab（`Brief`/`Process`/`Run settings`） | **PASS**（已填充真案例英文右栏 0 CJK 泄漏） | `wave2`, `wave3-final`, `wave4c/04-en-populated-brief.png`, `wave4c/05-en-populated-process.png`, `wave4b/06-en-settings.png` |
| **C7 真模型与生命周期** | `BUG-282` H0 前静默 / `workspaceFiles.changes` / `/pace` & `/bizsim` 补全 / `Cmd+Opt+Shift+J` / `Reload` / 左侧栏 `SessionRowMark` + 悬停预览 / 归档会话优雅退场 | **PASS**（但多回合 `DeliverableTurnCard` 出现双卡重复） | `wave3-final`, `wave4/report.json`, `wave4c/03`, `wave4c/07` → **立案 `BUG-307`** |
| **C8 键盘与双色** | `prefers-reduced-motion` + Dark `1440×900` + 全键盘 `Enter`/`Esc` + `390×844` / `960×720` / `1280×820` | **PASS**（全部跑完 `consoleErrors: []`, `exceptions: []`） | `wave2/17`, `wave2/18`, `wave3b`, `wave4c/report.json` |

### 二、三轮新发现缺陷汇总（9 张独立 Bug 卡，均已完成修复、`prove-red` 与真机复验并归档）

| 缺陷单 | 严重度 | 核心摘要 |
|---|---|---|
| [`BUG-301`](../bugs/BUG-301-cases-open-view-blank-session-hijacks-new-session.md) | P1 | `Cases` 打开已有会话案件后点「新会话」，新建空白会话被旧案件工作目录劫持 |
| [`BUG-302`](../bugs/BUG-302-e2e-probes-post-r2-journey-and-cockpit-shot-regressions.md) | P1 | `probes/e2e/journey.mjs` (`J4`/`J5`/`J9`/`J13`) 与 `cockpit-shot.mjs` 在 `HEAD` 契约漂移或静默假绿 |
| [`BUG-303`](../bugs/BUG-303-cases-open-still-leaves-right-sidebar-collapsed.md) | P1 | `Cases` 点击「打开」后右侧栏仍保持折叠且停在「开始」引导页（`BUG-294` 回归） |
| [`BUG-307`](../bugs/BUG-307-deliverable-turn-card-duplicates-across-turns.md) | P1 | 多回合对话中 `DeliverableTurnCard` render 阶段先写序号吞掉通知，旧新回合卡片同时重复显示 |
| [`BUG-304`](../bugs/BUG-304-preset-descriptions-hardcoded-zh-and-subagents-exposed-in-composer.md) | P2 | Composer Preset 描述硬编码中文（英文界面下亦全中文），且 4 个内部子代理预设与主预设混排暴露 |
| [`BUG-305`](../bugs/BUG-305-narrow-cockpit-segmented-tabs-wrap-and-header-truncates.md) | P2 | 分屏窄右栏下 `SegmentedTabs` 折行（「推演设\n置」）且 `SurfaceHeader` 标题截断为「过..」 |
| [`BUG-306`](../bugs/BUG-306-process-tab-contradictory-closed-delivered-and-silent-missing-subagent.md) | P2 | `Process` 页非关闭阶段存在 `FINAL.md` 时错标「已关闭并交付」，且缺失 `subagentchat://` 日志点击后分屏静默空白 |
| [`BUG-308`](../bugs/BUG-308-casecard-blames-state-json-on-bad-decisions.md) | P2 | `state.json` 合法而 `decisions/DECISIONS.md` 损坏时，Cases 卡片正文仍误报「state.json 无法读取」 |
| [`BUG-309`](../bugs/BUG-309-process-blocked-stamps-all-phases.md) | P2 | `status: "blocked"` 时 `Process` 页把「运行已暂停：需人工处置」红字群发到全部 8 个阶段（含已完成/未走阶段） |

> 客观边界说明：真机走查在 macOS Chrome `--headless=new`（`--no-sandbox`）与隔离 `DSH_HOME` 下完成；修复完成后已通过 `dsh-page.mjs`（9/9）、`journey.mjs`（19/19）与 `cockpit-shot.mjs` 复验全绿；`_dist` 发布产物将于统一关单后重新 `pnpm export-dist` 切出。

## 未决问题

1. **三轮走查与发现缺陷已全量收口**：`BUG-301`..`BUG-309` 全部完成根因定位、修复、`pnpm backlog:prove-red` 证明与独立归档。

## 下一步

按 **4 个波次（Wave 1 → Wave 4）** 推进，严格执行「**边测边取证、发现即 `pnpm backlog:new bug` 立案、本轮不动业务源码**」：

### 1. 八大三轮深盲区覆盖矩阵（C1–C8）

| 维度 | 重点代码 / 模块 | 必须实测的场景、接缝与失败模式 |
|---|---|---|
| **C1 修复全集复验与二阶接缝** | [probes/e2e](../../probes/e2e/journey.mjs)、[routes.mjs](../../packages/bizsim-pack/src/cockpit/routes.mjs)、[dsh-primitives.mjs](../../packages/bizsim-pack/src/client/dsh-primitives.mjs)、[process.mjs](../../packages/bizsim-pack/src/client/surfaces/process.mjs)、[cases.mjs](../../packages/bizsim-pack/src/client/surfaces/cases.mjs) | 1. 串联实跑 `dom-replay --locale zh` & `--locale en`、`dsh-page.mjs`、`page-replay.mjs`、`cockpit-shot.mjs`（5 视图）与全量 **`journey.mjs` (`J1..J19`)**；<br>2. 复验 `BUG-292/298` 接缝：除 `FINAL.md` 外，**`EvidenceFooter` 中 `BASIS.md`/`SCENARIOS.md`/`ASSESSMENT.md`/`PANEL.md` 指向外部符号链接或缺失时**点击预览表现；<br>3. 复验 `BUG-293`：真实 `<Documents>/deepseek-harness/default-workspace`（含 `.desk/state.json`）冷启动与 `fast/slow` 点击响应；<br>4. 复验 `BUG-294/296`：`Cases -> 打开` 3 分支（活跃/失联/未挂接）及连续快切 Case A ↔ Case B；`390×844` 与 `768×1024`（`<= 820px`）预览抽屉与关闭按钮；<br>5. 复验 `BUG-295/297/299`：`.bsim-header-popover` & `.bsim-pace-menu` `Esc` 关闭后焦点回归原按钮（含原生 `.bsim-pace-toggle`）与窄窗贴边防裁切；真实子代理 `$DSH_HOME/sessions/` 日志点击 `subagentchat://` 渲染及缺日志报错；`pickProject` `10s` 超时文案恢复与 `Cancel`/错选 `runs/` 拒止。 |
| **C2 打包安装冷启动、插件商店与 Preset 宿主 UI** | [package.json](../../packages/bizsim-pack/package.json)、[安装手册.md](../../_dist/安装手册.md)、[zh.json](../../packages/bizsim-pack/locale/zh.json)、[en.json](../../packages/bizsim-pack/locale/en.json)、[preset.patch.yml](../../packages/bizsim-pack/presets/lead/preset.patch.yml) | 1. 全新空 `$DSH_HOME` 按安装手册从零 `dsh plugin add` 安装 `_dist` tarball 并以 `--profile bizsim` 拉起；<br>2. 在 DSH 插件管理页核验 `icon.svg`、双语 `title`/`description` 渲染；<br>3. 在 Composer Preset 下拉框核验 5 个角色（Lead / Analyst / Critic / Panelist / Validator）在 `zh` 与 `en` 宿主语言下的名称、描述（查中英混排）与顺序；<br>4. 核验「新建推演」在 **0 工作区 / 仅默认工作区 / 单工作区 / 多混合工作区** 下的创建与回落行为。 |
| **C3 误入 `runs/` 根目录 (`RunSetState`)、`legacy` 与异常损坏态** | [workspace.mjs](../../packages/bizsim-pack/src/lib/workspace.mjs)、[projection.mjs](../../packages/bizsim-pack/src/cockpit/projection.mjs)、[brief.mjs](../../packages/bizsim-pack/src/client/surfaces/brief.mjs) | 1. 直接将 `<workspace>/runs` 作为 DSH 工作区打开：实拍左栏 `Cases`、右栏 `BizSim` 3 个 Tab、与全屏 `Decision` 页面的 `RunSetState` 提示、`DshPathLabel` 超长路径省略及恢复引导；<br>2. 构造真实 `legacy`（v8）、`malformed`（坏 `state.json` 禁用态 + `title`）、`unreadable:brief`（坏 `DECISION.json`）在双色/双语宿主下完整实拍。 |
| **C4 `Brief` / `DecisionView` 深水区数据边界与 `/bizsim/final` 兜底页** | [brief.mjs](../../packages/bizsim-pack/src/client/surfaces/brief.mjs)、[primitives.mjs](../../packages/bizsim-pack/src/client/primitives.mjs)、[routes.mjs](../../packages/bizsim-pack/src/cockpit/routes.mjs) | 1. **`AskOptions` 全边界**：>3 项折叠（`"展开全部 (N)"` ↔ `"收起"`）、`recommended: null`（`"未给出推荐"`）、`recorded` 徽标、0 项选项兜底、超长描述换行；<br>2. **`DecisionView` 压测**：5+ 列超宽敏感性表在 `1280` & `960` 下 `.bsim-table-wrap` 横向滚动与 `effect`/`unit`/`period` 空值对齐；`p.errors` 非空 `degraded` 顶部红框；>2 张 `against`/`red_team` 卡片对比；`crux` `rejected`/`open`/`verified` 与同段多 `$` 混排；<br>3. **浏览器新标签页直开 `/bizsim/final?run=...`**：检查纯 `text/markdown; charset=utf-8` 响应在 Chrome 中的中文编码、换行排版与缺失文件提示。 |
| **C5 `ProcessTab` 运行态异常、截断日志与权限矩阵** | [process.mjs](../../packages/bizsim-pack/src/cockpit/process.mjs)、[process.mjs](../../packages/bizsim-pack/src/client/surfaces/process.mjs) | 1. 真宿主浅/深双色实拍：**真 `blocked`**（顶部红色异常框 + 红色 `StateDot`）、**`rework`**、**`skipped`**、**`n/a`**（`quick_review` 在步骤轨 vs 过程条）；<br>2. **超长审计截断 (`truncated`)**：构造 >200 行 `logs/checks.md` 验证截断警示条、`<details>` 技术明细展开与长表滚动；<br>3. 验证 **`scope`（`simulated`/`human`/`mixed`）、`pev.items`（critical/major/minor）与 `hitl` 长备注记录表** 排版。 |
| **C6 `Settings` 边界保护、语言热切换与真英右栏补全** | [settings.mjs](../../packages/bizsim-pack/src/client/settings.mjs)、[settings.mjs](../../packages/bizsim-pack/src/client/surfaces/settings.mjs)、[shell.mjs](../../packages/bizsim-pack/src/client/shell.mjs) | 1. 损坏 `_run-settings.json`：报错红提示且点击选项时**不被静默覆写**；<br>2. `named_human` / `board_memo` / `custom`：空提交报红 → 填词保存 → **再清空提交回退前合法值**且不波及邻近单选组；<br>3. **DSH 设置热切 `中文 ↔ English`**：检查 `_run-settings.json` `locale` 同步更新，并**完整补拍真宿主英文右栏（`Brief` / `Process` / `Run settings`）**，验证 0 条中文泄漏与长英文折行。 |
| **C7 真模型多回合动态、命令执行与会话/刷新并发竞态** | [enhancements.mjs](../../packages/bizsim-pack/src/client/enhancements.mjs)、[ambient.mjs](../../packages/bizsim-pack/src/client/surfaces/ambient.mjs)、[actions.mjs](../../packages/bizsim-pack/src/client/surfaces/actions.mjs)、[store.mjs](../../packages/bizsim-pack/src/client/store.mjs) | 1. 受控真模型短回合：回归 `BUG-282`（单案工作区 H0 前静默）、验证多回合 **`DeliverableTurnCard` 仅保留最新回合显示**、`workspaceFiles.changes` 与 `connection/reset` 自动同步；<br>2. Composer 实际点选执行 **`/pace`（fast/slow/auto）与 `/bizsim`**；测试 **`Cmd+Opt+Shift+J`** 在编辑器、右栏、`Cases` 焦点的切换行为；<br>3. **会话退场与刷新竞态**：`Case A ↔ Case B ↔ Plain` 快切后检查 `Cases` `"当前"` 徽标准确度；在左侧栏**归档/删除当前活跃 BizSim 会话**观察顶栏/进度条/右栏优雅退场；验证浏览器 `Reload` 与双标签页打开同案件的一致性。 |
| **C8 纯键盘全链路可达性、`reduced-motion` 与 4 视口视觉审计** | [style.mjs](../../packages/bizsim-pack/src/client/style.mjs)、[cases.mjs](../../packages/bizsim-pack/src/client/surfaces/cases.mjs)、[cockpit-hub.mjs](../../packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs) | 1. 全键盘 `Tab` / `Shift+Tab` / 方向键 / `Enter` / `Space` / `Esc` 走通 `Cases` 过滤与列表、右栏 `SegmentedTabs`、`<details>`、`Settings` 单选与浮层（检查 `:focus-visible` 焦点环与零焦点陷阱）；<br>2. 启用 `prefers-reduced-motion: reduce` 检查骨架屏与切页无异常动画闪烁；<br>3. 4 视口（`1440×900` / `1280×820` / `960×720` / `390×844`）× 浅/深双色截图人工视觉审计，核验零 console error / uncaught pageerror。 |

### 2. 四波次执行安排

- **Wave 1 — 正式探针通关 + Tarball 安装冷启动 + `BUG-292..300` 复验（C1 + C2 前半）**：
  在干净隔离 `runtime/e2e/audit-r3/` 下跑通全套 `probes/e2e`（`dom-replay zh/en`、`dsh-page`、`page-replay`、`cockpit-shot`、`journey J1..J19`）；从零用 `_dist` tarball 安装验证冷启动；逐项点验 `BUG-292..300` 及其二阶接缝（4 份证据文档符号链接、焦点回归、`pickProject` 超时、真实子代理日志、`Cases` 快切与 390/768px）。
- **Wave 2 — 真宿主无模型深水区极限状态矩阵（C2 后半 + C3 + C4 + C5 + C6 + C8）**：
  构建覆盖 `RunSetState`（直开 `runs/`）、`legacy`、`malformed`、>3 `AskOptions`、960px 宽敏感表、`degraded`、`/bizsim/final` 新标签直开、真 `blocked`/`rework`/`skipped`/`n/a`、`>200` 行截断 `ProcessTab`、损坏 `_run-settings.json`、`custom` 清空回退、设置热切英文全右栏、Preset 中英宿主对比与全键盘/`reduced-motion` 矩阵并双色截屏。
- **Wave 3 — 真模型受控多回合、命令执行与会话退场竞态（C7）**：
  拉起受控短回合，验证单案工作区 H0 前静默、多回合 `DeliverableTurnCard` 最新去重、`workspaceFiles.changes` & `connection/reset`、`/pace` & `/bizsim` 实际选中执行、`Cmd+Opt+Shift+J` 多焦点区、归档/删除活跃会话优雅退场与 `Reload`/多标签一致性。
- **Wave 4 — 全量视觉复审、独立建单与三轮全景报告**：
  逐张核查截图与运行时日志；每确认 1 个缺陷即严格使用 `pnpm backlog:new bug --slug ... --severity P0|P1|P2 --title "..."` 立案（不修代码）；更新本 issue 台账并汇报全量通过面、新发现 Bug 列表与环境边界。

## 方案与取舍

- **接缝优先、盲区补齐，不原地重复已有浅层绿灯**：前两轮已经充分验证过的基础文案替换与单卡片基础挂载不再占用主要浏览器预算，Wave 1 先用已有正式探针 5 分钟快速回归收口，随即将算力集中打向 **修复交界接缝 + Tarball 安装态 + 误入 `runs/` + 独立标签页 `/bizsim/final` + 深水极限状态 + 会话销毁/快切竞态 + 纯键盘无障碍**。
- **严守只取证不私修与绝对隔离底线**：全部操作限制在隔离 `runtime/e2e/audit-r3/` 与独立 `$DSH_HOME`（绝不修改 `~/.dsh`、全局插件、`vendor/dsh`、`3080` 端口或业务源码），保持问题独立立卡与可复现证物链。

## 验收标准

- **AC1（`BUG-292..300` 与正式探针闭环复验）**：`dom-replay zh|en`、`dsh-page`、`page-replay`、`cockpit-shot` 与 `journey` (`J1..J19`) 实跑结果全记录；`BUG-292..299` 二阶接缝均有真机实测截图或日志佐证。
- **AC2（C2–C8 历史空白与深水区 100% 实测落盘）**：Tarball 冷启动与 Preset 宿主 UI、直开 `runs/` `RunSetState`、`/bizsim/final` 新标签页、真 `blocked`/截断 `ProcessTab`、>3 `AskOptions`/960px 宽表/`degraded`、损坏 `_run-settings` & `custom` 清空回退、真英全右栏、多轮 `DeliverableTurnCard` 去重、活跃会话销毁退场及纯键盘/`reduced-motion` 均有落盘日志与截图（存本地 `runtime/e2e/audit-r3/`）。
- **AC3（发现即独立立案，不漏报不私修）**：确认的每一处 UX/UI 缺陷、样式破版或交互竞态均通过 `pnpm backlog:new bug` 独立建卡，含复现步骤、截图路径与源码线索；产品代码零越权改动。
- **AC4（客观诚实的三轮全景汇总）**：交付明确区分 `PASS` 面、新增 `BUG-*` 卡清单、以及受客观条件限制未触达边界的总结报告。

## Change map

- change_count: 0
- changes: none
- why_this_many: none: 三轮走查发现的 9 张缺陷卡（BUG-301..BUG-309）均已分别独立建修复 change、完成 prove-red 与真机复验并归档。
- not_split_because: 走查任务本身不直接产出代码 change，交付物为独立 Bug 卡与审计结论。
- landing_order: n/a

## 落地关联

- change: none (9 child bugs BUG-301..BUG-309 landed and archived independently)
- AC1: `probes/e2e/dsh-page.mjs` (9/9), `probes/e2e/journey.mjs` (19/19), `probes/e2e/cockpit-shot.mjs` (`_backlog/_archive/bugs/BUG-302-e2e-probes-post-r2-journey-and-cockpit-shot-regressions.md`)
- AC2: `_backlog/_archive/bugs/BUG-301-cases-open-view-blank-session-hijacks-new-session.md` (`BUG-301`..`BUG-309` individually fixed and archived under `_backlog/_archive/bugs/`)
- AC3: `_backlog/_archive/bugs/BUG-309-process-blocked-stamps-all-phases.md` (all 9 cards `BUG-301`..`BUG-309` proved RED->GREEN and archived cleanly)
- AC4: `docs/reference/spec-trace.md` + Wave 3 verification logs (`cockpit-cases-client`, `cockpit-client`, `cockpit-shell`, `presets`, `cockpit-process`, `reachability`, `probes-ia`)
