---
topic: bizsim-decision-workbench-ux
intent: 给出 BizSim 商业决策工作台的完整信息架构、零破协议只读数据投影扩展契约、纯令牌 SVG 可视化与 What-If 试算规格、400 行模块拆分及 3 个有界 OpenSpec 变更收束方案
---

# 03 — BizSim 商业决策工作台 UX/UI 蓝图与 3 变更收束方案

基于 `01-ux-audit-and-journey-frictions.md` 的实证诊断与 `02-dsh-advanced-primitives-and-host-gaps.md` 的 DSH 实源核验，本蓝图将 BizSim 升级为**「可视化、可溯源、可试算、且在多代理推演期现场可见的 DSH 原生商业决策工作台」**，并可直接承载交互原型验证与 `/goal` 自治落地。

> 交互式高保真体验原型（浅/深双色可切、含真实复杂商业案例、SVG 可视化、What-If 滑块与专家会议现场）：
> `candidates/decision-studio-prototype.html`（直接用浏览器打开体验）。

---

## §1 设计北极星与四条坚决不做红线

### 北极星（对齐 L4 真人 30 分钟 BP 实战体感）
1. **第一眼原生、零破版**：彻底清零 `SegmentedTabs` 滑块错位、`DshButton` 线框覆写、断令牌、套娃头部与 `Cases` 空盒，视觉质感 100% 达到 DSH 第一方水准（对齐 `ui-schedule`、`ui-deliverables`、`ui-plan`）。
2. **商业情报可视化与可触摸**：把后端已经算好的 `DECISION.json` + `basis.json` + `model.json` + `SCENARIOS.md` + `panel/verdicts/*.json` 变成高管一眼能扫、一手能试的决策界面（证据覆盖条 + 敏感性红线图 + 专家立场光谱与分歧卡 + 只读 What-If 试算 + 证据 `HoverCard`）。
3. **把多代理推演从“黑盒日志”变成“专家会议现场”**：通过 DSH `tool.call.toolview` 让 4 个角色子代理在对话流中自带身份、实时进度、立场结论与一键分屏下钻。
4. **冷启动到拍板的端到端顺滑**：空白 `Lead` 会话零摩擦启动模板 → 推演中现场可见 → 全屏 `Decision Studio` 读透后一键回 `Chat` 拍板 → `FINAL.md` 预览顶栏一键复制一页纸。

### 四条坚决不做红线
- ❌ 不修改 `vendor/dsh`；不引入任何第三方 runtime npm 依赖（零 ECharts/Tailwind/外链库）；
- ❌ 不占用已被宿主占用的 `sidebar.toggle.badge`，不默认接管全局 `.json` 文档预览器；
- ❌ 不增加任何绕过 `bsim` 的状态写入口，不在只读面造第二条 HITL 回答按钮（CHARTER §2/§6）；
- ❌ 不编造黑盒综合评分（如“85 分”），保持「证据覆盖 · 独立评审席位 · 独立验证」三段可核对口径。

---

## §2 目标信息架构（六大协同表面）

```mermaid
flowchart LR
  L["左栏 Cases 主从工作台 (main)"] -->|"打开 / 新建 Lead 会话"| C["对话主区 (Chat)"]
  Q["空白会话启动条 (input.dock)"] -->|"setDraft 预填模板"| C
  TV["四角色专家实时卡 (tool.call.toolview)"] -->|"查看子会话 / 产出"| P["右侧分屏预览 (subagentchat / documentpreview)"]
  C --> TV
  C -->|"顶栏胶囊 / 进度条 / 交付卡"| R["右侧精简驾驶舱 (BizSim: 简报 | 过程 | 设置)"]
  R -->|"证据 HoverCard / 分屏打开"| P
  P -->|"document.actions: 回到简报 / 复制一页纸"| R
  DS["全屏高管决策室 (conversation.view: 决策)"] -->|"openView('chat') / What-If 追问"| C
  DS -->|"点击证据 / 专家对话"| P
```

