---
status: 已结
opened: 2026-11-28
type: Feature
review: agent
reviewed: 2026-11-28
reviewer: subagent:832bb2f4-7c5f-418d-b839-133a9024cab0
review_note: AC1: tests/contracts/cockpit-shell.spec.mjs + shell.mjs; AC2: tests/contracts/cockpit-documents.spec.mjs + cockpit-cases-client.spec.mjs + cases.mjs/brief.mjs; AC3: tests/contracts/cockpit-studio.spec.mjs + src/cockpit/studio.mjs; AC4: runtime/e2e/change2-shots/* + charts.mjs/decision-studio.mjs; AC5: tests/contracts/cockpit-studio.spec.mjs + what-if-calc.mjs; AC6: tests/contracts/cockpit-expert-onboarding.spec.mjs + surfaces/tool-views.mjs; AC7: runtime/e2e/change3-shots/* + surfaces/quickstart.mjs/doc-actions.mjs; AC8: tests/contracts/client-modules.spec.mjs + cockpit-client.spec.mjs (31/31 <=400 lines, 375/375 zh/en parity, zero vendor/dsh edits); AC9: runtime/e2e/change1..3-shots + subagents eb6119ba/23c33404/832bb2f4
---

# Issue: BizSim 商业决策工作台 UX/UI 全面重构与 DSH 高阶原生能力落地

> 来源研究：[2026-11-28-bizsim-decision-workbench-ux/README.md](../../research/2026-11-28-bizsim-decision-workbench-ux/README.md)
> 证据材料：[01-ux-audit-and-journey-frictions.md](../../research/2026-11-28-bizsim-decision-workbench-ux/01-ux-audit-and-journey-frictions.md)、[02-dsh-advanced-primitives-and-host-gaps.md](../../research/2026-11-28-bizsim-decision-workbench-ux/02-dsh-advanced-primitives-and-host-gaps.md)、[03-decision-studio-and-ux-blueprint.md](../../research/2026-11-28-bizsim-decision-workbench-ux/03-decision-studio-and-ux-blueprint.md)
> 交互原型：[candidates/decision-studio-prototype.html](../../research/2026-11-28-bizsim-decision-workbench-ux/candidates/decision-studio-prototype.html)（浏览器可直接打开审阅视觉、动效、亮暗主题与 What-If 试算体验）

## 问题与期望结果

第一轮原生 UX 改造（归档卡 `2026-11-26-cockpit-native-ux-elevation` 与三轮 E2E 巡检）把 BizSim 客户端接进了 DSH 槽位并清除了多套自定义导航壳，但停留在“侧栏只读工程表单”阶段，且实源与实图诊断暴露出两层核心问题：

1. **视觉与原生组件层有 7 项显性硬伤（实源 + 实图证实）**：
   - `shell.mjs` 覆写 `[role="tablist"] { display: flex }` 与 `[role="tab"] { flex-shrink: 0 }`，直接打坏 DSH `SegmentedTabs` 的 CSS Grid 滑动胶囊计算公式，导致白色选中指示条飘进空白处（`J10`、`J13` 实图可见）。
   - 多处把自定义 `bsim-button` / `bsim-button--primary` 类名传给 `DshButton`，把 DSH 原生填充主按钮和无边框幽灵按钮冲回刺眼的细线方框。
   - 3 处设计 token 误用或不存在：`--dsw-radius-full`（不存在，导致 Cases 过滤胶囊变直角方框）、`--dsw-elevation-panel`（它是 `box-shadow` 却被当 `background` 使用且配 `0.5px` 边框，违背 `vendor/dsh/docs/web-styling.md`）、`--dsw-alias-fg`（不存在）。
   - 右栏出现 4 层嵌套头（Tab 栏 → `CockpitHub` 头 → `SegmentedTabs` → 内嵌 `Brief`/`Process` 的 `SurfaceHeader`），耗掉约 155px 垂直空间，把标题截断为 `决...`。
   - `Cases` 页面把 `workspace.title`（如 `project`）当大标题而把真正的决策问题降为二级字，且未选中案例时右侧常驻 42% 空白占位框（与 DSH 原生 `ui-schedule/TaskManagerPage` 违背）。
   - 门禁未就绪（`not_ready`）时把原始 JSON Schema 路径（`schema, criteria, change[0].effect_kind...`）直接裸吐给商业决策者（`05-stress-decision-960-dark.png` 实图可见）。
   - 设置页使用浏览器原生 `<input type="radio">`（`J13-settings-write.png` 实图可见）。

2. **商业决策核心体验有 5 个根本断点（未能充分发挥 DSH 高阶能力）**：
   - **主画布 `DecisionView` 仍是纯文本 Markdown 排版**，没有场景区间对照图、驱动因素敏感度龙卷风图、专家评审团分歧矩阵，也没有 `B-*` 依据溯源悬停卡；老板看不到 BizSim 的核心价值（反直觉敏感度、红队翻盘条件、4 席位独立裁决分歧）。
   - **没有只读即时 What-If 试算**：所有商业假设调整都必须打字问 AI 并等待完整一轮 agent 推演，无法先在主画布拨动 2–4 个关键驱动滑杆看口径预览再决定是否让 Lead 正式落盘重算。
   - **多代理推演过程在聊天流里呈现为原始黑盒工具折叠条**：`analyst` / `critic` / `panelist` / `validator` 四个专用子代理在 DSH 中没有专属 `tool.call.toolview` 角色卡片，用户在漫长推演等待期既看不到当前谁在发言，也无法一键打开子代理会话或产出证据文件。
   - **空白 Lead 会话零商业引导**：首次进入 `dsh --profile bizsim` 看到的是通用空白聊天框，没有针对 BizSim Lead 的启动场景示例与 BP 导入引导。
   - **阅读证据文档时缺乏返回决策流的快捷桥接**：点击 `FINAL.md` / `BASIS.md` 等产物打开 DSH 文档预览后，缺乏一键回到决策简报或复制一页纸摘要的快捷动作。

**期望结果**：在不修改 `vendor/dsh`、不破坏 DSH 主机主权与单状态写者（`bsim` → `state.json`）的前提下，通过 3 个顺序收敛、有界且各自可独立验证的 `cockpit` OpenSpec 变更，把 BizSim 演进为 **DSH 原生商业决策工作台**：
- 先彻底清除 7 项视觉/组件硬伤，把 `Cases` 升级为对齐 `ui-schedule` 的商业决策组合总览，把右栏压成清晰紧凑的 3 页签（简报/过程/设置）无嵌套头布局。
- 再把主画布 `DecisionView` 升级为 **Decision Studio**：保留纯文本完整可读性与无 JS 降级，同时新增基于 `GET /bizsim/projection?detail=studio` 的场景结果对照、SVG 敏感度龙卷风图、客户端同构只读 What-If 试算器（含“带入对话让 Lead 正式重算”草稿回填，绝不写 `state.json` 也绝不自动发送）、专家评审团 4 席位分歧矩阵与 `B-*` `HoverCard` 证据溯源。
- 最后用 DSH 尚未被利用的原生槽位打通全旅程：**Live Expert Room**（`tool.call.toolview` 四角色实时卡片）、**空白 Lead 会话 Quickstart Dock**（`conversation.input.dock` 3 场景礼貌引导条，可一键关闭）与 **案例文档工具条**（`sidebar.right.tab.document.actions`，仅作用于 `runs/case-*/` 路径）。

## 当前情况

- **代码基线**：`packages/bizsim-pack` 版本 `0.5.6`，锁定上游子模块 `vendor/dsh`（`dsh-v0.2.1-rc.5`），客户端通过 `rolldown` AST 打包为 `packages/bizsim-pack/client/client.js`（见 `tools/build/client.mjs`），已无历史 `ORDER` 数组，但受 `tests/contracts/client-modules.spec.mjs` 的硬门禁约束：
  - `packages/bizsim-pack/src/client/` 下每个 `.mjs` 文件严格 **≤ 400 行**；
  - 每个 `.mjs` 文件必须在 `packages/bizsim-pack/src/client/README.md` 登记；
  - 禁止 `default` 导出，最终产物导出必须精确为 `{ apply, inject }`。
- **现有高水位文件行数**：`store.mjs`（394）、`settings.mjs`（388）、`cases.mjs`（379）、`actions.mjs`（372）、`brief.mjs`（368）、`dictionaries-zh.mjs`（305）、`dictionaries-en.mjs`（304）。**新功能不得继续往这些近上限文件塞代码**，必须拆分为独立模块。
- **既有契约测试锚点（落地时必须同步认知）**：
  - `tests/contracts/cockpit-shell.spec.mjs`（约 L58–L70）当前断言了旧的 `[role="tablist"]` `flex` 覆写规则；变更 1 恢复 DSH 原生 Grid `SegmentedTabs` 时必须同步更新该测试，改为正向断言不破坏 Grid 指示条布局。
  - `tests/contracts/cockpit-client.spec.mjs`（约 L446–L550）有 5 条硬门禁必须提前遵守：
    1. **零 hex 色值**（L446，`/#[0-9a-f]{3,8}\b/i`）：含 SVG 填充/描边在内一律使用 `var(--dsw-...)` token；
    2. **禁出现字面 `runs/`**（L447，`/\bruns\//`）：客户端源码（含注释与正则）不得包含字面 `runs/`，路径匹配统一用 `/[/\\]runs[/\\]case-[^/\\]+[/\\]/`；
    3. **禁调用内部会话切换**（L451，禁 `Open full case|uiConversation|activate(`）：变更 2 严格通过 `ConvViewOwnerProps.openView('chat', '')` 与标准 `SessionStandardProps` 的 `inputActions.setDraft()` 回对话；
    4. **导出清单锁定**（L473–L495）：`loadBundle()` 精确断言 19 个导出名，重构时保持向后兼容（若确需新增可测导出须同步显式维护契约）；
    5. **`function DecisionView(props)` 函数体静态扫描**（L541–L550）：扫描函数体内 `projectionState(`、`brief.noCase`、`run-set`，升级主画布时保留该入口签名与三分支。
  - `tests/contracts/cockpit-client.spec.mjs`（约 L607）当前只豁免 `dictionaries-zh.mjs` 含中文字符（`rel === 'dictionaries-zh.mjs'`）。新增双语文案若总行数可保持 `dictionaries-zh.mjs` / `dictionaries-en.mjs` ≤ 400 行，则继续放单文件；若超 400 行需要拆分为 `dictionaries-zh-studio.mjs` / `dictionaries-en-studio.mjs`，则须同步在变更内把该门禁白名单收紧扩为 `/^dictionaries-zh(?:-[a-z-]+)?\.mjs$/`，同时严保非字典文件零裸汉字与完整 `zh`/`en` 键对等。
