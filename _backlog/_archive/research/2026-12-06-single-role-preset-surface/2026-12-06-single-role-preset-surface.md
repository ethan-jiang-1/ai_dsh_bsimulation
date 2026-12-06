---
topic: single-role-preset-surface
intent: 基于 vendor/dsh（dsh-v0.2.1-rc.5）与 packages/bizsim-pack（v0.5.6）一手源码，系统分析单用户角色垂直插件（BizSim Lead）为何不需要多角色精选选择器、如何在零改 vendor/dsh 下实现零选择默认体验、既有 R-005 与门禁冲突点及待拍板的产品口径
---

# 单用户角色 DSH 插件的「零选择（Zero-Choice）」预设体验与原生能力复用

> 基线：`vendor/dsh` 钉住 `dsh-v0.2.1-rc.5`（commit `b830ec95`）；`packages/bizsim-pack` 版本 `0.5.6`；跨仓对照 `dsh-company-pack` 的 `preset-surface-and-visibility` 研究。

---

## 1. 问题本质：为什么 BizSim 不需要「角色选择器」，而是需要「零选择（Zero-Choice）」体验

与多角色插件（例如 `dsh-company-pack` 同时存在 `ceo`、`vp-eng`、`cmo`、`vp-sales`、`coo`、`cfo` 等多个用户直接对话的入口角色，必须由用户在首页下拉选择跟谁对话）不同，**BizSim 是一个单入口角色的垂直产品**：

1. **唯一面向用户的入口角色（1 个）**：`lead`（`BizSim Lead`，声明在 [preset.patch.yml](../../../../packages/bizsim-pack/presets/lead/preset.patch.yml)，`order: 0`）。[trace.mjs](../../../../packages/bizsim-pack/src/lib/gates/trace.mjs)（L103–104）在运行时门禁中明确要求主会话的 `agentPreset === 'lead'`。
2. **内部子代理支撑档（4 个）**：`analyst`（`order: 91`）、`critic`（`order: 92`）、`panelist`（`order: 93`）、`validator`（`order: 94`），分别由 Lead 通过 `@deepseek-ai/dsh-tool-subagent`（`provider: spawn`, `maxDepth: 1`）点名调度。它们不挂载 `tool-bash`、`tool-web`、`tool-ask-user`、`tool-present`、`tool-goal`，不能独立接待用户建案。
3. **DSH 出厂通用编码模式（4 个）**：`dsh-web-app` bundle 随车携带的 `standard`（`order: 1`）、`ptc`（`order: 2`）、`minimal`（`order: 3`）、`cordis`（`order: 4`，见 [vendor/dsh web-app presets](../../../../vendor/dsh/packages/bundle/web-app/presets/standard.patch.yml)）。

在当前 `dsh-v0.2.1-rc.5` + `bizsim-pack@0.5.6` 的默认配置下，用户首次启动 `dsh --profile bizsim` 会同时遭遇**双重体验断裂**：

### 1.1 双重体验断裂（实证）