| 表面 | 定位与职责 | 核心跃升 |
|---|---|---|
| **1. 左栏 `案件`（`main: dsh-bizsim-cases`）** | 组合管理与决策待办看板 | 对齐 `ui-schedule`：未选案件时 960px 满宽居中（消灭 42% 空白）；**决策问题作主标题**、工作区名退为元标签；真胶囊筛选 + 原生 `Button`；选中案件右侧优雅展开只读简报预览。 |
| **2. 右栏 `BizSim`（`bizsim-cockpit`）** | 对话伴随的 **30 秒速览与控制栏** | 消除四层套娃头部 → 1 层紧凑顶栏 + 原生等宽 Grid `SegmentedTabs`（`简报 \| 过程 \| 设置`，滑块零错位）；`Brief` 紧凑呈现结论/护栏/证据条/关键点/反方/缺口/下一步；`not_ready` 说人话；`设置` 卡片化/`SegmentedControl` 化。 |
| **3. 全屏 `决策室`（`conversation.view: bizsim-decision`）** | 深度审阅、对比与试算的 **1120px 多栏宽屏工作台** | 解除 720px 单列纯文字桎梏：顶部 Hero + 护栏 + 证据覆盖条 → 敏感性龙卷风图 + **本地只读 What-If 试算器** → Base/Upside/Downside 情景对照表 → **专家评审团立场光谱 + 多席并排分歧卡** → 反方/红队双栏 + 缺口跟进表 → 底部一键 `openView('chat', '')` 回对话拍板。 |
| **4. 专家会议现场（`tool.call.toolview`）** | 让多代理推演过程在聊天流实时可见 | 接管 `analyst`/`critic`/`panelist`/`validator`：展示角色图标、任务简述、运行态微光/完成圆点、子会话快捷分屏入口与产出文件直达按钮。 |
| **5. 空白会话引导（`conversation.input.dock`）** | 解决冷启动认知断崖 | 仅空白 `lead` 会话且无案时渲染可收起 3 档启动卡（快速评审 / 压力测试 / 投委会决策评审），点击经 `inputActions.setDraft()` 填入结构化引导草稿；建案后无缝切换为阶段进度条。 |
| **6. 文档预览快捷条（`sidebar.right.tab.document.actions`）** | 交付后收口闭环 | 仅针对 `/runs/case-[^/]+/` 路径挂载：提供「回到简报」与 `FINAL.md` 专属「复制一页纸」按钮。 |

---

## §3 零破协议的只读数据投影扩展契约（`/bizsim/projection?detail=studio`）

为支撑 `Decision Studio` 的可视化、证据 `HoverCard` 与 What-If 只读试算，在宿主侧新增只读视图参数 **`GET /bizsim/projection?session=<id>&detail=studio`**（及 `?run=<path>&detail=studio`，复用现有 `projectionRoute`，**不新增 HTTP 路由、不改 `state.json`、不破坏现有默认投影和 `detail=process` 响应**）。

计划在 `packages/bizsim-pack/src/cockpit/` 下新增模块 `studio.mjs`，纯只读读取案件已有文件（全部经由 `caseFiles` + `document.mjs` / `readJsonObject` 含路径防逃逸与 `GrammarError` 降级，任何缺失或畸形文件均降级为空节 + `errors[]`，绝不 500）：

```json
{
  "schema": "bizsim-studio/1",
  "basis": {
    "counts": { "total": 18, "usable": 11, "conditional": 4, "missing": 2, "conflicting": 1 },
    "items": [
      {
        "id": "B-001", "role": "bp_number", "value": "600000", "unit": "EUR",
        "time_scope": "month 0", "materiality": "decision_critical",
        "status": "usable", "source_ref": "SRC-1", "route": ""
      }
    ],
    "truncated": false
  },
  "sources": [
    { "id": "SRC-1", "kind": "bp", "locator": "input/BP.md", "readiness": "evidence_ready", "sensitivity": "internal" }
  ],
  "model": {
    "derived": [
      {
        "metric_id": "M-RUNWAY", "formula_ref": "calc.runway.v1",
        "inputs": { "cash": "B-001", "monthly_burn": "B-008" },
        "output": 13.33, "unit": "months"
      }
    ],
    "numericBasis": { "B-001": 600000, "B-008": 45000 }
  },
  "scenarios": [
    { "scenario": "base", "outputs": "...", "delta": "0", "trigger": "...", "human_owner": "founder" }
  ],
  "verdicts": [
    {
      "lens": "cfo", "verdict": "conditional", "confidence": 4,
      "top_strengths": ["..."], "top_risks": ["..."],
      "must_answer": ["..."], "kill_criteria": ["..."],
      "basis_refs": ["B-001"], "dissent_note": "..."
    }
  ],
  "errors": []
}
```