- **产品状态与真实运行面**：真实模型端到端 L4（`T-023`）仍处于 `not collected`；本卡聚焦 **L0–L3（代码、契约、打包安装、隔离 `DSH_HOME` 下的真实 Web GUI 页面与亮/暗双主题渲染验证）**，不伪造 L4 模型推演结论。

## 未决问题

无阻塞性未决问题。全部 5 项设计分叉已在研究材料 [03-decision-studio-and-ux-blueprint.md](../../research/2026-11-28-bizsim-decision-workbench-ux/03-decision-studio-and-ux-blueprint.md) 定案：
- 本卡 `class: contract`（不涉及 CHARTER 受保护契约或 `checks/gates/` / `state.json` 写者语义变更，仅修改 `cockpit` 能力与客户端/只读投影路由），不需要提前修改 `docs/reference/decisions.md` 保护审批；若实现中新增跨变更长期 UI 约束，可在对应变更收尾补一条简洁的 `docs/reference/decisions.md` 记录。
- 若变更中未触碰 `checks/gates/` 或 `gate/protocol/state` seam，常规 `review: agent` 即可，但**本卡仍要求每个变更归档前启动 1 名只读独立 subagent 做视觉/代码/双语复核**（记录 `reviewer: subagent:<id>`），防止自审漏掉布局错位、CJK 漏翻或 token 误用。
- 本卡处于 `待落地` 表示契约、边界、步骤与验收判据已齐备，**并不自动授权开工**；等待用户审阅或通过 `/goal` 下达执行指令后启动变更 1。

