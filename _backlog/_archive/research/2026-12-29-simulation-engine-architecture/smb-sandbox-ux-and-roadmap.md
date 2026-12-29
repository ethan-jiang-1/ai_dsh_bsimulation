---
topic: 2026-12-29-simulation-engine-architecture
intent: 针对截图暴露的两块薄弱界面（推演设置、推演原理与示例）及案中决策台/对话卡片，提出基于 DSH 公开槽位与零依赖视觉原语的亲民突破方案，并给出分期实施路线图与待 Review 决策清单。
---

# UX v10：面向国内中小老板的亲民沙盘表达、版本变迁与分期路线图

> **核心目标**：承接主干已落地的 **UX v9**，正式推进至 **UX v10（多引擎沙盘时代）**——让一个不懂金融术语、第一次打开插件的中国中小老板，在 **10 秒内直观感受到**：“这不是大模型瞎编几段建议，而是按真账本、真公式、真红线给我算生死的商业沙盘”。

---

## 0. UI/UX 版本变迁脉络（严守连续演进、不丢历史定论）

| 版本 | 日期与归档锚点 | 解决的核心体验问题 | 留下的硬资产与本轮继承点 |
|---|---|---|---|
| **UX v1–v6** | 2026-10 ~ 12-04（`dsh-native-ux-ui` · `decision-workbench-ux` · `guided-intake-ux`） | 从纯侧栏工程表单跃迁为 DSH 原生只读 `Decision Brief` + 全宽 `Decision Studio`（What-If 滑块、龙卷风图）+ 多格式幕僚接待入库 | 只读驾驶舱 `R-037`、不动原生 composer `R-038`、双语词典 `CHARTER §10` |
| **UX v7** | 2026-12-06（`entry-ux-and-zero-workspace-friction`） | 消除普通商业用户的「工作区/预设/权限」首屏摩擦，做到极净入口与一键体验 | 默认业务工作区、零选择 Lead 预设（`R-059`）、Hero 轻入口 |
| **UX v8** | 2026-12-06 ~ 12-09（`zero-confusion-decision-desk-ux-v8` · `kickoff-roadmap-ux`） | 全旅程零困惑决策台（精简对话工作细节、先交底再动手、五段白话路标） | `transcriptView: compact`、五段旅程与「需要你」标注 |
| **UX v9** | 2026-12-15 ~ 12-29（`decision-desk-middle-states-ux` · `first-run-trust-and-brand-ux` IA-1 · `full-ui-ux-surface-scan`） | 中间态诚实可恢复 + 指南针品牌识别 + 极净主台 + 左下角「推演原理与示例」独立页（咖啡店单样例）+ 12-29 全界面 16 项缺陷体检清零 | IA-1 导航骨架、打包样例 `specimens/cafe-payback`、`ui-sweep` 扫描防线 |
| **➡️ UX v10（本轮）** | 2026-12-29（`simulation-engine-architecture`） | **破除“沙盘藏太深 + 引擎黑盒 + 样例单薄 + 少数据问跑老板”**：升级为 **5 大生意互动沙盘体验台** + 显性化「推演设置」引擎卡 + 案中 `tool.call.toolview` 程序验算回执卡 + 三层可控边界 + 少数据口袋账单问数与倒推保本 | **完整保留 v9 IA-1 极净主台与左下角独立页位置**，把内容升级为真可拉滑块、真可挑衅试算的多引擎沙盘体系 |

---

## 1. 现状诊断（对照现有 UX v9 两张截图的根因）

1. **截图 1「推演设置」（`settings.tsx`）**：只有「档位 / 证据 / 交付」三组抽象选项，完全看不到 BizSim 挂了哪些推演引擎，也无法显性指定或体验——引擎在用户眼里是黑盒。
2. **截图 2「推演原理与示例」（`guide.tsx`）**：
   - 偏说教的静态三栏文字块（输入/检查/输出），需要点按钮才进静态咖啡店样本；
   - 底角甚至挂着过时的“不包含多期现金流”免责声明；
   - 代码层面 **服务端 `src/cockpit/specimen.ts:146`（硬编码 `derived.length === 0` 报 400）与客户端 `src/client/contract/specimen-store.ts:38`（硬编码 `extractWhatIfDrivers`）双端堵死**了非 `what-if` 样例在体验台的展示。
