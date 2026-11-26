---
status: 已结
opened: 2026-11-26
type: Feature
review: agent
reviewed: 2026-11-26
reviewer: subagent:0de608f6-348a-44ba-8b84-2baa70433d46
review_note: AC1: shell.mjs + dsh-primitives.mjs + D57 + cockpit-surface/client tests; AC2: dsh-primitives.mjs openCaseDocument + registration.mjs hero/guide marks; AC3: registration.mjs sidebar.panellist + main cases hub + surfaces/cases.mjs + Start Lead CTA; AC4: unified bizsim-cockpit SegmentedTabs in cockpit-hub.mjs + navigation.revision deep-link; AC5: 5 read-only ambient slots + non-BizSim return null + localized step.* dock labels in surfaces/ambient.mjs; AC6: ui-commands (/bizsim,/pace with available/Promise options/Component icon), shortcuts bizsim.cockpit.open, Composer quick-pace menu, one-shot sidebarRight.mounted auto-open; AC7: workspaceFiles.changes stream + single connection/reset invalidation + minimal host guards + read-only subagentchat link; AC8: 42/42 mutants, 195 files/1751 tests pass, client coverage 93.49%, dom-replay/dark Chrome/dsh-page ok, 21/21 verify gates PASS.
---

# Issue: DSH 原生驱动的 BizSim 体验与 UI 全面跃升

> 来源研究：[2026-11-26-dsh-native-ux-ui](../../research/2026-11-26-dsh-native-ux-ui/README.md)（[能力图谱](../../research/2026-11-26-dsh-native-ux-ui/dsh-native-capability-atlas.md)、[现状诊断](../../research/2026-11-26-dsh-native-ux-ui/current-ux-diagnosis.md)、[升级继承可行性](../../research/2026-11-26-dsh-native-ux-ui/upgrade-safety-and-feasibility.md)、[跃升蓝图](../../research/2026-11-26-dsh-native-ux-ui/ux-ui-elevation-blueprint.md)）。

## 问题与期望结果

当前 BizSim Web 工作台虽然语义完整、契约严密，但视觉观感与交互流仍停留在「右侧窄栏里的工程只读表单」，远未发挥 pinned `vendor/dsh`（`dsh-v0.2.1-rc.5`）的原生能力。实源审计已定位 **7 类核心缺陷**：

1. **视觉令牌断链与层级粗糙**：[shell.mjs](../../packages/bizsim-pack/src/client/shell.mjs) 引用了 DSH 主题中不存在的 `--dsw-alias-label-error`（真令牌为 `--dsw-alias-state-error-primary`），导致 `No-go` 等错误结论退化为黑字；卡片同时混合 `1px` 重边框、`--dsw-alias-brand-primary`（实为黑白前景色）和自绘 12px/6px 圆角，偏离 DSH 原生 `0.5px` 发丝线、语义柔底与 `--dsw-radius-*` 体系。
2. **原生控件与图标完全闲置**：全部按钮、标签、分段切换、折叠行、提示卡仍手写裸 HTML `<button>` / `<span>`，未使用 DSH 通过 `PLATFORM_MODULES` 官方零依赖暴露的 `@deepseek-ai/dsh-client-ui-primitives`（`Button`、`Tag`、`SegmentedTabs`、`SegmentedControl`、`StateDot`、`DisclosureRow`、`Input`、`Menu`、`Tooltip`、`MarkdownText` 及 `Icon*Regular`）。
3. **Start 页灰方块与副标题消失**：BizSim 4 个右栏 Tab 均未传 `icon`（在 `ui-sidebar-right` Start 页退化为灰色 `CubeGlyph` 占位），且加上 DSH 默认条目后超出 `MAX_DESCRIBED_ENTRIES = 4`，触发宿主原生规则把所有卡片描述副标题隐藏。
4. **文档阅读割裂**：点击 `FINAL` 或过程产物只能以裸文本新开 `/bizsim/final` 浏览器标签页，未复用 DSH 原生分屏文档预览器 `ui-sidebar-documentpreview`（内置 GFM + KaTeX 公式 + 代码高亮 + Diff）。
5. **多案件管理受困于 360px 窄栏**：`Cases` 挤在右侧窄栏，无法像 `ui-schedule` 那样在左栏全宽画布展示「左侧筛选列表 + 右侧实时简报预览」Master-Detail 体验。
6. **右栏默认折叠盲区**：DSH 每个新会话默认折叠右侧栏；对话进行中用户既看不到当前推进到哪一阶段，也容易错过首次产出简报与 H1/H2 待拍板节点；同时 2 秒轮询未利用 `workspaceFiles.changes` 与 `ctx.resources` 事件信号。
7. **首屏品牌不完整**：左栏已依 D41 换装 BizSim 标，但空白页居中 `conversation.hero.brand.mark` 仍显示 DeepSeek 鲸鱼，造成独立 `dsh --profile bizsim` 首屏拼装感。