## 下一步

本卡设计为 **可由 `/goal` 直接串行驱动的 3 步闭环**。执行者按如下严格顺序依次完成 `1/3 → 2/3 → 3/3`；任意一步红灯必须修绿并归档后，才允许开启下一步：

### 通用执行铁律（每个变更必须遵守）
1. **环境与边界铁律**：
   - 先执行 `source tools/dev/env.sh`（严格隔离 `DSH_HOME=runtime/harness-home`，严禁触碰 `~/.dsh` 或 `3080` 端口）。
   - 严禁修改 `vendor/dsh/`；严禁给宿主 `ctx.inject` 声明必选扩展插件依赖（`ui-primitives`、`ui-conversation`、`ui-sidebar-documentpreview` 等全部保留在可选/已有读取面，缺失时安全降级）。
   - 所有新增 UI 字符串必须同次提交中英双语（`zh` + `en`），不得在组件文件中出现裸中文，不得重新引入 `docs/glossary.md` 退役词。
   - 每个新建/修改的 `packages/bizsim-pack/src/client/**/*.mjs` 严守 ≤ 400 行，并在 `packages/bizsim-pack/src/client/README.md` 同步登记；改完任何 client 源码后必须执行 `pnpm build:client` 重生成 `packages/bizsim-pack/client/client.js`。
   - 每个变更的 `proposal.md` 必须符合 `x-schema-rev: 2`（含 `## 可观察断言`：`入口 / 看到 / 反例`），`tasks.md` 的 `Delivery Record` 必须如实填写 `影响面`（与 `git diff` 核心文件双向对齐）、`证据坐标` 与 `先红检查`。