3. **案中体验断层**：真正有说服力的 `WhatIfLab` / `CashflowLab` 被藏在跑完案子后的深层 Decision Tab 里；对话流里的 `bizsim_calc` 工具卡片只给冷冰冰的纯文本，没把“程序已验算的红绿生死线”亮出来。

---

## 2. 四大界面突破设计（全量基于 DSH 公开槽位 + 零外部依赖）

严守 `R-003`（零运行时 npm 依赖）、`R-037`（驾驶舱严格只读，滑块纯内存试算）、`R-038`（不动原生 composer）、`R-042`（纯 `--dsw-*` token）、`CHARTER §10`（中英双语键 100% 对齐）。

### 突破一：「推演原理与示例」升级为「5 大生意沙盘体验台」（`main[bizsim-guide]`）
- **后端与 Layer-0 支撑**：新增只读 `GET /bizsim/specimens`；用共享同构 `hasStudioModelData(studio)`（经 L0 `src/client/contract/` 暴露，严格遵守 `verify-client-domain-graph`）同步修复 `src/cockpit/specimen.ts:146` 与 `src/client/contract/specimen-store.ts:38`。
- **内置 5 份过全量 14 道门禁（`SPECIMEN_GATES`）的中国中小老板真实样例**（严格零仓内路径反引号，过 `packedDocProblems`）：
  1. `cafe-payback`（`what-if`）—— **社区咖啡店**：一天卖多少杯才保本？14 个月能回本吗？
  2. `chain-expansion-cashflow`（`multi-period-cashflow`）—— **3 店扩 10 店**：为什么账面盈利，却在第 5 个月资金链断流？
  3. `douyin-apparel-funnel`（`funnel-cohort`）—— **抖音女装投流**：表面 ROAS 2.43，为何 42% 退货率让首单直亏 -¥3.6万、真实净 CAC 飙至 ¥141？
  4. `seasonal-goods-inventory`（`inventory-working-capital`）—— **冬季旺季备货**：30% 预付 + MOQ + 少卖三成，压死多少流动资金？
  5. `meituan-promo-mix`（`pricing-channel-mix`）—— **餐饮美团 75 折团购**：18% 抽佣 + 45% 老客转团购，新客销量必须暴涨 **+78.6%** 才保平！
- **首屏 10 秒说服力交互布局**：
  ```text
  ┌─────────────────────────────────────────────────────────────────────────┐
  │ 选一种生意，现场拉滑块算生死账（纯程序验算 · 拖滑块实时重算，不瞎编数字）     │
  │ [单店保本] [扩店现金流] [● 抖音投流复购] [旺季备货压款] [团购促销抽佣]     │
  ├─────────────────────────────────────────────────────────────────────────┤
  │  ⚡ 抖音女装投流：表面 ROAS 2.43，扣完 42% 退货首单实亏 -¥3.6万 [⚡一键挑衅]│
  │ ┌─────────────────────────┐  ┌────────────────────────────────────────┐ │
  │ │ 真实净CAC   净ROAS  回本 │  │  [SVG 瀑布图：表面GMV -> 退货 -> 货本 -> │ │
  │ │ ¥141 ↑     1.41   未回本 │  │   扣点+退损 -> 投流 -> 首单真净利]      │ │
  │ └─────────────────────────┘  └────────────────────────────────────────┘ │
  │  [退货率 ────●── 42%]  [毛CAC ──●──── ¥82]  [每净客复购 ───●─── 0.25单] │
  │  [重置基准]   [展开完整证据与专家分歧报告 ▼]   [用这套沙盘算我的生意 →]   │
  └─────────────────────────────────────────────────────────────────────────┘
  ```
  - **杀手交互「一键挑衅试算」**：每个样例配一个最戳老板痛点的一键压力按钮（如“退货涨到 50%”、“50% 老客改买团购券”、“旺季少卖 30%”），点一下滑块实时移动、红线翻红、结论 `<16ms` 刷新——彻底替代说教式三栏静态文案，并正式退役“不包含多期现金流”的过时文案。
  - **底部保留 4 步老板语言流程图**：`① 抠数字找缺口 → ② 选对沙盘跑红线 → ③ 红队专家找茬 → ④ 带条件的拍板卡`（不露内部 gate/PEV 术语）。

