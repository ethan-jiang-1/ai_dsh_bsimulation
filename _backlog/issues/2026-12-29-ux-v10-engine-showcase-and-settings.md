---
status: 待落地
opened: 2026-12-29
type: Feature
---

# Issue: UX v10 多引擎沙盘体验台、推演设置显性化与程序验算回执卡（Phase 0B）

> 来源研究：[2026-12-29-simulation-engine-architecture](../research/2026-12-29-simulation-engine-architecture/README.md)（[UX v10 亲民沙盘与路线图](../research/2026-12-29-simulation-engine-architecture/smb-sandbox-ux-and-roadmap.md) · [三路独立对抗审计台账](../research/2026-12-29-simulation-engine-architecture/adversarial-audit-and-hardening.md) · [离线五页 UX v10 原型](../research/2026-12-29-simulation-engine-architecture/ux/index.html)）

## 问题与期望结果

主干已落地至 **UX v9**，但 BizSim 最具说服力的核心资产（确定性商业模拟沙盘）在用户首屏几乎不可见：
1. **「推演设置」（`packages/bizsim-pack/src/client/settings/settings.tsx`）引擎黑盒**：仅展示「档位 / 证据 / 交付」，用户既不知道系统挂了哪些引擎，也无法显性指定默认引擎或一键试玩；`_run-settings.json` 缺少 `simulation_method` 偏好项；
2. **「推演原理与示例」（`packages/bizsim-pack/src/client/intake/guide.tsx`）停留在静态说教页**：只有咖啡店单样例与过时的“不包含多期现金流”免责声明；且服务端 `packages/bizsim-pack/src/cockpit/specimen.ts:146`（硬编码 `derived.length === 0` 报 HTTP 400）与客户端 `packages/bizsim-pack/src/client/contract/specimen-store.ts:38`（硬编码 `extractWhatIfDrivers`）双端堵死了非 `what-if` 样例；
3. **案中沙盘与对话流割裂**：`Decision Studio` 藏在深层标签中且 `packages/bizsim-pack/src/client/decision/studio-labs.tsx` 使用封闭对象表；`packages/bizsim-pack/src/cockpit/studio.ts` 仅透传 `extra?.cashflow` 且丢失新引擎 `conditional_refs`；对话流里的 `bizsim_calc` / `bizsim_methods` 卡片未展示程序验算的红绿生死回执。

