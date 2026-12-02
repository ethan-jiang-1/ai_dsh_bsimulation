---
topic: bizsim-decision-workbench-ux
intent: 基于 vendor/dsh 真实源码核验 103 槽位中尚未利用的高阶原生扩展点，给出 Green/Yellow/Red 分级、精确接口速查与上游宿主 Gap 清单
---

# 02 — DSH 高阶原生能力实源核验与宿主边界台账

本材料全部符号名、文件路径、Slot 契约、占用方与限制均直接核对自 `vendor/dsh/`（pinned `dsh-v0.2.1-rc.5`）真实源码，作为后续 `/goal` 实施的权威接口速查，禁止猜测未核验字段。

---

## §1 未用高阶 DSH 原生能力分级总表（Green / Yellow / Red）

| 级别 | 能力 / Slot / 服务 | `vendor/dsh` 源码实证位置 | 结论与采用策略 |
|---|---|---|---|
| **Green** | **`tool.call.toolview`**（`keyed / session`，按线名工具定制聊天流卡片） | `packages/client/ui-tool/src/client/contract/slots.ts:26-88`、`packages/subagent/tool-subagent/src/index.ts:212-338`、`packages/client/ui-conversation/src/client/contract/records.ts:161-313` | **强烈采用**。BizSim 4 个固定子代理工具线名即为 `'analyst'`、`'critic'`、`'panelist'`、`'validator'`，均未被内置包占用（`replaceRisk: none`）。可直接把冰冷工具流升级为「专家会议现场实时卡片」。 |
| **Green** | **`ConvViewOwnerProps.openView('chat', '')` + `inputActions.setDraft()`** | `packages/client/ui-conversation/src/client/contract/slots.ts:391-401`、`ui-chat/src/client/apply.ts:230`、`ui-conversation/src/client/contract/input.ts:255-277` | **强烈采用**。全屏 `Decision` 视图（`conversation.view`）原生接收 `openView` 与 `inputActions`！点击「回到对话拍板」或「带着这组 What-If 参数追问 Lead」可合法切回 `Chat` 并预填草稿，**完全不触碰 D40/BUG-001 外部切 Tab 禁区，也不引入 `uiConversation`/`activate(`**。 |
| **Green** | **`conversation.input.dock` 空白会话快速启动引导条** | `packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx:164-170`、`ui-agent-preset/src/client/index.ts:120-124,219` | **强烈采用**。`conversation.input.dock` 在空白 Hero 会话（`hero === true`）同样挂载，且接收 `session`、`input` 与 `inputActions`；通过 `useSessions` 可读取 `summary.blank` 与 `summary.projectionValues?.agentPreset`。仅在空白 `lead` 会话且无绑定案件、草稿为空时渲染可收起 3 场景启动条，不碰 Hero 骨架。 |
| **Green** | **`sidebar.right.tab.document.actions`**（`list / session`，文档预览顶栏扩展动作） | `packages/client/ui-sidebar-documentpreview/src/client/document/contract.ts:62-73`、`slot-catalog.ts:4020-4038` | **强烈采用**。Owner 传入 `{ absolutePath: string }`。严格按 `/runs/case-[^/]+/` 路径过滤，非 BizSim 文件一律 `return null`；对 `FINAL.md` 及案件证据文档提供「回到简报」「复制一页纸摘要」等一键动作。 |
| **Green** | **`ui-primitives` 未用高阶组件与 80+ 图标**（`HoverCard`/`HoverCardGroup`/`SegmentedControl`/`DisclosureRow`/`Menu`/`JsonTree`/`Tooltip` + 原生 `Button`/`SegmentedTabs` 无覆写用法） | `packages/client/ui-primitives/src/index.ts:1-119`、`HoverCard.tsx:38-55`、`SegmentedControl.tsx:70-82`、`DisclosureRow.tsx:8-35`、`Button.module.css:1-77` | **强烈采用**。已在 `PLATFORM_MODULES` 零依赖暴露。用 `HoverCard` + `HoverCardGroup` 实现 `B-*`/`D-*`/`SRC-*` 证据悬停浮卡；用 `SegmentedControl` 重构设置与视角切换；用 `DisclosureRow` 替代裸 `<details>`；移除 `DshButton` 上的 `.bsim-button` 覆写与 `SegmentedTabs` 上的 `display: flex` 破坏性覆写。 |
| **Green** | **纯 `--dsw-alias-*` 令牌原生 SVG 商业图表 + 只读 What-If 计算** | `packages/client/ui-theme/src/styles/design-platform.css:166-398`、`packages/bizsim-pack/src/lib/calc.mjs` | **强烈采用**。零第三方依赖，100% 跟随 DSH 浅/深色切换；复用 `calc.mjs` 的 5 个确定性纯函数（或同构纯计算模块）在前端做纯只读试算，绝不写入 `state.json`。 |
| **Green** | **`plugins.bundle.activation` / `plugins.bundle.config`**（`keyed / root`，键为 `'dsh-bizsim-pack'`） | `slot-catalog.ts` | **可选采用（低优先级）**。按自有包名注册，零冲突；可在 Plugins 页提供开箱自检/工作区引导。 |
| **Yellow** | **`ctx.documentPreviews.register` + `sidebar.right.tab.document`** | `packages/client/ui-sidebar-documentpreview/src/client/document/registry.ts:36-49`、`document/suffix.ts:31-36` | **实源证伪：不可默认接管 `.json`！** `matchedSuffixLength` 仅按 basename 后缀匹配（`name.endsWith('.' + ext)`），不支持路径谓词；若以默认 `priority: 'extension'` 注册 `extensions: ['json']`，会劫持全 DSH 所有普通 `.json` 文件（违反礼貌客人原则）。**正确决策**：结构化商业视图直接在 `Decision Studio` 内嵌呈现（更连贯），原始文件预览保持交由 DSH 原生 Markdown/Code 渲染器；未来仅在确实需要独立文件视图时考虑以 `priority: 'builtin'`（排在内置 `code` 之后）作为下拉框可选视图。 |
| **Red** | **`sidebar.toggle.badge`**（`single / root`） | `slot-catalog.ts:4598-4616` | **禁止占用！** 实源查明该 `single` 槽位已被 `client-ui-settings-general DesktopUpdateBadge` 占用（`replaceRisk: 'shadows-shipped-ui'`），占用会遮挡宿主更新提示。待决提醒改为在 `SessionHeaderChip`、`CaseProgressDock` 与左栏 `Cases` 徽标体现。 |
| **Red** | `ui-dockkit`、`conversation.composer` 整栏替换、外部强制切 `conversation.view`、`vendor/dsh` 修改 | `ui-dockkit/README.md:14`、`ui-conversation/src/client/apply.ts:449`、`CHARTER.md` §1/§6 | **严格红线，延续不碰**。 |