### 突破二：「推演设置」显性化引擎目录 + 快捷切换（`SettingsTab` + `conversation.input.left` + `settings.section`）
- **后端支撑**：新增只读 `GET /bizsim/methods`（直读 `ctx.bizsim.listMethods()`，浏览器零硬编码引擎列表）。
- **`SettingsTab` 新增「测算引擎」区块**（位于档位下方、证据/交付上方）：
  - 首选通栏卡片：**「智能自动匹配（推荐）」**——“读完材料自动挑最贴合的沙盘，整理完依据后、开算前向你确认，可随时改选”。
  - 下方 5 张紧凑引擎卡（2 列网格，附轻量化 inline SVG 图标）：展示**白话标题 + 老板问题 + 3 个核心生死指标标签 + 「试玩真账 ↗」按钮**（直达体验台对应样例）。
- **输入框左侧轻条（`conversation.input.left`）**：维持 DSH 原生输入框不动（`R-038`），将 `SettingsEntry` 升级为 `稳健 · 智能引擎 ▾`，下拉菜单支持一键切档位与引擎。
- **DSH 系统设置增量注册（`settings.section`，`scope: 'root'`）**：经实测 `ui-settings.config.enabled: false` 仅隐藏开发者设置页，本槽仍完整可用；注册独立的 root 态 `bizsim-engines` 引擎目录与工作区选择视图（不直接挂载依赖 `sessionId` 的 `SettingsTab`）。

### 突破三：案中决策台 `DecisionView` 升级（DSH `SlotFactory` + 可组合零依赖 SVG 图表原语）
1. **狗食 DSH 原生 `SlotFactory` 模式（消除 `SlotCore` 双声明与 `SlotAssemblyError` 崩溃）**：
   - 在 `registration.tsx` 通过 `ctx.slots.registerFactory(...)` 注册**唯一** root 作用域宿主工厂 `'bizsim.studio.lab.host'`，由它唯一声明 `children: { 'bizsim.studio.lab': { kind: 'keyed', scope: 'root' } }`；
   - `registration.tsx` 将 5 套内置只读 Lab 以 `key: '<engine-id>'` 注册进 `bizsim.studio.lab`（彻底替换封闭 `STUDIO_LABS` 对象）；
   - `DecisionView`（`session`）与 `GuidePage`（`root`）各自调 `props.renderFactorySlot('bizsim.studio.lab.host', { engineKey, labProps })` 复用，每个 Lab 自动拥有独立 `SlotErrorBoundary` 与 `data-plugin` 隔离，零跨 L1 导入。
2. **共享零依赖可视化原语套件（拟新增于 `packages/bizsim-pack/src/client/decision/` 的 `chart-kit.tsx`，纯 `currentColor` / `var(--dsw-*)` 严禁 `#hex`）**：
   - 从现有 `charts.tsx` 与 `cashflow-lab.tsx` 提炼 4 个可复用原语，避免 5×800 行代码重复与 `pnpm dup` 告警：
     - `StudioLabShell`：统一标题、方案预设 pill、`BasisRefChip` 溯源、风险提示条、重置与「带参数回对话追问」（只读草稿填充，`R-037`）；
     - `SvgCartesianFrame`：统一坐标轴、零线/安全垫红线、键盘无障碍指针（`ArrowLeft`/`Right`/`Home`/`End`/`Escape`）；
     - `SvgWaterfallChart`：**一份组件复用两套引擎**（`funnel-cohort` 的 GMV→真实利润瀑布 + `pricing-channel-mix` 的标价→抽佣→到手净利瀑布）；
     - `SvgStackedAreaBand`：**一份组件复用两套引擎**（`inventory-working-capital` 的库存+在途预付+应收 vs 资金红线堆叠带 + `multi-period-cashflow`）。
