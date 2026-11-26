---
topic: 2026-11-26-dsh-native-ux-ui
intent: 对照真实截图与客户端代码，诊断当前 BizSim UI/UX 的视觉硬伤、交互断层与 DSH 原生能力闲置清单
---

# 当前 BizSim UX/UI 实证诊断

对照 `docs/assets/readme-first-screen.png`、`docs/assets/readme-decision-brief.png` 及 `packages/bizsim-pack/src/client/` 源码，当前驾驶舱「协议与数据底座扎实，但视觉表达、空间布局与 DSH 原生能力利用度明显偏低」，具体存在 7 处硬伤。

---

## §1 七大核心痛点（源码与截图实证）

### 1. 断令牌 Bug 与非 DSH 材质语言（视觉质感落差）
- **错误状态标签失色 Bug**：`packages/bizsim-pack/src/client/shell.mjs:80,107,140,152` 引用了 `--dsw-alias-label-error`（`.bsim-tag--danger`、`.bsim-state--error`、`.bsim-exception`、`.bsim-dot--blocked`）。经核对 `vendor/dsh/packages/client/ui-theme/src/styles/design-platform.css`，**DSH 主题中根本没有 `--dsw-alias-label-error` 这个变量**（正确令牌为 `--dsw-alias-state-error-primary`）。实证后果在 `docs/assets/readme-decision-brief.png` 中清晰可见：**`No-go` 标签退化成了纯黑边框黑字，完全丧失警示色！**
- **强调色误用**：`shell.mjs:83,104,120,121` 将 `--dsw-alias-brand-primary` 用于链接、按钮主文字、进度点。而 `ui-dockkit/README.md:78` 明确记录该令牌是「浅色近黑 / 深色近白」的主前景色，导致整个 Brief 面板缺乏清晰的主强调层次。
- **白底白卡 + 1px 重边框 + 非标圆角**：`shell.mjs:72,92,112` 在浅色 `--dsw-alias-bg-base`（纯白）上把卡片底设为 `--dsw-alias-bg-layer-1`（依然是纯白），并用 `1px solid var(--dsw-alias-border-l2)` 包边、按钮用 `6px` 圆角、卡片用 `12px` 圆角——与 DSH `0.5px` 发丝线、`--dsw-alias-bg-module-platform` 浅灰对比层、R20/R16/R12/R8 比例产生明显视觉割裂，呈现“早期工程后台”观感。

### 2. Start 页（「开始」）一排灰色方块 + 全部副标题蒸发
- 在 `packages/bizsim-pack/src/client/registration.mjs:63-162` 中，BizSim 向右侧栏注册了 4 个独立 Tab（`BizSim Cockpit`、`案件`、`过程`、`推演设置`），**全部未传 `icon`**。
- `GuideBody.tsx:71` 对无 `icon` 的条目回退为灰色 `CubeGlyph`；加上 DSH 自带的 Files / Terminal / Browser（共 7 个入口 > `MAX_DESCRIBED_ENTRIES = 4`），`GuideBody.tsx:142` 直接剥离了所有入口的 `description()`。
- 结果正如 `docs/assets/readme-first-screen.png` 所示：右侧栏「开始」页挤满 5+ 个一模一样的灰方块胶囊，既看不出哪个是 BizSim，也看不出每个入口能干什么。

### 3. 右侧栏默认折叠导致的「对话期零状态盲区」
- DSH 新会话右侧栏默认收起（`ui-sidebar-right/src/client/stores.ts:111-118`）。
- 当用户在主对话区粘贴 BP、推进 H0/H1/H2 或等待多角色推演时：
  - 会话顶栏（`conversation.session.header.actions` / `.utilities`）没有任何案件阶段或结论指示；
  - 输入框上方（`conversation.input.dock`）没有任何阶段进度条；
  - 左侧栏会话列表（`sidebar.session.row.leading` / `.hover`）看不出哪个会话关联了哪个案件、是否正待你拍板；
  - 回合结束时（`conversation.chat.turnTail`）也没有直观的简报/决策交付卡片。
- 用户几乎找不到发现右侧栏驾驶舱的入口，只能靠回忆去点右上角折叠按钮。

### 4. `案件`（Cases）组合管理被困在 360px 窄右侧抽屉
- `packages/bizsim-pack/src/client/surfaces/cases.mjs` 承担「跨工作区找案件、看待你决定分组、对比阶段与更新、进入会话」的组合总览职责。
- 将它塞在窄右侧栏，卡片标题与问题描述被剧烈折叠，既无法在点击前快速预览决策结论，也无法用宽屏做筛选与多案件对比；同时还和 `sidebar.right.tab.guide` 抢占有限的 Start 页卡位。

