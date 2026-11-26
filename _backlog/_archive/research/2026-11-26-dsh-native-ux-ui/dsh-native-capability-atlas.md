---
topic: 2026-11-26-dsh-native-ux-ui
intent: 基于 vendor/dsh 真实源码盘点外部插件可直接使用的原生 Slot、服务、平台模块、设计系统、实时推送通道与内置标杆插件
---

# DSH 原生能力图谱（`vendor/dsh` 源码实证）

本文档所有符号名、文件路径、Slot 契约、令牌与约束均直接核对自 `vendor/dsh/` 真实源码。

---

## §1 平台静态共享模块（`PLATFORM_MODULES`）

在 `vendor/dsh/packages/client/web/src/platform.ts:8-15` 与 `vendor/dsh/packages/client/web/src/seed.ts:30-42` 中，Web 壳在启动阶段将以下 **11 个静态模块** 直接注入浏览器模块加载器表（`window.__ModuleLoader__`）：

| 模块名 | 可否由外部 `dsh.client` 直接 `require` | 说明与边界 |
|---|---|---|
| `react`, `react/jsx-runtime`, `react-dom`, `react-dom/client` | 是 | 当前 BizSim 只 `require('react')` |
| `@deepseek-ai/cordis` | 是 | 浏览器端 Cordis 运行时 |
| `zod` | 是 | 运行时 schema 校验 |
| `@tanstack/react-virtual` | 是 | 虚拟滚动（长列表可用） |
| `@deepseek-ai/dsh-client-store` | 是 | 宿主标准状态容器（`createSnapshotStore` / `defineStore` / `shallowEqual` / `notifySubscribers`） |
| `@deepseek-ai/dsh-client-ui-slots` | 是 | Slot 注册契约工具（`resolveSlotLabel` 等） |
| **`@deepseek-ai/dsh-client-ui-primitives`** | **是（零额外配置）** | **完整的 DSH 原生设计系统组件、Markdown/KaTeX/Code/Diff 渲染器与 80+ 图标库** |
| `@deepseek-ai/dsh-client-ui-dockkit` | 否（禁止直接依赖） | `vendor/dsh/packages/client/ui-dockkit/README.md:14` 明确标注其为 **Internal engine**，任何版本可能变更，外部插件不得直接使用 |

### 关键结论：对 D57 历史前提的修正

`vendor/dsh/packages/client/ui-workspace/README.md:175` 明文说明：动态加载的 Module Loader 插件在 `factory(require)` 中默认以 `@deepseek-ai/dsh-client-ui-primitives` 作为**隐式基线外部模块（implicit baseline external）**，无需将其列入 `package.json` 的 runtime `dependencies`，也无需自建构建拷贝。

为了保持无 key Node 契约测试（`tests/contracts/cockpit-client.spec.mjs`、`tests/contracts/client-modules.spec.mjs`）可继续在脱离浏览器的环境中运行，BizSim 可将入口签名升级为 `createClient(react, primitives)`（在 `tools/build/client.mjs` 中以 `try { require('@deepseek-ai/dsh-client-ui-primitives') } catch { return null }` 安全传入），通过一层薄适配衔接原生组件与无包测试兜底。

---

## §2 `@deepseek-ai/dsh-client-ui-primitives` 组件与原生图标目录

核对自 `vendor/dsh/packages/client/ui-primitives/src/index.ts:1-119` 与 `vendor/dsh/packages/client/ui-primitives/README.md`：

### 2.1 交互控件与导航原语
- **动作与状态**：`Button`（`variant: 'primary' | 'ghost' | 'outline' | 'toolbar'`，`size: 'sm' | 'md'`）、`Pill`（可点击筛选/视图胶囊）、`Tag`（`tone` 八色只读徽标，11px 胶囊）、`StateDot`（`done | warning | error | idle | ongoing` — 自带与文档时钟同步的旋转加载器与 `appearance="step"` 阶梯圆点）、`ConnectionIndicator`。
- **切换与分段**：`SegmentedTabs`（带滑动指示器与键盘左右键导航的受控等宽页签）、`SegmentedControl`（单选模式切换器）、`Switch`、`Checkbox`、`ShortcutKeys`（自动按平台渲染按键帽）。
- **输入与搜索**：`Input`（带图标槽位与 ref 焦点管理）、`InlineEditor`（多行自动撑高至 6 行，自动处理 IME 组合键与 `Shift+Enter`）。

