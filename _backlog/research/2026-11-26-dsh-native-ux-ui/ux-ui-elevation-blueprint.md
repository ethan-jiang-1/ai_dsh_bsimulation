---
topic: 2026-11-26-dsh-native-ux-ui
intent: 给出基于不魔改与升级安全结论的 BizSim 目标信息架构、视觉升级设计、3 个有界 OpenSpec 变更收束、4 项已定案分叉决议及源码核验接口速查
---

# BizSim 体验与 UI 跃升蓝图（DSH 原生范式）

基于 `dsh-native-capability-atlas.md` 的盘点与 `upgrade-safety-and-feasibility.md` 的零魔改可行性验证，本蓝图将 BizSim 从「侧栏里的工程只读表单」升级为**「原生融入 DSH 的高层商业决策工作台」**。

---

## §1 设计北极星：三条用户体感标准

1. **一眼懂（决策直觉优先）**：进入简报 3 秒内看清「推荐决定 + 置信度 + 为什么 + 关键风险 + 你的下一步决定」；消除死黑误差徽标与 1px 重边框，全面使用 DSH 语义柔底、发丝线与排版层次。
2. **随手及（告别翻抽屉）**：管理多案件放在左栏全宽画布；对话进行中在顶栏、输入框上方、回合尾部与左栏会话行直接感知阶段与待决策提示；点击 `FINAL` 或任意证据文件直接在右侧栏分屏用原生 GFM/KaTeX/Diff 渲染器直读。
3. **零割裂（100% 跟随 DSH 演进）**：全部构建在 `ui-primitives`、DSH 设计令牌与增量挂槽之上，不替换宿主骨架、不引入私有状态黑盒，保证未来 DSH 升级主题、布局、快捷键与预览器时自然继承。

---

## §2 目标信息架构（Surface Map）

```mermaid
flowchart LR
  S["左栏全局导航 (sidebar.panellist)"] --> M["全宽案件工作台 (main: bizsim-cases)"]
  L["左栏会话行徽标与悬浮卡 (row.leading / row.hover)"] --> C["对话主流"]
  H["会话顶栏状态胶囊 (header.actions / utilities)"] --> R["右侧栏合一驾驶舱 (BizSim)"]
  D["输入上方阶段进度条 (input.dock)"] --> R
  T["回合尾部 R16 交付卡 (chat.turnTail)"] --> P["原生文档分屏阅读 (ui-sidebar-documentpreview)"]
  R --> P
  R --> V["全屏决策室 (conversation.view: 决策)"]
```

### 六大协同界面职责划分

1. **左栏旗舰入口：`案件总览 / Cases`（`sidebar.panellist` + `main` 全宽 Master-Detail）**
   - 完全对标 `vendor/dsh/packages/client/ui-schedule/src/client/TaskManagerPage.tsx`：
   - 左侧列表区：标题 + 「新建推演」主按钮（调用 `ctx.uiWorkspace.startSession({ agentPreset: 'lead' })` 直接打开已选 Lead 的空白会话，遵守 D145 单一入口）+ 状态筛选胶囊（`全部` / `待你决定` / `进行中` / `已关闭`）+ 原生 `Input` 搜索 + 工作区分组与 `选择项目目录` 按钮。
   - 右侧预览详情区：点选任一案件立即在宽画布预览该案件的决策结论、置信度、核心关键点、未决缺口与当前阶段（复用决策文档摘要组件），满意后再点击「打开会话」或「继续推演」。
2. **右侧栏收拢为单一高质感工作台：`BizSim`（`bizsim-cockpit`）**
   - 内部采用原生 `SegmentedTabs` 切换 **`简报` | `过程` | `设置`**（支持 `openTab('bizsim-cockpit', { params: { section: 'brief' | 'process' | 'settings' } })` 从顶栏胶囊/进度条直达指定子页）。
   - **一举解决两件事**：① 用户不再需要在 4 个零散右栏 Tab 间反复跳转；② Start（「开始」）页只占 **1 个**带定制罗盘图标与快捷键徽标的卡片，全系统总卡片数 ≤ 4，DSH 原生副标题全部恢复显示！