3. **5 大引擎各自的“老板一眼看穿”核心图卡**：
   - `what-if`：单店保本线 + 驱动滑块 + 回本达标灯；
   - `multi-period-cashflow`：多策略现金轨迹 + 资金谷底红带 + 「账面盈利但现金断链」高亮预警；
   - `funnel-cohort`：**表面 GMV vs 真利润瀑布** + **累计单客贡献 vs 真实净 CAC 回本交叉线** + 紧凑留存热力条；
   - `inventory-working-capital`：**流动资金占用堆叠带（货值+预付+应收 vs 资金红线）** + 断货损失/滞销库存预警条；
   - `pricing-channel-mix`：**单单净到手价瀑布** + **SKU×渠道毛利矩阵（负毛利标红）** + **保本销量增量仪表（`+68%` / `负毛利越卖越亏`）**。

### 突破四：对话流内嵌「程序验算回执卡」（`tool.call.toolview`）
- 升级 `src/client/expert/tool-views.tsx` 中 `bizsim_calc` 与新增 `bizsim_methods` 的卡片呈现：
  - 展示引擎中文标签 + `程序已验算` 徽章；
  - 高亮 2–3 个最核心红绿生死 KPI（如 `真实净CAC ¥141`、`首单净ROAS 1.41`、`首单净利 -¥3.6万` 标红）；
  - 右侧一键 **`打开决策简报 / 查看情景表 ↗`**，调用 `tool.call.toolview` 真实可用的 `openCockpitTab(ctx.sidebarRight, 'brief')` 与 `openDocument(sessionId, runPath, 'scenarios/SCENARIOS.md')`（注：经实测 `ToolCallCommonProps` 无 `openView`，严守 `R-042` 不做假 DOM 点击）。

---

## 3. 分期落地路线图（控制单次变更爆炸半径）

> 严守 `AGENTS.md`（一次只开一个活跃 OpenSpec change、小步闭环、每阶段真绿验证），建议切分为 3 个递进波次：

| 波次 | 主题 | 核心交付物 | 验证与门禁里程碑 |
|---|---|---|---|
| **Phase 0（底座与 UX v10 体验破冰）** | **20 处泄漏清零 + 显性 Frontmatter 发现 + UX v10 体验台/设置焕新** | ① 封堵全部 **20 处** 2 引擎硬编码泄漏（`NodeSimulationMethod` v2 + `method-kit.ts` + `primitives.ts` 单位/舍入升级 + `specimen.ts:146` / `studio.ts` / `rerun` diff 修复）；<br>② 落地 `ENGINE.md` + `method-manifests.ts --check`（生成 `manifests.generated.ts`、`guides.generated.ts` 并校验 Lead 静态 `sim-engines` Skill）+ 第 8 工具 `bizsim_methods` / `bsim methods`；<br>③ 落地带审批硬锁的 `bsim method set`（含 `bizsim_case.method_set`）；<br>④ 落地 `SlotFactory` `'bizsim.studio.lab.host'` + `GET /bizsim/{methods,specimens}` + **UX v10 Settings 引擎选择** + **5 引擎架构的 Guide 沙盘体验台**（首批立即可玩 `cafe-payback` + `chain-expansion-cashflow` 真样例）+ 升级 `tool.call.toolview` 回执卡 + `chart-kit.tsx` 原语基座；<br>⑤ 同步更新 OpenSpec 与钉死契约测试（`cockpit-client.spec.ts`、`specimen.spec.ts`、`dsh-plugin-lifecycle.spec.ts`、`artifact-schema-registry.spec.ts`、`carrier-consistency.spec.ts`、`preset-instruction-truth.spec.ts`）+ 登记 `T-038` | `pnpm verify --strict-warnings`、`pnpm test`、`pnpm test:client:whole`、`dsh-plugin-lifecycle.spec.ts` 全绿；`R-015` 诚实计量全绿；用户立刻体验 UX v10 沙盘体验台与设置显性化 |
| **Phase 1（首个新引擎验证闭环）** | **引擎 #3：`funnel-cohort`（投流获客与复购留存）** | ① 复用 `method-kit.ts`、`primitives.ts` 与 `chart-kit.tsx` 落地 `funnel-cohort`（含双轴回本、退货货损、倒推保本单数 `mode: reverse_breakeven`）与 ~220 行 `FunnelCohortLab`、`ENGINE.md`；<br>② 落地过 14 道门禁的 `douyin-apparel-funnel` 样例；<br>③ 跑真模型轨迹探测验证自动选型 + 口袋账单问数 + 零源码读取（`T-034`） | 证明“零改动核心管线文件即可插上第 3 个引擎”；`test:mutants` 守恒律与辛普森悖论突变击杀全绿；L3/L3.5 选型验证 |
| **Phase 2（补齐强烈建议 5 引擎）** | **引擎 #4：`inventory-working-capital` + 引擎 #5：`pricing-channel-mix`** | ① 复用底座快速落地引擎 #4（FIFO 价值守恒 + 滞后 AR + Horizon GMROI + 带符号 NWC）与引擎 #5（统一闭式保本增量 + 有向迁移 + 保底抽佣），按单变更分 2 个小 change 落地；<br>② 落地 `seasonal-goods-inventory` 与 `meituan-promo-mix` 样例，集齐 UX v10 五大生意体验台 | 全量 5 引擎 + 5 样例 + 双语词典 + `extension-catalog.generated.md` + `verify:ci` 全绿 |