2. **每步标准闭环**：
   - 开变更：`pnpm openspec:new <change-id> --issue 2026-11-28-bizsim-decision-studio-and-native-ux --count 3 --this-change <n>/3`
   - 补齐 `proposal.md`、`design.md`、`specs/cockpit/spec.md`（每变更严格 ≤ 4 条 Added+Modified 需求，总块数 ≤ 6）、`tasks.md`。
   - 按红→绿实现代码、更新 `docs/architecture/cockpit.md` 与 `docs/reference/spec-trace.md`（每个新增需求指向精确测试标题）、运行 `pnpm build:client`。
   - 机械验证：`pnpm openspec:check && pnpm test && pnpm verify` 全绿。
   - **实景页面证据（强制）**：在隔离 `DSH_HOME` 中启动本地 dev GUI（`pnpm dev:gui` 或 headless Playwright/CDP 挂载真实多情景真实感测试案例 fixture），分别截取 **亮色与暗色主题**、标准桌面与 960px 窄宽视口的关键页面，用工具读图肉眼核验无文字截断、无边框重影、无指示条错位、无水平滚动溢出，截图留存 `runtime/`（不入 git）。
   - **独立复核与归档**：派发 1 名只读 `research` subagent 审查本变更 diff、契约对齐、双语与实图结论；仅当机械检查全绿且独立复核无阻塞项后：
     - 变更 1/3 与 2/3 执行：`pnpm openspec:archive <change-id> --issue 2026-11-28-bizsim-decision-studio-and-native-ux --review agent --reviewer subagent:<id> --note "<事实摘要>"`（**不要加 `--close`**）。
     - 变更 3/3 完成全量 `AC1..AC9` 复核后执行：`pnpm openspec:archive cockpit-live-expert-room-and-onboarding --issue 2026-11-28-bizsim-decision-studio-and-native-ux --close --review agent --reviewer subagent:<id> --note "AC1: <coord>; AC2: <coord>; AC3: <coord>; AC4: <coord>; AC5: <coord>; AC6: <coord>; AC7: <coord>; AC8: <coord>; AC9: <coord>"`（每条 `ACk` 必须带真实文件路径/测试名/命令坐标，满足 `acceptanceReconciliationErrors` 门禁）。

### 三步串行落地清单

1. **变更 1/3：`cockpit-native-polish-and-cases-ia`**（视觉债务清零 + Cases 商业信息架构重构）
   - 开变：`pnpm openspec:new cockpit-native-polish-and-cases-ia --issue 2026-11-28-bizsim-decision-studio-and-native-ux --count 3 --this-change 1/3`
   - 核心改动：
     - 删除 `shell.mjs` 中破坏 `SegmentedTabs` Grid 布局的 `[role="tablist"] { display: flex }` / `[role="tab"] { flex-shrink: 0 }`，将右栏 3 个页签文案收敛为原生短标签（`简报 / 过程 / 设置` | `Brief / Process / Settings`），消除右栏内嵌重复 `SurfaceHeader`（仅保留外层 `CockpitHub` 一层紧凑抬头），确保滑动胶囊居中对齐零漂移。
     - 全面清理向 `DshButton` 透传 `bsim-button` / `bsim-button--primary` 的调用点，正确使用 DSH 原生 `variant="primary" | "ghost" | "outline"` 与 `size="sm" | "md"`。
     - 修复全部 3 处 token 缺陷：`--dsw-radius-full` → `999px`、`--dsw-elevation-panel` 背景误用 → `--dsw-bg-surface` + `1px solid var(--dsw-border-subtle)`、`--dsw-alias-fg` → `--dsw-text-primary`。
     - 将 `not_ready` / 门禁缺口展示重构为商业化人话清单（映射可读标题、阶段与“带到对话去补齐”动作），原始 schema 路径收进可折叠的 `DisclosureRow`（默认折叠）。
     - 将 `settings.mjs` 中的裸 `<input type="radio">` 替换为 DSH 原生卡片选择器 / `SegmentedControl`。
     - 重构 `cases.mjs` 布局与信息层级：对齐 `vendor/dsh/packages/client/ui-schedule/src/client/TaskManagerPage.tsx`（居中最大宽度列表，未选中时不渲染右侧 42% 空白盒；选中后平滑展开右侧详情抽屉/侧栏）；单行把**决策问题**升为主标题、工作区目录降为胶囊副标签，增加阶段/状态胶囊与“最新裁决/下一步”摘要。
     - 同步更新 `tests/contracts/cockpit-shell.spec.mjs`、`tests/contracts/cockpit-client.spec.mjs`、`docs/architecture/cockpit.md`、`docs/reference/spec-trace.md`。