### 2.2 反馈、折叠、浮层与菜单
- **折叠与流光**：`DisclosureRow`（24px 紧凑折叠行，支持 `headerAccessory`）、`TextShimmer`（平滑扫光动效）。
- **浮层与提示**：`Tooltip`（`ResizeObserver` 自适应视口防遮挡，支持 `portal`）、`HoverCard` / `HoverCardGroup`（共享 500–800ms 驻留与水平/垂直安全定位，适合会话行悬浮速览）、`Toast`、`Modal`（自动接管 Escape/Tab 焦点栈 `useModalLayer`）、`RiskConfirmation`、`ImageLightbox`。
- **菜单系统**：`Menu` / `MenuSurface` / `MenuItemButton` / `MenuGroup` / `observeStickyMenuGroups`（自带 macOS vibrancy 遮罩背板与 `--dsw-menu-surface-fill` 半透明毛玻璃，禁止自造浮层）。

### 2.3 富内容与文档渲染器
- **`MarkdownText`** + **`MarkdownDelegateProvider`**：完整 GFM + **KaTeX 数学公式** + **Shiki 代码高亮** + 本地文件链接解析（`#L24`）+ `variant: 'body' | 'compact'`（用于摘要/说明与正文分级）。
- **结构化数据与文件卡片**：`CodeBlock`、`JsonTree`（可折叠交互式 JSON 树）、`JsonBlock`、`DiffBlock`（行级对比与增删统计）、`ReadBlock`、`TerminalBlock`、`SearchBlock`、`WebBlock`、`PathLabel`（路径前缀淡化、后缀保留防截断）、`ReferenceChip`。
- **能力空白注记**：`ui-primitives` **没有内置 Mermaid 或 Chart 图表渲染器**；如决策简报/敏感性需要可视化图表，需插件侧自绘轻量、纯 `--dsw-alias-*` 令牌驱动的 SVG 图表。

### 2.4 原生图标库（无 `lucide-react`）
`vendor/dsh/packages/client/ui-primitives/src/icons/index.tsx` 导出 **80+ 个矢量图标**，所有图标均遵循 `currentColor` 并提供两档线宽：`*Regular`（1px 线宽）与 `*Medium`（1.3px 线宽），支持 `{ size?, className? }`。关键业务相关图标包括：
- 推演与决策：`IconGaugeOutline*`、`IconPlanOutline*`、`IconChecklistOutline*`、`IconListPenOutline*`、`IconGoalOutline*`、`IconSparkle*`、`IconThinkOutline*`、`IconInspectOutline*`、`IconCompareSplitOutline*`
- 证据、交付与团队：`IconDataOutline*`、`IconDatabaseOutline*`、`IconDeliverDoc*`、`IconUsersOutline*`、`IconBranchOutline*`、`IconLinkOutline*`、`IconRightUpOutline*`
- 状态与操作：`IconCheckCircleOutline*`、`IconCheckCircleFill*`、`IconWarningOutline*`、`IconWarningTriangleOutline*`、`IconClockOutline*`、`IconRefreshOutline*`、`IconSlidersTwoOutline*`、`IconSettingsOutline*`、`IconSearchOutline*`、`IconPinOutline*` / `Fill*`、`IconArchiveOutline*`、`IconFolderOpen*` / `Close*`、`IconWorkspaceTreeOutline*`、`IconFlatListOutline*`、`IconFullscreenOutline*`
- 专用图标族：`FileTypeIcon`（28px 文件类型彩色图标）、`LinkIconMedium`/`Regular`、`PluginArtwork*`（36×36 右栏指南卡片专用艺术图）。

---

## §3 DSH 设计令牌、发丝线与圆角规范