---

## 4. 待你 Review 拍板的 5 个关键决策点

在把本研究题定性并转为 `_backlog/issues/` 之前，请你重点审阅并拍板以下 5 件事（三路对抗审计捕获的 24 项真实缺陷均已在 [adversarial-audit-and-hardening.md](adversarial-audit-and-hardening.md) 完成源码级加固）：

1. **总架构方向（方案 A+ 加固版）**：是否认同红蓝对抗与三路审计后的收敛结论——**保留 5 核心引擎单包同构 + Phase 0 先清零 20 处泄漏 + 狗食 DSH `SlotFactory` (`bizsim.studio.lab.host`)**，明确拒绝 PTC/MCP 算账、一期拆多包与 JSON 公式 DSL，把外部伴生插件登记为触发器 `T-038`？
2. **`ENGINE.md` 在 DSH 的暴露方式（强化版 S1 vs S2）**：
   - **强化版 S1（强烈推荐）**：1 份由生成器校验的 Lead 专属静态 `sim-engines` Skill（置于 `presets/lead/skills/`，净增仅 **+21 B**，100% 隔离给 Lead、100% 纳入 `R-015` 诚实计量）+ 第 8 个只读进程内工具 `bizsim_methods(list|describe)`；
   - **S2（备选）**：5 份 Lead 静态 `sim-<id>/SKILL.md` 直入 `<available_skills>`（需压缩现有 7 份 Skill 描述 ~200 B 或正式评审放宽 `skillCatalogBytes` 上限）。
3. **引擎两段式绑定与改选防偷换**：是否认同「H0 暂定 → `basis` 抽完真实数后允许 `bsim method set` 改选（合并于现有 `basis_authorize` 卡披露，且硬锁定须在 `approve` 之前执行）→ `simulated` 正式冻结」，同时 `RUN_SCHEMA_VERSION` 保持 `v14` 不升版？
4. **UX v10 分期节奏与新引擎顺序**：是否认同 **Phase 0（20 处泄漏清零 + `ENGINE.md` 生成器 + UX v10 设置/体验台首批 2 样例即拉即算）→ Phase 1（`funnel-cohort` 抖音投流退货复购）→ Phase 2（`inventory-working-capital` 备货压款 + `pricing-channel-mix` 促销抽佣）**？
5. **复合场景与少数据策略**：是否认同坚持「单案一主引擎 + `analyst`/`critic` 辅视角 + 必要时开兄弟案（`T-006`）」，并采纳经 `basis.ts` 与 `QuestionComposer` 实测加固后的 **Pre-Case ≤3 问口袋账单 + 倒推保本红线（`mode: reverse_breakeven`）+ 红黄绿灯降级梯子**？