---

## §2 核心 Green 能力的精确接口速查（供 `/goal` 编码直用）

### 2.1 `tool.call.toolview` — 四角色专家会议现场实时卡片

- **注册方式**（必须走 `ctx.slots.inject`，且对 4 个工具线名分别注册同一组件工厂）：
  ```js
  ['analyst', 'critic', 'panelist', 'validator'].forEach((toolName) => {
    ctx.effect(() => ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
      name: 'tool.call.toolview',
      key: toolName,
    }, (props) => React.createElement(RoleToolCard, Object.assign({}, props, {
      t,
      openDocument,
      openResource,
    })))), 'bizsim: toolview ' + toolName);
  });
  ```
- **实源核验的 `ToolCallOwnerProps`**（`ui-tool/src/client/contract/slots.ts:59-86`）：
  - `callId: string`、`toolName: 'analyst' | 'critic' | 'panelist' | 'validator'`、`cwd?: string`
  - `useDisclosure: () => [boolean, () => void]`（稳定 Hook，折叠态自动随 Turn 重置）
  - `openFile: (path: string, options?: { line?: number }) => void`
  - `inspect?: () => void`（跳至 Trajectory 检视，缺省时隐藏按钮）
  - `phase: 'preparing' | 'start' | 'result'` + `block`:
    - `preparing`：`block.name`、`block.args`（懒读取，可不完整）
    - `start`：`block.name`、`block.args`、`block.argsRaw`
    - `result`（`ToolResultNode`，`records.ts:161-183`）：`block.content: ContentBlock[]`、`block.isError: boolean`、`block.error?: { name, code, reason? }`、`block.call?: { name, argsRaw }`、`block.callTime: number | null`、`block.time: number`
  - 标准 Session 注入：`props.sessionId`、`props.useSessions`、`props.useSession`。