核对自 `vendor/dsh/docs/web-styling.md`、`vendor/dsh/docs/ui-radius.md`、`vendor/dsh/packages/client/ui-theme/src/styles/design-platform.css` 与 `base.css`：

1. **中性边框必须为 `0.5px` 发丝线（`web-styling.md:29`）**：按钮、输入框、普通卡片、行分隔线使用中性 `--dsw-alias-border-*` 时，统一采用 `0.5px`（Chromium 渲染为 1 物理像素）；仅虚线引导区与语义警示边框保留 `1px`。
2. **悬浮层禁止同时使用边框与阴影（`web-styling.md:25`）**：Menu、Popover、Modal、Composer、悬浮卡片统一设置 `border: 0` + `box-shadow: var(--dsw-elevation-panel | --dsw-elevation-prominent | --dsw-elevation-soft)`（阴影首层已含 0.5px 描边）。
3. **圆角阶梯（`ui-radius.md:30-37`）**：
   - `--dsw-radius-xs` (`4px`)：内联代码、微标、Tag
   - `--dsw-radius-sm` (`8px`)：H20–28 紧凑按钮（`Button size="sm"`）、紧致菜单项
   - `--dsw-radius-md` (`12px`)：H32–40 标准按钮/输入框、`SegmentedControl` 外框
   - `--dsw-radius-lg` (`16px`)：代码块、Diff 卡、交付物卡片（R16）、`SegmentedTabs` 外框
   - `--dsw-radius-xl` (`20px`)：独立内容卡、设置卡、右栏 Guide 入口卡（R20）
   - `--dsw-radius-panel` (`28px`)：主弹窗、Composer、独立大面板
   - **圆形/全圆胶囊规则**：`border-radius: 50%` 或 `999px` 必须同规则写 `corner-shape: round`，否则支持 `superellipse(1.5)` 的引擎会将小圆角掰方。
4. **语义色令牌（`design-platform.css:166-398`）**：
   - 错误 / 反对 / `no_go`：`--dsw-alias-state-error-primary`（以及底色 `var(--dsw-static-red-600-a08)` / `var(--dsw-alias-interactive-bg-hover-danger)`）。**注意：不存在 `--dsw-alias-label-error`！**
   - 成功 / 支持 / `go`：`--dsw-alias-state-success-primary` + 柔底 `--dsw-alias-state-success-tertiary`
   - 警告 / 有条件 / 待决定：`--dsw-alias-state-warn-label`、`--dsw-alias-state-warn-primary` + 柔底 `--dsw-alias-state-warn-tertiary`
   - 业务高亮 / 信息态：`--dsw-alias-state-business-primary` + 柔底 `--dsw-alias-state-business-tertiary`
   - 链接色：`--dsw-alias-link`（font-weight 500，默认无下划线、hover 3px dotted）
   - 分层底色：浅色模式下 `--dsw-alias-bg-base`、`--dsw-alias-bg-layer-1`、`--dsw-alias-bg-layer-2` 均解析为纯白 `--dsw-static-neutral-bluish-00`；要做出浅灰平台卡片底，应使用 `--dsw-alias-bg-module-platform`（浅 `#f5f6f7` / 深 `#353638`）或 `--dsw-alias-settings-card-fill` + `--dsw-alias-settings-card-stroke`。
   - **关键陷阱（`ui-dockkit/README.md:78`）**：`--dsw-alias-brand-primary` 在 DSH 中实际绑定为浅色近黑 / 深色近白的**主文字前景色**，不是蓝色品牌强调色！蓝色强调色应使用 `--dsw-alias-link` 或 `--dsw-alias-state-business-primary`。

---

## §4 原生 Slot 完整地图（按区域与 `replaceRisk` 分类）

规则：`ctx.slots.register(...)` **必须**包在 `ctx.slots.inject(slotName, () => ctx.slots.register(...))` 内，以跟随声明者挂载周期与 HMR。每个已注册组件会自动注入框架标准 Hook：`usePanelInfo`、`useWorkspaces`、`useSessions`、`useSessionStatus`、`useResource`、`useRemoteAccess`；在 `session` / `session-maybe` 作用域下额外注入 `sessionId`、`useSession`、`useProjection`、`useConversation`、`useInput`、`inputActions`、`useChat`、`useTrajectory`。