### 5. `FINAL.md` 跳转裸开新浏览器标签页吐纯文本
- `packages/bizsim-pack/src/client/primitives.mjs:32-41` 的 `FinalLink` 使用 `<a href="/bizsim/final?..." target="_blank">` 直接打开 `text/markdown` 路由，浏览器直接显示未排版的原始 Markdown 文本。
- 与此同时，DSH 原生的 `ui-sidebar-documentpreview` 已经内置完整的 GFM 排版、KaTeX 公式、YAML frontmatter 表格、代码块高亮、目录/自动刷新、左右分屏对比以及系统应用打开能力，当前完全闲置；且 `BASIS.md`、`SCENARIOS.md`、`ASSESSMENT.md`、`PANEL.md`、`VALIDATE.md` 等关键证据文件在 UI 里均无一键直达入口。

### 6. 首屏 Hero 与输入栏工具未完成 DSH 原生体验闭环
- 左侧栏已替换为 BizSim 罗盘与品牌名（`registration.mjs:52-61`），但新会话中央 Hero（`conversation.hero.brand.mark`）仍是 DeepSeek 动画鲸鱼；
- `SettingsEntry`（`surfaces/settings.mjs:141-153`）用自绘边框 `<button className="bsim-button">` 硬挂在 `conversation.input.left`，点一下还要跳去右侧栏独占整个 Tab；用户没有轻量 `Menu` 下拉快速切档位，也没有 `/bizsim` 或 `/pace` 斜杠命令。

### 7. 四个碎片 Tab + 固定 2s 轮询 + 缺乏角色下钻
- 把 `决策简报`、`过程`、`推演设置` 拆成 3 个互不连通的右栏 Tab，用户在决策时要在它们之间来回点切；
- `store.mjs:34` 固定每 `2000ms` 发起一次 HTTP GET `/bizsim/projection`，未接入 DSH 原生 `workspaceFiles.changes` 流或 `useSession` 变迁信号；
- 「过程」页列出了 Analyst / Critic / Panelist / Validator 的结果，却没有利用 `ui-subagent` 的侧栏子代理查看能力让管理者一键展开某位专家的取证对话。

---

## §2 DSH 原生能力利用度对照矩阵

| DSH 原生能力 | 当前 BizSim 用法 | 闲置落差 | 优先等级 |
|---|---|---|---|
| `ui-primitives` + 原生 80+ 图标 | 未用，手写 `div`/`button`/`table` 与 CSS | 视觉、键盘导航、无障碍、动效全面落后 | 高 |
| `--dsw-alias-state-error-primary` 等主题令牌 | 误写 `--dsw-alias-label-error` 等断令牌；用 `1px` 框 | `No-go`/报错失色、卡片轮廓过重 | 高 |
| `sidebarRightTabs.guide.icon` + `commandId` | 全缺省 | Start 页呈一排灰方块且无快捷键徽标 | 高 |
| `ui-sidebar-documentpreview`（`dsh-resource://file`） | 裸开 `/bizsim/final` 纯文本页签 | 丢失富排版、KaTeX 与分屏对比阅读 | 高 |
| `sidebar.panellist` + `main` 全宽主面板 | 未用，Cases 挤在右栏 | 多案件筛选、预览、新建流局促 | 高 |
| `conversation.session.header.actions/utilities` | 未用 | 对话主区无实时状态感知 | 中 |
| `conversation.input.dock` / `turnTail` | 未用 | 对话过程无阶段轨，回合结束无交付卡片 | 中 |
| `sidebar.session.row.leading` / `.hover` | 未用 | 左栏会话看不出哪个对应哪个案件 | 中 |
| `conversation.hero.brand.mark` / `.hero.options` | 未用 | Hero 仍是鲸鱼，未形成品牌闭环 | 中 |
| `ctx.commandUi` / `ctx.shortcuts` | 未用 | 缺 `/` 命令与快捷键效率 | 低-中 |
| `ctx.remote.workspaceFiles.changes` + `ctx.resources` | 2s 定时 HTTP 轮询 | 静息浪费请求、更新存在 0–2s 延迟 | 低-中 |
| `ui-subagent`（`dsh-resource://subagentchat`） | 未用 | 无法在侧栏下钻查看专家角色原始推导 | 低（增彩） |
