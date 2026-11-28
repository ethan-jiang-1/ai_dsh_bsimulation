---
topic: bizsim-decision-workbench-ux
intent: 实证盘点 Round 1 改造后的七大视觉/组件硬伤、后端商业数据闲置缺口、端到端四时刻体验断层与 400 行工程预算现状
---

# 01 — 当前 BizSim UX/UI 深度实证诊断与用户旅程摩擦地图

本材料所有缺陷、文件行号与模块行数均直接核对自 `HEAD`（`packages/bizsim-pack` v0.5.6）真实源码与 `runtime/e2e/` 实机渲染截图。

---

## §1 为什么 Round 1（2026-11-26）只算“接线完成”，尚未真正解决体验问题？

上一轮研究（`_backlog/_archive/research/2026-11-26-dsh-native-ux-ui/`）与 3 个 OpenSpec 变更（`cockpit-native-visual-foundation`、`cockpit-native-ia-and-cases-hub`、`cockpit-ambient-and-live-sync`）完成了重要的**骨架迁徙**：
- 把 4 个零散右栏 Tab 收拢为单一 `bizsim-cockpit`（恢复了 Start 页副标题）；
- 把 `Cases` 搬进了左栏全宽 `main` 面板；
- 接通了 `openResource` 原生分屏文档预览、5 个对话感知槽位、`/bizsim` & `/pace` 与 `workspaceFiles.changes` 事件刷新；
- 通过三轮审计修掉了 29 个边界缺陷（`BUG-281`..`BUG-309`）。