**期望结果（UX v10 首波破冰，承接 UX v9 IA-1 极净骨架）**：
1. **投影与设置打通**：新增只读 `GET /bizsim/methods` 与 `GET /bizsim/specimens`；用共享同构 `hasStudioModelData(studio)`（经 Layer-0 `packages/bizsim-pack/src/client/contract/` 暴露，严格遵守 `verify-client-domain-graph`）同步修复 `specimen.ts:146` 与 `specimen-store.ts:38`；泛化 `studio.ts` 的 `MethodStudioModel` 载荷与 `conditional_refs` 透传；新增通过全部 14 道 `SPECIMEN_GATES` 的第二份真样例 `chain-expansion-cashflow`（`multi-period-cashflow`）；`_run-settings.json`（保持 `v: 1`）新增独立于 `SETTINGS_FIELDS`/`POSTURE_FIELDS` 的 `simulation_method`（仅 `'auto'` + 注册引擎 ID，不含 `"custom"`），并双向接入 `scripts/bsim/commands/lifecycle.ts` 与 `packages/bizsim-pack/src/cockpit/new-case.ts`；
2. **「推演原理与示例」升级为多引擎互动沙盘体验台**：保留 UX v9 左下角独立页入口与极净主台，首批上线 `cafe-payback` + `chain-expansion-cashflow` 可现场拉滑块实时重算（`<16ms`、纯内存只读）+ 一键挑衅压力按钮 + 4 步老板白话流程图，退役“不包含多期现金流”的过时文案，并按 5 引擎目录展示后续已规划引擎的边界说明（未落地引擎诚实标注，绝不造假数据）；
3. **「推演设置」显性化引擎选择**：在 `SettingsTab` 新增「测算引擎」卡片组（首选「智能自动匹配（推荐）」+ 注册引擎卡片及「试玩真账 ↗」），在 `conversation.input.left` 升级为 `稳健 · 智能引擎 ▾` 轻切换，并在 DSH `settings.section`（`scope: 'root'`）注册独立的 root 态引擎目录与工作区选择视图；
4. **狗食 DSH `SlotFactory` + 零依赖 `chart-kit.tsx` + 对话验算回执卡**：在 `packages/bizsim-pack/src/client/registration.tsx` 注册唯一 root 作用域 `SlotFactory` `'bizsim.studio.lab.host'`（唯一声明 `children: { 'bizsim.studio.lab': { kind: 'keyed', scope: 'root' } }`，彻底规避 `SlotCore` 双声明报错与 `GuidePage` `SlotAssemblyError`），抽出零依赖纯 `--dsw-*` 原语 `chart-kit.tsx`（拟置于 `packages/bizsim-pack/src/client/decision/`：`StudioLabShell`、`SvgCartesianFrame`、`SvgWaterfallChart`、`SvgStackedAreaBand`），把 `WhatIfLab` 与 `CashflowLab` 迁移至 `bizsim.studio.lab` 供 `DecisionView` 与 `GuidePage` 统一 `renderFactorySlot` 复用；升级 `packages/bizsim-pack/src/client/expert/tool-views.tsx` 渲染中英双语程序验算回执卡，CTA 严格调用真实公开 API `openCockpitTab(ctx.sidebarRight, 'brief')` 与 `openDocument(sessionId, runPath, 'scenarios/SCENARIOS.md')`。

## 当前情况

- 本卡依赖 Phase 0A（[2026-12-29-engine-open-closed-spine-and-discovery](2026-12-29-engine-open-closed-spine-and-discovery.md)）先完成 `manifests.generated.ts`、`ctx.bizsim` 引擎清单接口与 `bizsim_methods` 工具。
- 三路独立对抗审计已验证 `A-01`（`SlotFactory`）、`A-02`（`specimen.ts:146` + `studio.ts` 泛化）、`A-04`（`tool.call.toolview` 真实 API）、`A-05`（L0 依赖分层与钉死测试更新）、`A-07`（`settings.section` root 态隔离与零 `#hex`）及 `P-06`（`_run-settings.json` v1 兼容），并在 `ux/` 5 页离线原型上跑通全部交互设计。

## 未决问题

无阻塞性未决问题。所有界面方案、槽位模式与测试契约同步点均已在研究材料与审计台账定案。

## 下一步

1. 待 Phase 0A 归档后，按 `## Change map` 依次开启并归档 2 个 OpenSpec Change：
   - `1/2`：`ux-v10-engine-projection-and-showcase`（`cockpit/projection` + `cockpit/workspace-ui`）
   - `2/2`：`ux-v10-studio-lab-slot-and-calc-receipts`（`cockpit/decision-ui` + `cockpit/live-ui`）
2. 落地后重建 client/pack、重启隔离 dev GUI 并运行 `pnpm probe:ui-sweep -- --live` 与 `--matrix` 做真像素与对比度复验，关闭本卡并进入 Phase 1（[2026-12-29-funnel-cohort-engine-and-pocket-elicitation](2026-12-29-funnel-cohort-engine-and-pocket-elicitation.md)）。

## 方案与取舍