2. **变更 2/3：`cockpit-decision-studio-and-visuals`**（Decision Studio 商业可视化 + 同构只读 What-If + 证据溯源）
   - 开变：`pnpm openspec:new cockpit-decision-studio-and-visuals --issue 2026-11-28-bizsim-decision-studio-and-native-ux --count 3 --this-change 2/3`
   - 核心改动：
     - 服务端只读扩展 `GET /bizsim/projection?detail=studio`（在 `packages/bizsim-pack/src/cockpit/projection.mjs` + `routes.mjs` 拆分独立只读读取模块 `studio.mjs`）：在不改变既有默认 `projection` 载荷（完全向后兼容）的前提下，从当前 case 产物只读解析并输出有界 `studio` 对象（**注意真实字段口径**：`basis/basis.json` 键名为 `basis_id` 且 `value`/`unit` 在 JSON 中可选；`basis/sources.json` 键名为 `source_id`；`scenarios/model.json` 的 `derived[]` 需与 `scenarios/SCENARIOS.md` 的 `## Derived Metrics` 表格联合读取 `formula_ref`/`unit` 兜底，见 `packages/bizsim-pack/src/lib/gates/scenario.mjs`）：
       - `verdict`（核心结论、状态、置信/复核摘要、关键指标卡 KPIs）
       - `scenarios`（基准/乐观/悲观等多情景结果与关键指标区间）
       - `sensitivity`（按绝对影响幅度排序的 Top 5–8 驱动因素，含低/基/高取值与输出上下界，驱动 SVG 龙卷风图）
       - `drivers`（仅针对命中 `packages/bizsim-pack/src/lib/calc.mjs` 已注册 5 个封闭公式 `calc.revenue.v1` / `calc.cac.v1` / `calc.ltv.v1` / `calc.runway.v1` / `calc.human_efficiency.v1` 且输入为纯数值 `B-*` 的推导指标输出有界参数；未命中或无数值模型时安全返回空数组并隐藏 What-If 滑杆，**绝不自造公式或编造数字**）
       - `panel`（专家评审团各席位：角色、裁决、核心判断、核心担忧/翻盘条件、对应证据文件路径）
       - `basisIndex`（`B-*` 索引字典：id、标题、数值、状态、来源、materiality、对应 `BASIS.md` 路径，供 `HoverCard` 溯源）
     - 客户端拆建独立模块（严守每文件 ≤ 400 行）：`studio-store.mjs`、`studio-styles.mjs`、`what-if-calc.mjs`（与 `packages/bizsim-pack/src/lib/calc.mjs` 5 个封闭公式完全同构的纯只读前端计算器，单测覆盖同构等价性）、`surfaces/charts.mjs`（零第三方依赖纯响应式 SVG 场景区间对比图 + 敏感度龙卷风图，全用 `--dsw-*` token 零 hex 兼容亮暗主题与 960px 窄屏）、`surfaces/decision-studio.mjs`（主画布执行视图：Executive Summary + KPI 条、场景 & 龙卷风图、可折叠/独立卡片的只读 What-If 试算沙盘、专家评审团分歧矩阵、完整 `FINAL.md` 可折叠正文）。
     - 交互与安全边界：
       - 文中与卡片里的 `B-*` 编号使用 DSH `HoverCard`（**必须传 `inline: true` + `grouped: true`**，见 `vendor/dsh/packages/client/ui-primitives/src/HoverCard.tsx`：默认 `compact` 向右弹出在窄栏会溢出，`inline: true` 原生支持上下自适应、键盘 `:focus-visible` 与 `Escape`；宿主缺省时优雅降级为原生 `title` + 可点击跳转）悬停展示来源、状态与可信度，点击调用 `openFile` 打开对应 `BASIS.md`。
       - What-If 试算栏显式标注“只读预览，未写入案例状态”（双语），改动滑杆后提供**重置**与**“带入对话让 Lead 正式重算”**按钮：点击仅通过 `ConvViewOwnerProps.openView('chat', '')` + `inputActions.setDraft(...)` 回到聊天框并填入结构化中文/英文重算请求草稿，**绝不自动提交，绝不写 `state.json`，绝不调用内部 `uiConversation` / `activate(`**。
     - 完整单测 + 契约测试 + 亮/暗双主题 1280px & 960px 实图验证。