3. **原生文档分屏阅读（`ui-sidebar-documentpreview`）**
   - `FINAL` 链接以及简报/过程/决策室中引用的证据文件（`BASIS.md`、`SCENARIOS.md`、`ASSESSMENT.md`、`PANEL.md`、`VALIDATE.md`），优先调用 `ctx.sidebarRight.openResource(fileAddressFor(sessionId, cwd, relPath), { preferNewPane: true })` 在右侧栏并排打开原生 Markdown/KaTeX/代码/Diff 预览器；无可用 `sessionId`/`cwd` 时降级打开 `/bizsim/final`。
4. **宽屏沉浸面：`决策室 / Decision`（`conversation.view`）**
   - 保留 D40 的原生 Tab 身份，升级为真正的高管决策简报：顶部语义柔底 Hero 卡（结论大徽标 + 3 格置信度条 + 负责人/时点/可逆性/重开触发器 + 3 段可靠性条）→ 关键点（含验证状态与推翻条件）→ 敏感性变化表（高亮关键阈值）→ 反方意见与红队击穿条件并排对比卡 → 缺口清单 → 一键分屏打开相关证据文档与 `FINAL.md`。
5. **对话流常驻感知层（右栏折叠也能一眼看见）**
   - **顶栏状态胶囊（`conversation.session.header.utilities`）**：显示当前绑定案件的实时状态（如 `● 待你决定: H1` 或 `● 已评审 · 有条件进入`），点击弹出原生 `MenuSurface` 速览卡（含一键打开简报/过程/FINAL/案件总览）。无案件时静默不渲染。
   - **输入框上方阶段条（`conversation.input.dock`）**：与 Todo / Goal 同材质（`--dsw-elevation-panel`），紧凑一行呈现 8 阶段 `StateDot` 进度条 + 当前阶段一句话摘要 + 「简报」快捷按钮，可收起。
   - **回合尾部交付卡（`conversation.chat.turnTail`）**：当某回合生成/更新了简报或 `FINAL.md`，在助手回复下方渲染原生 R16 交付卡片（推荐结论 + 置信度 + 缺口数 + 「打开简报」「分屏看 FINAL」按钮）。
   - **左栏会话行徽标与悬浮卡（`sidebar.session.row.leading` / `.hover`）**：在左栏会话标题前显示案件状态微标，鼠标悬停即刻查看该会话关联案件的决策问题、当前阶段与待决定提示。
   - **左下角设置入口与 `/` 命令**：将 `SettingsEntry` 升级为原生 `Button variant="ghost" size="sm"` + `Menu` 档位速切弹窗（自动/快/中速/慢/打开完整设置），并注册 `/bizsim` 与 `/pace` 原生命令（`ctx.commandUi`）与全局快捷键（`ctx.shortcuts`）。
6. **事件驱动刷新与渐进增强**
   - 通过 `ctx.remote.workspaceFiles.changes` + `ctx.resources`（及 `useSession` 回合边界信号）触发即时投影刷新，消除无谓的 2s 空轮询；
   - 在「过程」子页的专家席位卡片上，当能够只读关联到对应角色子代理会话时，提供「在侧栏看推导过程」按钮直达 `dsh-resource://subagentchat/...`。

---

## §3 视觉系统升级清单（对标 DSH 第一方标准）

| 视觉要素 | 现状问题 | 跃升方案（100% DSH 令牌 + `ui-primitives`） |
|---|---|---|
| 状态色与错误态 | `--dsw-alias-label-error` 不存在导致 `No-go` 变黑字 | 改用 `--dsw-alias-state-error-primary`，配合 `--dsw-alias-state-success-tertiary` / `warn-tertiary` / `business-tertiary` 柔底，用 `ui-primitives` 的 `Tag` / `StateDot` |
| 边框与阴影层级 | 白底白卡 + 1px 重边框 + 自绘 12px/6px 圆角 | 中性边框统一 `0.5px solid var(--dsw-alias-border-l2)`；卡片底用 `--dsw-alias-bg-module-platform` 或 `--dsw-alias-settings-card-fill`；严格遵循 `--dsw-radius-xl` (20) / `lg` (16) / `md` (12) / `sm` (8) |
| 品牌与强调色 | `--dsw-alias-brand-primary`（实为黑白前景色）误作高亮 | 链接与交互强调改用 `--dsw-alias-link` / `--dsw-alias-state-business-primary` |
| 控件与图标 | 原生 HTML `<button>` / `<input type="radio">` / 缺失图标 | 经由 `dsh-primitives.mjs` 安全使用 `Button` / `SegmentedTabs` / `SegmentedControl` / `Input` / `DisclosureRow` / `Menu` / `Tooltip` 与 `Icon*Regular` |
| Markdown/公式/摘要 | 纯文本拼接字符串 | `DecisionView` 关键理由、`FINAL` 预览等使用 `MarkdownText`（支持 GFM + KaTeX 公式排版）与 `PathLabel` |