### 4.1 增量共处型 Slot（`replaceRisk: none`，`list` 或 `keyed` 新建键）

| 区域 | Slot 名 | 种类 / 作用域 | 用途与 Owner Props |
|---|---|---|---|
| 全局主面板 | `sidebar.panellist` + `main` | `list` + `keyed` / `root` | 左栏全局导航入口 + 居中全宽主区面板（`ui-schedule`、`ui-plugin-manager` 同款），通过 `ctx.layout.selectPanel(id)` 切换 |
| 全局浮层 / 底栏 | `shell.overlay` / `shell.bottom` | `list` / `single` / `root` | 全局 Toast/Modal 浮层（`shell.overlay` 默认指针穿透），或全框底部状态条 |
| 左栏会话行 | `sidebar.session.row.leading` | `list` / `root` | 空闲会话标题前 16px 图标徽标（`{ sessionId }`），对标 `ui-schedule` |
| 左栏会话悬浮卡 | `sidebar.session.row.hover` | `list` / `root` | 鼠标悬停左栏会话行 800ms 弹出的悬浮卡片内追加区块（`{ sessionId }`） |
| 左栏会话菜单/动作 | `sidebar.workspaces.session.menu.item` / `.row.action` | `list` / `root` | 会话行 `...` 菜单追加项 / 悬浮快捷图标按钮（`{ sessionId, displayTitle }`） |
| 会话顶栏状态 | `conversation.session.header.actions` | `list` / `session` | 会话标题右侧紧邻的状态胶囊/弹出层（如团队 `-20`、Preset `-10`、子代理 `10`、Jobs `20`） |
| 会话顶栏工具 | `conversation.session.header.utilities` | `list` / `session` | 顶栏右侧工具按钮组（溢出菜单 `0` 左侧，如 `ui-schedule` 在 `-5`） |
| 会话主视图页签 | `conversation.view` | `list` / `session` | 与 `Chat`/`Trajectory` 并列的主区全屏 Tab（当前 BizSim `bizsim-decision` 在此，`order: 20`） |
| 新建 Hero 选项行 | `conversation.hero.options` | `list` / `session` | Hero 画面工作区与 Preset 胶囊右侧的紧凑控制区（有空白会话时渲染） |
| 输入框上方 Dock | `conversation.input.dock` | `list` / `session` | 紧贴输入卡上方、带 `--dsw-elevation-panel` 的全宽状态条（Todo、`ui-goal` 同款；Hero 与对话期均显示） |
| 输入框下方 Dock | `conversation.composer.dock` | `list` / `session` | 输入卡下方轻量条（ActivityPill、UsagePill 同位置），适合快速引导胶囊 |
| 输入栏左/右按钮 | `conversation.input.left` / `.right` | `list` / `session` | 输入框工具行左/右侧紧凑控制（当前 BizSim `设置 · 自动` 在 `left`） |
| 回合尾部交付卡 | `conversation.chat.turnTail` | `list` / `session` | 在助手完成回答正文之下、折叠工具组之外渲染独立交互卡片（`{ turn, seq, openFile }`），`ui-deliverables`/`ui-plan`/`ui-schedule` 同款 |
| 聊天流自定义节点 | `conversation.chat.node` | `keyed` / `session` | 配合 `ctx.uiConversation.events.register()` 将持久会话事件折叠为流内富组件（如 `workflow-run`） |
| 工具调用富视图 | `tool.call.toolview` | `keyed` / `session` | 按工具名定制任意工具调用的 preparing/start/result 实时卡片（含 `useDisclosure`） |
| Plan Review 动作 | `conversation.plan-review.actions` | `list` / `session` | 配合 `ask_user_question` 的 `plan-review` 意图提供「在右侧栏打开完整文档」按钮 |
| 右侧栏标签页 | `sidebar.right.pane.tab` + `.title` | `keyed` / `session` | 右侧栏 Tab 主体与动态标题胶囊，通过 `useTabInfo()` 获取 `visible`/`navigation`/`actions`/`signal` |
| 右栏指南单项卡片 | `sidebar.right.tab.guide.entry` | `keyed` / `session` | 为自家 `definition.id` 定制 Start 页卡片样式（`ui-sidebar-terminal` 用它加了实时下拉选择） |
| 设置与插件页 | `settings.section` / `plugins.bundle.config` / `.activation` | `list` / `keyed` / `root` | 在 DSH 原生设置弹窗加独立页，或在 Plugins 详情页加配置表单与启用引导 |