3. **变更 3/3：`cockpit-live-expert-room-and-onboarding`**（多代理实时角色卡 + 空白 Lead 会话引导 + 案例文档动作条）
   - 开变：`pnpm openspec:new cockpit-live-expert-room-and-onboarding --issue 2026-11-28-bizsim-decision-studio-and-native-ux --count 3 --this-change 3/3`
   - 核心改动：
     - **Live Expert Room（`surfaces/tool-views.mjs`）**：通过 DSH 原生 `tool.call.toolview` 槽位分别注册 `'analyst'`、`'critic'`、`'panelist'`、`'validator'` 四个未占用工具名（实源核验 DSH 仅注册 `'subagent'`，`replaceRisk: none`）。**实源边界（`vendor/dsh/packages/subagent/tool-subagent/src/index.ts`）**：子代理工具异步启动后 `ToolResultNode.content` 仅返回 `started subagent <childId>`，不携带子代理最终总结文本；因此卡片基于 `args.description`（任务标题）、`args.prompt`（安全提取案件内目标产出相对路径，若有则提供一键 `openFile`）、`isError` / `callTime` / `time` 与 `useSessions(s => s?.byId?.[childId])` 展示角色徽章、任务标题、实时运行态（运行中配 `TextShimmer`）与一键**查看子代理会话**（复用 `packages/bizsim-pack/src/client/surfaces/process.mjs` 既有的 `subagentChatAddress` + `openResource`）；仅 `panelist` 可在已缓存的 `studio`/`process` 投影中按需关联显示落盘裁决标签，不伪造未返回的结论摘要；字段不全时安全回退为紧凑卡片，绝不崩溃。
     - **空白 Lead 会话 Quickstart Dock（`surfaces/quickstart.mjs`）**：通过 `conversation.input.dock` 槽位实现。**实源边界（`vendor/dsh/packages/client/ui-agent-preset/src/client/seat-store.ts`）**：冷启动未选 workspace（`sessionId === undefined`）时宿主不渲染 `input.dock`；建出 blank session 后，`summary.projectionValues?.agentPreset` 可能为 `'lead'` 或 `undefined`（未显式切换、沿用 Host 默认 preset）。因此守卫规则为：`summary.blank === true`、未绑定 case、输入框草稿为空、用户本会话未点关闭，且（`agentPreset === 'lead'`，或 `agentPreset === undefined` 时经可选 `ctx.remote?.agentPresets` 确认 Host 默认 preset 为 `'lead'`；显式为其它 preset 一律静默返回 `null`）。满足条件时在输入框上方渲染极简可关闭的 3 个典型商业推演示例胶囊（如：新市场扩张评估、新品定价与毛利测算、渠道转型与现金流压力测试）+ 简短提示“可直接粘贴或拖入 BP 文件”。点击胶囊仅调用 `inputActions.setDraft(...)` 预填问题草稿（绝不自动发送），用户输入、发送或点关闭即隐退。
     - **案例文档工具条（`surfaces/doc-actions.mjs`）**：通过 `sidebar.right.tab.document.actions` 槽位实现。**实源边界（`vendor/dsh/packages/client/ui-sidebar-documentpreview/src/client/TextPreview.tsx`）**：该槽位仅接收 `{ absolutePath }`（不含文档正文 `content`）且位于预览窄顶栏最右侧。严格用正则 `/[/\\]runs[/\\]case-[^/\\]+[/\\]/`（避免触发客户端源码字面 `runs/` 门禁）过滤 `absolutePath`，**仅当预览的是 BizSim 案例产物时**才渲染紧凑动作按钮：“回到决策简报”（切回 `bizsim.cockpit` 侧栏 tab 并打开简报视角）；若当前文件为 `FINAL.md`，额外提供紧凑“复制一页纸”按钮——通过既有只读路由 `GET /bizsim/final`（`packages/bizsim-pack/src/cockpit/routes.mjs`）或已缓存的 `projection.brief` 组装摘要文本，并调用 `ui-primitives` 原生导出的 `writeClipboard` 写入剪贴板（无则安全降级，带双语已复制反馈）；对任意非案例文件返回 `null` 零污染。
     - 全量 `AC1..AC9` 终验、独立复核、归档 3/3 并 `--close` 关闭本卡。

### 硬停止条件（遇到以下情况立刻停下并向用户报告）
- `pnpm openspec:check`、`pnpm test` 或 `pnpm verify` 出现无法在本变更范围内修绿的红灯；
- 发现某 DSH 槽位在运行态行为与 `vendor/dsh` 源码静态推断不符，且需要修改 `vendor/dsh` 才能绕过（严禁改 `vendor/dsh`，应立刻记录上游缺口并停止）；
- 客户端单文件超过 400 行限制或破坏 `client-modules.spec.mjs` / `cockpit-client.spec.mjs` 架构门禁。

## 方案与取舍