- **`subagentId` 与输出提取规则**（核对自 `tool-subagent/src/index.ts:225-274,337`）：
  - 参数读取：优先通过 `block.args?.get?.('description')` / 解析 `argsRaw` 读取 `description`（任务标题）与 `prompt`（从中可只读嗅探输出目标路径如 `work/finance.md`、`work/red-team.md`、`panel/verdicts/cfo.json`、`pev/a/iter-1/VALIDATE.md`）；
  - 结果读取：`tool-subagent` 正常返回的文本内容为 `started subagent <childId>`（正则 `/started subagent\s+([^\s]+)/` 即可稳定提取 `childId`）；
  - 实时状态联结：用 `props.useSessions(s => s?.byId?.[childId])` 观察子会话是否仍在运行或已结束；`analyst`/`critic` 默认 `mode = 'continuable'`，`panelist`/`validator` 默认 `mode = 'one-shot'`；提供直达 `subagentChatAddress(props.sessionId, childId, mode)` 的「侧栏看对话」按钮（仅当 `childId` 存在且 `openResource` 可用时展示）；
  - 降级与安全：解析异常或 `block.isError` 时清晰展示失败态与原始错误摘要，绝不抛错、绝不覆盖 `AUTO_REVIEW_DENIED`（`ui-tool` 宿主已自动先于 keyed view 拦截）。

### 2.2 `DecisionView` 安全回切 `Chat` 与预填追问草稿

- **实源核验**（`ui-conversation/src/client/contract/slots.ts:391-401` + `apply.ts:319-331`）：
  - `DecisionView` 注册在 `conversation.view`（`scope: 'session'`），除 `inject(sessionId)` 返回的自有 props 外，宿主直接注入：
    - `props.openView?: (view: string, focus: string) => void`（`Chat` 视图的 `id` 在 `ui-chat/src/client/apply.ts:230` 固定为 `'chat'`）；
    - `props.inputActions?: { setDraft(text: string): void; insertText(...): boolean; captureInsertion(): ... }`。
  - **用法**：
    - 「回到对话回答待决问题」按钮：`if (typeof props.openView === 'function') props.openView('chat', '');`
    - What-If 试算器「带着假设去追问 Lead」按钮：先 `props.inputActions?.setDraft(promptText)` 再 `props.openView?.('chat', '')`（**绝不自动调用 `submit()`**，把发送控制权 100% 留给人类！）。
  - **测试守卫兼容**：全过程不引用 `uiConversation` 或 `activate(`，100% 通过 `tests/contracts/cockpit-client.spec.mjs:451`。

### 2.3 `conversation.input.dock` 空白会话快速启动引导条

- **实源核验**（`ConversationContent.tsx:164-170` + `contract/slots.ts:386-389`）：
  - `conversation.input.dock` 接收 `{ session, input }`（owner props）以及标准 `sessionId`、`useSessions`、`inputActions`。
  - **精准触发条件（礼貌客人守卫）**：
    1. 当前会话**未绑定任何 BizSim 案件**（`projectionState(view).kind === 'no-case'`）；
    2. 当前会话为空白新会话（`summary && summary.blank === true` 且 `!(props.session && props.session.turnCount > 0)`）；
    3. 仅当会话的预设为 `'lead'`（`summary.projectionValues?.agentPreset === 'lead'`）时展示；普通 `standard` / `ptc` / `minimal` / `cordis` 会话**严格 `return null`**！
    4. 用户未手动收起且当前草稿为空（`!(props.input && props.input.draft && props.input.draft.trim())`）。
  - **交互**：点击 3 张紧凑启动卡（「快速评审」「压力测试」「决策评审」），仅调用 `props.inputActions.setDraft(template)` 将结构化中文/英文开场模板填入输入框，绝不自动提交、绝不创建案件目录（100% 遵守 D145 单一入口）。

### 2.4 `sidebar.right.tab.document.actions` — 案件文档预览顶栏快捷动作