### 4.2 替换遮挡型 Slot（`replaceRisk: shadows-shipped-ui`，`single` 或 `chain`）

- `sidebar.brand.mark` / `sidebar.brand.name`（`single`, `root`）：当前 BizSim 以 `priority: -1` 占用。
- `conversation.hero.brand.mark`（`single`, `root`）：新会话空白页居中 34px Logo 槽（当前 BizSim 未占用，故仍显示 DeepSeek 动画鲸鱼）。
- `sidebar.right.tab.guide`（`chain`, `session`）：可接管整个右侧栏 Start（「开始」）页面。
- `conversation.composer`（`chain`, `session`）：可整栏接管输入区（`ui-approval`、`ui-user-questions`、`ui-subagent` 使用）。

---

## §5 可注入客户端服务与原生深交互原语

| 服务名 | 关键能力 |
|---|---|
| `ctx.layout` | `selectPanel(panelId \| null)`：编程式切换到全屏 `main` 面板（如 Cases 总览）或切回 `conversation` |
| `ctx.sidebarRight` | `mounted`（可观察的当前屏幕 `sessionId`）、`openTab(kind, { paneId?, preferNewPane?, replaceTab?, params? })`、`openResource(addr, opts)`、`focus(tabId)`、`split(paneId?)`、`float(tabId)`、`dock(paneId)`、`isExpanded()`、`toggleExpanded()` |
| `ctx.sidebarRightTabs` | `register({ id, kind, patterns?, priority?, multiple?, keepMounted?, title, guide: [{ id, order, title, description?, icon?, commandId? }] })` |
| `ctx.uiWorkspace` | `openSession(target)`、`startSession(wsId?, { agentPreset?, prompt?, whenDraftExists? })`（可带预填 Prompt 直接新建并打开推演会话！）、`pickDirectory()` |
| `ctx.resources` | `register({ protocol, open(addr, { signal }) })`：将自定义 `dsh-resource://<proto>/...` 地址转为异步可迭代实时源，供全局 `useResource` 自动订阅并在关闭时取消 |
| `ctx.shortcuts` | `register(ShortcutCommand)`：注册跨平台快捷键，自动进入 Settings → Shortcuts 且显示在右侧栏 Start 卡片右侧 |
| `ctx.commandUi` | `register(CommandContribution)`：向 `/` 命令菜单注入原生 `action` 或 `popupSelect` 交互弹窗（不发给模型） |
| `ctx.inputTriggers` | `registerSource(...)`：扩展 `/` 或 `@` 补全与内联引用胶囊 |
| `dsh-resource://file/session/...` | 通过 `fileAddressFor(sessionId, cwd, relPath)` 构造，直接用 `ui-sidebar-documentpreview` 原生打开 Markdown(含 KaTeX+YAML frontmatter)/PDF/Office/Excel/Code/Diff，支持分屏 `preferNewPane: true`、自动刷新与「在系统应用中打开」 |
| `dsh-resource://subagentchat/session/...` | `ui-subagent` 原生支持在右侧栏直接嵌入打开子代理会话（`?parent=<parentId>&mode=continuable`），实时观看 Analyst/Critic/Panelist/Validator 过程 |

---

## §6 宿主→客户端实时推送通道（替代 2s HTTP 轮询）

核对自 `vendor/dsh/packages/api/workspace-files/src/index.ts`、`vendor/dsh/packages/host/webserver/src/index.ts` 与 `vendor/dsh/packages/client/connection/`，DSH 提供四条可用的实时路径：

