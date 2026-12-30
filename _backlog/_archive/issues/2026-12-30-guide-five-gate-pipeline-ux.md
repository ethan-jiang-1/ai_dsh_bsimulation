---
status: 已结
opened: 2026-12-30
type: Feature
review: agent
reviewed: 2026-12-30
reviewer: subagent
review_note: Dual-axis fresh-context review PASS (Spec PASS; Standards PASS after fixing 4 blocking items). AC1: packages/bizsim-pack/src/client/intake/guide.tsx + tests/contracts/cockpit-client.spec.ts (43/43 PASS) verify 5-gate rail, 3 specimen pills, ArrowLeft/Right & Escape. AC2: packages/bizsim-pack/src/client/intake/guide-gates.tsx + tests/contracts/dsh-whole-client-assembly.vitest.ts (7/7, 59/59 PASS) verify data-driven Gates 1-5 including root SlotFactory WhatIfCausalLab, live Gate 3 stress recompute, Gate 4 unaveraged verdicts, Gate 5 provenance chains. AC3: guide.preview() Gate 2 direct landing, offline 0-<input> fallback, and 0 session/case writes verified in tests/contracts/dsh-whole-client-assembly.vitest.ts & cockpit-client.spec.ts. AC4: pnpm verify:closeout PASS (verify --strict-warnings 32/32 + pnpm test 379/379, 3730/3730) + pnpm probe:ui-sweep -- --live (12/12 shots, 0 overflow/contrast/console/HTTP errors) on light/dark 1280/390 viewports.
---

# Issue: GuidePage 改版为 5 关硬核推演流水线现场解剖

> 研究来源：[_backlog/research/2026-12-30-plugin-first-run-and-guide-ux/README.md](../research/2026-12-30-plugin-first-run-and-guide-ux/README.md)

## 问题与期望结果

当前「推演原理与示例」页（`packages/bizsim-pack/src/client/intake/guide.tsx`）把静态假 SVG 图解、4 步 tab（默认停在 ②）、3 招提示、4 条硬约束、3 条边界与“先切 tab 再点打开”的示范区堆在同一屏里：编号体系打架、存在像滑块实则不可拖的静态图、同一目标 4 个入口、缺少清晰返回自己计划书的出口，而且切进示范后直接甩出整套无引导的完整 dossier——首次使用者打开不知所措，也看不出 BizSim 真正最硬核的治理流程。

期望结果：把 `GuidePage` 改版为**数据驱动的「5 关硬核推演流水线现场解剖」**（对应已拍板的 v4 交互原型）：
1. 顶部一条唯一、清晰的 **5 关横向流程轨**（① 拆依据·锁底牌 → ② What-If 因果引擎 → ③ 隔离反方事前验尸 → ④ 多席专家独立会诊 → ⑤ 决策简报·由你拍板）+ 3 个跨行业探索型 BP 案例（`bp-hardtech-mfg`、`bp-ai-saas-launch`、`bp-chain-expansion`）一键切换，任何新加入 `packages/bizsim-pack/specimens/` 并过完 14 道门禁的 `what-if v2` 样本均可自动渲染，无需手写定制页面或硬编码公式。
2. 每次只聚焦解剖 1 关：**左侧铁律面板**用通俗人话对比普通 AI / 固定模板说明本关硬门禁，**右侧活工件面板**直接渲染当前样本来自 `/bizsim/projection?specimen=<id>` 与 `detail=studio` 的真实数据——其中第 2 关通过根级 `SlotFactory`（`bizsim.studio.lab.host`）直接挂载真实可交互的 `WhatIfCausalLab`，第 3 关支持一键回灌反方最坏参数到同构 `what-if v2` 引擎实时重算，第 5 关支持点击核心判断展开完整证据溯源链与可选展开完整只读简报。
3. 全页零 `#hex` 硬编码颜色（100% `--dsw-*` + `color-mix()`，明暗主题与 390px 移动端均无溢出）、中英双语 100% 键对等、零工程黑话、严格只读（不发草稿、不建会话、不写入 `Cases`）、离线或样本校验失败时诚实回退静态无 `<input>` 讲解，且保留从第 3 张快捷卡（`guide.preview(id)`）一键直达第 2 关可交互 What-If 实算台与 `Escape` 安全返回原会话的契约。

## 当前情况

- 原型 v1→v4 已在 `_backlog/research/2026-12-30-plugin-first-run-and-guide-ux/ux/` 完成多轮敲打并获 Owner 确认 v4 方向。
- 经源码核验，`ProjectionData` 与 `StudioData`（`packages/bizsim-pack/src/cockpit/projection.ts` + `studio.ts`）已完整提供 5 关所需的全部字段（`basis.counts/items`、`provenance.source_basis_digest`、`model.causal`、`brief.against.red_team/dissent`、`studio.verdicts`、`brief.gaps`、`brief.call/crux/ask/instrument`），无需修改后端投影或新增 HTTP 路由。
- 同次反馈涉及的默认工作区与默认模型已核实：发布包 `cordis.patch.yml` 未写死 `agent-default-model`，`default-workspace.ts` 在全新空 home 自动注册 `default-bsim-workspace`，本机开发 home 的临时模型覆盖已清除；二者不在本 UI 变更范围内，若在全新环境复现再另立针对性 bug 卡。

## 未决问题

- 无未决设计问题；所有 UI 契约、字段映射、域边界与离线回退均已确认。

## 下一步

- 以单变更（`change_count: 1`）走 `pnpm openspec:new guide-five-gate-pipeline-ux --issue 2026-12-30-guide-five-gate-pipeline-ux` 落地，完成实测、双轴审查并原子归档。