---

## §4 四波次 UX 演进收束为 3 个有界 OpenSpec 变更

按 `_backlog/methods/issues-to-openspec.md` 的 `N <= 3` 规则与 D49（每变更 ≤2 capability、≤4 A+M requirement），将 4 个体验波次严格按契约边界与独立落地边界收束为以下 **3 个串行变更**（均归属 `cockpit` 能力，零 `vendor/dsh` 改动）：

| 变更顺序与 ID | 覆盖波次 | 目标与核心交付物 | 涉及边界与验收闭环 |
|---|---|---|---|
| **1/3 `cockpit-native-visual-foundation`** | Wave 1 | 1. 修复 `--dsw-alias-label-error` 断令牌为 `--dsw-alias-state-error-primary`，全量卡片统一 `0.5px` 发丝线、`--dsw-radius-*` 与语义柔底层次；<br>2. 在 `packages/bizsim-pack/src/client/` 下新增薄适配层 `dsh-primitives.mjs`（`createClient(react, primitives)` 壳静态 `require` + 按组件存在性降级），同步更新 D57 边界；<br>3. 补齐 Start 页定制 16px 罗盘图标与 `conversation.hero.brand.mark`（`priority: -1`，只换标不动布局）；<br>4. 将 `FINAL.md` 与主要证据文档接入原生 `ui-sidebar-documentpreview`（`dsh-resource://file/session/<id>/<path>`，无上下文时降级 `/bizsim/final`），重塑 Brief / Decision / Process / Settings 视觉排版（含 `MarkdownText`）。 | **零布局破坏**（不改 Tab 数量与路由契约）；全部 keyless 契约测试 + `page-replay.mjs` 浅/深双色实页对比（`No-go` 恢复红字、Start 页无灰方块）。 |
| **2/3 `cockpit-native-ia-and-cases-hub`** | Wave 2 | 1. 新增左栏 `sidebar.panellist` + `main` 全宽 Master-Detail `Cases` 工作台（对标 `ui-schedule`：左列表含筛选胶囊、`Input` 搜索、工作区分组与 D145 合规的 `startSession({ agentPreset: 'lead' })` 新建推演；右画布只读预览 Brief 与一键打开会话）；<br>2. 将右栏 4 个 Tab 收拢为单一 `bizsim-cockpit`（`BizSim`），内部以原生 `SegmentedTabs` 切换 `简报 | 过程 | 设置`（支持 `navigation.params.section` 直达指定子页，Composer 设置入口直接定位至 `settings`）；<br>3. 移除原 `cases` / `process` / `settings` 独立右栏 Tab，自然使 Start 页总条目 ≤ 4，恢复 DSH 原生卡片副标题。 | **信息架构原子切换**：同步更新 `openspec/specs/cockpit/spec.md`、`docs/design/40-cockpit.md`、`docs/spec-trace.md`、`packages/bizsim-pack/src/client/README.md` 与契约测试（`cockpit-client` / `cockpit-shell` / `readme-facts`）；跑通 `pnpm verify`（含 `pack-install`）与实页验证。 |
| **3/3 `cockpit-ambient-and-live-sync`** | Wave 3 + Wave 4 | 1. **对话流常驻感知层**（全走增量 `list` 槽位，非 BizSim 会话 `return null`）：顶栏状态胶囊 (`conversation.session.header.utilities`) + `MenuSurface` 速览弹层、输入上方 8 阶段 `StateDot` 进度条 (`conversation.input.dock`)、左栏会话行微标与悬浮简报卡 (`sidebar.session.row.leading` / `.hover`)、回合尾 R16 交付卡 (`conversation.chat.turnTail`)；<br>2. **原生交互与克制展开**：`ctx.commandUi` 注册 `/bizsim`、`/pace`，`ctx.shortcuts` 绑定快捷键，Composer 设置入口升级 `Button` + 档位速切 `Menu`；通过 `ctx.sidebarRight.mounted` 实现与 `ui-plan` 一致的**严格一次性自动展开**（仅已绑定案件首次产出简报或进入 H1/H2 时展开一次，手动关过不再弹）；<br>3. **事件驱动刷新与只读下钻**：经由 `ctx.inject(['remote', 'resources'], ...)` 订阅 `workspaceFiles.changes` 与 `resources` 触发即时投影刷新（保留有界低频兜底轮询）；Process 专家席位可选跳转只读 `dsh-resource://subagentchat/...`。 | **可选服务零崩溃**：所有新服务经由运行态 `ctx.inject` 可选挂载，极简宿主下零激活失败；补齐无案件普通会话静默测试 + 实时感知与文件变更即时刷新实机验证。 |