但退后一步从**真实商业决策者（CEO / 战略负责人 / 投资人）拿一份真实 BP 使用 30 分钟**的视角审视，Round 1 本质上是**「把原有的只读文本表单搬进更多 DSH 槽位」**，没有完成三件事：
1. **组件与视觉仍有肉眼可见的“假原生”破损**（多处用旧 `.bsim-*` CSS 覆写打碎了 DSH `ui-primitives` 原生行为）；
2. **后端高价值的商业结构化资产仍被拍扁成干瘪纯文本**（零可视化、零试算、零证据悬停溯源、全屏 `Decision` 甚至比窄栏 `Brief` 更粗糙）；
3. **端到端最关键的三个时刻（首屏冷启动、3–8 分钟多代理推演等待期、H1/H2 决策拍板期）仍然割裂**。同时 [evaluation.md](../../../docs/engineering/evaluation.md#L22) 的 **L4 真人端到端验收面（T-023）至今未收口**。

---

## §2 七大实图 + 实源可见硬伤台账

| # | 破损现象（实机截图证据） | 精确源码根因 | 影响与修复方向 |
|---|---|---|---|
| **D1** | **`SegmentedTabs` 白色选中滑块飘移到右侧空白区**（实图：`runtime/e2e/journey-r3/J10-process-narration.png`、`J13-settings-write.png`、`J1-boot-and-tabs.png`） | `packages/bizsim-pack/src/client/shell.mjs:173-176` 为修窄栏折行强行覆写 `.bsim-segmented [role="tablist"] { display: flex; overflow-x: auto; flex-wrap: nowrap }` 与 `[role="tab"] { flex-shrink: 0 }`；而 DSH 原生 `SegmentedTabs.tsx:53-63` 依靠 `display: grid; grid-template-columns: repeat(N, minmax(0, 1fr))` 与 `width: calc((100% - 8px) / N); transform: translateX(selectedIndex * 100%)` 定位滑块。该破损覆写还被 `tests/contracts/cockpit-shell.spec.mjs:58-70` 锁死。 | 恢复原生 `display: grid` 等宽布局，保持滑块 100% 对齐；窄栏通过短标签（`简报 / 过程 / 设置`、`Brief / Process / Settings`）+ 紧凑 `padding: 0 6px; font-size: 13px` 保证 260px 分屏下单行无折行，并同步更新 `cockpit-shell.spec.mjs`。 |
| **D2** | **原生 `DshButton` 被 `.bsim-button` 打回生硬细框线**（实图：`runtime/e2e/shot-r3-cases.png` 的「新建会话 / 刷新 / 打开」、`J1`/`J5` 的「打开简报 / 收起进度 / 设置 · 自动」） | `surfaces/cases.mjs:70-80,221-245`、`surfaces/ambient.mjs:146-210`、`surfaces/settings.mjs:170-203`、`surfaces/process.mjs:221-227`、`primitives.mjs:82-89` 在调用 `DshButton` 时仍叠传 `className: 'bsim-button'` / `'bsim-button--primary'`，覆盖了 DSH `Button.module.css:36-61` 的实心主色填充（`--dsw-alias-button-primary-fill`）与无边框 `ghost` 质感；`settings.mjs:178-203` 甚至混用裸 `<button>`。 | 调用 `DshButton` 时彻底移除 `.bsim-button` / `.bsim-button--primary`（降级分支已由 `dsh-primitives.mjs:55-59` 自己加回）；主 CTA 使用原生 `variant="primary"`，次级操作使用原生 `variant="ghost"` / `"outline"`。 |
| **D3** | **3 处断令牌 / 错令牌仍在生产样式中生效**（实图：`shot-r3-cases.png` 筛选胶囊呈硬方框） | ① `shell.mjs:188` `.bsim-filter-pill` 用了不存在的 `--dsw-radius-full`（`ui-theme/src/styles/base.css:18-23` 只有 `xs/sm/md/lg/xl/panel`，无 `full`），回退 `0px` 直角方框；<br>② `shell.mjs:197,211` 把 `box-shadow` 令牌 `--dsw-elevation-panel` 误写进 `background:` 并叠 `0.5px border`（违背 `vendor/dsh/docs/web-styling.md:25-26`）；<br>③ `style.mjs:5` 引用不存在的 `--dsw-alias-fg`。 | 胶囊统一 `border-radius: 999px; corner-shape: round;`；浮层用原生 `MenuSurface` 材质不覆写 `background` 且设 `border: 0`；清理 `--dsw-alias-fg` 为 `--dsw-alias-label-primary`。 |
| **D4** | **右侧栏“四层套娃头部”浪费 ~155px 首屏高度**（实图：`J1`、`J3`、`J10`、`05-stress-brief-full.png` 中标题被挤裁为 `决...`） | `CockpitHub`（`surfaces/cockpit-hub.mjs:65-72`）渲染了第一层 `SurfaceHeader`（`BizSim 简报`）+ `SegmentedTabs`，随后嵌入的 `Brief` / `ProcessTab` 各自又在 `embedded: true` 分支里再渲染一层完整 `SurfaceHeader`（`surfaces/brief.mjs:129-139`、`surfaces/process.mjs:68-78`）。 | 合并为**单层紧凑顶栏**：顶部只留 1 个高信息密度标题栏（案件名 + 等级 + 就绪度徽标 + 相对更新时间），紧接单行 `SegmentedTabs`（`简报 | 过程 | 设置`），嵌入式子页不再重复绘制顶栏，立省 ~55px 首屏高度。 |
| **D5** | **`Cases` 主从页层级倒置 + 未选时右侧 42% 巨型空框**（实图：`runtime/e2e/shot-r3-cases.png`、`wave2d/01-0ws-cases-before-pick.png`） | ① `surfaces/cases.mjs:57-59` 把 `workspace.title` 放作最醒目加粗标题（同一项目下 9 个案件全部显示相同的 `project`），真正的决策问题沦为小号次级文本；<br>② `shell.mjs:181` 无论是否选中案件都固定渲染两栏 `grid-template-columns: minmax(0, 1fr) minmax(280px, 42%)`，右侧常驻巨型灰框。对比 DSH 官方 `ui-schedule/TaskManagerPage.tsx:100-210`（未选时居中 960px 满宽列表，选中时右侧顺滑滑出详情栏），质感差距悬殊。 | 对齐 `ui-schedule`：未选中案件时不占右侧 42% 空白，列表居中 960px 舒展呈现；点选案件后展开右侧预览栏；卡片改以**决策问题**为 14px 粗体主标题，工作区名与 `slug` 退居紧凑元信息行；筛选条改用无边框柔底胶囊；空状态改为结构化三步引导卡。 |
| **D6** | **`not_ready` 直接向高管吐出原始 JSON Schema 字段路径**（实图：`runtime/e2e/audit-r2/wave2a/05-stress-decision-960-dark.png`、`05-stress-brief-full.png`） | `surfaces/brief.mjs:35-38` 直接将 `missing.map(item => item.field).join(', ')` 拼入正文，产生诸如 `还缺 schema, criteria, provenance, call.reversibility, change[0].effect_kind, gaps[0].route_kind...` 的开发者调试输出。 | 主文案用业务语言告知当前所处推演阶段与下一步产出（如「正在完成基准与情景建模，评审后生成决策简报」），仅将字段级缺失清单折叠进 `DisclosureRow`「技术明细」。 |
| **D7** | **`推演设置` 是 3 坨原生 HTML `<input type="radio">`**（实图：`runtime/e2e/journey-r3/J13-settings-write.png`） | `surfaces/settings.mjs:45-54` 仍使用裸 `<input type="radio">` 纵向堆叠，未复用 DSH `SegmentedControl` / 卡片式选项，也未直观对比不同档位背后的角色配置与深度差异。 | 升级为紧凑的卡片式选择组 / DSH `SegmentedControl`（带每档位一句话深度说明，如「Lead + 分析师」「+ 红队 + 专家团」「+ 候选 + 独立验证」），保留完整 `custom` 文本校验与键盘无障碍。 |

---

## §3 后端已有结构化商业资产 vs 当前前端展示缺口矩阵

BizSim 协议与门禁已经强制沉淀了极高质量的机器可读商业数据，**无需改写 `state.json` 或新增写入路径**，但当前 `projection.mjs` 与 `src/client/` 几乎没有把它们释放给用户：

| 盘上已有真实文件（只读） | 已有高价值结构化字段 | 当前 `projection.mjs` / `process.mjs` 投影情况 | 当前 UI 展示缺口 |
|---|---|---|---|
| `assessment/DECISION.json` | `call`、**`criteria`（`used[]`, `risk_posture`, `opposite_branch`）**、`crux[]`（含 `formula_ref`, `inputs[]`, `falsifier`, `refs[]`）、`change[]`（含 `rank`, `current`, `threshold`, `effect`, `effect_kind`, `unit`, `period`, `source`）、`against`（`dissent[]` + `red_team[]`）、`gaps[]`（含 `critical`, `impact`, `route`, `route_kind`, `owner`, `due`）、**`instrument`（`inputs`, `analysis`, `panel`, `validation.conditions[]`, `not_done`）**、`ask` | `projection.mjs` 整对象返回了 `brief`，但前端漏掉了关键字段 | ① **`criteria` 整节未渲染**（高管看不到本次判断基于什么决策准则和反向分支）；<br>② **`instrument.validation.conditions`（放行前置条件与严重度）未渲染**；<br>③ 全屏 `DecisionView`（`brief.mjs:324-352`）反倒把 `crux`、`gaps`、`instrument` 压成纯拼接段落，且锁死在 720px 单列纯文本中，完全没有可视化敏感性对比。 |
| `basis/basis.json` + `basis/sources.json` | 每条 `B-*` 的 `role`, `source_ref`, `value_kind`, `value`, `unit`, `time_scope`, `materiality`, `use_mode`, `status`, `confidence`, `route_or_revisit`, `frame_ref`；每条 `SRC-*` 的 `kind`, `locator`, `readiness`, `sensitivity` | 仅统计了 `usable/conditional/missing/conflicting` 四个总数和 `source_id` 列表 | 简报中所有 `B-001` / `SRC-1` 引用都是死文字，**无法悬停查看数值/单位/来源/可信状态**；无可视化证据覆盖率堆叠条，无法一眼分辨哪些 `decision_critical` 假设仍是 `conditional` 或 `missing`。 |
| `scenarios/model.json` + `scenarios/SCENARIOS.md` | `model.json` 含 `derived[]`（`metric_id`, `formula_ref` 如 `calc.runway.v1` / `calc.revenue.v1` / `calc.cac.v1` / `calc.ltv.v1` / `calc.human_efficiency.v1`, `inputs: { param -> B-* }`, `output`）；`SCENARIOS.md` 含 `## Driver Tree`、`## Derived Metrics`、`## Scenario Matrix`（`base/upside/downside`, `trigger`, `human_owner`） | **完全未投影**（仅检查文件存在性 `step: 'scenario'`） | 高管**在 UI 里看不到 Base / Upside / Downside 情景对照表**，也无法基于确定性公式做只读 What-If 滑块试算来直观感受敏感性。 |
| `panel/verdicts/*.json` | `lens`, `verdict`, `confidence` (1–5), **`top_strengths[]`, `top_risks[]`, `must_answer[]`, `kill_criteria[]`, `basis_refs[]`**, `dissent_note` | `process.mjs:125-131` 仅投影了 `lens/verdict/confidence/dissent` 及 `risks` 计数，丢弃了全部 `top_strengths` / `top_risks` / `must_answer` / `kill_criteria` | 专家评审团是 BizSim 最打动高管的差异化亮点，但目前只显示一行字（`CFO [有条件] 3/5`），**看不见各专家的核心支持点、风险点、必答问题与击穿条件**，也无直观立场分布光谱。 |
| `decisions/DECISIONS.md` + `frame/GOAL.md` | `DEC-*` 决策账本（类型、选项、归属、时间、备注）；`SM-*`/`FC-*`/`DP-*` 与 `Run posture` | `process.mjs` 仅展示扁平单行列表 | 缺少在 H1/H2 拍板时刻把「历史已拍板决策 + 未满足放行条件 + 反方最硬质疑」收拢成清晰决策上下文的能力。 |

---

## §4 端到端用户旅程四大体验断层（以真实商业决策者视角）

1. **时刻 1 — 首屏冷启动（前 60 秒）**：
   - 打开 `dsh --profile bizsim` 新建会话，居中仍是「探索未至之境 · 描述你想要构建的内容，/ 调用指令，@ 文件或对话」（纯编程语义）；Preset 下拉菜单混排 9 个预设（含 4 个内部子代理预设，见 `runtime/e2e/audit-r3/wave2/01-preset-dropdown-zh.png`）；
   - 空白会话没有任何「怎么开始商业推演」的脚手架提示或一键模板，首次使用者容易直接发一句模糊问题而非贴入 BP + 决策问题。
2. **时刻 2 — 多代理推演期（等待的 3–8 分钟）**：
   - Lead 调度 `analyst` ×2–3、`critic`、`panelist` ×3–5、`validator` 时，对话流里呈现的是通用/未注册工具折叠行（`Tool call · analyst`、`Tool call · panelist`）加大量 `bash`（`./bin/bsim ...`）噪音；
   - 输入框上方的 `CaseProgressDock` 只展示 5 个极简圆点（`基准 · 情景 · 评估 · 评审 · 验证`），无法看到**此刻哪位专家正在推演、哪位已完成并给出了什么立场**；子代理入口缩在 `Process` 子页最底部。
3. **时刻 3 — 拍板与深读时刻（最核心的 5 分钟）**：
   - H1（路线选择）/ H2（采纳决定）发生时，选项交互在左栏 `ui-user-questions`，简报数据在右栏窄抽屉或全屏 `Decision` 页签；
   - 处于全屏 `Decision` 页签阅读完反方与敏感性表后，底部只写着「在对话里回答；这里不回答问题」，没有「回到对话拍板」的直达动作（实际上 DSH `ConvViewOwnerProps.openView('chat', '')` 原生支持从 `Decision` 页签一键切回 `Chat`！）。
4. **时刻 4 — 交付后收口与多案复访**：
   - `FINAL.md` 通过 `openResource` 打开后，预览顶栏只有 DSH 通用控件，没有「复制一页纸高管摘要」「回到 BizSim 简报」等业务收口动作；
   - `Cases` 看板缺少直观显示各案件「推荐结论徽标 / 关键缺口数 / 下一步需你拍板类型」的高管扫描信息密度。

---

## §5 必须严守的工程与模块预算现实（指导后续方案拆分）

实测当前 `packages/bizsim-pack/src/client/` 行数（`tests/contracts/client-modules.spec.mjs:83` 强制**单文件 ≤ 400 行**，且必须在 `src/client/README.md` 登记；`rolldown` 自动打包，已无手工 `ORDER` 数组）：

| 文件 | 当前行数 | 剩余预算 | 规划含义 |
|---|---|---|---|
| `src/client/store.mjs` | **394** | 6 行 | 不可继续往里堆代码；新增 `studio` 投影拉取需拆独立小模块（如 `studio-store.mjs`）或精简公共工具 |
| `src/client/settings.mjs` | **388** | 12 行 | 保持冻结，不再膨胀 |
| `src/client/surfaces/cases.mjs` | **379** | 21 行 | 重构时拆出 `surfaces/cases-card.mjs` 或精简样式类 |
| `src/client/surfaces/actions.mjs` | **372** | 28 行 | 保持稳定 |
| `src/client/surfaces/brief.mjs` | **368** | 32 行 | **必须拆离全屏 `DecisionView` 到独立模块 `surfaces/decision-studio.mjs` + `surfaces/charts.mjs` + `surfaces/what-if.mjs`** |
| `src/client/dictionaries-zh.mjs` | **305** | 95 行 | **关键硬约束**：`tests/contracts/cockpit-client.spec.mjs:607` 当前只豁免 `rel === 'dictionaries-zh.mjs'` 含 CJK 字符！新增文案若控制在 ≤ 90 个键内可直接留在单文件；若超过 400 行，须在对应变更中将白名单显式扩展为 `/^dictionaries-zh(?:-[a-z-]+)?\.mjs$/` 并保持双语键 100% 对等 |
| `src/client/surfaces/ambient.mjs` | **291** | 109 行 | 空白会话引导条与文档工具条单独建 `surfaces/quickstart.mjs`、`surfaces/tool-views.mjs`、`surfaces/doc-actions.mjs` |
| `src/client/shell.mjs` | **226** | 174 行 | 视觉样式扩展拆出独立 CSS 常量模块 `studio-styles.mjs`，确保 `shell.mjs` 远低于 400 行 |