1. **方案 A（零新增服务端路由，最原生）：`ctx.remote.$stream` + `ctx.remote.workspaceFiles.changes` + `ctx.resources`**
   - 宿主已内置 `remote.workspaceFiles.changes(sessionId, dirPath, signal)`，复刻 `ui-sidebar-files/src/client/face.ts:44-66` 做法，复用 DSH 已认证的 `/api/remote.mux` WebSocket；文件变化（如 `bsim` 更新 `state.json`、`DECISION.json`、`FINAL.md`）即时推送事件，客户端按需拉取投影。
   - **优势**：原生兼容 Web、Electron Desktop（`dsh-app://`）及 Remote 部署，自带 `connection/reset` 重连语义，无需写服务端 watch/SSE。
2. **方案 B（专用 SSE 推送）：`ctx.webServer.register` + `text/event-stream`**
   - `vendor/dsh/packages/host/webserver/src/index.ts:227` 对 `text/event-stream` 显式关闭 gzip 缓冲；需配合 `ctx.connection.admit(req)` 完成 Origin 与 Cookie 鉴权。
3. **方案 C（专用 WebSocket）：`ctx.webServer.registerUpgrade` + `ctx.connection.openWebSocket(path)`**
   - 客户端用 `ctx.connection.openWebSocket` 可自动对齐 `streamBaseUrl`（兼容 Desktop）。
4. **方案 D（轻量补充）：`useSession` 状态变迁触发**
   - 利用组件自带 `useSession(s => [s.running, s.turnCount, s.pendingInteraction])` 在回合起止、HITL 出现/结算时立即触发一次刷新，静息时拉长或停止轮询。

---

## §7 DSH 标杆内置插件对照

| 标杆插件（`vendor/dsh/packages/...`） | 最值得 BizSim 借鉴的设计模式 |
|---|---|
| `client/ui-schedule` | 全能组合典范：`main`+`sidebar.panellist`（左栏全宽 Master-Detail 管理页）+ 顶栏 `utilities` + `turnTail` 卡片 + `sidebar.session.row.leading/hover` + `shell.overlay` Toast，全部由单一共享源驱动 |
| `client/ui-plan` | 订阅 `ctx.sidebarRight.mounted` 实现「首次产出时一次性自动展开右栏，尊重用户关闭」，配合 `turnTail` 持久交付卡与 `resources.register` |
| `client/ui-deliverables` | R16 交付卡、HoverCard Diff 预览、`present` 工具与行内文件提及直连右侧栏预览 |
| `client/ui-sidebar-terminal` | 为 Start 页指南卡片注入专属艺术图标、绑定快捷键、`sidebar.right.tab.guide.entry` 定制卡片与 `registerCloseHandler` |
| `client/ui-sidebar-files` | 用 `ctx.remote.$stream` + `workspaceFiles.changes` 实现零轮询文件系统实时联动 |
| `client/ui-subagent` | `header.actions` 团队花名册 + `subagentchat` 在右侧栏分屏实时查看子代理会话 |
| `client/ui-goal` | 在 `conversation.input.dock` 挂接紧凑状态条，在对话主界面常驻显式目标与状态 |

---

## §8 已实证的 DSH 架构限制（必须绕行或登记，不可硬闯）

1. **无法从外部面板编程切换 `conversation.view`**：`selectView` 位于 `ConversationSessionHeader` 内部私有 store（`ui-conversation/src/client/apply.ts:449`），`uiConversation.binding().activate()` 只激活数据装配器而不切 Tab（即历史 BUG-001，D40 依然成立）。跨页签直达应使用 `ctx.layout.selectPanel()`（`main` 全屏面板）或 `ctx.sidebarRight.openTab/openResource`（右侧栏）。
2. **Start 页描述阈值硬编码 `MAX_DESCRIBED_ENTRIES = 4`**：`GuideBody.tsx:62,142` 规定当可见引导卡片超过 4 张时，隐藏全部卡片的 `description`。
3. **无集中式 `ctx.notifications` / `ctx.dialogs` 服务**：全局通知与确认弹窗由插件自行通过 `shell.overlay` 渲染 `ui-primitives` 的 `Toast` / `Modal`。