---

## §5 已定案的 4 项关键分叉决议

经与委托人确认，以下 4 项产品与契约分叉已全部由架构师受托拍板定案，后续 `/goal` 直接按本决议执行，不再暂停反复确认：

1. **分叉 1 决议（D57 演进）：采纳「壳静态 `require` + 薄降级层 `dsh-primitives.mjs`」**
   - **依据**：`@deepseek-ai/dsh-client-ui-primitives` 属于 DSH `PLATFORM_MODULES` 冻结官方导出，零新增 npm runtime 依赖；通过 `createClient(react, primitives)` 注入并逐组件兜底回退，既在 DSH 宿主中 100% 呈现原生一等质感、键盘焦点环与浅深主题，又在无宿主单测或未来宿主局部重构时安全降级、零白屏。
   - **可逆性**：极高；降级分支独立内聚于单一适配模块。
2. **分叉 2 决议（信息架构重组）：采纳「左栏全宽 `Cases` + 右栏合一 `BizSim`」**
   - **依据**：多案件管理与对比需要全宽画布（对齐 `ui-schedule`），不宜挤在 360px 窄栏；右栏收拢为单一 `BizSim` Tab（`SegmentedTabs` 切 `简报 | 过程 | 设置`）同时消除了多 Tab 间来回跳转的割裂感，并使 DSH 右侧「开始」页总条目回到 `MAX_DESCRIBED_ENTRIES = 4` 以内，**不魔改 `sidebar.right.tab.guide` 即自然恢复卡片副标题与原生罗盘图标**。
3. **分叉 3 决议（右侧栏展开策略）：采纳「严格一次性自动展开 + 尊重手动关闭」**
   - **依据**：DSH 新会话默认折叠右栏，完全不展开会让首次使用的业务决策者在左侧对话结束后忽略简报与 H1/H2 拍板入口；对齐 DSH 自研 `ui-plan` 策略——仅在**已绑定 BizSim 案件的会话**首次产生可读简报（`ready`/`ready_with_gaps`）或进入待决 H1/H2 时通过 `ctx.sidebarRight.mounted` 自动展开**最多一次**，若用户手动折叠则永久记录本会话偏好不再重开，非 BizSim 会话 100% 零触发。
   - **可逆性**：极高；单处效果钩子即可开关。
4. **分叉 4 决议（Hero 空白页品牌标）：采纳「同步替换 `conversation.hero.brand.mark` 为 BizSim 罗盘标（仅换标，不动文案/骨架）」**
   - **依据**：BizSim 已依 D41 全局替换左上角 `sidebar.brand.*`；在主推交付模式 `dsh --profile bizsim` 中，左侧已是 BizSim 而中间空白页仍是 DeepSeek 鲸鱼会造成首屏拼装感。`conversation.hero.brand.mark` 是 `replaceRisk: none` 的独立 `single` 槽（priority `-1`），约 10 行代码只替换图形徽标，完全保留 DSH 空白页标题、布局与升级继承能力；若未来共享模式需要更强中立性，移除该单一注册行即可秒级回退。

---

## §6 源码核验的 DSH 原生接口速查（供 `/goal` 实施直用）