### 五项已定案的设计分叉（详证见 [03-decision-studio-and-ux-blueprint.md](../../research/2026-11-28-bizsim-decision-workbench-ux/03-decision-studio-and-ux-blueprint.md)）
1. **数据可视化栈**：采用零外部依赖的纯响应式 SVG 组件 + `--dsw-*` CSS 变量，**不引入** Chart.js / ECharts / Recharts（避免打包体积膨胀、暗色主题双写与 React 版本/SSR 兼容性风险）。
2. **What-If 试算与状态写者主权**：客户端内嵌与 `src/lib/calc.mjs` 同构的只读试算器（纯内存预览，显式标注“未写入状态”），用户确认后仅通过 `openView('chat', '')` + `inputActions.setDraft()` 生成重算草稿交由 Lead 执行 `bsim` 落盘，**绝不提供写回 `state.json` 的 HTTP POST 写接口**（守住 CHARTER 单状态写者红线）。
3. **主画布 vs 右栏的分工**：右栏回归**随手可查的导航与轻量控制塔**（无嵌套头、短标签 `简报/过程/设置`）；重型可视化（龙卷风图、What-If 沙盘、4 席位评审团矩阵、完整决策简报）统一放入全宽主画布 **Decision Studio**，让老板在宽屏上一次看清全局。
4. **JSON 结构化产物展示方式**：经 `vendor/dsh/packages/client/ui-sidebar-documentpreview/src/client/document/suffix.ts` 实源核验，DSH `documentPreviews.register` 仅支持按文件名后缀（`.json`）匹配且 `extension` 优先级高于内置渲染器；若注册 `.json` 会劫持整个 DSH 中所有非 BizSim JSON 文件。因此**明确放弃劫持 `.json` 预览器**，改由 `GET /bizsim/projection?detail=studio` 驱动 Decision Studio 原生结构化卡片，并通过 `sidebar.right.tab.document.actions`（可精确拿到 `absolutePath` 过滤 `runs/case-*/`）增强文档预览工具条。
5. **非侵入式全局边界**：经 `vendor/dsh` `slot-catalog.ts` 实源核验，`sidebar.toggle.badge`（`single/root`）已被宿主 `DesktopUpdateBadge` 占用（`replaceRisk: shadows-shipped-ui`），**明确不占用**；空白会话引导严格限定在 `conversation.input.dock` 且加四重守卫（`blank && lead && no-case && empty-draft`），不影响用户任何非 BizSim 会话。

### 明确不做（Non-Scope）
- **不修改 `vendor/dsh/`**（只读子模块）。
- **不改变 `state.json` schema 或单状态写者原则**（不从 UI 直接写盘业务状态）。
- **不引入第三方图表/拖拽/UI 库**（严守 DSH `ui-primitives` + 纯 SVG + 原生 CSS token）。
- **不劫持 `.json` / `.md` 全局文档预览器，不占 `sidebar.toggle.badge`，不接管 `conversation.composer` 或 `ui-dockkit`**。
- **不绕开用户手动发送**：所有“去对话补齐 / 带入重算 / Quickstart 示例”只填草稿（`setDraft`），永不自动提交给模型。

### 留给上游 DSH 的 4 项宿主缺口（已归档记录于研究材料 02，不在本卡内修改 `vendor/dsh`）
1. `AgentPreset.Config` 缺少 `visibility: 'subagent_only'`（导致内部 `analyst/critic/panelist/validator` 目前仍会出现在 Composer preset 下拉列表中）。
2. `DocumentPreviewDefinition` 缺少 `matchPath(absolutePath)` 谓词（目前只能按后缀匹配）。
3. 缺少从外部安全切换 `conversation.view` 的公共 API（目前需通过主视图 `ConvViewOwnerProps.openView` 内部完成）。
4. 缺少按 profile/preset 定制空白会话 Hero 文案与输入框 placeholder 的扩展槽（本卡用 `conversation.input.dock` 做礼貌、非侵入式替代）。

## 验收标准

