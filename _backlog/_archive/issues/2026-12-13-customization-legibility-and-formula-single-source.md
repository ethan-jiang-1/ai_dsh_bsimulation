---
status: 已结
opened: 2026-12-13
type: Task
review: agent
reviewed: 2026-12-13
reviewer: agent
review_note: AC1: docs/engineering/customization-architecture.md + 3 SOPs + CONTEXT-MAP.md; AC2: tools/build/extension-catalog.ts + docs/reference/extension-catalog.generated.md (pnpm catalog:check); AC3: packages/bizsim-pack/src/shared/what-if.ts single source across calc/studio/what-if-calc; AC4: tests/contracts/extension-catalog.spec.ts + tests/contracts/cockpit-studio.spec.ts (pnpm typecheck && pnpm test && pnpm test:client:whole && pnpm verify --strict-warnings PASS)
---

# Issue: 显性化定制架构地图、Fresh Agent SOP、源码生成扩展目录与 what-if 公式单一事实源收敛

> 来源研究：[面向后续演进的 BizSim 柔韧扩展框架与 Fresh Agent 显性化设计](../../research/2026-12-13-extensible-bizsim-framework-and-agent-legibility/README.md)（架构总论：[extensible-bizsim-framework-and-agent-legibility.md](../../research/2026-12-13-extensible-bizsim-framework-and-agent-legibility/extensible-bizsim-framework-and-agent-legibility.md)；源码验真与 Blueprint：[2026-12-13-technical-seam-and-issue-blueprint.md](../../research/2026-12-13-extensible-bizsim-framework-and-agent-legibility/2026-12-13-technical-seam-and-issue-blueprint.md)）

## 问题与期望结果

### 问题

1. **Fresh Coding Agent 定制路径隐性化**：后续继承本仓的 Fresh Agent 虽然可以从 [CONTEXT-MAP.md](../../../CONTEXT-MAP.md) 与 [docs/engineering/surfaces.md](../../../docs/engineering/surfaces.md) 理解仓库面分工，但缺少一份围绕**业务扩展意图**组织的定制地图（阐明"不可变治理内核 vs 五个正交定制面"）以及按任务组织的 SOP（新增行业模板 / 新增公式与规则 / 扩展模拟方法，及各自对应的三层同构限制与门禁红线）。
2. **扩展面清单无源码生成权威目录**：预设角色、按需技能、公式 ID、产品门禁与 Cockpit 注册槽位分布在不同源码模块中，缺少由源码自动生成的参考目录与漂移门禁，Fresh Agent 必须全库扫描才能盘清当前已注册扩展点。
3. **What-If 公式注册表存在双份定义**：`packages/bizsim-pack/src/shared/what-if.ts`（`SHARED_FORMULAS`）与 `packages/bizsim-pack/src/lib/calc.ts`（`FORMULAS`）之间仍存在重复公式表定义，需要在抽取多模拟方法契约（Wave 2）之前收敛为单一事实源。

### 期望结果

1. 在 `docs/engineering/` 下产出面向 Fresh Coding Agent 的定制架构地图与 3 份面向定制任务的 SOP（新增行业模板与配置、新增公式与审计规则、扩展模拟方法与三层同构边界），并在 `CONTEXT-MAP.md` 建立 ≤2 跳直达入口；遵守 `checks/gates/hygiene.ts` 规则，**不引入**任何 tracked `.agents/` 目录或文件。
2. 在 `docs/reference/` 下新增由源码直接生成的扩展面目录（例如 `docs/reference/<extension-catalog>.generated.md`）及其生成/同步脚本与漂移检查门禁，修改源码注册项而未刷新目录时触发红灯。
3. 将 `packages/bizsim-pack/src/shared/what-if.ts` 收敛为 What-If 公式表的唯一事实源，`packages/bizsim-pack/src/lib/calc.ts`、`packages/bizsim-pack/src/cockpit/studio.ts` 与 `packages/bizsim-pack/src/client/contract/what-if-calc.ts` 全部通过同一导出消费，彻底移除第二份 `FORMULAS` 定义并保持既有 `calc` / `studio` 行为完全等价。

### 明确不做

- 本卡**不改动** `state.json` `SCHEMA_VERSION`，**不引入** `SimulationMethod` 注册表（Wave 2）。
- 本卡**不实现** `multi-period-cashflow` 新方法（Wave 3）。
- 本卡**不注册** DSH Typed Tools（Wave 4）。
- 本卡**不往 Git 跟踪任何** `.agents/` 文件，**不自建** `notes/` 平行决策账本（`R-047`）。

## 当前情况