以下签名均已从 `vendor/dsh` 实源核验（`packages/bizsim-pack` 实施时禁止臆测未核验字段）：

### 1. `@deepseek-ai/dsh-client-ui-primitives`（`vendor/dsh/packages/client/ui-primitives/src/`）
- **`Button`**: `{ variant?: 'primary' | 'ghost' | 'outline' | 'toolbar', size?: 'md' | 'sm', icon?: ReactNode, className?, children? } & ButtonHTMLAttributes<HTMLButtonElement>`
- **`Tag`**: `{ tone?: 'outline' | 'solid' | 'neutral' | 'quiet' | 'success' | 'info' | 'warning' | 'danger', className?, children? }`
- **`SegmentedTabs`**: `{ items: [{ value, label, id, panelId }, ...], value, onChange: (value) => void, label: string, className? }`
- **`SegmentedControl`**: `{ id: string, value, options: [{ value, label, disabled?, title? }], onChange: (next) => void, label: string, disabled?, className? }`
- **`StateDot`**: `{ state: 'done' | 'warning' | 'ongoing' | 'error' | 'idle', size?: number, className?, appearance?: 'dot' | 'step' }`
- **`DisclosureRow`**: `{ icon: ReactNode, title: string, open: boolean, expandable: boolean, onToggle: () => void, running?, expandOnRowClick?, previewChevron?, keepContentWhenOpen?, collapsedContent?, headerAccessory?, children?, className? }`
- **`Input`**: `{ icon?: ReactNode, className? } & InputHTMLAttributes<HTMLInputElement>`
- **`MenuSurface`**: `{ compact?: boolean } & ComponentPropsWithoutRef<'div'>`；`Menu` / `MenuItemButton` 接受 `{ id, label, disabled?, shortcut?: { keys, aria? }, icon?, danger?, submenu? }`
- **`Tooltip`**: `{ label: TooltipLabel, shortcutKeys?: readonly string[], side?: TooltipSide, align?, delayMs?, portal?, maxWidth?, openOnClick?, children }`
- **`PathLabel`**: `{ path: string }`
- **`MarkdownText`**: `{ text: string, streaming?: boolean, labels: MarkdownLabels, fileMentions?, pathImages?, variant?: 'body' | ... }`
- **原生图标（`icons/index.tsx`）**：`Icon*Regular` / `Icon*Medium`（均接受 `{ size?: number, className? }`, 遵循 `16px` + `currentColor`）。

### 2. 文件资源地址文法（`vendor/dsh/packages/util/workspace-path/lib/types/file-address.js`）
- 规范格式：`dsh-resource://file/session/${encodeSegment(sessionId)}/${encodePath(normalizedRelPath)}`（其中 `encodeSegment` 对 segment 做 `encodeURIComponent(s).replace(/%3A/gi, ':')`，先规范化 `\` 为 `/` 并去掉前导 `./`）。
- 若已知绝对路径且无会话作用域也可构造 `dsh-resource://file/absolute/${encodePath(absPathWithoutLeadingSlash)}`，但在 BizSim 已绑定会话上下文优先用 `session` 域（可自动由会话工作区权威解析），不可用时清晰降级打开 `/bizsim/final?run=...`。

### 3. 右侧栏与布局服务（`vendor/dsh/packages/client/ui-sidebar-right/src/client/service.ts`）
- **`ctx.sidebarRight`**：
  - `mounted`：`ObservableSnapshot<SessionId | undefined>`（随当前屏显 Session 变化同步发布）；
  - `openResource(address, { preferNewPane?: boolean, kind?, params?, paneId?, replaceTab?, revealIfOpened? })`；
  - `openTab(kind, { params?, paneId?, preferNewPane?, replaceTab?, revealIfOpened? })`；
  - `isExpanded(): boolean`、`toggleExpanded(): void`、`active(): TabRecord | undefined`、`close(tabId)`、`focus(tabId)`。
- **可选服务注入铁律**：插件模块顶层 `export const inject` 仅保留核心必需服务；`layout`、`shortcuts`、`commandUi`、`resources`、`remote`、`uiWorkspace` 等增强服务一律通过运行态 `ctx.inject(['...'], (child) => { ... })` 渐进挂载，确保最简宿主 profile 亦零激活失败。
