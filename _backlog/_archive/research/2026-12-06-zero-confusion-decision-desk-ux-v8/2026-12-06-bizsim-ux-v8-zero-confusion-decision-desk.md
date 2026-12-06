---
topic: zero-confusion-decision-desk-ux-v8
intent: 沿用本仓 UX v1→v7 真实演进序列定名 UX v8，从 BizSim 商业决策推演问题本质出发（与私人助理彻底划界），对全桌面与推演全生命周期（启动→进行中→H0/H1/H2拍板→全景试算→交付→复盘）做源码级 20 项实证盘点、8 条 Owner 拍板、5 项诚实上游边界声明、门禁/契约核验与分阶段落地蓝图
---

# BizSim UX v8：全旅程零困惑原生商业决策台 — 源码级实证盘点与 UX/UI Owner 拍板

> **目标边界**：本轮仅做全界面源码实证审计、架构取舍推敲、门禁合规核验与交互式高保真 HTML 设计稿沉淀（见同目录 [`ux/index.html`](ux/index.html) 与 [`ux/ux-v8.css`](ux/ux-v8.css)），**不修改任何产品源码、`openspec/specs/` 与 `vendor/dsh/`**。待人类拍板后，再按建议切片在 `_backlog/issues/` 立卡进入 OpenSpec 合同流程。
>
> **实证基线**：`vendor/dsh` 钉住 `dsh-v0.2.1-rc.5`；`packages/bizsim-pack` 已落完 UX v7 全部 3 项变更（`pack-zero-choice-lead-preset`、`entry-de-ide-and-managed-workspace`、`entry-concierge-polish`，位于 `HEAD b3b11094`）。

---

## 0. 历史版本演进序列精准核查（UX v1 → v7 → v8）

经逐条核对本仓 `_backlog/_archive/research/`、`openspec/changes/archive/` 与 `git log`，BizSim 的界面与交互已经历 **7 代完整演进**，本轮顺位为 **第 8 代（UX v8）**：

| 代际 | 日期与锚点 | 核心视觉与体验定位 | 解决的关键问题 | 状态 |
|---|---|---|---|---|
| **UX v1** | `2026-10-23`（[`cockpit-v1`](../2026-10-23-cockpit-v1/README.md)） | 首个只读投影工程面板 | 验证 DSH 浏览器插槽与只读投影可行性 | 已归档 |
| **UX v2** | `2026-10-23 ~ 10-25`（[`cockpit-v2`](../2026-10-23-cockpit-v2-live/README.md) / `shell` / `surface` / `process`） | 单只读投影 + 双原生面（`Brief`/`Process` + `Cases` + token 化右栏壳） | 建立滚动所有权、纯 `--dsw-*` token 样式与中英双语基线 | 已归档 |
| **UX v3** | `2026-10-28`（[`executive-ux`](../2026-10-28-executive-ux/README.md)） | 管理者视角跃迁 | 从工程日志转向「判断 / 关键点 / 反方 / 缺口 / 下一步」五层表达 | 已归档 |
| **UX v4** | `2026-11-26`（[`dsh-native-ux-ui`](../2026-11-26-dsh-native-ux-ui/README.md)） | DSH 原生能力与三区信息架构 | 接入 `ui-primitives`、原生文档预览、左 `Cases` / 右合一 `BizSim`、环境感知槽位 | 已归档 |
| **UX v5** | `2026-11-28 ~ 12-02`（[`bizsim-decision-workbench-ux`](../2026-11-28-bizsim-decision-workbench-ux/README.md)） | 交互式商业决策工作台 | 新增 `Decision Studio`（龙卷风图 / 专家矩阵 / 悬停溯源 / 只读 What-If 试算）与 `Live Expert Room` | 已归档 |
| **UX v6** | `2026-12-03 ~ 12-05`（[`guided-intake-ux`](../2026-12-03-guided-intake-ux/README.md) + `view-model` 收敛） | 幕僚接待台 + 四态 `SessionMode` | 解决 Word/PDF/PPT/资料夹安全入库转换，统一 4 种会话模式状态机 | 已归档 |
| **UX v7** | `2026-12-06`（[`single-role-preset-surface`](../2026-12-06-single-role-preset-surface/README.md) + [`entry-ux-and-zero-workspace-friction`](../2026-12-06-entry-ux-and-zero-workspace-friction/README.md)） | **零阻力商业首屏入口** | 单角色默认 Lead、禁 `ui-agent-preset`/`ui-permission`、默认关代码 Diff、`BizSim` 空间命名、方案 A 三路微卡、无断链 `Cases` 空态 | **当前线上（`HEAD`）** |
| **UX v8（本轮目标）** | **`2026-12-06`** | **全旅程零困惑原生商业决策台** | **跨越「进门第 1 分钟」进入「推演中 → 拍板 → 试算 → 交付 → 复盘」全旅程与全桌面（设置 / `+` 菜单 / 输入栏 / 顶栏 / 右栏 / 案件库）彻底净化与三域正交重构** | **本轮研究定案** |

> **为什么定名 UX v8 而非 v7.5？**
> UX v7 是一次精准的**首屏入口手术**（解决“打开软件的第 1 分钟不被工作区/预设/权限/双按钮劝退”）。而本轮全桌面源码级审计暴露了 **20 项深水区摩擦**——核心集中在**发出第一份 BP 之后的 90% 真实使用时长**（推演进行中三条横条叠罗汉、右栏幽灵 Tab、`Decision Studio` 宽窄双栖分裂、双交付卡打架、设置弹窗裸奔成开发者 IDE、`+`/`/` 菜单泄露 7 个英文内部流程 Skill、14 处商业词与工程词混战、以及「只影响新推演」的设置按钮反而在推演中蹦出左下角）。这属于一次完整的**全旅程代际收口（UX v8）**。

---

## 1. 灵魂定调：借鉴极致方法论，但彻底按「商业决策推演」的问题本质设计

本轮借鉴同类 DSH 产品在「零困惑原生桌面 UX」上的极致打磨方法论（全量实证盘点、逐行源码核验、刀刃向内清冗余、诚实声明上游边界、无水分高保真原型），但**坚决拒绝照搬私人助理的界面形态与裁剪清单**。两类产品解决的问题存在本质分野：