1. **默认对话的大脑选错人（Host 默认是 `standard` 编码助手，而不是 `lead`）**：
   - [vendor/dsh web-app cordis.patch.yml](../../../../vendor/dsh/packages/bundle/web-app/cordis.patch.yml)（L591–594）将 `agent-preset-registry` 的部署默认值设为 `default: standard`。
   - 本仓 [cordis.patch.yml](../../../../packages/bizsim-pack/cordis.patch.yml) 受历史护栏 [R-005](../../../../openspec/rejected/platform.md#r-005) 约束，没有声明 `agent-preset-registry` 默认值。
   - 结果只有 BizSim 自己接管的按钮（`Cases` 里的「新建推演」、`useDefaultBsimWorkspace`、`openCase`、`resumePendingCaseInChat`，见 [registration.mjs](../../../../packages/bizsim-pack/src/client/registration.mjs#L162-L174)、[actions.mjs](../../../../packages/bizsim-pack/src/client/surfaces/actions.mjs#L136-L137)、[viewer-lock.mjs](../../../../packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs#L316-L328)）显式传入 `{ agentPreset: 'lead' }`；而用户从 **DSH 原生入口**（首次冷启动首页、左侧栏 `+` [SidebarRoot.tsx](../../../../vendor/dsh/packages/client/ui-sidebar/src/client/SidebarRoot.tsx#L166)、顶栏新建 [HeaderLeadingControls.tsx](../../../../vendor/dsh/packages/client/ui-sidebar/src/client/HeaderLeadingControls.tsx#L50)、工作区行 `+` [WorkspaceBrowser.tsx](../../../../vendor/dsh/packages/client/ui-workspace/src/client/rows/WorkspaceBrowser.tsx#L570)、快捷键 [shortcuts.ts](../../../../vendor/dsh/packages/client/ui-workspace/src/client/shortcuts.ts#L82)）发起的新会话全都不带 `agentPreset`，全部静默落回 `standard` 通用编码助手。
2. **引导界面与下拉菜单同时「自相矛盾」**：
   - 本仓首页引导条 [QuickstartDock](../../../../packages/bizsim-pack/src/client/surfaces/quickstart.mjs#L189-L198)、文件夹导入入口 [ImportFolderEntry](../../../../packages/bizsim-pack/src/client/surfaces/intake-actions.mjs#L346-L355) 以及 Hero 副标题 [BizSimHeroMark](../../../../packages/bizsim-pack/src/client/helpers.mjs#L307-L315) 都严格门控在 `preset === 'lead'` 或 `hostDefaultPreset === 'lead'` 才展示。
   - 因此，新用户第一次打开 `dsh --profile bizsim` 时，虽然首页大标题显示着「商业推演工作台 · BizSim」，但**副标题、BP 导入引导条和文件夹导入按钮全部隐藏**；同时 Workspace 旁还挂着一个 9 项（关闭 Coding Tools 时 7 项）混排下拉框：`BizSim Lead` → `标准模式` → `PTC 模式` → `极简模式` → `创造模式` → `BizSim Analyst` → `BizSim Critic` → `BizSim Panelist` → `BizSim Validator`。用户既不明白为什么选 `BizSim Critic` 会变成一个没有工具的残缺会话，也不知道必须先手动切到 `BizSim Lead` 才能开始推演。

### 1.2 核心判断：单角色产品不需要「精选下拉框」，需要的是「零选择（Zero-Choice）」

对于 `dsh-company-pack` 这样拥有 6 个平级业务角色的多角色插件，用户需要「从白名单下拉框里选 1 个角色」；但对于 BizSim 这样**只有一个用户入口角色**的垂直应用：
- 即使把 9 项下拉菜单裁成只剩 `BizSim Lead` 1 项，让用户在每次开新会话时面对一个只有 1 个选项的下拉菜单，本身就是**无意义的界面噪音**；
- 顶部会话头里的只读「BizSim Lead」小标签（`AgentPresetLabel`）在全产品只有 Lead 一种会话时也是冗余信息；
- 设置页里的「Agent 预设」整页（含出厂 4 模式、4 个内部子代理的 YAML 查看与「创造模式」入口）对商业推演读者不仅毫无用处，反而制造误修改与认知负担。

**把用户体验做对，意味着用户根本不需要做「选择角色」这件事**：默认直接进入 `BizSim Lead`，且把角色选择器和预设名册从前台彻底拿掉。

---

## 2. `vendor/dsh` 与本仓源码一手实证（基线 `dsh-v0.2.1-rc.5` / `b830ec95`）

以下结论全部对照 `vendor/dsh/` 与 `packages/bizsim-pack/` 真实源码核实（零改动 `vendor/dsh/` 前提）：

### 2.1 Host `agent-preset-registry` 的分层默认值机制与内部引用约束

1. **Bundle base + User override 双层机制已原生存在**：
   - 在 [agent-preset-registry/src/index.ts](../../../../vendor/dsh/packages/preset/agent-preset-registry/src/index.ts#L54-L75) 与 [src/preset.ts](../../../../vendor/dsh/packages/preset/agent-preset-registry/src/preset.ts#L13-L18) 中，`Config` 只有两个字段：
     - `default: z.string().required()`：部署基线（由 `cordis.patch.yml` 组合层提供，例如 `web-app` 写 `standard`）；
     - `selectedDefault: z.string().volatile()`：用户/profile 覆盖（由 Settings UI 或 profile patch 写入）；
     - `get defaultId()` 直接返回 `this.config.selectedDefault.get() ?? this.config.default`。
   - 这与本仓目前在 [packages/bizsim-pack/cordis.patch.yml](../../../../packages/bizsim-pack/cordis.patch.yml#L20-L35) 对 `locale`（`preference: zh`）和 `ui-chat`（`transcriptView: compact`）使用的「Bundle 声明产品默认值、用户/profile 层始终覆盖胜出」是**完全同构的 DSH 原生机制**。
2. **4 个内部子代理必须留在 Host Registry**：
   - [tool-subagent/src/preset-selection.ts](../../../../vendor/dsh/packages/subagent/tool-subagent/src/preset-selection.ts#L57-L72) 的 `validate()` 在工具发布前会调用 `presets.readDocument(id)` 检查 `agentPreset`。如果从 Host 注册表移除 `analyst`/`critic`/`panelist`/`validator`，Lead 的子代理工具将直接失效。
3. **4 个出厂预设应继续留在 Host Registry**：
   - `vendor/dsh/packages/preset/agent-preset/src/index.ts`（L16–L23）没有任何 `visibility`/`internal` 字段；同时在共享 `$DSH_HOME` 下，历史会话或跨 profile 空白会话恢复/技能目录读取（[skill-catalog.ts](../../../../vendor/dsh/packages/api/session-controller/src/skill-catalog.ts#L95-L100) 调用 `acquireScope(agentPreset)`）需要能够解析会话日志里已记录的 `standard`/`ptc`/`minimal`/`cordis`。保留注册仅占内存定义，不影响用户选择面。

### 2.2 会话创建、空白复用与启动恢复的边界行为

1. **不指定 `agentPreset` 的原生入口自动切到 `defaultId`**：
   - [session-controller/src/agent.ts](../../../../vendor/dsh/packages/api/session-controller/src/agent.ts#L387-L400) 的 `composeAgent(undefined)` 调用 `presets.resolve(undefined)`，解析 `presets.defaultId`。
   - [ui-workspace/src/client/navigation.ts](../../../../vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts#L221-L234) 与 [agent.ts](../../../../vendor/dsh/packages/api/session-controller/src/agent.ts#L510-L541) 中：当复用已有空白会话且请求未指定 `agentPreset` 时，Host 的 `reuseLive` / `reuseSetup` 会通过 `presets.select(live, target)` 将空白会话原地重装配到 `defaultId` 并追加 `agent-preset/selected` 事件。
2. **一个必须看清的边缘路径：启动恢复（Startup Restoration）保留旧空白的 `agentPreset`**：
   - 在 [navigation.ts](../../../../vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts#L267-L271) 中，如果上一次退出时工作区保存了一个尚未发消息的空白会话，且其日志已记录 `agentPreset: 'standard'`（例如从 0.5.x 升级上来，或与通用 web profile 共享了同一个 `$DSH_HOME`），启动恢复时会显式传入 `{ agentPreset: recorded }`，保留该空白会话原有的 `standard` 预设。
   - 若直接禁用 `ui-agent-preset`，用户在此「历史遗留空白 `standard` 会话」里看不到切换下拉框；虽然点击任意 `+ 新会话` 或 `Cases -> 新建推演` 都会立刻进入 `lead`，但首次恢复那一刻若没有提示，用户会疑惑为什么没有出现 BizSim 的 BP 导入引导条（因为 `QuickstartDock` 识别出它不是 `lead` 会话而隐藏了引导）。这是一个可通过 20 行轻量恢复提示轻松补齐的细节（见 §4 方案 1）。

### 2.3 禁用 `ui-agent-preset` 的界面清理效果与跨插件字典陷阱

1. **Host 半为空壳，禁用零副作用**：
   - [ui-agent-preset/src/index.ts](../../../../vendor/dsh/packages/client/ui-agent-preset/src/index.ts) 的 `apply()` 是空函数，不提供任何 Host 服务，也不被任何其他 Host 插件 `inject`。
2. **Client 半包办 4 个官方槽位，禁用后槽位干净留空**：
   - [ui-agent-preset/src/client/index.ts](../../../../vendor/dsh/packages/client/ui-agent-preset/src/client/index.ts#L224-L290) 仅注册：
     1. `conversation.hero.agentPreset`（首页工作区芯片旁的预设下拉芯片）——在 [ConversationContent.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx#L110-L135) 中直接渲染 `{renderSlot('conversation.hero.agentPreset', {})}`，无任何依赖或布局占位；
     2. `conversation.session.header.actions#agent-preset`（会话顶栏只读预设标签）；
     3. `settings.section#agent-presets`（设置页完整预设名册、默认选择、YAML 查看与创造模式）；
     4. `plugins.add.actions#create-plugin`（插件管理页已被本仓 `ui-plugin-manager: disabled` 一起隐藏）。
   - **这意味着 BizSim 甚至不需要像 `dsh-company-pack` 那样写 ~250 行自定义槽位替换代码**：只要禁用 `ui-agent-preset`，Hero 行自动只剩「选择工作区」芯片和右侧选项，视觉上天然就是零选择界面，零 DOM/CSS Hack，零 HMR 泄漏风险。
3. **关键跨插件发现（必须记录的禁区）**：
   - [ui-settings-plugin-inventory/src/client/index.ts](../../../../vendor/dsh/packages/client/ui-settings-plugin-inventory/src/client/index.ts#L46-L48)（`Settings → 内置插件 → 全部` 只读诊断页）通过 `ctx.locale.bind('settings.agentPreset')` + [display.ts](../../../../vendor/dsh/packages/preset/agent-preset-registry/src/display.ts#L53-L72) 翻译内置 preset 名称。
   - **影响范围评估**：BizSim 自己声明的 5 个 preset 都带有显式 `name`（如 `BizSim Lead`），走 `preset.name ?? preset.id` 不受影响；仅有 4 个未声明 `name` 的 DSH 内置预设在禁用 `ui-agent-preset` 后，在该技术诊断页会回退显示 `presetStandardName` 等键名（而非崩溃）。
   - **绝对不能用 bizsim client 补注册 `'settings.agentPreset'`**：[vendor/dsh/packages/client/locale/src/client/index.ts](../../../../vendor/dsh/packages/client/locale/src/client/index.ts#L415-L418) 对同一个 namespace + locale 重复 `register()` 会**直接抛异常**（`locale namespace "settings.agentPreset" already has locale "zh"`）。如果用户在自己的 profile patch 里用 `disabled: false` 重新开启 `ui-agent-preset`，冲突会直接打断客户端启动。接受技术诊断页的键值回退或等待上游解耦（见 §5）是唯一安全的边界。

---

## 3. 既有契约、护栏与门禁影响盘点

如果决定在本仓实施「默认 `lead` + 隐藏预设选择器」，必须正面处理以下 3 类既有的仓内约束与门禁（这也是本仓与 `dsh-company-pack` 最显著的差异）：

### 3.1 `R-005` 护栏冲突（`class: protected`）

- 现状：[openspec/rejected/platform.md](../../../../openspec/rejected/platform.md#L44-L50) 的 `R-005` 当前将 `overriding host-global presets/tools (workspace-controller, default preset globally)` 列为拒绝路线，源于早期 0.3.x 时期 `bsim setup` 直接写用户 `<profile>/cordis.patch.yml` 插入 `agent-preset-registry`（见 [uninstall.mjs](../../../../packages/bizsim-pack/scripts/bsim/commands/uninstall.mjs#L16-L33) 的 `legacyRows`）。
- 演进事实：之后本仓通过 `2026-11-12-bilingual-default-locale`（`locale.preference: zh`）与 `2026-12-01-pack-compact-transcript-detail-default`（`ui-chat.transcriptView: compact`）已经确立了清晰的分层原则——**禁止写用户 profile patch 文件或不可覆盖的全局劫持，但允许在 `packages/bizsim-pack/cordis.patch.yml` 中作为 Bundle 组合基线声明产品默认配置，让用户 profile patch / Settings 始终胜出**。
- 合规路径：根据 [openspec/rejected/README.md](../../../../openspec/rejected/README.md#L64-L76)，修改/收窄 `R-005`（允许 Bundle 层声明 `agent-preset-registry.config.default: lead`，继续严禁写入 `~/.dsh`、修改用户 profile patch 或屏蔽用户 `selectedDefault`/profile 覆盖）属于 `class: protected` 变更，需由用户拍板授权后，走正规 `Supersedes: R-005` 流程完成升级。

### 3.2 Pack `peerDependencies` 对齐门禁与负向单测耦合

- [checks/gates/pack.mjs](../../../../checks/gates/pack.mjs#L161-L179) 与 L249–260 强制要求：`cordis.patch.yml` 中每条 `@deepseek-ai/*` 插件声明的包，必须在 `packages/bizsim-pack/package.json#peerDependencies` 与根 `package.json#devDependencies` 中精准镜像（且不允许声明未挂载的包）。
- 当前 [tests/checks/gates/framework.test.mjs](../../../../tests/checks/gates/framework.test.mjs#L35-L40) 的负向测试**刚好借用了 `@deepseek-ai/dsh-agent-preset-registry`** 作为「故意声明在 `peerDependencies` 但未挂载的包」来测试 `checkPack` 红灯。若在 `cordis.patch.yml` 挂载 `agent-preset-registry`，需把该单测的哨兵包名换成另一个确认未挂载的 `@deepseek-ai/*` 包（注意避开 `agent-team` 保留禁用名）。

### 3.3 规格、合约测试与文档同步清单（实施时覆盖）

1. [openspec/specs/platform/host-boundary/spec.md](../../../../openspec/specs/platform/host-boundary/spec.md)：新增 Bundle 默认预设要求（`agent-preset-registry` `config.default: lead`，只设 `default` 不设 `selectedDefault`，用户 Settings 与 profile patch 胜出），并仿照 `ui-chat` 增加上游 `AgentPresetRegistry.Config` schema 漂移检测用例。
2. [openspec/specs/platform/deployment/spec.md](../../../../openspec/specs/platform/deployment/spec.md#L136-L148)：将 `ui-agent-preset` 纳入「pack bundle patch 隐藏的非业务 Web chrome 行」清单（保留用户 profile patch `disabled: false` 恢复能力）。
3. [tests/contracts/dsh-bundle-composition.spec.mjs](../../../../tests/contracts/dsh-bundle-composition.spec.mjs)：用真实 DSH `applyEntryPatches` 验证 `agent-preset-registry.config.default === 'lead'`、`ui-agent-preset.disabled === true`，以及用户 profile patch 对两者的覆盖均生效。
4. [tests/contracts/cockpit-intake-concierge.spec.mjs](../../../../tests/contracts/cockpit-intake-concierge.spec.mjs#L721-L820)：保留对非 `lead` 会话的隔离保护（针对跨 profile 共享 home 或旧空白恢复场景），并为可能新增的轻量恢复提示补测。
5. [docs/distribution/pack-conformance.md](../../../../docs/distribution/pack-conformance.md)、[packages/bizsim-pack/README.md](../../../../packages/bizsim-pack/README.md)、[安装手册.md](../../../../_dist/安装手册.md)：同步「bundle 默认 `lead`、隐藏非业务 presets 选择面、用户可经 profile patch 恢复」的说明。

---

## 4. 五条实现路线横向对比（零改 `vendor/dsh/` 约束下）

| 路线 | 做法 | 默认进入 `lead` | 消除 9 项下拉/设置噪音 | 代码与维护代价 | 副作用与风险 | 结论 |
|---|---|---|---|---|---|---|
| **方案 1：Bundle 默认 `lead` + 禁用 `ui-agent-preset`（推荐）** | `cordis.patch.yml` 配置 `agent-preset-registry.config.default: lead` 并设 `ui-agent-preset: { disabled: true }`；Host 保留全部 9 个预设；可选在 `QuickstartDock` 为旧/跨 profile 遗留的空白非 `lead` 会话加 1 行切回提示 | ✅ 所有 DSH 原生入口与 BizSim 入口全部直达 `lead` | ✅ **零选择**：无 hero 下拉、无顶栏冗余标签、无 Settings 预设页 | **极低**：`cordis.patch.yml` ~10 行 + 可选 ~25 行提示；零自定义选择器、零全局样式 hack | 需用户拍板收窄 `R-005`（`class: protected`）；`Settings → 内置插件 → All` 技术页 4 个内置模式显示 raw key | **推荐（最契合单角色产品）** |
| **方案 2：仅 Bundle 默认 `lead`，保留原生 `ui-agent-preset`** | `cordis.patch.yml` 只写 `agent-preset-registry.config.default: lead`，不禁用 `ui-agent-preset` | ✅ 默认 `lead` | ❌ 仍暴露 9 项混排下拉（含 4 个子代理）及 Settings 预设页/创造模式 | 极低 | 用户仍可能误选 `analyst`/`critic`/`standard` 造成迷路或禁用会话 | **仅作半步，不如方案 1 彻底** |
| **方案 3：照搬 `dsh-company-pack`（禁用 `ui-agent-preset` + 自建白名单选择器）** | `default: lead` + 禁用 `ui-agent-preset` + 在 `conversation.hero.agentPreset` 挂载 2 项白名单菜单（`lead` + `standard`） | ✅ 默认 `lead` | ⚠️ 仍留 1 个 2 选 1 下拉框 | **高**：~250 行 UI/Store，且必须守住原生 `seat-store.ts` 6 条并发/两段式/回滚不变量 | 若用户不需要在 BizSim profile 里做通用编码，1–2 项下拉仍属多余交互 | **仅当产品要求在同 profile 保留 `standard` 编码助手退路时选用** |
| **方案 4：禁用 `ui-agent-preset` 但不改 Host `default`，靠客户端启动后抢改** | 在客户端监听空白会话创建后偷偷调用 `remote.agentPresets.select(sid, 'lead')` | ⚠️ 有瞬时竞态与闪烁 | ✅ | 中 | **违反声明式组合**：用户第一拍可能撞上 `standard`、与启动恢复逻辑冲突、依赖客户端时序 | **否决** |
| **方案 5：同时禁用 `preset-standard/ptc/minimal/cordis`** | 在 `cordis.patch.yml` 用 `disabled: true` 关掉 4 个出厂预设行 | ✅（若同时改 default） | ❌ 4 个内部子代理仍全量暴露（若不禁用 `ui-agent-preset`） | 低 | 共享 `$DSH_HOME` 下若打开其他 profile 遗留的 `standard` 会话，会因 `agent-preset/not-found` 失败；且无任何必要 | **否决** |

---

## 5. 与 `dsh-company-pack` 对照及上游 DSH 长期演进

### 5.1 两类 DSH 领域插件的选择面范式对照

| 维度 | 多角色领域插件（`dsh-company-pack`） | 单角色垂直产品插件（`dsh-bizsim-pack`） |
|---|---|---|
| **用户入口角色数** | $N = 6$（`ceo` / `vp-eng` / `cmo` / `vp-sales` / `coo` / `cfo`） | $N = 1$（`lead`） |
| **内部子代理 / 支撑档** | 5 个（`worker*` / `quality-loop*`），必须留在 Host Registry | 4 个（`analyst` / `critic` / `panelist` / `validator`），必须留在 Host Registry |
| **交互设计目标** | **精选隔离（Curated Selection）**：只选高管，隔离内部档与出厂编码模式 | **零选择（Zero-Choice）**：默认直达 `lead`，彻底消除选择动作 |
| **Host 默认预设** | 设定主角色基线（如 `ceo`） | `agent-preset-registry.config.default: lead`（bundle 基线，可被用户/profile 覆盖） |
| **是否禁用 `ui-agent-preset`** | 是（`disabled: true`） | 是（`disabled: true`） |
| **`conversation.hero.agentPreset` 槽位** | 插件自建数据驱动白名单选择器（~250 行） | **不注册（留空）**，零自建选择器维护成本 |

### 5.2 给上游 DSH 的 3 项最小改进（当前方案的长期退役条件）

若未来通过上游同步升级 `vendor/dsh`，以下 3 处极小增强即可让 BizSim **不再需要禁用 `ui-agent-preset`**：
1. `@deepseek-ai/dsh-agent-preset` 增加 `visibility?: 'user' | 'internal'`：让 `analyst`/`critic`/`panelist`/`validator` 原生标记为 `internal`，可被 `tool-subagent` 解析但默认不入用户菜单；
2. `ui-agent-preset` 增加声明式过滤与单选项折叠配置（例如 `allowlist` / `collapseWhenSingleOption: true`）：当面向用户的健康预设只有 1 项且已生效时，自动隐去 Hero 下拉芯片与顶栏冗余标签；
3. 将 `settings.agentPreset` 中 4 个内置模式的显示词典从 `ui-agent-preset` 迁出或由 `ui-settings-plugin-inventory` 自持，消除禁用 `ui-agent-preset` 后插件诊断页出现 raw key 的耦合。

---

## 6. Owner 拍板定论与 Issue 1 落地交接单（已定性）

本轮已完成调研定性与 Owner 拍板（**仍未修改任何业务代码、配置、规格或 `vendor/dsh/`**），正式进入可立卡状态：

1. **交互定位定论：采用「彻底零选择（方案 1）」**：
   - 用户已明确采纳「零选择」方向：面向商业用户的 `bizsim` profile 只保留单一前台心智（`BizSim Lead`），通过 `ui-agent-preset: disabled: true` 彻底隐藏预设选择下拉，不自建客户端选择器（排除 `R-038` 与 200+ 行自持选择器维护负担）。
   - `lead` / `analyst` / `critic` / `panelist` / `validator` 与 Host 内置 4 个预设共 9 项继续作为内部编排 / Host 注册实体保留；需要用通用编码助手的用户，另开 DSH 默认 profile 或在个人 profile patch 覆写 `ui-agent-preset` 即可。
2. **`R-005` 护栏收窄授权（`class: protected` -> `R-059`）**：
   - 在 Issue 1 的唯一 OpenSpec change 中走规范 `Supersedes: R-005` 流程登记 `R-059`：严格保持「禁止写入用户 `~/.dsh`、禁止修改用户 profile patch 的 `agent-preset-registry.config.default`、禁止剥夺用户 Settings `selectedDefault` 与个人 profile patch 的优先覆盖权」三道防线；仅放开 `packages/bizsim-pack/cordis.patch.yml` 声明 Bundle 组合默认基线 `agent-preset-registry.config.default: lead`。
   - **已核对既有防线不冲突**：`checks/release/profile-smoke.mjs#L210` 与 `tests/installation/setup-doctor-boundaries.e2e.mjs#L66` 断言的是「用户 profile patch 中不得出现 `default: lead`」，与 Bundle 组合基线写入 `cordis.patch.yml` 正交不冲突。
3. **遗留非 `lead` 空白会话（启动恢复 / 共享 `$DSH_HOME`）定论：不加 `QuickstartDock` 临时提示条**：
   - **Owner 裁决**：**不**在 `QuickstartDock` 新增「切换到 BizSim Lead」临时引导条。原因：
     1. `QuickstartDock` 在 [cockpit-expert-onboarding.spec.mjs](../../../../tests/contracts/cockpit-expert-onboarding.spec.mjs) 中已有严格 4 重隔离守卫，叠加会话预设判断会增加首屏视觉与状态噪声；
     2. 只有当用户手头已有旧空白会话或共享非干净 `$DSH_HOME` 时才会出现遗留非 `lead` 会话，一旦用户点击 `+ 新会话` 或新建案件，新会话即默认走 `BizSim Lead`；
     3. 让 Issue 1 保持为 **1 个纯粹的平台组合层变更（`pack-zero-choice-lead-preset`）**，仅覆盖 `platform/host-boundary` + `platform/deployment`，零客户端 UI 耦合、风险与回滚面最小。

### Issue 1（`pack-zero-choice-lead-preset`）精确交接清单

- **变更范围**：1 个 `class: protected` OpenSpec change（`Supersedes: R-005` -> `R-059`），能力域限定为 `platform/host-boundary` + `platform/deployment`（符合 `R-049` 每变更 <= 2 能力域）。
- **核心代码与契约改动面**：
  1. [packages/bizsim-pack/cordis.patch.yml](../../../../packages/bizsim-pack/cordis.patch.yml)：挂载 `@deepseek-ai/dsh-agent-preset-registry`（`default: lead`）并声明 `@deepseek-ai/dsh-ui-agent-preset`（`disabled: true`）；
  2. [packages/bizsim-pack/package.json](../../../../packages/bizsim-pack/package.json) 与根 [package.json](../../../../package.json)：按 `pack-conformance` 镜像新增/对齐对应 `peerDependencies` 版本；
  3. 新增默认预设契约测试（建议放于 `tests/contracts/`，如 `agent-preset-default` 契约用例）并更新 [tests/contracts/dsh-bundle-composition.spec.mjs](../../../../tests/contracts/dsh-bundle-composition.spec.mjs)：验证默认会话预设为 `lead`、`ui-agent-preset` 禁用且 `lead` 覆写优先序仍满足「Settings `selectedDefault` / profile patch > bundle default」；
  4. 更新 [tests/checks/gates/framework.test.mjs](../../../../tests/checks/gates/framework.test.mjs#L35-L40)：当前该测试借用 `@deepseek-ai/dsh-agent-preset-registry` 作为「未挂载 peer」负向夹具，挂载后需改为选取另一未挂载 peer 包名；
  5. 文档与台账同步：[openspec/rejected/platform.md](../../../../openspec/rejected/platform.md)（`R-059` supersedes `R-005`）、[docs/reference/spec-trace.md](../../../../docs/reference/spec-trace.md)、[docs/distribution/pack-conformance.md](../../../../docs/distribution/pack-conformance.md)、[packages/bizsim-pack/README.md](../../../../packages/bizsim-pack/README.md)、[tools/release/export-dist.mjs](../../../../tools/release/export-dist.mjs)、[_dist/安装手册.md](../../../../_dist/安装手册.md)。
- **与 Research 2 的串联**：Issue 1 解决「打开即进入通用编码助手 + 9 预设混排」的 P0 定位错乱；Issue 2 承接其后，把零选择后的空白首屏、托管工作区命名/过渡与 IDE 异物清理打磨到普通商业用户零概念障碍。