**期望结果**：**严禁魔改 `vendor/dsh`**，严格站在 DSH 原生扩展点、设计令牌与 `PLATFORM_MODULES` 公共契约之上，把 BizSim 升级为**高质感、一等原生的商业决策工作台**（视觉直观、左栏全宽选案 + 右栏合一驾驶舱、对话流常驻感知、原生分屏看 `FINAL`、事件驱动同步），并在 DSH 后续版本升级主题、布局与预览器时自然继承宿主能力。

## 当前情况

- 基线：`packages/bizsim-pack` v`0.5.6`，宿主底座 `vendor/dsh` 固定为 `dsh-v0.2.1-rc.5`（只读子模块）。
- 前置研究 [2026-11-26-dsh-native-ux-ui](../../research/2026-11-26-dsh-native-ux-ui/README.md) 已完成全部 `vendor/dsh` 与 `packages/bizsim-pack` 实源核验，正在本轮同步收口为 `已定性`。
- 尚未创建任何 OpenSpec 变更，尚未修改产品源码、测试或 `openspec/specs/cockpit/spec.md`。

## 未决问题

**无阻塞未决项**（全部 4 项产品与契约分叉已由架构师受托代为定案，详见下方 `## 方案与取舍` 与 [ux-ui-elevation-blueprint.md](../../research/2026-11-26-dsh-native-ux-ui/ux-ui-elevation-blueprint.md#L97-L118)）：

1. **审查级别说明**：本卡 3 个变更均属于 `cockpit` 能力面的 `class: contract` 变更（不编辑 `vendor/dsh`，不改写 `CHARTER.md` 或 `checks/gates/`，不涉及 `seam: gate|protocol|state` 的状态机/门禁语义）。按 [openspec/AGENTS.md](../../openspec/AGENTS.md) 规则，`contract with a delta` 支持由独立只读复核子代理完成审查（`--review agent --reviewer subagent:<id>`），`/goal` 可全程自主完成开单、实现、实测、独立审查与归档闭环。

## 下一步

本卡设计为 **`/goal` 单次自治直达闭环卡**：请严格按以下顺序串行完成全部 3 个 OpenSpec 变更（完成一个、验证并归档一个，再开下一个，禁止跳步或跨变更混改）：

`cockpit-native-visual-foundation` (1/3) → `cockpit-native-ia-and-cases-hub` (2/3) → `cockpit-ambient-and-live-sync` (3/3)

### 每个 Change 的标准 `/goal` 执行闭环

1. **开单与契约建档**：
   - 运行 `pnpm openspec:new <change> --issue 2026-11-26-cockpit-native-ux-elevation --count 3 --this-change <n>/3`（切勿手建目录）。
   - 补全 `proposal.md`、`specs/cockpit/spec.md`（每变更 ≤ 4 条 A+M requirement，仅变更受影响需求并保留未变需求的完整文本）、`design.md`（写清依据、落选替代与回滚）和 `tasks.md`；提交前确保 `pnpm openspec:check` 通过，再按规范提交 open 快照。
2. **先红后绿实现与模块卫生**：
   - 若新增客户端模块至 `packages/bizsim-pack/src/client/`，必须遵循单文件 ≤ 400 行、同步登记到 [tools/build/client.mjs](../../tools/build/client.mjs) `ORDER` 与 [packages/bizsim-pack/src/client/README.md](../../packages/bizsim-pack/src/client/README.md)，并执行 `pnpm build:client` 重新生成 `client.js`（受 `tests/contracts/client-modules.spec.mjs` 强守卫）。
   - 全部用户可见文案必须双语同步写入 `dictionaries-zh.mjs` 与 `dictionaries-en.mjs`，非 zh 字典禁止任何 CJK 字面量（`tests/contracts/cockpit-client.spec.mjs` 强守卫）。
   - 变更 2/3 重构 Tab 与 Cases 宿主入口时，需按新契约同步更新既有契约测试中直接绑定旧 4-Tab 结构的断言（如 [cockpit-shell.spec.mjs](../../tests/contracts/cockpit-shell.spec.mjs) 的 `CockpitShell` 使用计数、[readme-facts.spec.mjs](../../tests/contracts/readme-facts.spec.mjs) 的四 Tab 描述、[cockpit-client.spec.mjs](../../tests/contracts/cockpit-client.spec.mjs) 的旧四 Tab 注册断言），以及 `docs/design/40-cockpit.md`、`README.md` 和 `packages/bizsim-pack/src/client/README.md`。
   - 变更 1/3 演进 D57 时，必须同步更新 [docs/decisions.md](../../docs/decisions.md) 中 `D57` 条目（注意保持文件体积低于 20,480 字节上限）。
   - **关键扩展铁律**：客户端插件顶层 `export const inject` 只保留基础核心服务；所有新增宿主服务（`layout`、`shortcuts`、`commandUi`、`resources`、`remote`、`uiWorkspace` 等）一律通过运行态 `ctx.inject(['...'], child => ...)` 可选挂载，确保在最小宿主 profile 下零激活失败。
3. **验证与实页视觉取证**：
   - 每个变更完成代码后必须实跑：`pnpm build:client && pnpm openspec:check && pnpm test && pnpm verify`（注意 CI/完整落地需包含 `pack-install` 实装验证；若当前环境未内置全局 `dsh`，按 `AGENTS.md` 使用 `DSH_BIN="$(type -P dsh)"` 或仓库隔离环境）。
   - 在隔离 home（`source tools/dev/env.sh`，绝不触碰 `~/.dsh` 与端口 `3080`）下运行 [page-replay.mjs](../../probes/e2e/page-replay.mjs) 与 [dsh-page.mjs](../../probes/e2e/dsh-page.mjs)（需覆盖浅色与深色模式，验证红色 `No-go`、Start 页罗盘与副标题、左栏 Cases 画布、右栏 `SegmentedTabs`、对话流感知条及无案件普通会话静默行为）。
   - 为每条新增/修改的 `cockpit` requirement 在 [docs/spec-trace.md](../../docs/spec-trace.md) 更新一对一映射行。
4. **独立审查与归档关单**：
   - 每个变更落地后，启动一名**独立只读 `research`/审查子代理**对照本卡 `AC`、变更 `specs/`、`git diff` 与实跑日志出具结论，记录其会话 ID 为 `subagent:<id>`；并扫描 [`_backlog/triggers.md`](../triggers.md) 确认未误触未授权触发器，填写 `tasks.md` `Delivery Record`（保证 `影响面` 与 `git diff` 双向一致）。
   - 变更 1/3 与 2/3 归档时**不要**关闭本 Issue 卡（待全部 3 个变更均交付完毕再关卡）：
     `pnpm openspec:archive <change> --issue 2026-11-26-cockpit-native-ux-elevation --review agent --reviewer subagent:<id> --note "..."`
   - **仅在变更 3/3 归档时**追加 `--close` 并在 `--note` 逐项写清全部 `AC1..AC8` 的真实坐标：
     `pnpm openspec:archive cockpit-ambient-and-live-sync --issue 2026-11-26-cockpit-native-ux-elevation --close --review agent --reviewer subagent:<id> --note "AC1: ...; AC2: ...; ...; AC8: ..."`。

### 强制止步条件（遇到立即停手并回报，禁止绕行）

- 发现任何需求必须修改 `vendor/dsh` 或自建并行 Web 壳/运行时才能实现；
- 需要往 `packages/bizsim-pack/package.json` 添加第三方 runtime npm 依赖或 `bin` 字段；
- 需要添加绕过 `bsim` 的状态写入入口或第二条 HITL 决策回答通道；
- 需要写入 `~/.dsh`、修改用户全局插件配置或占用端口 `3080`。

## 方案与取舍

### 已定案的 4 项关键分叉决议

| 分叉项 | 拍板决策 | 核心依据与取舍 |
|---|---|---|
| **1. D57 演进（`ui-primitives` 接入）** | **壳静态 `require` + 薄降级适配层**（在 `packages/bizsim-pack/src/client/` 下新增 `dsh-primitives.mjs`） | `ui-primitives` 由 DSH `PLATFORM_MODULES` 冻结暴露（零 runtime 依赖）。经 `createClient(react, primitives)` 注入并逐组件兜底回退，既有 DSH 原生交互/浅深主题一等体验，又保证无宿主单测与未来 DSH 局部版本演进绝不崩溃。 |
| **2. 信息架构重组** | **左栏全宽 `Cases` 主面板 + 右栏合一 `BizSim`（`SegmentedTabs`）** | 把多案件组合从 360px 窄栏解放到 `sidebar.panellist` + `main` 全宽 Master-Detail（对齐 `ui-schedule`）；右栏 4 个 Tab 收拢为 `BizSim` 内嵌 `简报 | 过程 | 设置`，同步使 Start 页总条目降至 ≤ 4、无需替换 `sidebar.right.tab.guide` 即自然恢复卡片副标题。 |
| **3. 右侧栏展开策略** | **克制版一次性自动展开（同 `ui-plan`）** | DSH 新会话默认折叠右栏。仅对**已绑定 BizSim 案件的会话**在其首次出现可读简报或到达待决 H1/H2 时，通过 `ctx.sidebarRight.mounted` 自动展开**至多一次**；尊重用户手动折叠且永久记住、非 BizSim 会话绝不触发。 |
| **4. Hero 空白页品牌标** | **替换 `conversation.hero.brand.mark`（只换标，不动文案/骨架）** | 与 D41（`sidebar.brand.*`）对齐，消灭独立 `bizsim` profile 首屏「左标 BizSim、中间鲸鱼」的割裂感。利用 `replaceRisk: none` 的独立小槽（`priority: -1`），约 10 行可逆实现、100% 继承 DSH 空白页演化。 |

### 3 个有界 OpenSpec 变更规划（均属 `cockpit` 能力，严守 N ≤ 3）

1. **`cockpit-native-visual-foundation`（1/3，`cockpit`，零布局破坏，3 条 A+M 需求）**：
   - 修复断令牌 `--dsw-alias-label-error` → `--dsw-alias-state-error-primary`，卡片全面对齐 `0.5px` 发丝线、`--dsw-radius-{xs,sm,md,lg,xl}`（含 `corner-shape: round`）与语义柔底（`success/warn/error/business-tertiary`、`--dsw-alias-bg-module-platform`、`--dsw-alias-link`）。
   - 引入薄适配层 `dsh-primitives.mjs` 并更新 D57：将关键操作按钮、状态标签/圆点、折叠详情、表单、Prompt/理由/摘要排版逐步切换至 `Button`、`Tag`、`StateDot`、`DisclosureRow`、`SegmentedControl`、`Tooltip`、`PathLabel`、`MarkdownText` 及 `Icon*Regular`；在 Node 无宿主测试或原语缺席时无缝回退。
   - 补齐 Start 页引导卡片定制 16px 罗盘图标，并以同样罗盘标按 `priority: -1` 增量替换 `conversation.hero.brand.mark`（只换标）。
   - `FINAL.md` 与主要产物文档在会话上下文可用时优先调用 `ctx.sidebarRight.openResource('dsh-resource://file/session/<encodedSessionId>/<relPath>', { preferNewPane: true })` 在原生 `ui-sidebar-documentpreview` 分屏打开；不可用时清晰降级 `/bizsim/final`。
   - 彻底重构 Brief / Decision / Process / Settings 的视觉密度与信息层次（高管结论 Hero 卡、3 格置信度/可靠性条、反方与红队对比卡）。
2. **`cockpit-native-ia-and-cases-hub`（2/3，`cockpit`，信息架构升级，4 条 A+M 需求）**：
   - 注册左栏 `sidebar.panellist`「案件 / Cases」入口与 `main` 全宽 Master-Detail 面板（对标 `ui-schedule`）：左侧包含 D145 合规的「新建推演」主按钮（调用 `ctx.uiWorkspace.startSession({ agentPreset: 'lead' })`）、状态筛选胶囊（全部 / 待你决定 / 进行中 / 已关闭）、`Input` 模糊搜索与工作区分组列表；右侧在宽画布只读预览选中案件的核心结论、关键点、缺口与阶段，并提供「打开会话」继续推演或只读浏览。
   - 将右栏原有的独立 `Brief` / `案件` / `过程` / `推演设置` 收拢为单一 `bizsim-cockpit`（`BizSim`）Tab，内部使用原生 `SegmentedTabs` 切换 `简报 | 过程 | 设置`，并通过 `navigation.params.section` 支持外部深链直达任一子页（Composer 设置入口点击直接定位至 `settings`）。
   - 移除 3 个冗余独立右栏 Tab 后，右侧 Start 页条目自然回落至 ≤ 4 项，原生卡片副标题全面恢复；同步更新 `openspec/specs/cockpit/spec.md`、架构文档与相关契约测试。
3. **`cockpit-ambient-and-live-sync`（3/3，`cockpit`，常驻感知与渐进增强，3 条 A+M 需求）**：
   - **对话流常驻感知层**（全部挂载于增量 `list` 槽位；普通非 BizSim 会话及未绑定空白会话一律 `return null`，保持「礼貌客人」）：
     - `conversation.session.header.utilities`：右上角实时案件状态胶囊，点击展开 `MenuSurface` 速览卡（含一键打开简报/过程/设置、`FINAL` 分屏与案件工作台）；
     - `conversation.input.dock`：输入框上方采用 `--dsw-elevation-panel` 的紧凑 8 阶段 `StateDot` 进度条 + 当前阶段一句话摘要 + 可折叠控制；
     - `sidebar.session.row.leading` / `.hover`：左栏会话标题前微标 + 悬停简化决策预览卡；
     - `conversation.chat.turnTail`：生成或刷新简报 / `FINAL` 的回合尾部显示 R16 交付卡，提供直达按钮（绝不写入 run 文件、绝不新增 HITL 回答按钮）。
   - **原生快捷操作与克制展开**：
     - 通过可选 `ctx.commandUi` 注册 `/bizsim`、`/pace` 原生斜杠命令；通过可选 `ctx.shortcuts` 注册快捷打开命令；将 Composer 左下角 `SettingsEntry` 升级为 `Button` + `Menu` 档位速切弹窗（支持快速切换 `auto/fast/medium/slow` 并持久化到 `_run-settings.json` 或进入完整设置）。
     - 通过 `ctx.sidebarRight.mounted` 为已绑定 BizSim 案件的会话提供**严格一次性**自动展开（首次简报就绪或待决 H1/H2 触发；一旦用户手动折叠则当前会话不再弹开；非 BizSim 会话零触发）。
   - **事件驱动刷新**：
     - 通过可选 `ctx.inject(['remote', 'resources'], ...)` 订阅工作区文件变更与资源刷新，配合会话回合信号即时失效投影缓存，保留有界低频兜底轮询；在「过程」子页有可读子代理会话时可选渲染跳转 `dsh-resource://subagentchat/...` 的只读入口。

### 明确不做（Non-Scope）

- 不修改 `vendor/dsh` 下任何源码；不导入内部引擎 `@deepseek-ai/dsh-client-ui-dockkit`；
- 不以 `replace` 槽位覆盖 `sidebar.right.tab.guide`、`conversation.chat.row`、`conversation.composer` 或 `conversation.view.content`；
- 不尝试在客户端外部以编程方式强制切换 `conversation.view`（已验证 `selectView` 为 `ui-conversation` 私有状态，维持 D40/BUG-001 人工点击进入全屏决策室的边界）；
- 不改变 `bsim` 作为唯一状态写入方的架构不变式（CHARTER §2），不在任何只读界面增加直接写运行状态或回答 H1/H2 的越权表单（CHARTER §6）；
- 不新增 runtime npm 依赖。

## 验收标准

- **AC1（视觉令牌修复与 `ui-primitives` 薄适配）**：`shell.mjs` 修复为 `--dsw-alias-state-error-primary`（浅/深双色下 `No-go` 真实呈红色），卡片统一切换为 `0.5px` 边框、`--dsw-radius-*` 与语义柔底；`dsh-primitives.mjs` 安全适配 `Button`/`Tag`/`SegmentedTabs`/`SegmentedControl`/`StateDot`/`DisclosureRow`/`Input`/`Menu`/`MenuSurface`/`Tooltip`/`PathLabel`/`MarkdownText` 与原生图标，在有/无宿主环境下均可渲染；D57 于 `docs/decisions.md` 同步更新且零新增 runtime 依赖。
- **AC2（原生文档预览与完整品牌标）**：点击 `FINAL.md` 或过程关键证据文件在会话上下文可用时调用 `ctx.sidebarRight.openResource('dsh-resource://file/session/...')` 于原生 `ui-sidebar-documentpreview` 分屏打开，无可用上下文时优雅降级 `/bizsim/final`；Start 页显示定制 BizSim 罗盘图标，`conversation.hero.brand.mark` 显示罗盘图标且空白页结构与文案完全由宿主保有。
- **AC3（左栏全宽 `Cases` 主面板）**：`sidebar.panellist` 注册案件总览入口并在 `main` 面板呈现 Master-Detail 布局（筛选胶囊、`Input` 搜索、工作区分组、右栏只读 Brief 预览、打开会话按钮，以及经 `uiWorkspace.startSession({ agentPreset: 'lead' })` 合规触发的「新建推演」入口）。
- **AC4（右栏合一 `BizSim` 工作台与 Start 页副标题恢复）**：右栏 4 个独立 Tab 收拢为单一 `bizsim-cockpit`（`BizSim`），通过原生 `SegmentedTabs` 切换 `简报 | 过程 | 设置` 并响应 `navigation.params.section`（Composer 设置入口直达 `settings`）；Start 页条目 ≤ 4，DSH 原生卡片副标题恢复显示；`openspec/specs/cockpit/spec.md` 与 `docs/spec-trace.md` 同步更新。
- **AC5（对话流常驻感知与非 BizSim 会话礼貌静默）**：绑定案件的会话在 `header.utilities`、`input.dock`、`sidebar.session.row.leading/.hover` 与 `chat.turnTail` 准确呈现只读状态与快捷跳转且零写文件/零 HITL 写控件；普通非 BizSim 会话中所有增量感知组件均静默返回 `null`，不改变非 BizSim 对话视觉。
- **AC6（原生命令、快捷键、速切菜单与严格一次性展开）**：`/bizsim`、`/pace` 通过可选 `ctx.commandUi` 可用，快捷键通过 `ctx.shortcuts` 可用，Composer 设置入口支持档位速切菜单；`ctx.sidebarRight` 严格执行「每已绑定会话至多首次自动展开一次、尊重用户手动关闭、非 BizSim 会话零触发」策略。
- **AC7（事件驱动刷新与极简宿主降级韧性）**：`workspaceFiles.changes` / `resources` 可触发投影即时刷新并保留有界兜底轮询；全部新增宿主服务均经运行态 `ctx.inject` 可选挂载，缺失增强服务的精简宿主仍能无报错激活核心驾驶舱与左/右栏页面。
- **AC8（全量仓库门禁、双语契约与实页证据闭环）**：`pnpm build:client`、`pnpm openspec:check`、`pnpm test`、`pnpm verify`（含 `pack-install`）全部通过；所有客户端模块 ≤ 400 行且纳入 `ORDER`、`zh`/`en` 字典键完全对等且非 `dictionaries-zh.mjs` 无 CJK；获得隔离环境下浅/深双色实页（`page-replay.mjs` / `dsh-page.mjs`）截图或实测证据；3 个变更全部通过独立只读子代理审查与规范归档。

## Change map

- change_count: 3
- changes: `cockpit-native-visual-foundation`, `cockpit-native-ia-and-cases-hub`, `cockpit-ambient-and-live-sync`
- why_this_many: 按 OpenSpec 独立落地边界与 D49 单变更上限（≤2 capability、≤4 A+M requirement）切分为 3 个严格按序交付的 `cockpit` 垂直变更：1) 视觉令牌修复、`ui-primitives` 适配层、原生文档预览与品牌补全（零布局破坏）；2) 信息架构升维（左栏全宽 `Cases` 主面板 + 右栏合一 `BizSim` Tab，原子切换 Tab/Cases 契约并恢复 Start 页副标题）；3) 对话流增量感知槽位、原生命令/快捷键/克制自动展开与可选 `ctx.inject` 事件驱动刷新。
- not_split_because: 同一变更内的改造共用同一组前置条件与验收闭环——Change 1 不破坏任何现有布局契约可先行独立上线验效；Change 2 的左栏升格与右栏合并必须同步落位才能使 Start 页条目降到 4 以内恢复原生副标题；Change 3 的对话流多槽位、快捷命令与事件订阅统一依赖运行态可选 `ctx.inject` 挂载边界，合为一组以遵守 `N ≤ 3` 不按单组件或单文件切碎。
- landing_order: `cockpit-native-visual-foundation` (1/3) → `cockpit-native-ia-and-cases-hub` (2/3) → `cockpit-ambient-and-live-sync` (3/3)

## 落地关联

- change: `cockpit-native-visual-foundation` (archived 2026-11-26)
- change: `cockpit-native-ia-and-cases-hub` (archived 2026-11-26)
- change: `cockpit-ambient-and-live-sync` (archived 2026-11-26)