| 维度 | 日常私人助理（`ai_dsh_assitant` V5.5） | 商业决策推演台（**BizSim UX v8**） | 对 UX v8 设计的决定性分歧 |
|---|---|---|---|
| **核心任务本质** | 高频轻量陪伴、多事项并行、跨天记忆沉淀、日常提醒规矩 | **低频、高 stakes、受治理的商业推演（BP → 依据锚定 → H0/H1/H2 人类拍板 → 情景与 What-If 试算 → 独立专家评审团 + 红队 → PEV 独立验证 → 可审计决策简报）** | 私人助理追求「无感轻闲聊」；BizSim 追求「**过程降噪但决策链透明、证据可溯源、拍板严肃可回溯**」 |
| **宿主 `tool-goal` / `ui-goal`** | 与事项/规矩打架的第四套冗余目标系统 → `command-goal` + `tool-goal` + `ui-goal` **整套全禁** | **`tool-goal` 是 BizSim Lead 驱动多阶段推演闭环的核心引擎**（[`presets/lead/preset.patch.yml`](../../../../packages/bizsim-pack/presets/lead/preset.patch.yml#L18-L93)），**绝不能禁！** 但 `ui-goal`（`GoalBar`）把内部 prompt 和「暂停/编辑/清除」按钮直接甩在用户脸上并与进度条叠罗汉 | **内核保留，表皮剥离**：100% 保留 `tool-goal` 与 `goal-round-driver`，**仅禁用纯浏览器 UI 插件 `ui-goal`** |
| **深度/档位控制** | 左下角 `快答 / 深想` 直接映射到模型 `reasoningEffort` | BizSim 有**独立于模型的商业方法论档位**（`自动 / 快：直接判断 / 中速：评审团+红队 / 慢：尽调+候选+PEV`）以及证据来源与交付物形式偏好，与模型 `Low/High effort` **完全不是一回事** | **绝不照抄 `快答/深想`** 绑架模型力度；反而要隐去模型按钮上的 `· Low` 尾巴，消除「模型力度 vs 推演档位」的双轨困惑 |
| **多代理角色表面** | 用户可自定义增删幕僚席位（表单渐进披露） | **固定方法论四角色**（证据分析师 / 红队质疑官 / 独立评审席 / 独立验证官），用户不配置席位，只关心「谁在反对、反方依据是什么、结论靠不靠谱」 | 重点净化 `ExpertToolCard` 与 `Process`：藏掉 `panel/verdicts/cfo.json`、`查看子会话 (analyst)`，用商业语言呈现评审现场 |
| **右栏空态 (`sidebar.right.tab.guide`)** | 通过 chain 槽整体替换 `sidebar.right.tab.guide` | 本仓已有明确负向护栏 **[R-041](../../../../openspec/rejected/cockpit.md#r-041)**（禁止整体替换 `sidebar.right.tab.guide`！） | **严守 `R-041`**：通过提高 additive guide 卡片优先级（`order: 5`）+ 商业中文定名 + 声明式禁用 `ui-sidebar-files` 净化右栏起点 |
| **人机拍板（HITL）与只读边界** | 轻量偏好确认芯片 | **商业推演的灵魂契约（[`CHARTER.md` §6](../../../../CHARTER.md#L56-L64) + [`R-037`](../../../../openspec/rejected/cockpit.md#r-037)）**：H0 立项框定、H1 路线选择、H2 方案采纳必须由人类在对话中留痕拍板；Cockpit 严格只读 | 在严守只读契约下，把「看简报/跑 What-If 试算 → 一键回到对话拍板/追问」做成零断点闭环 |

### BizSim UX v8 的四条商业决策台体验铁律 + 一条诚实工程红线

1. **三域正交，绝不幽灵嵌套、绝不双卡打架**：
   - **主画布「对话」** = 推演现场、H0/H1/H2 拍板台与单一最终交付呈现；
   - **主画布「决策台」** = 宽屏专属全景研判与敏感性试算室（龙卷风 + What-If + 专家光谱矩阵 + 情景表 + 悬停溯源），绝不再塞进窄右栏当幽灵 Tab；
   - **右侧随行栏「简报与过程」** = 边聊边看的随行摘要、推演实时进展与原始证据分屏阅读器。
2. **「影响下一次」和「正在跑这一次」严格时空分离**：只影响下一次新推演的「推演偏好（档位/证据/交付）」绝不在推演进行中霸占输入框左下角，只在立项前（空白首屏 / `/pace` / 顶栏次级入口）按需出现。
3. **满屏商业人话，审计坐标退居悬停与折叠**：商业决策者日常 85% 视线只看到商业问题、推荐判断、反方分歧、关键缺口、中文角色与中文产出名；`case-xxx`、`FINAL.md`、`BASIS.md`、`D-ID`、`PEV-A/C`、`state.json`、`payback_months (F-02)` 等工程标识统统退居 tooltip 或「审计明细」折叠层。
4. **推演中绝不给冰冷报错墙，更不给毁损引擎的危险按钮**：把推演早期的静态「未就绪缺字段清单」升级为「活的推演进展面板」；彻底移除让商业用户误关 Goal、误触内部 Skill、误进 YAML 配置文件的一切暗门。
5. **DSH-Native-First + 诚实边界红线**：严守 [`R-001`](../../../../openspec/rejected/platform.md#r-001)（零碰 `vendor/dsh`）、[`R-037`–`R-042`](../../../../openspec/rejected/cockpit.md) 与 [`R-059`](../../../../openspec/rejected/platform.md#r-059)；全部净化优先走声明式 `cordis.patch.yml` 与官方槽位，无法零 Hack 消除的 5 项上游宿主边界**如实标明**，不在原型里画任何虚假效果。

---

## 2. 全桌面与全生命周期源码级实证盘点（P0–P3 共 20 项）

基于 [`vendor/dsh/packages/bundle/base/cordis.patch.yml`](../../../../vendor/dsh/packages/bundle/base/cordis.patch.yml)、[`vendor/dsh/packages/bundle/web-app/cordis.patch.yml`](../../../../vendor/dsh/packages/bundle/web-app/cordis.patch.yml)、[`packages/bizsim-pack/cordis.patch.yml`](../../../../packages/bizsim-pack/cordis.patch.yml) 与 [`packages/bizsim-pack/src/client/`](../../../../packages/bizsim-pack/src/client/registration.mjs) 全量逐行核验，盘点出 UX v7 落地之后仍真实存在的 **20 项**困惑源：

### P0 · 主路径上的叠罗汉、幽灵导航、双卡打架与破坏性暗门（5 项）

| # | 用户实际看到什么 | 出现在哪 | 为什么破坏商业决策心智 / 引发真实风险 | 一手源码实证 |
|---|---|---|---|---|
| **P0-1** | **输入框上方「三条横条叠罗汉」+ 内部 Goal Prompt 与毁损按钮裸奔**：① `任务清单`（`TodoDock`）② `目标进行中：[含 H0/H1/H2、max_goal_rounds 的内部目标文本] [暂停][编辑][清除]`（`GoalBar`）③ `case-xxx [未就绪] [打开简报][收起进度]` + 5 步灯带（`CaseProgressDock`） | 推演进行中的 `conversation.input.dock` | ① 商业用户一开跑就被三条横条压垮对话可视高度（390px 窄屏几乎看不见聊天正文）；② `GoalBar` 暴露 Lead 内部编排目标词，用户手抖点「清除 / 暂停 / 编辑」直接破坏受治理推演循环。**注：`ui-goal` Node 半为空壳，禁用它 100% 保留 `tool-goal` 引擎！** | [`TodoPanel.tsx#L116-L117`](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/TodoPanel.tsx#L116-L117)（`order: 0`）· [`ui-goal/src/client/index.ts#L102-L154`](../../../../vendor/dsh/packages/client/ui-goal/src/client/index.ts#L102-L154)（`order: 10`）· [`GoalBar.tsx#L133-L174`](../../../../vendor/dsh/packages/client/ui-goal/src/client/GoalBar.tsx#L133-L174) · [`ui-goal/src/index.ts#L9`](../../../../vendor/dsh/packages/client/ui-goal/src/index.ts#L9) · [`registration.mjs#L294-L309`](../../../../packages/bizsim-pack/src/client/registration.mjs#L294-L309)（`order: 20`） |
| **P0-2** | **右栏「幽灵 Tab（Ghost Tab）」与 `DecisionView` 宽/窄双栖分裂**：右栏 `CockpitHub` 分段栏只有 3 个标签（`简报 / 过程 / 设置`），但点击简报里的「决策工作台」或只读横幅里的「决策工作台」后，右栏会切入第 4 个无标签隐藏页 `decision`，3 个 Tab 全部失焦，把 1120px 宽屏多列工作台硬塞进 ~380px 窄栏；同时顶栏又存在完全一样的 `决策` 主视图 Tab | 右侧栏 `CockpitHub` + 顶栏 `conversation.view` | ① 导航状态断裂（当前在哪个 Tab 看不出来，且容易迷路）；② 多列龙卷风/What-If/专家矩阵在窄右栏严重挤压；③ 用户分不清顶栏「决策」和右栏「决策工作台」是不是两套不同工具。 | [`cockpit-hub.mjs#L15`](../../../../packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs#L15) · [`cockpit-hub.mjs#L74-L87`](../../../../packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs#L74-L87) · [`brief.mjs#L290-L292`](../../../../packages/bizsim-pack/src/client/surfaces/brief.mjs#L290-L292) · [`ambient.mjs#L218-L223`](../../../../packages/bizsim-pack/src/client/surfaces/ambient.mjs#L218-L223) · [`registration.mjs#L259-L275`](../../../../packages/bizsim-pack/src/client/registration.mjs#L259-L275) |
| **P0-3** | **对话尾部「双交付卡同屏打架」**：Lead 调 `present` 交付 `FINAL.md` 时，`ui-deliverables` 渲染一张原生交付文件卡（预览 + 本地打开），紧挨下方 `order: 25` BizSim `DeliverableTurnCard` 又渲染第二张卡片 `已生成决策简报 · case-xxx · [打开简报][分屏预览 FINAL]` | 推演交付轮的 `conversation.chat.turnTail` | 一轮推演收官的高光时刻，底部连续叠出两张都指向「打开 FINAL.md」的卡片，显得零碎且像 Bug；同时 `DeliverableTurnCard` 还直接暴露了英文 `case-xxx` 与 `FINAL`。 | [`Deliverables.tsx#L98-L119`](../../../../vendor/dsh/packages/client/ui-deliverables/src/client/Deliverables.tsx#L98-L119) · [`registration.mjs#L369-L384`](../../../../packages/bizsim-pack/src/client/registration.mjs#L369-L384) · [`ambient.mjs#L287-L335`](../../../../packages/bizsim-pack/src/client/surfaces/ambient.mjs#L287-L335) |
| **P0-4** | **`+` / `/` 指令菜单严重工程污染**：商业用户点 `+` 或敲 `/` 撞见 **7 个全英文内部流程 Skill**（`/start`、`/intake`、`/basis`、`/simulate`、`/candidate`、`/synthesize`、`/deliver`）+ `/export`（导出原始 `.jsonl` 机器日志 ZIP）+ `/feedback`（研发反馈）+ `/permission`（宿主权限命令） | 输入框左下角 `+` 或键入 `/` | ① 误点 `/deliver` 或 `/basis` 会强行注入内部 `SKILL.md` 打乱推演阶段（禁用 `ui-skill` 零影响模型 `tool-skill`）；② 商业用户点 `/export` 以为能导出 Word/PDF 简报，结果下回原始 JSONL 日志 ZIP；③ 研发反馈 `/feedback` 令人出戏；④ `/permission` 虽在 v7 隐去输入框下拉，仍由宿主 `permission` 暴露在 `/` 菜单。 | [`ui-skill/src/client/index.ts#L167-L185`](../../../../vendor/dsh/packages/client/ui-skill/src/client/index.ts#L167-L185) · [`session-log-export/src/index.ts#L79-L86`](../../../../vendor/dsh/packages/session-query/session-log-export/src/index.ts#L79-L86) · [`base/cordis.patch.yml#L320-L321`](../../../../vendor/dsh/packages/bundle/base/cordis.patch.yml#L320-L321) · [`ui-message-feedback/src/client/index.ts#L135-L141`](../../../../vendor/dsh/packages/client/ui-message-feedback/src/client/index.ts#L135-L141) · [`permission-presets/src/index.ts#L256-L275`](../../../../vendor/dsh/packages/interaction/permission-presets/src/index.ts#L256-L275) |
| **P0-5** | **设置弹窗全线裸奔成开发者 IDE 配置中心**：左侧导航含 **`内置插件`**（下挂 `终端`、`Agent 循环`、`子智能体`、`网页搜索`——而 Lead 甚至关了 `search: false`！、`插件清单` 几十个 `@deepseek-ai/dsh-*` 包）；`通用设置` 顶栏挂 **`打开配置文件`**（直接开 YAML），列表里留着 **`显示代码工作视图`**（仍推销「轨迹/代码差异/Agent 预设」）、**`快捷键`**、**`上传 Session Log`** | 左下角 `⚙ 设置` 弹窗 | 任何商业用户点开设置只想改明暗主题、字体、中英文或配 API Key，却迎面撞上终端、Agent 循环并发、几十个内部插件包与 YAML 配置文件，一秒跌回 IDE 心理恐惧。**实证 8 个开发者设置插件 Node 半全为空壳、零强下游依赖！** | [`web-app/cordis.patch.yml#L263-L264`](../../../../vendor/dsh/packages/bundle/web-app/cordis.patch.yml#L263-L264) · [`web-app/cordis.patch.yml#L323-L324`](../../../../vendor/dsh/packages/bundle/web-app/cordis.patch.yml#L323-L324) · [`web-app/cordis.patch.yml#L431-L453`](../../../../vendor/dsh/packages/bundle/web-app/cordis.patch.yml#L431-L453) · [`SettingsDocumentAction.tsx#L38-L50`](../../../../vendor/dsh/packages/client/ui-settings-general/src/client/SettingsDocumentAction.tsx#L38-L50) · [`DeveloperToolsRow.tsx#L24-L36`](../../../../vendor/dsh/packages/client/ui-settings-general/src/client/DeveloperToolsRow.tsx#L24-L36) · [`ui-settings-general/src/client/locales.ts#L27-L33`](../../../../vendor/dsh/packages/client/ui-settings-general/src/client/locales.ts#L27-L33) |

### P1 · 推演中与研判期的高频视觉噪音与认知撕裂（6 项）

| # | 用户实际看到什么 | 出现在哪 | 为什么困惑 / 干扰决策 | 一手源码实证 |
|---|---|---|---|---|
| **P1-1** | **`ui-chat` 漏设 `performanceUsage: compact`**：每轮推演结束在助手消息下持续打印详细 Token / 缓存命中 / 吞吐统计 | 对话正文每轮底部（80% 视线停留区） | `cordis.patch.yml` 只设了 `transcriptView: compact`，`performanceUsage` 仍落在宿主默认值 `'detailed'`，把商业简报流变成了推理性能监控台。 | [`chat-settings.ts#L53`](../../../../vendor/dsh/packages/client/ui-chat/src/chat-settings.ts#L53) · [`packages/bizsim-pack/cordis.patch.yml#L40-L43`](../../../../packages/bizsim-pack/cordis.patch.yml#L40-L43) |
| **P1-2** | **右下角 `ModelSelect` 暴露 `· Low / Medium / High`，与 BizSim「推演档位（快/中速/慢）」形成双轨冲突** | 输入框右下角模型选择器 | 商业用户选了 BizSim「慢（尽调）」，却看见输入框右下角亮着 `DeepSeek · Low ▾`，彻底分不清谁决定推演深度、要不要两个都调。 | [`ModelSelect.tsx#L486`](../../../../vendor/dsh/packages/client/ui-model-selection/src/client/ModelSelect.tsx#L486) · [`dictionaries-zh.mjs#L298-L308`](../../../../packages/bizsim-pack/src/client/dictionaries-zh.mjs#L298-L308) |
| **P1-3** | **输入框正下方 `ContextMeter`（「上下文已用 XX%」Token 圆环）** | 输入框正下方 `data-composer-dock` | 商业推演动辄 5–10 轮，圆环数值攀升给非技术用户制造「要爆内存/快崩溃了」的假焦虑，点开更是 `系统提示词 / 工具定义 / 对话消息` 工程拆解。 | [`InputBar.tsx#L524`](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/InputBar.tsx#L524) · [`ContextMeter.tsx#L108-L178`](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ContextMeter.tsx#L108-L178) |
| **P1-4** | **会话顶栏工程仪表盘拥挤 + 4 个无用工程 UI 插件常驻内存**：顶栏并排 `对话\|决策` + `BizSim [状态] ▾` + `N 个子智能体` + `后台任务 (ui-jobs)`；同时 `ui-plan`、`ui-cordis`、`ui-workflow-run` 在 BizSim 毫无业务用途却持续挂载 | 会话顶栏 + 浏览器插件表 | 顶栏右侧挂件过多，在 1280px 分屏（开右栏）下快速挤压截断；`ui-jobs` 暴露 Shell 后台任务和 Kill，商业用户看不懂也绝不该去杀后台任务。 | [`ui-jobs/src/client/index.ts#L35-L52`](../../../../vendor/dsh/packages/client/ui-jobs/src/client/index.ts#L35-L52) · [`web-app/cordis.patch.yml#L346-L367`](../../../../vendor/dsh/packages/bundle/web-app/cordis.patch.yml#L346-L367) · [`web-app/cordis.patch.yml#L456-L457`](../../../../vendor/dsh/packages/bundle/web-app/cordis.patch.yml#L456-L457) |
| **P1-5** | **专家卡（`ExpertToolCard`）、`Process` 与 `What-If` 试算器裸露文件路径、英文角色 ID 与机器公式名**：按钮写 **`打开产出: panel/verdicts/cfo.json`**、**`查看子会话 (analyst)`**；What-If KPI 卡片写 **`payback_months (F-02)`** | 对话专家卡 / 右栏 `过程` / `Decision Studio` What-If | 商业决策者读到一半突然撞见 Unix 相对路径、英文角色 ID 与下划线变量名 + 公式编号，体验瞬间割裂。 | [`tool-views.mjs#L243-L250`](../../../../packages/bizsim-pack/src/client/surfaces/tool-views.mjs#L243-L250) · [`process.mjs#L239`](../../../../packages/bizsim-pack/src/client/surfaces/process.mjs#L239) · [`decision-studio.mjs#L71`](../../../../packages/bizsim-pack/src/client/surfaces/decision-studio.mjs#L71) |
| **P1-6** | **推演早期（`not_ready`）右栏是冰冷静态「缺字段报错墙」而非「活推演现场」** | 刚立项/建模中的右栏 `简报` 与宽屏 `决策` 页 | 用户发完 BP、系统正在紧锣密鼓跑依据/情景/专家团时，右栏只显示灰框「简报还没准备好」+ 缺失字段清单 + `技术明细（原始缺失字段）`，既看不到已经跑出的阶段进展，反而让人误以为出错了。 | [`brief.mjs#L59-L93`](../../../../packages/bizsim-pack/src/client/surfaces/brief.mjs#L59-L93) · [`dictionaries-zh.mjs#L360-L372`](../../../../packages/bizsim-pack/src/client/dictionaries-zh.mjs#L360-L372) |

### P2 · 右栏起点、全界面术语双轨分裂与次级面摩擦（4 项）

| # | 用户实际看到什么 | 出现在哪 | 为什么困惑 | 一手源码实证 |
|---|---|---|---|---|
| **P2-1** | **右栏起始页（Guide）：`工作区文件` 排第一，BizSim 自己排第二且叫半英文 `BizSim Cockpit`** | 展开空右栏时的 Guide 起始页 | 商业用户点开右栏，第一张卡片竟是代码目录树（点开直面 `runs/case-xxx/state.json`、`CURRENT.md`），第二张才叫半英文 `BizSim Cockpit`。**注：须严守 `R-041` 不整块替换 `sidebar.right.tab.guide`！** | [`ui-sidebar-files/src/client/definition.tsx#L31-L38`](../../../../vendor/dsh/packages/client/ui-sidebar-files/src/client/definition.tsx#L31-L38)（`order: 10`）· [`registration.mjs#L110-L116`](../../../../packages/bizsim-pack/src/client/registration.mjs#L110-L116)（`order: 40`）· [`dictionaries-zh.mjs#L4`](../../../../packages/bizsim-pack/src/client/dictionaries-zh.mjs#L4) |
| **P2-2** | **14 处商业语言 vs 工程黑话混战**：`BizSim Cockpit`、`FINAL` / `分屏预览 FINAL`、`BASIS.md / SCENARIOS.md / ASSESSMENT.md / PANEL.md`、`这个 run 是怎么做出来的`、`决策偏好（Criteria）`、`（不直接写 state）`、硬编码 `D-ID: 12` / `DEC: 3`、`新建会话` / `会话已挂接` / `会话未挂接`、`H0 待填写` / `PEV-A` / `PEV-C`、`修复 assessment/DECISION.json`、全界面主标题用英文 slug `case-coffee-...` 替代中文商业问题 | `Brief` / `DecisionView` / `Process` / `Cases` / `Ambient` / `Settings` | 商业决策者满眼都是内部协议缩写与文件名，读不懂也不敢点；且最核心的「本次决策问题」进了单案后反而被隐藏，抬头只剩一串英文 `case-xxx` slug。 | [`dictionaries-zh.mjs`](../../../../packages/bizsim-pack/src/client/dictionaries-zh.mjs#L4-L378) · [`dictionaries-zh-intake.mjs#L75-L80`](../../../../packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs#L75-L80) · [`decision-studio.mjs#L178-L301`](../../../../packages/bizsim-pack/src/client/surfaces/decision-studio.mjs#L178-L301) · [`ambient.mjs#L241`](../../../../packages/bizsim-pack/src/client/surfaces/ambient.mjs#L241) |
| **P2-3** | **`@` 引用菜单（`ui-reference`）暴露内部 `runs/` 工程文件与子代理会话** | 输入框键入 `@` | 商业用户可能用 `@` 引用项目资料，但菜单同时列出 `runs/case-xxx/state.json` 与内部 `analyst`/`critic` 子代理会话（须保留 `@` 能力，沉淀过滤诉求至上游）。 | [`ui-reference/src/client/index.ts#L50-L60`](../../../../vendor/dsh/packages/client/ui-reference/src/client/index.ts#L50-L60) |
| **P2-4** | **只读历史案件三重警告叠加 + 文案指位自相矛盾**：输入框锁定条写着「在项目工作区点击右上『开启全新商业推演』」（实际按钮在下方的 `CaseProgressDock` 里，不在右上！），同时 Dock 叠 4 个按钮 + 右栏又渲染一遍简报和续跑按钮 | 从 `Cases` 点开历史已结/断链案件 | 想安静复盘历史简报，满屏却是锁定警示与重复按钮，且文案把用户指错方向。 | [`viewer-lock.mjs#L253`](../../../../packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs#L253) · [`dictionaries-zh.mjs#L136`](../../../../packages/bizsim-pack/src/client/dictionaries-zh.mjs#L136) · [`ambient.mjs#L195-L232`](../../../../packages/bizsim-pack/src/client/surfaces/ambient.mjs#L195-L232) |

### P3 · 刀刃向内：7 代叠加后的自家入口冗余、语义错位与决策闭环断点（5 项）

| # | 位置 | 现状 | 问题实质 |
|---|---|---|---|
| **P3-1** | **「推演设置」5 处入口 + 致命时空倒错** | ① 空白 Hero 右侧 `推演节奏` ② **推演中**左下角拆分按钮 `[设置 · 自动][▾]` ③ 顶栏 `BizSim ▾ → 推演设置` ④ 右栏 `设置` Tab ⑤ `/pace` 与 `/bizsim` | [`settings.mjs`](../../../../packages/bizsim-pack/src/client/surfaces/settings.mjs#L274) 明确只在非空白（推演中）显示左下角拆分按钮，但 [`dictionaries-zh.mjs#L297`](../../../../packages/bizsim-pack/src/client/dictionaries-zh.mjs#L297) 写明 **「只影响新推演」**！结果：开跑前藏起来，开跑后反而蹦在最显眼位置误导用户以为能调当前推演档位！ |
| **P3-2** | **`Brief`（右栏）与 `DecisionView`（主画布）机械重复 + 入口 5 处发散** | 两者顶部都重复画结论卡/元信息/关键点/反方/缺口/你的决定/证据底栏；「打开简报/决策台」分布在 5 处 | 右栏 `Brief` 太重、主画布 `决策`（仅两字）又太隐蔽，用户常常只在窄右栏扫完文字，根本没发现宽屏 `Decision Studio` 里的敏感性龙卷风、What-If 试算与专家光谱矩阵！ |
| **P3-3** | **`Cases` 卡片 9 元素信息过载**（[`case-card.mjs#L56-L81`](../../../../packages/bizsim-pack/src/client/surfaces/case-card.mjs#L56-L81)） | 单张卡片一行塞满：推荐 + 待决 + `当前` + `BizSim` 工作区胶囊 + 英文 slug + 阶段 + 时间 + 就绪度 + `会话已挂接/未挂接/已失效`（最多 6 枚 Tag） | 99% 单工作区用户被迫每行重复看 `BizSim` 胶囊和 `会话已挂接` 工程状态，淹没了真正重要的「商业问题 + 结论/待决状态」。 |
| **P3-4** | **H0 / H1 / H2 拍板闭环在右栏断档** | `Brief` 里的「你的决定」只写冷冰冰的 `在对话里回答；这里只读`，没有一键聚焦对话拍板区的行动按钮；What-If 草稿塞入 `（不直接写 state）` | 商业用户刚在右栏或决策台看完反方分歧准备拍板，却缺少顺滑回流到对话拍板卡的唯一主动作（须严守 `R-037` 只读不写状态，但可提供纯 UI 聚焦/草稿引导）。 |
| **P3-5** | **`Process`（过程页）7 段数据库 dump 化**（[`process.mjs#L117-L257`](../../../../packages/bizsim-pack/src/client/surfaces/process.mjs#L117-L257)） | 把 `Brief` 已有的「缺口」「重开条件」「专家意见」原样复制一遍，再叠上「不是真实董事会决定」警示、8 阶段轨、PEV、HITL、技术校验与英文角色子会话按钮 | `过程` 页与 `简报` 页边界糊成一团，商业用户需要一个聚焦「结论怎么产出的、可信度打几折、谁投了反对票、人类拍过哪些板」的清爽审计账本。 |

---

## 3. UX v8 八条 Owner 架构拍板（全量核验可落地性与护栏合规）

### 拍板 1：DSH 原生桌面二次深度净化（声明式禁用 18 项纯 UI/开发者插件 + 补齐 `performanceUsage: compact`）

严格遵循 [`R-001`](../../../../openspec/rejected/platform.md#r-001) 与 [`R-059`](../../../../openspec/rejected/platform.md#r-059)（全部写在 `packages/bizsim-pack/cordis.patch.yml`，可被用户 profile patch 覆盖；**零禁用任何 BizSim Lead 依赖的宿主引擎、权限底座与工具**）：

1. **`ui-chat` 补齐性能用量简洁默认**：
   - 将 `ui-chat.config` 从仅 `{ transcriptView: compact }` 升级为 **`{ transcriptView: compact, performanceUsage: compact }`**（两项均经 [`ui-chat/src/index.ts#L30-L35`](../../../../vendor/dsh/packages/client/ui-chat/src/index.ts#L30-L35) 实证为 volatile 公开字段，同步更新 [`transcript-detail-default.spec.mjs`](../../../../tests/contracts/transcript-detail-default.spec.mjs)）。
2. **新增 18 项声明式 `disabled: true`（叠加 v7 既有 7 项，总计 25 项，均在 `vendor/dsh` 发布闭包内零 unmatched warning）**：
   - **推演态叠罗汉与无用工程面（5 项）**：`ui-goal`（**保留 `tool-goal` 与 `goal-round-driver` 引擎！**）、`ui-plan`、`ui-jobs`、`ui-cordis`、`ui-workflow-run`；
   - **`+` / `/` 菜单净化（4 项）**：`ui-skill`（**保留 `tool-skill` 与 Lead 7 项技能加载！**）、`session-log-download`（移除误导性 `/export`）、`command-feedback`、`ui-message-feedback`（移除研发 `/feedback` 与消息反馈浮层）；
   - **设置弹窗开发者全家桶（8 项）**：`ui-settings-plugins`、`ui-settings-plugin-inventory`、`ui-settings-shell`、`ui-settings-agent-loop`、`ui-settings-subagent`、`ui-settings-web-search`、`ui-shortcuts`（**保留底层 `shortcuts` 服务，热键照常生效！**）、`ui-settings-session-log`；
   - **右栏代码文件树（1 项 · Owner 终裁纳入）**：`ui-sidebar-files`（实查 [`ui-open-in-app/src/client/index.ts#L43,L106-L134`](../../../../vendor/dsh/packages/client/ui-open-in-app/src/client/index.ts#L43) 零强依赖；商业用户读简报/依据走 `ui-sidebar-documentpreview`，本地打开文件/目录走 `ui-open-in-app`——[`catalog.ts#L183`](../../../../vendor/dsh/packages/host/open-in-app/src/catalog.ts#L183) 默认首位即 `finder`/`explorer`；彻底避免商业用户点开右栏撞进 `.bizsim.json` / `state.json` 骨架树，维护者仍可用 profile patch `disabled: false` 恢复）。
3. **绝对禁止禁用的 BizSim 业务内核与安全底座清单（红线锁死）**：
   - 引擎、权限与工具：`permission`（**Owner 终裁保留，见拍板 8 #3**）、`sandbox-policy`、`approval`、`tool-goal`、`goal`、`goal-round-driver`、`tool-skill`、`skill`、`tool-todo`、`tool-bash`、`tool-fs`、`tool-fs-search`、`tool-web`、`tool-subagent*`、`tool-ask-user`、`tool-present`；
   - 商业 UI 底座：`ui-conversation`、`ui-chat`、`ui-sidebar`、`ui-sidebar-right`、`ui-sidebar-documentpreview`、`ui-workspace`、`ui-deliverables`、`ui-open-in-app`、`ui-user-questions`、`ui-subagent`、`ui-model-selection`、`ui-attachment`、`ui-reference`、`ui-commands`、`ui-input-trigger`、`shortcuts`、`ui-settings-general`、`ui-settings-models`、`ui-settings-account`。

### 拍板 2：消灭 `conversation.input.dock`「三条横条叠罗汉」，打造单行商业推演阶段带

1. 禁用 `ui-goal` 后，`GoalBar`（`order: 10`）及其危险的「暂停/编辑/清除」按钮彻底退场，而 Lead 的 `tool-goal` 长程推进引擎照常运转；
2. 重构 `CaseProgressDock`（`order: 20`）为**极简单行商业阶段条**：
   - 标题用**商业问题摘要**（截断 ≤ 24 字，悬停显完整问题与 slug），取代冷冰冰的 `case-coffee-shop-...`；
   - 6 步商业灯带（`立项 · 依据 · 情景 · 评审 · 验证 · 简报`）默认**同行或紧凑单行展示**，标亮当前阶段；
   - 当存在待决人类决策（H0/H1/H2）时，右侧高亮柔和琥珀徽章 **`待你拍板：路线选择`**；
   - 右侧只留 **1 个主入口**（简报就绪时为 **`全景决策台 ↗`**，早期为 **`查看进展`**）+ 折叠切换，消灭与顶栏/右栏的重复按钮群；
3. 对 `TodoPanel`（`order: 0`，内嵌于 `ui-conversation`）：当同一 `[data-slot="conversation.input.dock"]` 内已挂载 BizSim `.bsim-dock` 时，采用稳定语义选择器 `[data-slot="conversation.input.dock"]:has(.bsim-dock) [data-testid="todo-panel"] { display: none; }` 静默让位给 BizSim 治理阶段带（零影响非 BizSim 会话，零破坏 Lead 内部 `tool-todo` 规划能力！）。

### 拍板 3：三域彻底正交重构（消灭幽灵 Tab、双交付卡、时空错位 `SettingsEntry` 与右栏代码树）

建立商业用户一秒看懂的**三域正交信息架构**：

| 界面域 | 唯一职责 | 保留元素 | 砍掉 / 迁移的冗余 |
|---|---|---|---|
| **主画布 ·「对话」视图** | **推演现场、H0/H1/H2 拍板与单交付收口** | 简洁 `compact` 对话流 + 中文化 `ExpertToolCard` + 原生 `ui-user-questions` 决策卡 + 单行商业阶段带 + **唯一交付卡**（复用 DSH 原生 `ui-deliverables` 的 `FINAL.md` 交付卡 + `ui-open-in-app` 本地外开；`DeliverableTurnCard` 收敛为**仅在未触发原生 `present` 时兜底**或仅提供轻量「在全景决策台打开 / 试算」单行副链，彻底消除双卡重复「分屏预览 FINAL」！） | 移除 `GoalBar`；移除**推演进行中**输入框左下角的 `SettingsEntry` 拆分按钮（因为「推演偏好只影响新推演」，推演中放它纯属误导！）；保留空白首屏 `HeroOptionsEntry` 与 `/pace` 命令作为新推演偏好入口 |
| **主画布 ·「决策台」视图**（由 `决策` 升级定名） | **宽屏深度研判与 What-If 试算全景室** | 顶部商业问题 + 结论 Hero + 敏感性龙卷风 + 交互式敏感性试算台（商业中文 KPI 名）+ 独立专家评审团光谱矩阵 + 情景矩阵 + 关键假设/反方/缺口 + 底部拍板回流条 | **彻底删除 `CockpitHub` 里的 `decision` 幽灵分支**！右栏 `Brief` 里的「进入全景决策台」按钮直接调用 `openView(VIEW_ID)`（或 `conversation` 视图切换服务）切到宽屏主画布「决策台」，绝不把 1120px 工作台塞进 380px 窄栏！ |
| **右栏随行 ·「简报与过程」**（`BizSim` Tab） | **边聊边看的随行决策摘要 + 过程可信度 + 分屏阅读证据文档** | **纯净双 Tab：`简报` \| `过程`**（将低频的「新推演偏好」从主分段栏撤出，仅在空白态或顶栏下拉「新推演偏好…」按需打开）；右栏空态 Guide 严守 **`R-041`** 不整块替换，将 BizSim additive guide 提至 **`order: 5` 首位**、文案改为 **`商业决策简报` / `查看判断、风险、推演过程与证据`**，并声明式禁用 `ui-sidebar-files`（本地文件兜底完全交由 `ui-open-in-app`） | 砍掉幽灵第 4 页；砍掉右栏空态排第一的 `工作区文件` 裸目录树；砍掉 `BizSim Cockpit` 英文名 |
| **会话顶栏 · 极简商业胶囊** | **单点状态锚点** | `对话 \| 决策台` 双视图切换 + 极简 `SessionHeaderChip`（仅显示当前状态点 + 唯一结论/阶段胶囊，点开只保留 3 项：`随行简报` / `推演过程` / `新推演偏好…`，移除重复的 `分屏预览 FINAL` 与 `案件总览`——左侧栏已有 `案件` 唯一入口！） | 禁用 `ui-jobs` 释放顶栏拥挤空间；去掉重复跳转项与裸露 `case-xxx` 元信息行 |

### 拍板 4：净化 `+` / `/` 指令菜单与输入框视觉（彻底斩断「模型力度 vs 推演档位」双轨混淆）

1. **`+` / `/` 菜单净化结果**：禁用 `ui-skill`、`session-log-download`、`command-feedback`、`ui-message-feedback` 后，商业用户点 `+` 或输入 `/` 仅见纯净商业指令：
   - **`添加文件（/file）`**（上传单份 BP）
   - **`商业决策台（/bizsim）`**（快捷切换简报/过程/案件）
   - **`新推演偏好（/pace）`**（设置下一次新推演的档位）
   - **`切换模型（/model）`**
   - *(诚实边界见拍板 8：宿主 `permission` 插件注册的 `/permission` 需单独权衡是否禁用宿主行或提上游隐藏)*
2. **消除输入栏最后两处工程师监控噪音**：
   - 隐藏输入栏下方 `ContextMeter` 百分比圆环（稳定语义选择器 `[data-composer-dock]:has(button[aria-label*="上下文"], button[aria-label*="context" i]) button[aria-haspopup="dialog"]` 或 `ContextMeter` 根包装）；
   - 静默隐藏右下角模型按钮外表面上的 `· Low / Medium / High` 尾巴（避免商业用户将其与 BizSim「推演档位：快/中速/慢」混淆；保留点开菜单后的原生能力并诚实声明两级菜单边界）。

### 拍板 5：设置弹窗收口为消费级纯净双栏（「通用设置 + 模型」）

1. 声明式禁用 8 项纯开发者设置插件：`ui-settings-plugins`、`ui-settings-plugin-inventory`、`ui-settings-shell`、`ui-settings-agent-loop`、`ui-settings-subagent`、`ui-settings-web-search`、`ui-shortcuts`（保留 `shortcuts` 运行时服务）、`ui-settings-session-log`；
2. `通用设置` 内部精准净化（零 `:nth-child` 脆弱依赖）：
   - 隐藏顶栏 **`打开配置文件`**：精确锚定 `[data-slot="settings.action"] { display: none; }`（经 [`SettingsRoot.tsx#L92`](../../../../vendor/dsh/packages/client/ui-settings-general/src/client/SettingsRoot.tsx#L92) 实证，该槽位仅此一项）；
   - 隐藏 **`显示代码工作视图`**：精确锚定 `[data-shortcut-modal="settings"] [data-slot="settings.general.item"]:has([aria-label="显示代码工作视图"], [aria-label="Show coding view"]) { display: none; }`（经 [`DeveloperToolsRow.tsx#L30`](../../../../vendor/dsh/packages/client/ui-settings-general/src/client/DeveloperToolsRow.tsx#L30) 与 [`locales.ts#L31,L79`](../../../../vendor/dsh/packages/client/ui-settings-general/src/client/locales.ts#L31) 实证，并配客户端契约单测锁定！）；
3. **诚实列出设置弹窗最终保留的全部消费级选项**：
   - 左侧仅 2–3 栏：**`通用设置`、`模型`**（如启用账号登录则含 `账号`，零 `内置插件` / 零 `Agent 预设`）；
   - `通用设置` 内仅留：`外观主题`、`界面语言`、`工作步骤展示（默认简洁）`、`工作步骤收起时机`、`性能与用量（默认简洁）`、`网页链接打开方式`、`繁忙时的发送行为`、`当前版本`。

### 拍板 6：推演进行中（Active Run）、H0/H1/H2 拍板闭环与只读复盘的极致打磨

1. **推演早期（`not_ready`）右栏重构为「活推演现场卡」**：
   - 告别灰框报错式的「简报还没准备好 + 缺失字段列表 + 技术明细」；
   - 改为**「正在推进推演」活卡片**：展示商业问题标题 + 实时阶段进度条（已完成几步 / 当前正在做什么，如「正在核对财务依据并召集独立专家评审团」）+ 若停在 H0/H1/H2 待决点，直接置顶高亮决策卡问题与备选后果 + 主 CTA **`回到对话确认并继续 →`**（聚焦输入框或自动切回 `chat` 视图），底层原始缺失字段退入最底端可折叠的「诊断详情」；
2. **专家卡（`ExpertToolCard`）与 What-If 试算台去工程味**：
   - `ExpertToolCard` 按钮由 `打开产出: panel/verdicts/cfo.json` 改为商业中文 **`查阅评审意见`** / **`查阅红队报告`** / **`查阅证据表`** / **`查阅验证报告`**（保留 `title` 悬停显示真实路径供审计），`查看子会话` 改为 **`查看完整推理过程`**；
   - `WhatIfLab` KPI 卡片优先显示指标商业中文标签（由 projection/studio 提供友好 `label`，若缺失则做人性化格式化），把 `(F-02)` 公式编号退入悬停提示；What-If 回对话草稿去掉 `（不直接写 state）` 改为「请基于以下假设调整重新评估对结论的影响（仅作试算，不修改当前案件记录）：」；
3. **打通「简报 / 决策台 → 对话拍板」单键闭环**：
   - 严守 `R-037`（不在右栏/工作台直接写 `state.json`），但在存在待决 H0/H1/H2 时，右栏 `简报` 与宽屏 `决策台` 均提供清晰一致的 **`回到对话拍板 →`** 动作（切回 `chat` 视图并平滑滚动/聚焦至对话底部拍板卡）；
4. **只读历史案件收口为单一温和复盘态**：
   - 修正 [`dictionaries-zh.mjs#L136`](../../../../packages/bizsim-pack/src/client/dictionaries-zh.mjs#L136) 错误指位文案（「点击右上」与「项目工作区」），改为简洁温和的底部单行复盘横幅：**「历史案件 · 只读复盘模式」** + 最多 2 个核心动作（有待决 H1/H2 时：**`新开对话继续拍板`** + **`打开全景决策台`**；已结案时：**`打开全景决策台`** + **`开启新推演`**），不再用红框警告 + 4 按钮轰炸复盘中的决策者。

### 拍板 7：全界面 14 处商业词表大扫除、`Cases` 极简卡片与 `Process` 去重

1. **全界面商业标题优先**：`SessionHeaderChip`、`CaseProgressDock`、`CockpitHub`、`DecisionView`、`DeliverableTurnCard` 主标题一律优先展示**商业问题摘要**（无问题时显示「立项中推演」），英文 `case-<slug>` 退居次级灰字或悬停提示；
2. **14 处工程词表双语净化**（严守 [`CHARTER.md` §10](../../../../CHARTER.md#L91-L98)，`dictionaries-zh*.mjs` 与 `dictionaries-en*.mjs` 同提交 100% 键集对齐）：

| 现行工程词（UX v7） | UX v8 商业人话（中文） | UX v8 商业人话（English） | 审计退居位 |
|---|---|---|---|
| `BizSim Cockpit` | `商业决策简报` | `Decision Brief` | — |
| `FINAL` / `分屏预览 FINAL` | `完整决策简报` / `分屏阅读完整简报` | `Full Decision Brief` / `Read Full Brief` | Tooltip 显 `deliverables/FINAL.md` |
| `BASIS.md` / `SCENARIOS.md` / `ASSESSMENT.md` / `PANEL.md` | `证据依据` / `情景测算` / `综合评估` / `专家评审录` | `Evidence Basis` / `Scenarios` / `Assessment` / `Expert Panel` | Tooltip 显真实文件名 |
| `这个 run 是怎么做出来的` | `本次推演边界与未覆盖项` | `Scope & Uncovered Items` | — |
| `决策偏好（Criteria）` | `决策准绳` | `Decision Criteria` | — |
| `What-If 交互试算器` / `（不直接写 state）` | `敏感性试算台` / `（仅作试算，不修改当前案件记录）` | `Sensitivity Lab` / `(draft only; does not alter case records)` | — |
| 硬编码 `D-ID: 12 · DEC: 3` | `判断条目 12 项 · 人工决策 3 项` | `12 Judgments · 3 Human Decisions` | 折叠审计明细保留编号 |
| `新建会话` / `新会话 → 贴 BP` | `新建推演` / `新建推演 → 提交计划书或想法` | `New Simulation` / `New simulation → submit BP or idea` | — |
| `会话已挂接` / `会话未挂接` / `会话已失效` | 卡片默认隐藏正常态；仅异常时标 `只读复盘` / `需新开续跑` | Hidden when live; `Read-only` / `Resume in new chat` only when needed | 详情页次级信息 |
| `H0 待填写` / `PEV-A` / `PEV-C` | `待确认立项` / `独立评估验证` / `候选方案独立验证` | `Awaiting Framing` / `Independent Assessment Check` / `Candidate Verification` | 折叠审计明细保留代号 |
| `查看子会话 (analyst)` | `查看推理记录 · 证据分析师` | `View Reasoning · Evidence Analyst` | — |
| `打开产出: panel/verdicts/cfo.json` | `查阅评审意见` | `Open Verdict` | Tooltip 显相对路径 |
| `修复 assessment/DECISION.json` / `state.json 无法读取` | `该案件简报记录已损坏，无法读取` | `Brief record is corrupted and unreadable` | 折叠诊断显具体路径 |
| `只写工作区的设置文件；不碰案件文件` | `仅作为下一次新推演的默认偏好，不影响已有案件` | `Applies to future simulations only; existing cases stay untouched` | — |

3. **`Cases` 卡片极致降噪（9 元素 → 4 要素）**：每张案件卡只突出 **① 商业问题标题（2 行加粗）② 唯一核心状态徽章（`待你拍板` / `有条件进入` / `推进中` / `已阻塞`）③ 当前阶段 · 相对更新时间 ④ 单主按钮 `打开`（点卡面静默预览简报）**；仅当用户注册了 ≥ 2 个工作区时才显示工作区胶囊，日常彻底隐藏英文 slug、`就绪度`、`会话已挂接` 等工程元数据。
4. **`Process` 过程页去重聚焦**：移除与 `Brief` 重复的「缺口」「重开条件」段；聚焦四块不可替代内容——**① 口径与可信度总览 ② 8 阶段推进轨 ③ 专家团立场与独立验证摘要（带中文角色推理直达）④ 人类拍板留痕与折叠审计校验历史**。

### 拍板 8：诚实声明 5 项 DSH 上游边界（零黑魔法、零虚假原型承诺）

严格遵守 `R-001` 与 `R-040`，以下 5 项限制无法在不改 `vendor/dsh` 且不引入脆弱 DOM Hack 的前提下彻底消除，UX v8 **诚实保留并在原型中如实呈现**，同时沉淀为上游 DSH 诉求：

1. **空白首页原生占位符**（「描述你想要构建的内容, / 调用指令, @ 文件或对话」）：硬编码于 `ui-conversation/src/client/locales.ts#L23`，严守 `R-040` 不做 `::after` 伪元素或 `ctx.locale` 篡改；沉淀上游诉求 `conversation.hero.placeholder`。
2. **`ModelSelect` 点开后的原生两级菜单**（`模型 >` + `思考力度 >`）：可在外层按钮静默隐藏 `· Low` 尾巴消除主屏干扰，但点开菜单后的二级行由上游 `ModelSelect.tsx#L507-L523` 控制；原型中如实还原点开效果。
3. **宿主 `permission` 插件注册的 `/permission` 斜杠命令（Owner 终裁：保留宿主 `permission`，诚实接受底部极低频残留）**：
   - **一手源码实证**：实查 [`permission-presets/src/index.ts#L237-L256,L428-L456`](../../../../vendor/dsh/packages/interaction/permission-presets/src/index.ts#L428-L456) 与 [`ui-commands/src/client/service.ts#L228-L235`](../../../../vendor/dsh/packages/client/ui-commands/src/client/service.ts#L228-L235)，`permission` 并非纯 UI 插件，而是在每个会话 `session/created` 发布前执行 `pinInitialPermission`、将 `permission/preset` + `sandbox/mode` + `approval/policy` 持久化写入会话日志的**核心宿主安全状态锚定器**，保障重放、升级及子代理委派（[`child-agent.ts#L249`](../../../../vendor/dsh/packages/subagent/subagent/src/child-agent.ts#L249)）的一致性；同时本仓 `tools/dev/{gui,headless}.sh` 均依托此权限模型运行。
   - **用户体验 vs 工程风险换位终裁**：UX v7 禁用 `ui-permission` 后，主屏、输入栏、设置弹窗已 **100% 零权限控件**；UX v8 净化后 `+`/`/` 菜单只剩 4 条商业指令，且商业用户 95%+ 路径不进入斜杠菜单，列表末尾安静存在一行无弹窗 `/permission` 文本命令的边际干扰远小于硬拆宿主核心权限锚定器的系统风险。因此 **Owner 正式拍板保留 `permission` 不禁用**，并在原型中诚实呈现，同时向 DSH 上游沉淀 `permission.registerCommand: false` 可选开关诉求。
4. **`@` 引用菜单（`ui-reference`）对 `runs/` 与子代理会话的排除**：保留 `@` 方便用户引用项目资料，沉淀上游 `ui-reference` 路径/会话过滤配置诉求。
5. **左侧栏 `工作区` 树与 `案件` 的并存结构**：`ui-workspace/src/client/stores.ts` 当前无配置项支持单托管空间扁平会话列表（同 UX v7 Tier 3B 诉求）；UX v8 维持 `BizSim` 友好空间标题，等待上游 `workspaceMode: 'managed-default'` 落地后一步收平。

---

## 4. Before（UX v7 现状）vs After（UX v8 目标态）全界面对照矩阵

| 界面区域 | UX v7 现状（`HEAD`） | UX v8 目标态（零困惑商业决策台） |
|---|---|---|
| **推演中 `input.dock`** | **`TodoPanel` + `GoalBar`（含内部 prompt 与暂停/编辑/清除）+ `CaseProgressDock` 三条叠罗汉** | **唯一单行商业阶段带**：商业问题摘要 + 6 步灯带 + 待决高亮 + 一键入口（`tool-goal` 内核照跑） |
| **输入栏底部** | 推演中左下角蹦出「只影响新推演」的 `[设置 · 自动][▾]`；右下角 `[模型 · Low ▾]`；下方 `12%` Token 圆环 | **左下角仅 `+`（及导入后工具入口），时空零错位**；右下角纯净 `[模型 ▾]`；隐去 Token 焦虑环 |
| **`+` / `/` 指令菜单** | 11+ 项大杂烩：含 **7 个英文内部 skill**（`/start`…`/deliver`）、`/export`（原始日志）、`/feedback`、`/permission` | **纯净商业菜单**：`添加文件（/file）`、`商业决策台（/bizsim）`、`新推演偏好（/pace）`、`切换模型（/model）`（诚实标注 `/permission` 边界） |
| **对话正文与交付尾** | `performanceUsage: detailed` 每轮刷 Token 统计；交付轮 **`ui-deliverables` + `DeliverableTurnCard` 双卡打架**；专家卡露裸路径 `panel/verdicts/cfo.json` | **`transcriptView: compact` + `performanceUsage: compact`**；**单交付卡**（原生文件交付 + 本地外开 + 轻量全景入口）；专家卡纯商业中文按钮 |
| **顶栏导航与工作台** | `决策` 两字含糊；右栏点「决策工作台」掉进无高亮 **Ghost Tab** 窄栏挤压；顶栏挤满 `ui-jobs` + `子智能体` + 5 项下拉 | **主画布 `对话 \| 决策台` 清晰双视图**（宽屏专属全景试算，彻底消灭幽灵 Tab）；禁 `ui-jobs`；极简 3 项状态胶囊 |
| **右栏随行面板与起点** | 空态 Guide `工作区文件` 排第一、`BizSim Cockpit` 排第二；推演早期是灰框「简报还没准备好 + 缺字段墙」；3 个 Tab 混放「新推演设置」 | **纯净双 Tab `简报 \| 过程`**；推演早期呈现**「活推演现场卡」**；Guide 严守 `R-041` 将「商业决策简报」排首位并禁 `ui-sidebar-files` |
| **设置弹窗** | `内置插件` 全家桶（终端/Agent 循环/子智能体/网页搜索/几十个插件包）+ `打开配置文件` + `显示代码工作视图` + `快捷键` + `Session Log` | **消费级纯净双栏「通用设置 + 模型」**，零开发者插件、零 YAML 按钮、零代码视图开关 |
| **案件库与只读复盘** | 单卡 8–9 个元素（含 `BizSim` 胶囊 / 英文 slug / `会话已挂接`）；只读案三重警告叠加且指位文案写错「右上」 | **极简 4 要素商业卡片**；只读案收敛为**单一温和底部复盘横幅**（最多 2 按钮） |
| **全界面术语语言** | 14 处工程黑话（`FINAL` / `BASIS.md` / `run` / `Criteria` / `不直接写 state` / `D-ID` / `DEC` / `H0` / `PEV-A` / `case-xxx` 抬头） | **100% 商业决策语言（中英双语对等）**，真实文件名与编号退居悬停与审计折叠层 |

---

## 5. 护栏、既有契约测试与门禁逐项核验

| 核验项 | 本仓真实契约 / 门禁 | UX v8 方案合规性与同步更新清单 |
|---|---|---|
| **宿主只读（`R-001`）** | `checks/gates/vendor.mjs` + `host-boundary.mjs` | **0 行**触碰 `vendor/dsh/`；全部禁用行均对照 `base` + `web-app` 真实行 ID 核验，零 unmatched warning |
| **只读 Cockpit（`R-037`）** | `openspec/specs/cockpit/ui/spec.md` | What-If、Brief、Cases、Process、活推演现场卡与回聊拍板引导均严格只读，零写入 `state.json` |
| **不替换 Composer / Guide（`R-038`, `R-041`）** | `openspec/rejected/cockpit.md` | 完整保留原生 `InputBar`；严守 `R-041` 不替换 `sidebar.right.tab.guide`，仅提权 BizSim additive guide 至 `order: 5` 并声明式禁用 `ui-sidebar-files` |
| **零黑魔法（`R-040`）** | `openspec/rejected/cockpit.md` | 零 `createPortal`、零 `MutationObserver`、零 `ctx.locale` 篡改、零 `:nth-child` 脆弱 CSS；全部采用 `[data-slot=...]`、`[data-testid=...]`、`[aria-label=...]` 稳定语义锚点，且在 `dispose()` 干净卸载 |
| **Polite Guest（`R-059`）** | `tests/contracts/dsh-bundle-composition.spec.mjs` + `transcript-detail-default.spec.mjs` | 所有 `cordis.patch.yml` 禁用与 `ui-chat`（`transcriptView: compact`, `performanceUsage: compact`）均可被用户 profile patch 覆盖；落地时同步更新两套契约测试与 `platform/deployment`、`platform/host-boundary` 规格 |
| **双语键集与纯 Token 样式（`CHARTER.md` §10, `R-042`）** | `tests/contracts/cockpit-client.spec.mjs` + `cockpit-surface.spec.mjs` | 14 处商业词表净化同步更新 `dictionaries-zh*.mjs` 与 `dictionaries-en*.mjs`，零十六进制硬编码，保留 `:focus-visible` 与 `prefers-reduced-motion` |
| **变更域边界（`R-049`）** | `openspec/methods/issues-to-openspec.md` | 每件 OpenSpec 变更严格 ≤ 2 个能力域（见 §6 建议切片） |

---

## 6. 交互式高保真 HTML 原型与建议落地切片

同目录交互式高保真原型 **[`ux/index.html`](ux/index.html)**（配套 [`ux/ux-v8.css`](ux/ux-v8.css)）100% 对齐 DSH 真实槽位与 `--dsw-*` 语义色板，提供：
- **6 大 BizSim 全生命周期真实场景**：`S1 空白首屏` / `S2 推演进行中（破三层叠罗汉 + 活现场右栏）` / `S3 H1/H2 关键拍板时刻` / `S4 全景决策台（真实可拖动 What-If 试算 + 龙卷风 + 专家矩阵 + 悬停溯源）` / `S5 交付收官（单交付卡 + 分屏阅读）` / `S6 历史案件库与温和只读复盘`；
- **`UX v7 现状` ↔ `UX v8 目标态` 一键切换** + **`🔍 透视：已清理的工程噪音 & 上游边界`** 开关；
- **全可交互子浮层**：`⚙ 设置弹窗（v7 开发者全家桶 vs v8 纯净双栏）`、`+ /` 菜单（v7 11+ 工程项 vs v8 纯净商业命令）`、`模型 ▾` 真实两级下钻、`1280 桌面 / 390 窄屏` 与 `暗色 / 亮色` 双态切换。

### 建议分阶段切片落地（待人类拍板后在 `_backlog/issues/` 立卡）

为控制每波改动半径并严守 `R-049`（每变更 ≤ 2 能力域），建议拆为 **3 个高内聚、可独立验收的 `contract` 变更**：

1. **Change 1（`desk-native-purification`｜`platform/deployment` + `platform/host-boundary`）**：
   - `packages/bizsim-pack/cordis.patch.yml`：补齐 `ui-chat.config.performanceUsage: compact`；声明式禁用 **18 项**纯 UI/开发者插件（`ui-goal`、`ui-skill`、`ui-plan`、`ui-jobs`、`ui-cordis`、`ui-workflow-run`、`session-log-download`、`command-feedback`、`ui-message-feedback`、8 项开发者设置插件与 `ui-sidebar-files`）；**100% 锁死保留 `permission`、`tool-goal`、`tool-skill`、`tool-todo`、`ui-open-in-app`、`ui-deliverables`、`shortcuts`**；
   - 同步更新 `dsh-bundle-composition.spec.mjs`、`transcript-detail-default.spec.mjs` 与 `platform/deployment` / `platform/host-boundary` 规格。
2. **Change 2（`desk-orthogonal-ia-and-live-run`｜`cockpit/ui`）**：
   - 消除 `CockpitHub` 幽灵 `decision` 分支与三 Tab 混放，收敛为纯净双 Tab（`简报 \| 过程`），主画布 `决策台` 成为全景试算唯一落点；
   - 重构 `CaseProgressDock` 为商业问题单行阶段带并条件静默同槽 `TodoPanel`；撤除推演中左下角错位 `SettingsEntry`；消除 `DeliverableTurnCard` 与 `ui-deliverables` 双交付卡打架；
   - 升级推演早期 `not_ready` 为「活推演现场卡」；提权右栏 BizSim additive guide 至 `order: 5`；用稳定语义锚点 CSS 隐藏设置页 `打开配置文件` / `显示代码工作视图` 及输入栏 `ContextMeter` / `triggerEffort`，并补齐实机 DOM 契约单测。
3. **Change 3（`desk-commercial-language-and-closures`｜`cockpit/ui` + `cockpit/projection`）**：
   - 全界面 14 处商业词表双语净化（含 What-If 友好 KPI 标签、`ExpertToolCard` 中文产出与推理入口、`D-ID`/`DEC` 人话化、商业问题主标题优先）；
   - `Cases` 卡片降噪至 4 核心商业要素；`Process` 去重聚焦可信度账本；打通右栏/决策台 → 对话 H0/H1/H2 拍板单键闭环，收敛只读复盘为温和单横幅并修正错位文案。