- **AC1（原生组件与 token 零缺陷）**：右栏 `SegmentedTabs` 恢复原生 CSS Grid 滑动指示条、短标签（`简报/过程/设置` | `Brief/Process/Settings`）与单层紧凑抬头（无嵌套 `SurfaceHeader`）；零处向 `DshButton` 透传 `bsim-button` 覆写类；源码零出现 `--dsw-radius-full`、`--dsw-alias-fg` 或将 `--dsw-elevation-panel` 用作背景；设置页零原生 `<input type="radio">`。
- **AC2（商业化门禁缺口与 Cases 信息架构）**：`not_ready` 默认呈现可读商业缺口清单与“带到对话去补齐”草稿入口，原始 JSON Schema 路径收于默认折叠的 `DisclosureRow`；`Cases` 页面对齐 `ui-schedule` 居中单列/按需展开详情布局（未选案例时无右侧空白占位盒），主标题展示决策问题、工作区退为次级胶囊。
- **AC3（`detail=studio` 只读投影与向后兼容）**：`GET /bizsim/projection?detail=studio` 返回有界 `studio` 结构（`verdict`、`scenarios`、`sensitivity`、`drivers`、`panel`、`basisIndex`），对不完整/缺字段/早期阶段案例安全降级为空结构而不报错；不带 `detail=studio` 的既有响应契约 100% 保持兼容。
- **AC4（Decision Studio 可视化与证据溯源）**：主画布 `DecisionView` 在具备数据时渲染响应式 SVG 场景结果对照图、敏感度龙卷风图与专家评审团分歧矩阵（全量使用 `--dsw-*` token，亮/暗主题与 960px 窄宽视口无溢出截断），并通过 `HoverCard`（无则安全降级）支持 `B-*` 依据悬停溯源与点击 `openFile` 跳转原文；在无模型/早期阶段优雅展示精简版且不编造数据。
- **AC5（同构只读 What-If 与无写盘边界）**：前端 What-If 试算器严格仅覆盖 `packages/bizsim-pack/src/lib/calc.mjs` 已注册 5 个封闭公式且有自动化同构等价测试（未命中公式时隐藏滑杆、绝不自造公式）；UI 显式提示只读预览且永不写 `state.json`；点击“带入对话正式重算”仅通过 `ConvViewOwnerProps.openView('chat', '')` + `inputActions.setDraft()` 回填草稿且不自动发送，不违反 `cockpit-client.spec.mjs` 禁止调用 `uiConversation`/`activate(` 门禁。
- **AC6（Live Expert Room 多代理实时角色卡）**：`tool.call.toolview` 注册 `'analyst'`、`'critic'`、`'panelist'`、`'validator'` 四个未占用工具名，基于 `args.description`、`args.prompt`（目标产出路径）与 `useSessions` 实时渲染角色徽章、任务标题、运行状态/耗时，并可一键通过 `openResource(subagentChatAddress(...))` 打开子代理分屏会话或 `openFile` 打开目标产出文件（不伪造 `ToolResultNode.content` 未携带的总结正文）；数据异常时安全降级不崩溃。
- **AC7（空白 Lead 会话 Quickstart 与案例文档工具条）**：`conversation.input.dock` 仅在空白 Lead 会话（含 `agentPreset === 'lead'` 或 `undefined` 且 Host 默认 preset 为 `'lead'`）且无绑定 case、草稿为空、未关闭时显示 3 场景引导条，显式非 Lead preset 静默零渲染，点击仅 `setDraft` 不自动发送；`sidebar.right.tab.document.actions` 严格仅对 `/[/\\]runs[/\\]case-[^/\\]+[/\\]/` 路径渲染紧凑“回到简报”及（对 `FINAL.md` 经 `GET /bizsim/final` 或 `projection.brief` + `writeClipboard`）“复制一页纸”动作，对非案例文件零渲染。
- **AC8（双语、模块化与宿主隔离纪律）**：所有新增 UI 文案 `zh` / `en` 键 100% 对等且组件源码零裸中文；`packages/bizsim-pack/src/client/` 下全部 `.mjs` 文件 ≤ 400 行且均在 `src/client/README.md` 登记；不占 `sidebar.toggle.badge`、不劫持 `.json` 文档预览、不修改 `vendor/dsh/`。
- **AC9（全量机械门禁 + 双主题实图 + 独立复核）**：三个变更全部完成 `pnpm build:client && pnpm openspec:check && pnpm test && pnpm verify` 全绿；每个变更均有隔离 `DSH_HOME` 下的真实渲染亮/暗双主题截图核验记录与独立只读 `subagent:<id>` 复核记录，并按序归档至 `3/3` 收结。

## Change map

- change_count: 3
- changes: `cockpit-native-polish-and-cases-ia`, `cockpit-decision-studio-and-visuals`, `cockpit-live-expert-room-and-onboarding`
- why_this_many: 三个变更对应三个独立可验证的用户价值层，且各自控制在单能力 `cockpit` 内 ≤ 4 条 Added/Modified 需求、可独立跑完契约测试与真实页面亮/暗截图验收：（1）先清零现有 7 项视觉/组件硬伤与 Cases 信息架构缺陷，为后续高密度可视化打好干净基底；（2）再落地服务端只读 `detail=studio` 投影 + 主画布 Decision Studio 可视化、同构 What-If 与 `B-*` 溯源；（3）最后接入三个新增 DSH 宿主交互槽位（`tool.call.toolview`、`conversation.input.dock`、`sidebar.right.tab.document.actions`），打通从空白会话到多代理推演再到产物阅读的全旅程。
- not_split_because: 每个变更内部强内聚（变更 1 共享样式 token、按键原语与列表架构；变更 2 的 `detail=studio` 投影数据结构与主画布图表/试算/溯源强耦合；变更 3 均为轻量 DSH 聊天流/预览流外围槽位且共享会话上下文读取），再细拆会把单一用户可见旅程割裂成半成品，超过 3 个变更也会引入不必要的串联摩擦。
- landing_order: 严格串行 `cockpit-native-polish-and-cases-ia`（1/3）→ `cockpit-decision-studio-and-visuals`（2/3）→ `cockpit-live-expert-room-and-onboarding`（3/3）；前一步清完样式 token 与基础原语债后，第二步再构建基于 `--dsw-*` 的 Decision Studio，第三步再将文档工具条与聊天流卡片桥接回稳定后的简报与主画布。

## 落地关联

- change: `cockpit-native-polish-and-cases-ia` (archived 2026-11-28)
- change: `cockpit-decision-studio-and-visuals` (archived 2026-11-28)
- change: `cockpit-live-expert-room-and-onboarding` (archived 2026-11-28)
