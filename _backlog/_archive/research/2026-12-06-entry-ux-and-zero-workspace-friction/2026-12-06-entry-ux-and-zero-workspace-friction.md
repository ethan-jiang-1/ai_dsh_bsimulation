---
topic: entry-ux-and-zero-workspace-friction
intent: 从顶级 UI/UX 专家与 DSH 架构师双视角，基于 packages/bizsim-pack（v0.5.6）与 vendor/dsh（dsh-v0.2.1-rc.5）一手源码，对 BizSim 全入口首屏（工作区心智、IDE 异物、接待台信息密度、空态断链与左右侧栏双轨分裂）做全景诊断，区分「零改 vendor/dsh 立刻可做」「需权衡既有护栏」与「必须提给 DSH 上游」三层，形成可落地的第二张 Issue 候选方案
---

# BizSim 全入口极致体验审计：去工作区化、去 IDE 异物与零阻力首屏（Research 2）

> 基线：`vendor/dsh` 钉住 `dsh-v0.2.1-rc.5`（commit `b830ec95`）；`packages/bizsim-pack` 版本 `0.5.6`；前序调研：[guided-intake-ux](../2026-12-03-guided-intake-ux/README.md)（解决「能传什么格式 + inbox 安全入库」）、[single-role-preset-surface](../2026-12-06-single-role-preset-surface/README.md)（Research 1：解决「默认 Lead + 消除角色选择」）。

---

## 0. 视觉 UI/UX 版本演进定位（当前 v6 → 目标 v7）

| 代际 | 日期与锚点 | 核心视觉与体验形态 | 状态 |
|---|---|---|---|
| **UX v1** | `2026-10-23`（`cockpit-v1`） | 首个只读投影工程面板 | 已归档 |
| **UX v2** | `2026-10-23 ~ 10-25`（`cockpit-v2` / `cockpit-shell` / `cockpit-process`） | 单只读投影 + 双原生面（`Brief`/`Process` + `Cases` + 右栏壳） | 已归档 |
| **UX v3** | `2026-10-28`（`executive-ux`） | 管理者视角跃迁：从工程日志转向判断、风险与下一步 | 已归档 |
| **UX v4** | `2026-11-26`（`dsh-native-ux-ui`） | 接入 DSH `ui-primitives`、原生文档预览与左 Cases / 右合一 BizSim | 已归档 |
| **UX v5** | `2026-11-28 ~ 12-02`（`bizsim-decision-workbench-ux`） | 右栏交互式 What-If 试算台（Decision Studio）、多代理现场可见、`QuickstartDock` 雏形 | 已归档 |
| **UX v6（当前现状）** | `2026-12-03 ~ 12-05`（`v0.5.6` / HEAD） | `guided-intake-ux` Variant E（幕僚接待台）+ `view-model.mjs` 四态 `SessionMode` 架构收口 | **当前线上** |
| **UX v7（本原型目标）** | Research 1 + Research 2（Issue 1 + Issue 2） | **零角色选择 + 去工作区化 + 去 IDE 化 + 零断链消费级商业首屏** | **待落地定型** |

> 交互式 HTML 原型：[ux/index.html](ux/index.html)（配套样式 [ux/dsh-shell.css](ux/dsh-shell.css)，支持「`🔍 槽位透视`」）严格对齐真实 DSH `vendor/dsh` 槽位（全部方案均落在 `conversation.input.dock` + `conversation.hero.options` 等 100% 可落地扩展点，剔除仅在 `variant === 'composer'` 生效的 `conversation.composer.dock`），同台对照 **V6 现状（`v0.5.6`）** 与 **3 套结构差异化 UX v7 方案（`A` 幕僚三路微卡 [Owner 定案] / `B` 单焦投放带 / `C` 极净单行胶囊）**。

---

## 1. 总体诊断：为什么当前入口只有 ~60 分，而非「极致用户体验」

前序 [guided-intake-ux](../2026-12-03-guided-intake-ux/README.md) 解决了文档格式边界与安全转换，Research 1 解决了「不要让用户选角色」。但站在**从来没用过 IDE、不懂什么叫「工作区 / 写入权限 / 斜杠指令」的普通商业管理者 / 创业者**视角，把今天实际渲染出的首屏逐像素拆解后，会发现它本质上仍是**「穿了一件商业外套的开发者 IDE」**。

### 1.1 今日真实首屏解剖图（源码实证）