**有界约束**：`basis.items` 上限 `60`、`sources` 上限 `40`、`scenarios` 上限 `12`、`verdicts` 上限 `12`（每项列表字段最多 `5` 条、单串 ≤ `240` 字）、`model.derived` 上限 `24`。懒加载策略与 `useProcess` 一致：仅在 `DecisionView` 挂载时按需请求，不在 2 秒轮询上增加额外负载（由 `workspaceFiles.changes` 与窗口 focus 同步刷新）。

---

## §4 纯令牌 SVG 可视化与 What-If 只读试算规格

1. **证据覆盖率堆叠条（Evidence Coverage Bar）**：
   - 紧凑水平分段条（8px 高、圆角、使用 `--dsw-alias-state-success-primary` / `warn-primary` / `error-primary` / `border-l3`），配文字图例与数字（严守 [cockpit-copy.md](../../../docs/architecture/cockpit-copy.md#L35-L37)“状态必有文字，颜色不单独表意”）。
2. **敏感性临界阈值图（Sensitivity Tornado / Threshold Bars）**：
   - 直接消费 `brief.change[]`（含 `variable`, `current`, `threshold`, `effect`, `unit`, `period`, `source`, `not_computed`）；
   - 按 `rank` 或 `|effect|` 排序绘水平影响条，标出当前值、临界阈值与 `B-*` 出处芯片；`not_computed` 条目改用虚线槽 + 文字说明原因，不捏造柱长。
3. **专家评审团立场光谱 + 并排分歧卡（Panel Spectrum & Verdict Matrix）**：
   - 顶部三段/五档立场分布条（支持 / 有条件 / 反对，绝不求平均分！）；
   - 下方多栏卡片展示每位专家的 `lens`、立场 `Tag`、1–5 置信度圆点、`top_strengths`、`top_risks`、`kill_criteria`、`dissent_note`，以及可选的「查看子会话」按钮。
4. **本地只读 What-If 试算器（What-If Lab）**：
   - 仅当 `studio.model.derived` 非空且至少有一个参数属于已注册的 5 个 `FORMULAS`（`calc.revenue.v1` / `calc.cac.v1` / `calc.ltv.v1` / `calc.runway.v1` / `calc.human_efficiency.v1`）时渲染；
   - 客户端纯函数模块 `what-if-calc.mjs` 与 `src/lib/calc.mjs` 公式完全同构（由单元测试交叉比对零漂移！）；
   - 每个数值 `B-*` 输入提供 ±50% 滑块 + 精确步进重置按钮，实时显示「基准值 → 试算值（Δ 变化）」并醒目标注 **「本地只读试算 · 未写入案件」**；
   - 提供「带参数回对话追问」按钮：生成中文/英文结构化追问文本写入 `inputActions.setDraft()` 并调用 `openView('chat', '')`（不自动发送）。
5. **证据溯源 `HoverCard`（`B-*` / `D-*` / `SRC-*`）**：
   - 简报与决策室中所有 `B-*` / `SRC-*` 引用渲染为可聚焦交互芯片，经 `DshHoverCard` + `HoverCardGroup` 在悬停或聚焦时展示该假设的 `value + unit + time_scope + status + materiality + source_ref`，点击直接调用 `openDocument` 在右侧分屏打开 `basis/BASIS.md`。

---

## §5 客户端模块预算（≤ 400 行）与目录拆分规划

严格满足 `tests/contracts/client-modules.spec.mjs`（每文件 ≤ 400 行 + 登记于 `src/client/README.md`）与 `cockpit-client.spec.mjs`（双语键 100% 对等 + 仅白名单文件允许 CJK）：

| 新增 / 调整模块 | 预计行数 | 职责 |
|---|---|---|
| `studio.mjs`（计划新增于 `src/cockpit/`） | ~220 | 构建只读 `bizsim-studio/1` 投影（`basis`/`sources`/`model`/`scenarios`/`verdicts`） |
| `studio-styles.mjs`（计划新增于 `src/client/`） | ~180 | Decision Studio 多栏布局、SVG 图表、What-If 试算区、专家卡片、启动引导条的纯令牌 CSS（并入 `injectSurfaceStyles`） |
| `studio-store.mjs`（计划新增于 `src/client/`） | ~95 | 懒加载 `useStudio(key)` Hook（复用 `async-guard.mjs` 最新胜出与 `onStoreReset` 清理，不胀爆 394 行的 `store.mjs`） |
| `what-if-calc.mjs`（计划新增于 `src/client/`） | ~90 | 与 `src/lib/calc.mjs` 同构的纯前端只读计算函数（单测强校验两处 `FORMULAS` 100% 同结果） |
| `charts.mjs`（计划新增于 `src/client/surfaces/`） | ~240 | 证据覆盖率堆叠条、敏感性临界阈值图、专家立场光谱、证据 `HoverCard` 芯片 |
| `decision-studio.mjs`（计划新增于 `src/client/surfaces/`） | ~320 | 新版宽屏 `DecisionView` / `decisionDocument`（含 `criteria`、放行条件、情景矩阵、专家对比卡、What-If 试算与 `openView('chat')` 联动） |
| `tool-views.mjs`（计划新增于 `src/client/surfaces/`） | ~210 | `tool.call.toolview` 四角色专家会议现场实时卡片（`analyst`/`critic`/`panelist`/`validator`） |
| `quickstart.mjs`（计划新增于 `src/client/surfaces/`） | ~130 | 空白 `Lead` 会话的 `conversation.input.dock` 3 场景启动引导条（调用 `inputActions.setDraft`） |
| `doc-actions.mjs`（计划新增于 `src/client/surfaces/`） | ~110 | `sidebar.right.tab.document.actions` 案件文档预览顶栏快捷条（回到简报 + 复制一页纸） |
| `src/client/surfaces/brief.mjs`（瘦身） | ~220 | 仅保留右侧紧凑 `Brief` + `briefDocument` + 人话版 `briefNotReady` |
| `src/client/surfaces/cases.mjs`（精炼） | ~310 | 对齐 `ui-schedule` 的条件分栏 Master-Detail、决策问题主标题、原生 `Button` 与胶囊筛选 |
| `src/client/surfaces/settings.mjs`（升级） | ~240 | `SegmentedControl` / 卡片式选择组 + 去掉裸 `<button>` 与 `.bsim-button` 覆写 |
| `src/client/dictionaries-zh.mjs` / `-en.mjs` | ≤ 390 | 新增文案严格精简至 ≤ 85 键保持单文件 ≤ 400 行；若未来再扩展则同步把 `cockpit-client.spec.mjs:607` 白名单扩为 `dictionaries-zh*.mjs` |

---

## §6 已定案的 5 项设计分叉决议（供 `/goal` 自主执行，无需中途反复确认）

| 分叉项 | 定案决议 | 核心依据 |
|---|---|---|
| **1. `SegmentedTabs` 窄栏折行 vs 滑块错位** | 恢复 DSH 原生 `display: grid` 等宽布局，通过短标签（`简报/过程/设置`、`Brief/Process/Settings`）+ 紧缩水平 padding 解决窄栏单行问题，同步更新 `cockpit-shell.spec.mjs` 断言 | 彻底根治滑块飘移，100% 尊重 `SegmentedTabs.tsx` 设计契约 |
| **2. `Cases` 未选案件时右侧布局** | 未选中案件时不渲染右侧 42% 空白预览区，列表居中 960px 满宽呈现；点选任一案件后平滑展开右侧预览栏（对齐 `ui-schedule`） | 消除巨型视觉空洞，兼顾宽屏扫描效率与选中预览 |
| **3. 结构化 JSON 视图载体选择** | 不占全局 `.json` 默认 `documentPreviews`（避免劫持普通 JSON 文件）；结构化视图通过 `detail=studio` 内嵌进 `Decision Studio`，原文件预览保留走原生 `ui-sidebar-documentpreview` + `document.actions` | 零侵入礼貌客人原则，同时让高管在单一宽屏界面读透全案 |
| **4. What-If 试算与对话联动边界** | 纯客户端只读计算，显式标注「本地只读试算 · 未写入案件」；点击「带参数回对话追问」只填 `setDraft()` + `openView('chat', '')`，绝不自动提交 | 100% 遵守 CHARTER §2（`bsim` 唯一写者）与 §6（人保留发送与决策权） |
| **5. 空白会话引导展示范围** | 仅在 `summary.blank === true` + 无绑定案件 + `agentPreset === 'lead'` + 草稿为空时在 `conversation.input.dock` 展示可关闭启动条；普通会话 `return null` | 既解决 BizSim 首屏冷启动空白感，又不污染共享 profile 的普通 DSH 会话 |

---

## §7 三个有界 OpenSpec 变更收束规划（均归属 `cockpit`，严守 `N ≤ 3`）

按 [issues-to-openspec.md](../../../openspec/methods/issues-to-openspec.md) 与 D49（每变更 ≤ 2 capability、≤ 4 条 A+M requirement、`class: contract`），严格按独立落地与验收边界拆分为 **3 个串行变更**：

| 顺序与 Change ID | 核心目标与边界 | 涉及主要文件 | 独立验收闭环 |
|---|---|---|---|
| **1/3 `cockpit-native-polish-and-cases-ia`** | 彻底清除 Round 1 的 7 项视觉/组件破损：恢复原生 Grid `SegmentedTabs` + 短标签去错位；剥离 `DshButton` 上的 `.bsim-button` 覆写；清理 3 个断/错令牌；合并右栏四层套娃头部为单层；重构 `Cases` 对齐 `ui-schedule`（决策问题主标题 + 未选满宽居中）；`not_ready` 人话化 + 折叠技术缺口；`推演设置` 升级卡片/`SegmentedControl` 选择。 | `shell.mjs`, `style.mjs`, `dsh-primitives.mjs`, `cockpit-hub.mjs`, `brief.mjs`, `cases.mjs`, `process.mjs`, `settings.mjs`, `ambient.mjs`, `dictionaries-*.mjs`, `cockpit-shell.spec.mjs` | 无新增协议/后端改动；浅/深双色实机截图核验滑块完全对齐、原生按钮质感、Cases 无 42% 空白、右栏无双头；`pnpm test && pnpm verify` 全绿。 |
| **2/3 `cockpit-decision-studio-and-visuals`** | 上线只读 `detail=studio` 投影 + 宽屏多栏 **Decision Studio** + 纯令牌 SVG 商业可视化（证据覆盖条、敏感性临界阈值图、专家立场光谱与完整分歧卡、`criteria` 与放行条件）+ `B-*`/`SRC-*` 证据 `HoverCard` + 只读 **What-If 试算器**（与 `calc.mjs` 同构校验）+ `openView('chat', '')` 回对话拍板/追问联动。 | `studio.mjs`（`src/cockpit/` 新增）, `routes.mjs`, `studio-store.mjs`, `studio-styles.mjs`, `what-if-calc.mjs`, `surfaces/charts.mjs`, `surfaces/decision-studio.mjs`, `surfaces/brief.mjs`, `dsh-primitives.mjs`, `dictionaries-*.mjs` | 真实复杂商业案例（多假设/多情景/多专家分歧）下浅/深双色实机截图与 What-If 数值同构单测；无模型降级/畸形文件健壮性测试；全仓门禁全绿。 |
| **3/3 `cockpit-live-expert-room-and-onboarding`** | 激活 DSH 三项高阶原生交互：`tool.call.toolview` 接管 `analyst`/`critic`/`panelist`/`validator` 打造「专家会议现场实时卡片」（含子会话分屏直达与产出链接）；`conversation.input.dock` 空白 `Lead` 会话 3 场景启动引导条（`inputActions.setDraft`）；`sidebar.right.tab.document.actions` 为案件文档预览顶栏提供「回到简报」与 `FINAL.md`「复制一页纸」；H1/H2 待决时右栏护栏/反方联动高亮。 | `surfaces/tool-views.mjs`, `surfaces/quickstart.mjs`, `surfaces/doc-actions.mjs`, `surfaces/ambient.mjs`, `registration.mjs`, `dictionaries-*.mjs`, `src/client/README.md` | 覆盖非 BizSim 普通会话 100% 静默回归测试 + 工具卡片 3 阶段（`preparing/start/result` + `isError`）契约测试 + 空白 `Lead` 会话与 `FINAL.md` 预览顶栏实机取证；全仓门禁全绿后与本 Issue 同步关单归档。 |