1. Round 2 源码与门禁验真已确认：`checks/gates/hygiene.ts` 将 `.agents/` 与 `.pi/` 列为 `LOCAL_DIRS` 禁止入库；追踪式开发者定制指南与 SOP 唯一归属为 `docs/engineering/`（现行规程）或 `openspec/methods/`，生成式目录归属 `docs/reference/`，运行期角色技能继续留在 `packages/bizsim-pack/presets/` 下按 `checks/gates/pack.ts` 校验。
2. `git grep` 已确认 `SHARED_FORMULAS` / `FORMULAS` 仅被 4 个文件直接触及：`packages/bizsim-pack/src/shared/what-if.ts`、`packages/bizsim-pack/src/lib/calc.ts`、`packages/bizsim-pack/src/cockpit/studio.ts` 与 `packages/bizsim-pack/src/client/contract/what-if-calc.ts`；另外 `packages/bizsim-pack/tsconfig.client.json` 允许客户端读取 `src/shared/` 而不允许读取 `src/lib/`。
3. 本卡为长远演进 4 波次路线图的 **Wave 1**，独立可落地，并作为 [Wave 2 Issue](../../issues/2026-12-13-simulation-method-registry-and-host-service.md) 的干净基线前置。

## 未决问题

无阻塞本卡进入 `待落地` 的设计分歧；进入 `pnpm openspec:new` 时需确认两点工程细节（在对应 OpenSpec `proposal.md` / `design.md` 中定稿）：
1. 因修改涉及 `packages/bizsim-pack/src/lib/calc.ts` 等包内行为面文件，依据 `checks/gates/openspec.ts` 判定此变更应走 `class: contract`（带 `x-conforms-to` 或等值行为 delta）而非 `skip_specs: true`。
2. 确定扩展目录生成器挂载到现有生成命令链路（如 `docs:gen` / `docs:check` 或对应 gate）的方式，避免孤立脚本无人运行。

## 下一步

执行 `pnpm openspec:new customization-legibility-and-formula-single-source --issue 2026-12-13-customization-legibility-and-formula-single-source`，围绕 3 项交付物（定制架构与 SOP + 源码生成扩展目录与漂移检查 + `what-if` 公式单一事实源收敛）起草 OpenSpec 变更并落地。

## 方案与取舍

> 已核查禁区与挂起条件：`openspec/rejected/repo.md`（`R-047`、`R-048`、`R-049`、`R-051`）、`openspec/rejected/platform.md`（`R-001`、`R-002`、`R-003`）、`openspec/rejected/artifacts.md`（`R-032`、`R-033`）、`openspec/rejected/agent.md`（`R-015`、`R-018`）、`openspec/triggers.md`（`T-021`、`T-034`）。

1. **显性化载体选 `docs/engineering/` + `docs/reference/` 源码生成目录，拒绝跟踪 `.agents/` 与手写总表**：
   - 原因：`checks/gates/hygiene.ts` 明确禁止 `.agents/` 入库；`R-047` 禁止在 `docs/` 建决策账本或 `notes/` 平行层；`R-018` / `R-056` 明确反对人工维护极易漂移的影子清单。
   - 取舍：定制地图与 SOP 仅陈述"当前架构边界、扩展步骤与不可碰门禁"（符合 `docs/` 定位），清单类知识完全由源码 AST/导出生成并在门禁做双向校验。
2. **先收敛 `FORMULAS` 单一事实源，再在 Wave 2 抽取 `SimulationMethod`**：
   - 原因：`packages/bizsim-pack/src/shared/what-if.ts` 已在双端编译域（`packages/bizsim-pack/tsconfig.client.json` 与 `packages/bizsim-pack/tsconfig.host.json`）内；提前将 `packages/bizsim-pack/src/lib/calc.ts` 对齐到单一事实源可消除唯一现存同构公式重复，让 Wave 2 直接在其之上抽象方法契约而不背负双份公式债务。

## 验收标准

- `AC1`：在 `docs/engineering/` 落地定制架构地图与 3 份 Fresh Coding Agent SOP（覆盖行业配置、公式/门禁与多方法三层同构边界及门禁红线），在 `CONTEXT-MAP.md` 建立 2 跳可达索引，且仓库无任何 tracked `.agents/` 文件。
- `AC2`：在 `docs/reference/` 新增由源码生成的扩展面目录（列出当前角色 preset、按需技能、What-If 公式 ID、产品门禁与 Cockpit 注册槽位），并具备配套漂移检测与先红验证（删改一处目录条目即触发检查失败）。
- `AC3`：`packages/bizsim-pack/src/shared/what-if.ts` 成为 What-If 公式表的唯一事实源，`packages/bizsim-pack/src/lib/calc.ts`、`packages/bizsim-pack/src/cockpit/studio.ts` 与 `packages/bizsim-pack/src/client/contract/what-if-calc.ts` 统一消费同一导出，仓内不存在第二份公式定义且原有 calc/studio 契约单测全等价通过。
- `AC4`：补充公式单一事实源与生成目录一致性守护测试，运行 `pnpm test`、`pnpm verify`、`pnpm typecheck` 与 `pnpm openspec:check` 全部通过。

## Change map

- change_count: 1
- changes: customization-legibility-and-formula-single-source
- why_this_many: 1 change delivers both Fresh Agent customization legibility (docs + source-generated catalog) and the prerequisite what-if formula single-source convergence without breaking external run protocols
- not_split_because: The source-generated extension catalog directly reflects the converged single-source formula registry; splitting would produce a transient dual-source inventory
- landing_order: Wave 1 of 4 (standalone first landing; prerequisite for 2026-12-13-simulation-method-registry-and-host-service)

## 落地关联

- change: `customization-legibility-and-formula-single-source` (archived 2026-12-13)