结合 [ConversationContent.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx#L110-L170)、[InputBar.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/InputBar.tsx#L439-L518)、[registration.mjs](../../../../packages/bizsim-pack/src/client/registration.mjs#L219-L326)、[quickstart.mjs](../../../../packages/bizsim-pack/src/client/surfaces/quickstart.mjs#L248-L308)：

```text
┌───────────────────────────┬─────────────────────────────────────────────────────────────┐
│ [🧭 BizSim]               │                                                             │
│ + 新会话                   │                   [🧭] 商业推演工作台 [BizSim]              │
│ 🗂 案件                    │       把商业计划或资料文件夹交给我，自动算清账、找漏洞、出决策简报   │
│ ───────────────────────── │                                                             │
│ 工作区          [▽] [+📁]  │  [📂 default-bsim-workspace ▾]   [⚙ 标准模式 ▾]  ← ①②      │
│  [🔍 搜索会话名称]          │                                                             │
│  ▼ 📂 default-bsim-work.. │  ┌─ 商业推演幕僚接待台（带框盒）────────────────────────────┐  │
│      新会话                │  │ [🧭] 一份计划书(Word/PDF/PPT/MD/TXT)：直接拖入输入框，   │  │
│                           │  │      或点左下角 + 选文件 · 多份文件：[📂 导入资料文件夹] [✕]│  │
│                           │  │  [还没写文档？] [用示例项目体验] [看一份成品简报] ← ⑤点开是空页│  │
│                           │  └─────────────────────────────────────────────────────────┘  │
│                           │                                                             │
│                           │  ┌─ DSH InputBar（带阴影圆角输入卡）────────────────────────┐  │
│                           │  │ 描述你想要构建的内容, / 调用指令, @ 文件或对话 ← ③代码占位符  │  │
│                           │  │                                                         │  │
│                           │  │ [+] [🛡 工作区写入 ▾] [📂 资料文件夹] [推演设置·自动][▾] [↑]│  │
│                           │  └─────────────────────────────────────────────────────────┘  │
│                           │        ↑③权限下拉     ↑④与上面重复     ↑③未用先调参           │
└───────────────────────────┴─────────────────────────────────────────────────────────────┘
```

**一眼看出的体验失焦**：
1. 真正让用户发第一条 BP 的输入框，上方压着「标题 + 副标题 + 两个开发者芯片 + 一个带框说明书盒子」一共 **5 层垂直堆叠**；
2. 用户还没输入一个字，先看见 **6 个不属于商业世界的工程词汇**：`default-bsim-workspace`、`标准模式`（9 项预设）、`工作区写入`、`描述你想要构建的内容, / 调用指令`、`推演设置 · 自动 ▾`、`还没建案件工作区`。

---

## 2. 六大结构性入口摩擦全景审计（逐条源码实证）

### 摩擦 1（最高痛点）：「工作区（Workspace）」概念泄露与双目录选择器混淆

1. **裸露工程师 kebab-case 目录名**：
   - [default-workspace.mjs](../../../../packages/bizsim-pack/src/host/default-workspace.mjs#L20) 把默认空间建在 `<Documents>/deepseek-harness/default-bsim-workspace`。
   - DSH 自己的 `default-workspace` 因为写入了固定标识，客户端靠 [default-workspace.ts](../../../../vendor/dsh/packages/api/workspace-controller/src/default-workspace.ts#L28-L29)（`workspaceDisplayTitle`）自动翻译为「默认工作区 / Default workspace」。
   - 但 BizSim 从未调用 DSH 公开的 [workspace.setTitle(...)](../../../../vendor/dsh/packages/workspace/workspace/src/entity.ts#L106) 方法，导致 **`default-bsim-workspace` 这串纯英文斜杠代码字符串直接暴露在首页芯片、左侧栏、Cases 胶囊与提示按钮上**（[dictionaries-zh-intake.mjs](../../../../packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs#L21) `一键切换至 {name}`）。
2. **两个「选文件夹」让用户彻底分不清「存放地」和「资料源」**：
   - Hero 行的 `[📂 default-bsim-workspace ▾]` 菜单里是「添加工作区…」（打开系统目录选择器，用来选*未来所有运行结果的存放项目目录*）；
   - 下方仅隔几十像素就是 `[📂 导入资料文件夹]`（也打开系统目录选择器，用来选*本次商业计划书资料夹*）。
   - 普通用户根本理解不了「为什么我为了分析一个项目，要先选一个叫工作区的文件夹，再选一个叫资料文件夹的文件夹」——极易误把 BP 文件夹直接选成 Workspace（污染资料夹生出 `runs/`），或把 `runs/` 选成 Workspace 触发 `run-set-as-workspace` 报错。
3. **老 DSH 用户的「双默认夹死结」**：
   - 为了遵守 [R-009](../../../../openspec/rejected/platform.md#r-009)（不劫持非空 DSH home 的默认工作区），[bootstrapDefaultWorkspace](../../../../packages/bizsim-pack/src/host/default-workspace.mjs#L329-L354) 在检测到已有历史时直接跳过注册 `default-bsim-workspace`。
   - 结果：任何之前跑过一次通用 DSH（或做过开发测试）的用户，打开 `dsh --profile bizsim` 会直接落入通用 `default-workspace`，**首屏第一眼就吃一条黄色警告横幅**（`当前位于系统默认目录，切换到专属商业推演工作区后即可安全导入资料并保存案件`）。
4. **Cases 空态强化目录焦虑**：
   - [dictionaries-zh.mjs](../../../../packages/bizsim-pack/src/client/dictionaries-zh.mjs#L116-L120) 首句写 `"还没有案件工作区"` + `"选择一个已存在的项目文件夹"`，把用户推进文件管理器，而不是先让他们把第一个商业问题跑起来。

### 摩擦 2（与 Research 1 联动）：Hero 第一行挤满开发者控制台芯片

- [ConversationContent.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx#L110-L135) 在标题与输入区之间固定放置了 `heroWorkspaceRow`（工作区芯片 + 预设芯片）。
- Research 1（禁用 `ui-agent-preset` + 默认 `lead`）将彻底清空右侧的预设芯片；剩下左侧的 `WorkspaceChip` 如果仍显示 `default-bsim-workspace` 且占据视觉 C 位，就会成为首屏最刺眼的唯一工程异物。

### 摩擦 3：输入框内残留 3 个「写代码 IDE」异物

1. **编程导向占位符**：[vendor/dsh/packages/client/ui-conversation/src/client/locales.ts](../../../../vendor/dsh/packages/client/ui-conversation/src/client/locales.ts#L23) 硬编码了 `placeholder.hero: '描述你想要构建的内容, / 调用指令, @ 文件或对话'`（英文 `'Describe what you want to build, / commands, @ files or sessions'`）。商业用户在商业推演台里看到「构建内容」「`/` 调用指令」，心智会瞬间被拉回写代码工具。
2. **危险且无意义的沙盒权限下拉（`ui-permission`）**：
   - [vendor/dsh/packages/bundle/web-app/cordis.patch.yml](../../../../vendor/dsh/packages/bundle/web-app/cordis.patch.yml#L418) 默认挂载了 `@deepseek-ai/dsh-client-ui-permission-presets`，在输入框左下角渲染 `[🛡 工作区写入 ▾]`（[InputBar.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/InputBar.tsx#L464)），点开是 `只读 / 工作区写入 / 完全访问 / Auto review`（[PermissionSelect.tsx](../../../../vendor/dsh/packages/client/ui-permission-presets/src/client/PermissionSelect.tsx#L28-L51)）。
   - 经查 [ui-permission-presets/src/index.ts](../../../../vendor/dsh/packages/client/ui-permission-presets/src/index.ts#L9)，其 Node 半 `apply()` 是**空函数**，不提供任何 Host 服务。对商业用户而言，「只读」会直接导致 `bsim init` 无法写运行目录、「完全访问」弹窗的风险警告更是莫名其妙的恐吓。
3. **左下角工具栏拥挤不堪（5 个控件挤在一起）**：
   - 左下角依次排着：`[+]` · `[🛡 工作区写入 ▾]` · `[📂 资料文件夹]` · `[推演设置 · 自动]` `[▾]`。
   - 其中 [SettingsEntry](../../../../packages/bizsim-pack/src/client/surfaces/settings.mjs#L240-L322) 在首屏空白态**不仅占用了两个按钮位（主按钮 + 小箭头），还承担着把浏览器语言同步写入 `runs/_run-settings.json` 的隐性副作用**（L241 注释明确写着：`Mounting this entry is what hands the interface locale to H0`）。绝大多数新用户在还没放进 BP 前根本不懂「快速/深入/慢速」有何区别，H0 本身就会确认推演深度。

### 摩擦 4：「双盒套盒 + 重复按钮 + 说明书墙」（`QuickstartDock` 视觉过载）

1. **同一按钮在 16px 间距内出现两次**：
   - [QuickstartDock](../../../../packages/bizsim-pack/src/client/surfaces/quickstart.mjs#L261-L275) 内嵌了一个 `[📂 导入资料文件夹]` 按钮；
   - 紧挨着下方的 `InputBar` 左下角，[ImportFolderEntry](../../../../packages/bizsim-pack/src/client/surfaces/intake-actions.mjs#L360-L377) 又渲染了一个 `[📂 资料文件夹]` 按钮！两套入口垂直对齐叠在一起，用户不知道该点哪一个。
2. **用「说明书 prose」掩盖 `+` 上传入口难发现**：
   - 因为 DSH 原生 `+` 按钮点开是 `/` 斜杠指令菜单而非文件选择器，[dictionaries-zh-intake.mjs](../../../../packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs#L7) 只好写了一整句使用说明书：`一份计划书（Word / PDF / PPT / MD / TXT）：直接拖入输入框，或点左下角 + 选文件`。阅读成本高，不像现代消费级/专业级产品，更像软件说明书。
3. **双层边框叠床架屋**：`bsim-intake-strip`（带 0.5px 边框和背景色）压在同样带描边阴影的 `InputBar` 上方，视觉重心被撕成两半。

### 摩擦 5：新用户点击「看一份成品简报」直接撞上「空页面」断链

- [QuickstartDock](../../../../packages/bizsim-pack/src/client/surfaces/quickstart.mjs#L300-L307) 为零经验新用户提供 `[看一份成品简报]`（`intake.action.sampleBrief`），[registration.mjs](../../../../packages/bizsim-pack/src/client/registration.mjs#L45-L48) 把它绑定到 `openCasesHub`（切换到左侧 `案件` 主面板）。
- 然而对于**首次使用的用户（0 个案件）**，点开后看到的不是「成品简报」，而是 [cases.mjs](../../../../packages/bizsim-pack/src/client/surfaces/cases.mjs#L210-L264) 的空态：**「还没有案件工作区」+「选择项目目录」**！
- 在用户最想通过成品建立信心的那一刻，给一个空洞的报错式空态页，是典型的信任断链。

### 摩擦 6：左侧栏「案件 vs 工作区/会话」双轨心智分裂

- 左侧栏同时存在：顶部 `+ 新会话`、面板入口 `案件`（BizSim 案件中心）、以及下方的 `工作区 -> default-bsim-workspace -> 新会话 / 历史会话列表`（还自带 `[+📁 添加工作区]` 和 `[▽ 视图选项]`）。
- 商业用户困惑：我的每一次推演到底算「一个会话」还是「一个案件」？为什么删了工作区还是看不到案件？在左侧栏点击「新会话」和点 `案件 → 新建会话` 有什么区别？

---

## 3. 三层可行性矩阵：零改 `vendor/dsh` 能做到 90 分，最后 10 分归上游

严格遵守 [R-001](../../../../openspec/rejected/platform.md#r-001)（`vendor/dsh` 绝对只读）、[R-038](../../../../openspec/rejected/cockpit.md#r-038)（不接管 `conversation.composer` overlay、不造影子 What-If 弹窗）、[R-039](../../../../openspec/rejected/cockpit.md#r-039)（不造独立新建表单）、[R-040](../../../../openspec/rejected/cockpit.md#r-040)（禁止 `createPortal`/`MutationObserver` 黑魔法），将所有优化清晰分为三层：

| 层次 | 优化项 | 技术机制（真源码实证） | 护栏与风险 | 体验收益 |
|---|---|---|---|---|
| **Tier 1：零改 `vendor/dsh` 立刻可做** | **1A. 隐藏 `ui-permission`（`工作区写入 ▾`）** | `packages/bizsim-pack/cordis.patch.yml` 增加 `- id: ui-permission` + `disabled: true`（`ui-permission-presets/src/index.ts` 为空壳，Host 沙盒策略完全照旧；用户可用 profile patch `disabled: false` 恢复） | 无冲突；对齐 `platform/deployment` 的非业务 chrome 隐藏条款 | 消除首屏最大开发者威胁词 |
| **Tier 1** | **1B. 赋予默认空间人类名称（`BizSim`，含重名守卫）** | `src/host/default-workspace.mjs` 在首次创建/bootstrap 默认工作区后调用公开接口 `workspace.setTitle('BizSim')`（`vendor/dsh/packages/workspace/workspace/src/entity.ts#L106`）；因 `workspace-controller/src/commands.ts#L78-L87` 强制工作区标题唯一，写入前必须检查同 `$DSH_HOME` 下是否已存在标题为 `'BizSim'` 的工作区以避免冲突报错。磁盘目录保持 `default-bsim-workspace` 不变 | `ensureDefaultBsimWorkspace` 返回 `title` 与 `path` 须分清；不破坏 `assertWorkspace` | 彻底消灭首屏和侧栏里的英文斜杠目录名 |
| **Tier 1** | **1C. 重构 `QuickstartDock`：消重、消框、去说明书墙** | ① 移除 `QuickstartDock` 与 `ImportFolderEntry` 重复的「文件夹」按钮（**空白态仅保留一处，已发送/收起后再暴露工具栏入口**）；② 用无外框、极简的三路卡片/药丸替换 45 字说明书墙（`拖放计划书或导入文件夹` / `只有想法，3 问起草` / `跑一个 1 分钟咖啡店示例`） | 保持 `conversation.input.dock` 与 `conversation.input.left` 官方槽位 | 减少 ~40% 首屏视觉噪点，消除双按钮错愕 |
| **Tier 1** | **1D. 抽离语言同步副作用 + 空白首屏收敛 `推演设置`** | 将 `useRunSettings(workspace, locale)` 的 `syncSettingsLocale` 从 [SettingsEntry](../../../../packages/bizsim-pack/src/client/surfaces/settings.mjs#L240-L243) 抽离至 [enhancements.mjs](../../../../packages/bizsim-pack/src/client/enhancements.mjs) 作为无 UI 副作用运行；空白首屏下不再在输入框左下角常驻沉重的 `[推演设置 · 自动] [▾]` 拆分按钮（保留 `/pace` 命令与右侧栏 Cockpit「推演设置」页） | **关键约束**：必须确保 H0 语言在用户不点开按钮时依然 100% 写入 `runs/_run-settings.json`（`cockpit-settings-client.spec.mjs` 守门） | 左下角从 **5 个控件骤减到 1–2 个** |
| **Tier 1** | **1E. 修复零案件「看一份成品简报」断链** | 当 `cases.length === 0` 时不在 `QuickstartDock` 展示指向空页面的「看一份成品简报」（改由「跑一个示例项目」直接启动完整闭环，或仅在已有至少 1 个案件时展示「查看已有案件简报」） | 严守 `R-038`（不自造静态影子 Brief/What-If 弹窗） | 零案件点击死链 **1 → 0** |
| **Tier 1** | **1F. 重塑 `Cases` 空态去工作区化** | 修改 `dictionaries-{zh,en}.mjs` 与 `cases.mjs`：空态标题改为「还没有商业推演案件」，主按钮改为「开启第一次商业推演」（直接拉起 `default-bsim-workspace` 或 `startNewLeadSimulation`），把「选择本地项目目录」收进次级/高级折叠链接 | 保留 `R-039` 单一新建入口，不建独立表单 | 消除「还没建案件工作区」的专业术语劝退 |
| **Tier 1** | **1G. 关闭代码工作视图（`ui-settings`）并显式保留 `ui-open-in-app`** | `cordis.patch.yml` 对 `@deepseek-ai/dsh-ui-settings` 设 `enabled: false`（`vendor/dsh/packages/client/ui-settings/src/index.ts` `Config` 仅含 `['enabled']` volatile 字段，在 `Deliverables.tsx#L75-L87` 直接控制 `showCodeDiff`——关闭后隐藏工具调用代码 Diff 卡片，但 100% 保留 `FINAL.md` 等 `matched.presented` 交付卡，与 `ui-settings-account/src/client/onboarding-state.ts#L123` `developerTools: false` 对齐）；同时**严禁禁用 `ui-open-in-app`**（`ui-open-in-app/src/client/index.ts#L117-L134` 为商业用户提供在 Finder/Excel/Word 中打开交付件的能力） | 必须核对 `ui-settings` `Config` 仅配置允许字段 `enabled` | 隐藏开发者代码 Diff 噪音，同时保留商业文件一键外开 |
| **Tier 2：护栏权衡选项** | **2A. 老 DSH 用户落在 `default-workspace` 的无感/温和过渡** | **选项 A（稳妥，零冲突 `R-009`）**：保留黄色引导条，但彻底重写文案，不提「系统默认目录 / `default-bsim-workspace`」，改说「当前为临时实验空间 · 点击开启专属推演空间」；<br>**选项 B（极致无感，需评估 `R-009`）**：仅当 `bizsim` profile 打开的是一个**空白且未发任何消息的 `default-workspace` 会话**时，客户端自动触发 `useDefaultBsimWorkspace` 创建并切换（绝不改动全局 `~/.dsh` 注册表默认设置） | `R-009` 禁止在 Host boot 阶段劫持已有 home 默认工作区；选项 B 属于仅针对空白会话的客户端自动导向，需测试确认不会在多 profile 切换时引起闪跳 | 让老 DSH 用户装完 BizSim 也能零点击开跑 |
| **Tier 2** | **2B. Hero `WorkspaceChip` 能否用 CSS 隐藏？** | [ConversationContent.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx#L112) 硬编码 `<WorkspaceChip>`（无 slot）。CSS 强行 `display: none` 属于脆弱样式 Hack，且当遇到 `dsh-default-workspace` 切换失败或用户想跨项目切目录时会导致**完全失去切换入口** | **明确不推荐 CSS 隐藏**——先靠 1B 赋予人类名称，长期靠 Tier 3 上游配置化收起 | 避免因过度隐藏导致不可恢复的死胡同 |
| **Tier 3：上游 DSH 诉求（90→100 分）** | **3A–3D. 4 项宿主底座能力** | ① `conversation.hero.placeholder` 定制权（替换「描述你想要构建的内容, / 调用指令」）；<br>② `ui-workspace` / `ui-conversation` 托管单工作区模式（实证 `ui-workspace/src/client/stores.ts#L82-L91` 目前无 Cordis `Config` 且在 `dsh.workspace.view.v5` 硬编码 `groupBy: 'workspace'`；需上游支持 `workspaceMode: 'managed-default'` 以隐去 Hero `WorkspaceChip` 并默认 `groupBy: 'flat'`）；<br>③ 公开 `inputActions.pickFiles()`（一键直达系统选文件，告别 `+ → /file`）；<br>④ Research 1 的 `agent-preset` `visibility` 与单角色自动折叠 | 零 Hack 遵守 `R-001`；作为上游 feature request 沉淀 | 首屏实现 100% 原生消费级产品质感 |

---

## 4. 改造前 vs 改造后首屏体验对比（ASCII 线框图与量化指标）

### 4.1 改造后预期首屏（叠加 Research 1 + Research 2 Tier 1，零改 `vendor/dsh`）

```text
┌───────────────────────────┬─────────────────────────────────────────────────────────────┐
│ [🧭 BizSim]               │                                                             │
│ + 新建推演（新会话）       │                   [🧭] 商业推演工作台 [BizSim]              │
│ 🗂 历史案件                │       把商业计划或资料文件夹交给我，自动算清账、找漏洞、出决策简报   │
│ ───────────────────────── │                                                             │
│ 工作区              [+📁]  │  [📂 BizSim 空间 ▾]                    ← 清爽单一位置，无预设芯片│
│  ▼ 📂 BizSim 空间         │                                                             │
│      新会话                │  [🧭] 支持 Word / PDF / PPT / MD / TXT，直接拖入下方即可开始   │
│                           │  [📂 导入资料文件夹]  [还没写文档，3 问起草]  [体验咖啡店示例]   │
│                           │                                                             │
│                           │  ┌─ DSH InputBar ──────────────────────────────────────────┐  │
│                           │  │ 描述你想要构建的内容, / 调用指令, @ 文件或对话（待上游 3A 替换）│  │
│                           │  │                                                         │  │
│                           │  │ [+]                                       [模型 ▾] [↑]   │  │
│                           │  └─────────────────────────────────────────────────────────┘  │
└───────────────────────────┴─────────────────────────────────────────────────────────────┘
```

*(注：若在「还没写文档 / 跑示例」下点开工具按钮，右侧或输入后仍可随时通过 `/pace` 或右上角 Cockpit 面板调节深浅度与交付格式，零失功能。)*

### 4.2 关键体验指标前后对比

| 指标 | 当前首屏（v0.5.6） | 叠加 Research 1 + Research 2（Tier 1） | 叠加 DSH 上游 Tier 3 后（终态） |
|---|---|---|---|
| **首屏可见开发者黑话/工程控件数** | **6 个**（`default-bsim-workspace` / `标准模式` 9 项预设 / `工作区写入` / 代码 placeholder / `推演设置·自动` / 空案件提示「工作区」） | **2 个**（简洁 `BizSim 空间` 芯片 + 待上游的 placeholder） | **0 个** |
| **输入框左下角控件数** | **5 个**（`+` / 权限 / 文件夹 / 设置 / 下拉） | **1 个**（仅保留 `+`） | **2 个**（`+` + 一键上传计划书） |
| **首屏重复交互按钮** | **2 个**「资料文件夹」按钮上下叠放 | **1 个**（单点清晰） | **1 个** |
| **零案件点击断链** | **1 个**（「看一份成品简报」跳进「还没有案件工作区」） | **0 个** | **0 个** |
| **新用户首次开跑路径** | 需先手动选对 `BizSim Lead`（否则进编码助手），再理清工作区与权限 | **0 次预配置**：打开即用、直接拖 BP 或点示例开跑 | **0 次预配置**，全中文商业语言闭环 |

---

## 5. 全入口 10 状态 UX 交互矩阵与响应式 / 无障碍验收标尺

为避免「只画了理想空白首屏，真实异常态或小屏立刻破功」，Issue 2 实施必须对照以下 10 类入口状态逐一验收（含 390×820 移动端与 1280×800 桌面端布局、明暗 `--dsw-*` CSS 变量继承与键盘可达性）：

| # | 入口状态 / 场景 | 预期视觉呈现与微交互 | 可恢复性 / 零死胡同保障 |
|---|---|---|---|
| **S1** | **首次安装、零历史案件（新用户）** | Hero 显示 `BizSim` 托管空间（非 `default-bsim-workspace`），无 `ui-agent-preset`、`ui-permission`、代码 Diff 视图；`QuickstartDock` 为无外框 3 路入口（导入资料文件夹 / 只有想法，3 问起草 / 体验咖啡店示例）；空白态工具栏左侧仅保留 `+`（无重复文件夹按钮、无常驻 `推演设置`） | 3 路任选其一即触发首轮消息，`QuickstartDock` 自动退场 |
| **S2** | **老 DSH 用户首次进入 BizSim（落在通用 `default-workspace`）** | 顶部轻量去黑话引导条：「当前为通用空间 · 点击进入 BizSim 专属推演空间」+ 单一主按钮（不写任何路径、slug 或技术词）；严格不修改全局 `~/.dsh` 注册表默认设置（守 `R-009`） | 一键 `useDefaultBsimWorkspace` 切换并重命名 `BizSim`；用户仍可用 `WorkspaceChip` 切回任意原项目目录 |
| **S3** | **未配置模型 / API Key（`composerBlock` 生效）** | 主对话区仍可看清品牌与路径定位，但在发起动作时由宿主统一拦截并提示前往模型配置；**不**在 `QuickstartDock` 与宿主错误横幅之间叠加冲突弹窗 | 点击配置直达模型设置，配完返回原会话继续 |
| **S4** | **拖拽 / 添加单份可读 BP（PDF / Word / MD / TXT）** | Host 附件落入输入框后，首轮引导自动切向 `BizSim Lead` 解析流程；发送后会话进入推进态，`QuickstartDock` 收起，工具栏暴露单点工具入口 | 用户可在推理中途点开右侧 Cockpit 面板调整推演节奏/设置或补充材料 |
| **S5** | **拖拽单份 Excel 财务模型（`.xlsx` / `.csv`）** | 若预览面板判定为结构化表格/不可纯文本预览文件，保留的 `ui-open-in-app` 在文件旁与交付卡提供「用本地应用打开 / 在 Finder 中显示」，`BizSim Lead` 通过读取管线接管分析 | 商业用户随时一键用 Excel 对照核验原表 |
| **S6** | **导入多文件资料文件夹生命周期** | 点击唯一的「导入资料文件夹」按钮（`QuickstartDock` 或发送后工具栏，同一时刻仅一处可见），触发选择目录 -> 扫描进度微提示 -> 错误时可重试 -> 成功汇总附件/索引进入首轮 | 关闭或取消选择框不产生空消息或脏 `state.json` |
| **S7** | **纯想法无文档起草（「只有想法，3 问起草」）** | 一键写入中文/英文自然开场意图（无工程术语），进入 3 问澄清对话流，逐步沉淀商业假设与边界后再启动建模 | 全程不需要先建立任何「项目工作区」概念 |
| **S8** | **零案件打开左侧「历史案件（Cases）」** | 空态标题为「还没有商业推演案件」，主按钮为「开启第一次商业推演」（直接拉起 `BizSim` 默认托管空间开启新推演），「选择本地项目目录」折叠为次级小字链接 | 点击主按钮直接开启有效 `lead` 推演，彻底告别空 `Cases` 死胡同 |
| **S9** | **已有 `>= 1` 案件进入「历史案件（Cases）」+ 首页 `QuickstartDock`** | `Cases` 列表按商业案件名展示状态、摘要与切换入口；此时首页 `QuickstartDock` 可轻量展示「查看已有案件简报」（零案件时不渲染该入口，断链数为 0）；每案产出 `FINAL.md` 时呈现交付卡与 `ui-open-in-app`，隐藏代码 Diff | 点击任一已有案件或简报均可直接跳转到真实运行视图与文档 |
| **S10** | **响应式、主题与键盘可达性（390×820 & 1280×800）** | 窄屏 `390×820` 下 `QuickstartDock` 3 路药丸自动换行不截断、不溢出横向滚动条；全部组件复用宿主 `--dsw-*` 明暗语义变量，不写死亮色/暗色十六进制；`Tab` / `Enter` / `Esc` 聚焦与关闭模态/折叠项全可达 | 明暗主题切换零对比度失效；纯键盘可完成首屏 3 路触发与 `Cases` 切换 |

---

## 6. 与 Research 1 的边界切分与推荐落地顺序

为保持每张卡片边界清晰、可独立验收与回滚（`openspec/methods/issues-to-openspec.md` 准则），两轮研究串联产出 **2 张分工明确的 Issue**：

1. **Issue 1（Research 1 产出，优先落地）— 单角色零选择预设（`pack-zero-choice-lead-preset`）**：
   - 范围：1 个 `class: protected` 变更（`Supersedes: R-005` -> `R-059`），覆盖 `platform/host-boundary` + `platform/deployment`：`cordis.patch.yml` 设 `agent-preset-registry.config.default: lead` + `ui-agent-preset: disabled: true`，不改客户端 UI、不在 `QuickstartDock` 新增遗留非 `lead` 引导条。
   - 效果：立刻根治「打开即进入通用编码助手」和「9 项预设混排」的 P0 级定位错乱。
2. **Issue 2（本 Research 产出 — `entry-ux-and-zero-workspace-friction`）**：
   - 承接 Research 1 之后，拆分为 **2 个合规的 `contract` OpenSpec 变更**（严守 `R-049` 每变更 <= 2 能力域）：
   - **Change 2A（`entry-de-ide-and-managed-workspace` -> `platform/host-boundary` + `platform/deployment`）**：
     - 禁用 `ui-permission`（`disabled: true`）与代码工作视图 `ui-settings: { enabled: false }`，显式断言保留 `ui-open-in-app`；
     - 在 `src/host/default-workspace.mjs` 创建/bootstrap 默认托管空间时调用 `workspace.setTitle('BizSim')`（带重名守卫），保留磁盘目录名 `default-bsim-workspace`；
     - 确定并落地老 DSH 用户落在通用 `default-workspace` 时的去黑话一键切换体验。
   - **Change 2B（`entry-concierge-polish` -> `cockpit/ui`）**：
     - 抽离 `syncSettingsLocale` 为无界面副作用，确保空白首屏收起 `SettingsEntry` 时 H0 语言依然写入 `runs/_run-settings.json`；
     - 精简空白首屏工具栏（消除 `QuickstartDock` 与 `ImportFolderEntry` 双文件夹按钮重复，空白态收起 `SettingsEntry` 拆分按钮）；
     - 瘦身 `QuickstartDock` 为无外框、无说明书墙的轻引导条，零案件隐藏「看一份成品简报」（`cases.length > 0` 时展示「查看已有案件简报」）；
     - 重塑 `Cases` 空态文案与主按钮，把「选择本地项目目录」退为高级备选，并补全 10 状态（含 390×820 移动端与明暗主题）验收。

---

## 7. 风险、既有测试与护栏核对

- **双语契约（`CHARTER.md` §10）**：所有文案调整同步更新 `dictionaries-zh*.mjs` 与 `dictionaries-en*.mjs`，确保 `cockpit-client.spec.mjs` 键集一致且无字典外 CJK 字面量。
- **隐藏 `SettingsEntry` 时的语言同步风险**：当前 [settings.mjs](../../../../packages/bizsim-pack/src/client/surfaces/settings.mjs#L240-L243) 依赖 `SettingsEntry` 挂载才执行 `useRunSettings(workspace, locale)` 写 `runs/_run-settings.json`。实施 Issue 2 时**必须**把这段同步逻辑提炼成独立无界面 hook/effect 在 `registration.mjs` / `enhancements.mjs` 挂载，并让 [cockpit-settings-client.spec.mjs](../../../../tests/contracts/cockpit-settings-client.spec.mjs) 验证「不挂载 `SettingsEntry` 时切语言依然同步到 `run-settings`」。
- **默认工作区 `title` vs `directoryName` 与重名冲突**：[host-default-workspace.spec.mjs](../../../../tests/lib/host/host-default-workspace.spec.mjs) 与 [cockpit-intake-concierge.spec.mjs](../../../../tests/contracts/cockpit-intake-concierge.spec.mjs) 中存在对 `default-bsim-workspace` 的路径及名称断言。需区分「磁盘叶目录名仍为 `default-bsim-workspace`」与「UI 展示用 `title` 为 `'BizSim'`」，调用 `setTitle('BizSim')` 前检查现有工作区标题避免触发 `commands.ts#L78-L87` 唯一标题冲突，同时切勿破坏 `isDshDefaultWorkspace` 或自定义 `config.defaultWorkspace.directoryName` 契约。
- **`ui-settings.config.enabled: false` 与交付卡片共存验证**：确认 `@deepseek-ai/dsh-ui-settings` `Config` 仅允许 `enabled` 布尔键；补契约测试验证代码 Diff 隐藏的同时 `FINAL.md` 交付卡片与 `ui-open-in-app` 本地打开入口保持完整。
- **禁止复发 `R-009` / `R-038` / `R-039` / `R-040` / `R-049`**：不修改全局 `~/.dsh`；不接管 `conversation.composer` overlay；不在客户端写静态影子简报弹窗；不加「新建推演」表单页；不用 `MutationObserver`/DOM 黑魔法强删 `WorkspaceChip`；单个 OpenSpec 变更不超过 2 个能力域。

---

## 8. Owner 拍板定论与 Issue 2 两变更落地蓝图（已定性）

本轮已完成受众第一性原理推敲、全量 `vendor/dsh` 槽位与宿主样式源码核验及 **UX v7** 交互式原型验证（**仍未修改任何业务代码、配置、规格或 `vendor/dsh/`**），受众画像结论、4 项产品取舍与 UX v7 终版定型全部定音：

- **受众第一性原理结论**：BizSim 核心受众为创业者、业务负责人与投资人（低频高风险商业决策场景，无 `工作区 / 预设 / 写入权限 / Diff / 斜杠指令` 心智），约 70% 带着 BP 或资料文件夹而来、20% 只有口头构想、10% 与全部首次评估用户希望 1 分钟内看到一轮完整推演；绝不应像通用编程 IDE 那样要求用户先配置工程上下文。
- **UX v7 终版形态定论（方案 A · 幕僚三路微卡 + 原生 `conversation.hero.options`）**：
  1. 在 `conversation.input.dock` 落位 **方案 A（三路场景微卡）**：直接用 3 枚低对比轻边微卡取代 45 字说明书墙与外框盒（①「提交计划书 / 资料包」（主推荐高亮，合并拖入 BP 与文件夹导入，窄屏 ≥44px 触控靶）②「只有一个商业想法」（写入 3 问引导并自动聚焦输入框）③「1 分钟看完整示例」（利用 `InputActions` 原生 `setDraft + submit()` 实现真正一键直跑，且在 `composerBlock` 时自动让位拦截））；
  2. 利用先前未被利用的真实 DSH 官方槽位 `conversation.hero.options`（`ConversationContent.tsx#L133` 同行右对齐）：已有案件时直出「历史案件 (N) ↗」，0 案时放低干扰「推演节奏：自动」直达设置；
  3. **严守 DSH 槽位诚实边界**：核验 `InputBar.tsx#L520-L525` 后确认 `conversation.composer.dock` 仅在 `variant === 'composer'` 时渲染、空白 Hero 绝不渲染；`HeroShell.module.css#L152-L172` 中 `WorkspaceChip` 为无边框透明行，不做任何超槽位 Hack。

1. **定论 1 — 托管工作区界面名称统一设为 `'BizSim'`（含重名守卫）**：
   - `workspace.setTitle()` 只存单个跨语言字符串，因此采用中英文下均自然、简短且与 `dsh-bizsim-pack` 品牌一致的 **`BizSim`**，彻底消除 `default-bsim-workspace`；调用前核对同名工作区是否已存在，防止触发 Host 唯一标题约束。
2. **定论 2 — 老 DSH 用户落在通用 `default-workspace`：采用去黑话一键引导条（守 `R-009`）**：
   - 采纳稳妥且完全尊重 `R-009` 的做法：保留轻量切换引导条，但彻底清除「系统默认目录 / `default-bsim-workspace`」等工程黑话，改为商业友好提示（「当前为通用空间 · 点击进入 BizSim 专属空间」），一键触发 `useDefaultBsimWorkspace`，不擅改老用户 `~/.dsh` 默认工作区。
3. **定论 3 — 首屏去 IDE 化组合：隐藏 `ui-permission` + 关闭 `ui-settings` 代码视图 + 空白首屏收敛 `SettingsEntry` 与重复文件夹按钮**：
   - 平台层禁用 `@deepseek-ai/dsh-ui-permission` 并设 `@deepseek-ai/dsh-ui-settings` `enabled: false`（保留 `@deepseek-ai/dsh-ui-open-in-app`）；
   - 客户端在空白首屏隐藏左下角 `SettingsEntry` 拆分按钮（同步把 `syncSettingsLocale` 抽离为无 UI 副作用），并将「导入资料文件夹」入口收敛为单点呈现（空白态在 `QuickstartDock`，进入对话后在工具栏），把输入框左下角从 5 控件收敛到 1 控件。
4. **定论 4 — 零案件断链与 `Cases` 空态去工作区化**：
   - `cases.length === 0` 时隐藏「看一份成品简报」（`cases.length > 0` 时展示「查看已有案件简报」），绝不自造静态影子简报（守 `R-038`）；
   - `Cases` 空态改说「还没有商业推演案件」，主按钮改为「开启第一次商业推演」，「选择本地项目目录」折叠为次级高级备选。

### Issue 2（`entry-ux-and-zero-workspace-friction`）精确交接清单

- **前置依赖**：已产出两张 `待落地` Issue 卡——先落地 Issue 1（[2026-12-06-single-role-zero-choice-preset](../../issues/2026-12-06-single-role-zero-choice-preset.md) / `pack-zero-choice-lead-preset`），归档后顺接推进 Issue 2（[2026-12-06-entry-ux-and-zero-workspace-friction](../../issues/2026-12-06-entry-ux-and-zero-workspace-friction.md)），避免重复改动 `cordis.patch.yml`。
- **双变更架构**（严格遵守 `R-049`）：
  - **Change 2A（`entry-de-ide-and-managed-workspace`｜`platform/host-boundary` + `platform/deployment`）**：`packages/bizsim-pack/cordis.patch.yml`（`ui-permission: disabled: true`、`ui-settings: enabled: false`）、`packages/bizsim-pack/package.json` & 根 `package.json`（如需镜像 peer）、`packages/bizsim-pack/src/host/default-workspace.mjs`（`setTitle('BizSim')` + 重名守卫）与 `tests/lib/host/host-default-workspace.spec.mjs`、`tests/contracts/dsh-bundle-composition.spec.mjs`。
  - **Change 2B（`entry-concierge-polish`｜`cockpit/ui`）**：`packages/bizsim-pack/src/client/{enhancements.mjs,surfaces/settings.mjs,surfaces/quickstart.mjs,surfaces/intake-actions.mjs,surfaces/cases.mjs,dictionaries-zh*.mjs,dictionaries-en*.mjs}`、`tests/contracts/{cockpit-settings-client,cockpit-intake-concierge,cockpit-client,cockpit-expert-onboarding}.spec.mjs`（对照 §5 的 10 状态矩阵、390×820/1280×800 及无 UI 副作用语言同步校验）。
- **上游 DSH 诉求清单（不在本仓改动，沉淀留待上游）**：Tier 3 的 4 项宿主底座能力（`conversation.hero.placeholder` 定制、`ui-workspace` `managed-default` 扁平会话模式、`inputActions.pickFiles()`、原生单角色预设折叠）。