核查 `openspec/rejected/cockpit.md`、`openspec/rejected/platform.md` 与 `openspec/triggers.md`：
- **严守 `R-001` / `R-003`**：零修改 `vendor/dsh/`，零引入第三方图表库（`chart-kit.tsx` 全量手写轻量无障碍 SVG）。
- **严守 `R-037`（驾驶舱只读）**：体验台与决策台滑块均为纯浏览器内存试算，绝不写入案件目录；回对话追问仅走只读草稿填充。
- **严守 `R-038`（不接管原生 composer）**：`conversation.input.left` 仅扩展现有 `SettingsEntry` 轻条，不替代 DSH 原生输入框或 `composerSeat`。
- **严守 `R-042`（纯 `--dsw-*` token、无假 DOM 点击、双语键对称）**：SVG 严禁硬编码 `#hex` 色值（仅 `currentColor` / `var(--dsw-*)` / `color-mix()`）；`tool.call.toolview` 绝不使用模拟点击，仅调真实 `openCockpitTab` 与 `openDocument`；中英双语字典 100% 键对称。
- **拒绝静态单组件大泥球 `DeclarativeLab`**：用 `SlotFactory` + `chart-kit.tsx` 原语 + 瘦身 domain-tuned Lab 兼顾老板一眼看懂的视觉张力与低重复率（防 `pnpm dup` 红灯）。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/projection`, `openspec/specs/cockpit/workspace-ui`, `openspec/specs/cockpit/decision-ui`, `openspec/specs/cockpit/live-ui`
- 入口: `GET /bizsim/methods`、`GET /bizsim/specimens`、`GET/POST /bizsim/run-settings`、BizSim Web 驾驶舱（Guide 体验台 / Settings 推演设置 / DSH `settings.section` / `conversation.input.left` / Decision Studio / 对话流 `tool.call.toolview`）
- 看到: Guide 体验台可直接切换并实时拖动 `cafe-payback` 与 `chain-expansion-cashflow` 真样例滑块及一键挑衅试算；Settings 显性列出自动匹配与已注册引擎卡并持久化 `simulation_method` 到 `_run-settings.json` 且驱动新建案默认引擎；`DecisionView` 与 `GuidePage` 通过唯一 `SlotFactory` `'bizsim.studio.lab.host'` 无错渲染 Lab；对话流中 `bizsim_calc` 与 `bizsim_methods` 渲染双语验算回执卡并可一键打开简报或情景表
- 反例: `GET /bizsim/projection?specimen=chain-expansion-cashflow&detail=studio` 报 400；`GuidePage` 渲染 Lab 时抛 `SlotAssemblyError` 或启动时报 `already declared`；客户端 L0 导入 L1 触发 `verify-client-domain-graph` 红灯；CSS/SVG 出现 `#hex` 或双语缺键；`tool.call.toolview` 调用不存在的 `openView`；`_run-settings.json` 接受 `"custom"` 或污染 `POSTURE_FIELDS`
- 证据面: `tests/lib/cockpit/specimen.spec.ts`、`tests/lib/run/run-settings.spec.ts`、`tests/contracts/cockpit-studio.spec.ts`、`tests/contracts/cockpit-client.spec.ts`、`tests/contracts/cockpit-settings-client.spec.ts`、`tests/contracts/dsh-plugin-lifecycle.spec.ts`、`tests/contracts/dsh-whole-client-assembly.vitest.ts`、`tests/contracts/dsh-whole-client-decision.vitest.ts`、`tests/contracts/dsh-whole-client-settings-locale.vitest.ts`、`pnpm test:client:whole`、`pnpm probe:ui-sweep`、`pnpm verify:closeout`
- 明确不做: 不修改 `vendor/dsh/`；不在本卡实现引擎 #3/#4/#5 计算内核及对应 3 份真样例（归 Phase 1/2）；不引入第三方图表 npm 包；不在驾驶舱写入案件文件

## Change map