- **实源核验**（`ui-sidebar-documentpreview/src/client/document/contract.ts:66-73`）：
  - `ctx.slots.inject('sidebar.right.tab.document.actions', () => ctx.slots.register({ name: 'sidebar.right.tab.document.actions', id: 'bizsim-doc-actions', order: 10 }, DocPreviewActions))`
  - Owner props：`{ absolutePath: string }` + 标准 `sessionId`。
  - **礼貌过滤**：用 `/[/\\]runs[/\\]case-[^/\\]+[/\\]/` 校验 `absolutePath`，非 BizSim 案件文件一律 `return null`。
  - **动作**：
    - 「回到简报」：调用 `ctx.sidebarRight.openTab(KIND, { params: { section: 'brief' } })`；
    - 当 `absolutePath` 匹配 `/deliverables[/\\]FINAL\.md$/` 时，额外显示「复制一页纸」按钮（只读拉取 `/bizsim/final?session=...` 或直接从当前投影提取结构化一页纸摘要写入剪贴板，优先用 `PRIMITIVES.writeClipboard` 或 `navigator.clipboard.writeText`，带短时「已复制」反馈）。

### 2.5 `ui-primitives` 高阶组件精准确认签名

- **`HoverCard`**（`ui-primitives/src/HoverCard.tsx:38-55`）：
  `{ anchor: ReactNode, content: ReactNode, openDelayMs?: number, disabled?: boolean, grouped?: boolean, inline?: boolean, variant?: 'compact' | 'preview' }`；可包裹在 `HoverCardGroup` 内共享首开驻留，切芯片零延迟。缺省回退：保留原 `anchor` 并附带 `title` 文本。
- **`SegmentedControl`**（`ui-primitives/src/SegmentedControl.tsx:70-82`）：
  `{ id: string, value: string, options: [{ value, label, disabled?, title? }], onChange: (next) => void, label: string, disabled?: boolean, className?: string }`。
- **`DisclosureRow`**（`ui-primitives/src/DisclosureRow.tsx:8-35`）：
  `{ icon: ReactNode, title: string, open: boolean, expandable: boolean, onToggle: () => void, running?: boolean, expandOnRowClick?: boolean, previewChevron?: boolean, keepContentWhenOpen?: boolean, collapsedContent?: ReactNode, headerAccessory?: ReactNode, children?: ReactNode }`。
- **`Button`**（`ui-primitives/src/Button.tsx:11-36`）：
  `{ variant?: 'primary' | 'ghost' | 'outline' | 'toolbar', size?: 'md' | 'sm', icon?: ReactNode }` — **切勿再传 `.bsim-button` / `.bsim-button--primary` 覆写其原生样式**！

---

## §3 需向 DSH 上游反馈的 4 项宿主能力 Gap（不写 Hack，清晰建档）

以下 4 项经源码核验确属 `dsh-v0.2.1-rc.5` 宿主本身暂无的能力，BizSim 在插件侧只做礼貌降级，待 DSH 上游演进后自然承接：

1. **内部子代理 Preset 隐藏能力**：`packages/preset/agent-preset/src/index.ts:16-23` 的 `Config` 仅支持 `id/name/description/order/plugins`，无法把 `analyst`/`critic`/`panelist`/`validator` 标为 `visibility: 'subagent_only'` 从 Composer 下拉菜单隐藏。
2. **`DocumentPreviewDefinition` 路径匹配谓词**：`document/registry.ts:36-49` 仅按 basename 后缀匹配，尚不支持 `matchPath?: (path: string) => boolean` 以精准匹配 `runs/case-*/assessment/DECISION.json` 而零影响其他 `.json`。
3. **跨表面编程切换 `conversation.view`**：`selectView` 仍在 `ui-conversation` 私有 store 内（D40/BUG-001）；目前支持从 `Decision` 切回 `Chat`（`openView`），仍不支持从右栏一键切到 `Decision`。
4. **Profile 级空白 Hero 引导文案声明**：空白页标题「探索未至之境」与输入框占位词「描述你想要构建的内容」目前由 `ui-conversation` 固定持有，无按 `agentPreset` 或 profile 声明副标题/占位词的公开扩展点。