## 方案与取舍

- 已核查 `openspec/rejected/cockpit.md` 与 `openspec/triggers.md`：
  - 守住 `R-037`（严格只读消费 `/bizsim/projection?specimen=<id>` + `detail=studio`，浏览器零写盘、零扫描 `runs/`）；
  - 守住 `R-038`（不接管原生 composer，不造第二份影子 What-If 弹窗，第 2 关通过已有根级 `SlotFactory` `bizsim.studio.lab.host` 复用真实 `WhatIfCausalLab`）；
  - 守住 `R-042`（100% `--dsw-*` + `color-mix()`，零 `#hex`，零 TSX 字面量中英文文案，全量进 `dictionaries-{zh,en}-intake.ts`）；
  - 守住 `verify-client-domain-graph`：`guide.tsx` 与同域子模块 `guide-gates.tsx` 均位于 `src/client/intake/`，不跨导入 `src/client/decision/`，仅引用 `src/client/contract/` 与同构 `src/shared/methods/what-if-causal.ts`。
- 取舍：淘汰旧版 6 块并列堆叠的说明书布局（含静态假 SVG、4 步 tab、3 招与 4 条约束重复卡片墙），统一收敛到「3 案例切换带 + 5 关横向流程轨 + 左铁律右活工件舞台 + 诚实边界底栏 + 可选完整只读简报折叠区」；保持 1 个 OpenSpec change，不拆多变更。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/workspace-ui`
- 入口: 侧栏底部「推演原理与示例」按钮、空会话「怎么推演的？ ↗」链接与第 3 张快捷卡「先看推演成品示例」（`GuidePage`）
- 看到: 顶部 3 个探索型 BP 案例切换胶囊与 5 关硬核流程轨（① 拆依据锁底牌 → ② What-If 因果引擎 → ③ 隔离反方事前验尸 → ④ 多席专家独立会诊 → ⑤ 决策简报由你拍板）；每关左侧展示人话硬门禁铁律，右侧渲染当前案例真实只读工件（含第 2 关根级 `WhatIfCausalLab`、第 3 关一键反方压力回灌重算、第 5 关点击判断展开证据溯源链与可选展开完整简报）；从快捷卡直进直接落在第 2 关实算台；`Escape` 与顶部/底部出口安全回到原会话不丢草稿。
- 反例: 出现静态假滑块 SVG 或旧版 4 步/3 招/4 约束重复卡片墙；样本缺失/失效时渲染出 `<input>` 滑块；出现 `#hex` 颜色、未翻译键或越权跨客户端域导入；打开或切换案例触发 `session/create`、`session/prompt` 或向 `Cases` 写案件。
- 证据面: `tests/contracts/cockpit-client.spec.ts`、`tests/contracts/dsh-whole-client-assembly.vitest.ts`、`pnpm verify:closeout` 与隔离 dev GUI 上的 `pnpm probe:ui-sweep -- --live`（明暗双主题 + 1280/390 视口截图目检）。
- 明确不做: 不修改 `vendor/dsh/`；不修改后端投影/HTTP 路由或 `bsim` 协议；不修改 `SettingsTab`、`Cases`、`DecisionView` 真实案件主视图；不在本变更内修改宿主机默认工作区或默认模型配置。

## Change map

- change_count: 1
- changes: guide-five-gate-pipeline-ux
- why_this_many: 全部改动归属单一能力域 `cockpit/workspace-ui`（`GuidePage` 交互改版、数据驱动 5 关工件渲染、双语文案与 `--dsw-*` 样式及契约测试），1 个 change 即可完整闭环。
- not_split_because: 5 关流程轨、数据驱动工件渲染与样式/文案同步更新是同一用户可见页面契约，拆分只会人为制造中间态与重复审查成本。
- landing_order: guide-five-gate-pipeline-ux

## 验收标准

- AC1: `GuidePage` 移除旧版静态假 SVG 图解与重复多套编号卡片墙，改为单一 5 关硬核流程轨（`data-guide-pipeline="true"`、`data-guide-gate="1..5"`）+ 3 个跨行业探索型 BP 案例一键切换（`data-guide-specimen`），支持键盘 `ArrowLeft`/`ArrowRight` 切换关卡与 `Escape` 返回原会话。
- AC2: 5 关右侧活工件完全由 `/bizsim/projection?specimen=<id>` 与 `detail=studio` 真实数据驱动（零案例硬编码数字），覆盖：① 三色依据台账与冻结指纹；② 根级 `SlotFactory` 挂载真实可交互 `WhatIfCausalLab`（无 `SessionProvider` 安全运行）；③ 隔离反方死穴、敏感排行、硬止损线与一键反方压力回灌引擎重算；④ 多席独立评审分歧保留与缺失清单；⑤ 可点击展开证据溯源链的核心判断、只读人类拍板选项与可选展开完整只读简报。
- AC3: 从第 3 张快捷卡（`guide.preview(id)`）打开时直接定位到第 2 关实算台；样本加载失败或离线时诚实显示降级提示并回退到无 `<input>` 滑块的静态 5 关讲解；任何操作不创建会话、不发草稿、不写入 `Cases`。
- AC4: 100% `--dsw-*` + `color-mix()` 令牌（零 `#hex`）、中英双语 100% 键对等、零黑话、符合 `verify-client-domain-graph` 与复杂度门禁；`pnpm build:pack`、`pnpm test:client:whole`、`tests/contracts/cockpit-client.spec.ts`、`pnpm verify:closeout` 全绿，并完成真浏览器明暗主题与 390/1280 视口检查。

## 落地关联

- change: `guide-five-gate-pipeline-ux` (archived 2026-12-30)