- change_count: 2
- changes: ux-v10-engine-projection-and-showcase, ux-v10-studio-lab-slot-and-calc-receipts
- why_this_many: `checks/gates/openspec.ts` 硬限单 Change `MAX_DELTA_CAPABILITIES = 2`；UX v10 横跨 `cockpit/projection`、`cockpit/workspace-ui`、`cockpit/decision-ui`、`cockpit/live-ui` 四个 capability，拆分为「宿主投影+体验台/设置壳层」与「决策台 SlotFactory/图表原语+对话验算回执」2 个 Change，各自仅跨 2 个 capability 且顺序依赖清晰。
- not_split_because: 同一 Change 内的宿主路由与直接消费它的首屏/决策台界面同步演进，避免出现无消费者的孤立 API 或缺 API 的前端空壳。
- landing_order: 1. `ux-v10-engine-projection-and-showcase`（`cockpit/projection` + `cockpit/workspace-ui`） → 2. `ux-v10-studio-lab-slot-and-calc-receipts`（`cockpit/decision-ui` + `cockpit/live-ui`）

## 验收标准

- AC1: 新增只读 `GET /bizsim/methods` 与 `GET /bizsim/specimens` 路由，泛化 `studio.ts` `MethodStudioModel` 载荷与 `conditional_refs` 透传，以共享同构 `hasStudioModelData(studio)` 替换 `specimen.ts:146` 与 `specimen-store.ts:38`（同步保持 `verify-client-domain-graph` 零债务）；内置 `chain-expansion-cashflow` 样例通过全部 14 道 `SPECIMEN_GATES` 且零仓内路径反引号；同步更新 `specimen.spec.ts` 路由计数契约。
- AC2: `_run-settings.json` 保持 `v: 1` 并新增独立字段 `simulation_method`（仅允许 `'auto'` 与已注册引擎 ID，拒绝 `"custom"`，不进入 `SETTINGS_FIELDS`/`POSTURE_FIELDS`），双向接入 `bsim init`（`lifecycle.ts`）与 `cockpit/new-case.ts`；在 `SettingsTab`、`conversation.input.left` 与 root 态 `settings.section` 上线中英双语引擎显性选择与目录视图。
- AC3: 在 `registration.tsx` 注册唯一 root 作用域 `SlotFactory` `'bizsim.studio.lab.host'`（唯一声明 `children: { 'bizsim.studio.lab': { kind: 'keyed', scope: 'root' } }`）；`GuidePage` 升级为 UX v10 多引擎沙盘体验台（首批可实时试算 `cafe-payback` 与 `chain-expansion-cashflow`、含一键挑衅按钮与 4 步白话流程、退役“不包含多期现金流”旧文案），在 `dsh-whole-client-assembly` 与无 `SessionProvider` 场景下零 `SlotAssemblyError`。
- AC4: 在 `packages/bizsim-pack/src/client/decision/` 抽出零依赖纯 `--dsw-*`（零 `#hex`）原语 `chart-kit.tsx`（`StudioLabShell`、`SvgCartesianFrame`、`SvgWaterfallChart`、`SvgStackedAreaBand`），将 `WhatIfLab` 与 `CashflowLab` 迁移至 keyed `bizsim.studio.lab` 槽位并在 `DecisionView` 经 `renderFactorySlot` 渲染，支持双控滑块+数值直输与 `conditional_refs` 溯源标注。
- AC5: 升级 `tool-views.tsx` 渲染 `bizsim_calc` 与 `bizsim_methods` 的双语程序验算回执卡，高亮 2–3 个核心红绿生死 KPI，CTA 严格调用 `openCockpitTab(ctx.sidebarRight, 'brief')` 与 `openDocument(sessionId, runPath, 'scenarios/SCENARIOS.md')`；同步更新 `cockpit-client.spec.ts`、`dsh-plugin-lifecycle.spec.ts` 与双语字典键 100% 对齐测试。
- AC6: 重建 client/pack 后全量通过 `pnpm test:client:whole`、`pnpm verify:closeout`，并在隔离 dev GUI 上通过 `pnpm probe:ui-sweep -- --live` 与 `--matrix` 目检亮暗双主题对比度与布局零回归。
