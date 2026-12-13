---
status: 已结
opened: 2026-12-13
type: Feature
review: user
reviewed: 2026-12-13
reviewer: human:user
review_note: AC1: 3-layer registry packages/bizsim-pack/src/{shared,lib}/methods/ + client/decision/studio-labs.tsx (tests/contracts/cockpit-studio.spec.ts, tests/lib/method/simulation-methods.spec.ts); AC2: state.json v12 + v7-v11 read-only compat packages/bizsim-pack/src/lib/state.ts (tests/contracts/module-surface.spec.ts, tests/lib/method/simulation-methods.spec.ts); AC3: zero-dep ctx.bizsim service packages/bizsim-pack/src/host/bizsim-service.ts + index.ts (tests/contracts/dsh-plugin-lifecycle.spec.ts, tests/contracts/host-exports.spec.ts); AC4: live method catalog tools/build/extension-catalog.ts + fail-closed registry tests (tests/contracts/extension-catalog.spec.ts, pnpm test, pnpm verify:fast --strict-warnings)
---

# Issue: 引入三层同构 SimulationMethod 注册表、state.json v12 方法声明与零依赖 ctx.bizsim 宿主服务

> 来源研究：[面向后续演进的 BizSim 柔韧扩展框架与 Fresh Agent 显性化设计](../../research/2026-12-13-extensible-bizsim-framework-and-agent-legibility/README.md)（架构总论：[extensible-bizsim-framework-and-agent-legibility.md](../../research/2026-12-13-extensible-bizsim-framework-and-agent-legibility/extensible-bizsim-framework-and-agent-legibility.md)；源码验真与 Blueprint：[2026-12-13-technical-seam-and-issue-blueprint.md](../../research/2026-12-13-extensible-bizsim-framework-and-agent-legibility/2026-12-13-technical-seam-and-issue-blueprint.md)）

## 问题与期望结果

### 问题

1. **模拟方法隐式写死在多处**：当前 `bsim calc`（`packages/bizsim-pack/scripts/bsim/commands/calc.ts`）、场景与结构门禁（`packages/bizsim-pack/src/lib/gates/scenario.ts`、`packages/bizsim-pack/src/lib/gates/structure.ts`）及 Studio 投影（`packages/bizsim-pack/src/cockpit/studio.ts`）均隐式假设商业模拟等于单点确定性 `what-if`，新方法无法按正交插件形态挂接。
2. **案例状态缺少方法显式声明**：`state.json`（当前 v11）尚未声明案例选用的商业模拟方法与版本，无法做到多方法门禁与投影分发及审计可回溯。
3. **宿主插件缺少可复用的 `ctx.bizsim` 服务缝**：`packages/bizsim-pack/src/index.ts` 未通过 DSH Cordis `ctx.provide(...)` 暴露方法查询、计算与检查服务，使 CLI 与未来 DSH Typed Tools（Wave 4）缺少共同的宿主内部服务层。

### 期望结果

1. **三层同构 `SimulationMethod` 注册表**：严格遵守 `packages/bizsim-pack/tsconfig.client.json`、`packages/bizsim-pack/tsconfig.host.json` 与 `checks/gates/verify-client-domain-graph.ts` 客户端三层 DAG，建立：
   - 共享纯内核层（`packages/bizsim-pack/src/shared/methods/<method-id>/index.ts`，零 Node 依赖）：方法 ID、版本、参数/场景 Schema、确定性计算与派生指标 ID 导出；
   - 服务端门禁与投影层（`packages/bizsim-pack/src/lib/methods/<method-id>/index.ts`）：案例计算调度、`bsim check` 方法门禁、`explain` 规则、CLI 参数解析与 Cockpit 投影；
   - Cockpit Studio 视图层（`STUDIO_LABS` 按 `method` 查找，经 `packages/bizsim-pack/src/client/registration.tsx` 注册并遵守 `packages/bizsim-pack/src/client/README.md` 索引与 `checks/gates/doc-maps.ts`）。
   并将既有 `what-if` 完整迁移为 Method #1（默认方法），行为 100% 向后兼容。
2. **`state.json` 升级至 `SCHEMA_VERSION = 12`**：在 `packages/bizsim-pack/src/lib/state.ts` 增加可选 `simulation?: { method: string; method_version: number }`（缺省回退 `{ method: 'what-if', method_version: 1 }`），严格遵守 `R-028`（v7–v11 旧案例只读兼容、绝不自动迁移或改写 `behaviorDigest`）。
3. **零依赖 `ctx.provide('bizsim', service)`**：在 `packages/bizsim-pack/src/index.ts` 注册 `ctx.bizsim` Cordis 服务及卸载清理（disposer），保持零运行时第三方依赖（`R-003`）、保持 `tests/contracts/host-exports.spec.ts` 锁定的 `['Config', 'apply', 'name']` 导出形态（`R-008`）、保持 `checks/gates/pack.ts` 的 `lib/` 三文件闭集不破坏。

### 明确不做

- 本卡**不落地** `multi-period-cashflow` 新方法正文（由 [Wave 3 Issue](../../issues/2026-12-13-multi-period-cashflow-simulation-method.md) 承载，保证抽象与第二个实体严格分离）。
- 本卡**不向模型暴露** DSH Typed Tools（由 [Wave 4 Issue](../../issues/2026-12-13-dsh-typed-tools-for-simulation-loop.md) 承载）。
- 本卡**不动摇** `R-019`（`bsim` 为唯一 `state.json` 写者）与 `R-023`（H0/Basis/H1/H2 HITL 门控与 PEV）。

## 当前情况

1. Round 2 已逐行核验影响半径：`scenarios/model.json` 消费仅分布在 4 个文件（`packages/bizsim-pack/scripts/bsim/commands/calc.ts`、`packages/bizsim-pack/src/lib/gates/scenario.ts`、`packages/bizsim-pack/src/lib/gates/structure.ts`、`packages/bizsim-pack/src/cockpit/studio.ts`）；`packages/bizsim-pack/src/lib/brief-core.ts` 对 `DECISION.json#crux[].formula_ref` 仅校验非空字符串，天然兼容多方法派生指标 ID。
2. `packages/bizsim-pack/src/lib/pack-id.ts` 的 `BEHAVIOR_SURFACE` 已自动包含 `lib/`（含 `src/lib/`），新方法与门禁代码将自动计入 `behaviorDigest`；修改 `packages/bizsim-pack/src/lib/state.ts` 导出需同步更新 `tests/contracts/module-surface.spec.ts`。
3. 前置 [Wave 1 Issue（已结）](2026-12-13-customization-legibility-and-formula-single-source.md) 已完成 `packages/bizsim-pack/src/shared/what-if.ts` 单一事实源收敛与源码生成扩展目录建设。

## 未决问题

- none（Wave 1 已归档；客户显式授权自主连续推进全量 4 波演进；`STUDIO_LABS` 定位于 Layer-1 `packages/bizsim-pack/src/client/decision/studio-labs.tsx`，满足 `verify-client-domain-graph` 零跨 L1 域依赖，并采用 `class: protected` + `approver: human: user` 落地与关闭）

## 下一步

发起 `class: protected` 的 OpenSpec 变更 `simulation-method-registry-and-host-service`，落地三层同构 `SimulationMethod` 注册表、`state.json` v12 与零依赖 `ctx.bizsim` 宿主服务并完整验收集成。

## 方案与取舍

> 已核查禁区与挂起条件：`openspec/rejected/platform.md`（`R-001`、`R-002`、`R-003`、`R-008`）、`openspec/rejected/run.md`（`R-019`、`R-023`、`R-028`）、`openspec/rejected/artifacts.md`（`R-032`、`R-033`、`R-034`）、`openspec/rejected/cockpit.md`（`R-037`、`R-038`、`R-041`、`R-043`）、`openspec/triggers.md`（`T-003`、`T-020`、`T-034`）。

1. **三层同构拆分（`src/shared/methods/<id>` + `src/lib/methods/<id>` + `STUDIO_LABS`），拒绝混写单目录**：
   - 原因：`packages/bizsim-pack/tsconfig.client.json` 严格禁止客户端编译 `src/lib/`；`checks/gates/verify-client-domain-graph.ts` 禁止 L1 业务域相互引用；`checks/gates/pack.ts` 锁定 `lib/` 只输出 3 个 bundle。三层同构既零冗余又满足全部编译与打包门禁。
2. **宿主 `ctx.provide('bizsim', ...)` 零依赖实现，拒绝新增 `@deepseek-ai/cordis` 运行时依赖或 default export**：
   - 原因：`R-003` 禁止第三方运行时包，`R-008` 与 `tests/contracts/host-exports.spec.ts` 严禁 `src/index.ts` 使用 `export default`。DSH 宿主传入的 `ctx` 原生提供 `ctx.provide` 与 `ctx.on('dispose', ...)`，仅需内部结构化服务接口（`devDependencies`/type-only 对齐）。
3. **只读向后兼容 v7–v11 `state.json`，拒绝静默改写旧案例**：
   - 原因：恪守 `R-028`，不自动迁移旧案例，缺省 `simulation` 字段按 `what-if` v1 解释，已有快照回放（`snapshots/`）保持全绿。

## 验收标准

- `AC1`：落地三层同构 `SimulationMethod` 注册表（共享纯计算契约 + Node 门禁/投影/explain 契约 + Cockpit `STUDIO_LABS` 注册表），将 `what-if` 完整包装为 Method #1，已有 `what-if` 案例行为与输出完全不变，且双端 `tsconfig`、`checks/gates/verify-client-domain-graph.ts` 与 `checks/gates/pack.ts` 全绿。
- `AC2`：`packages/bizsim-pack/src/lib/state.ts` 升级至 `SCHEMA_VERSION = 12`，支持可选 `simulation: { method, method_version }`（缺省按 `what-if` 解析）；v7–v11 旧案例无需迁移即可读取与计算（`R-028`），同步更新 `tests/contracts/module-surface.spec.ts` 与相关 specs。
- `AC3`：`packages/bizsim-pack/src/index.ts` 通过 `ctx.provide('bizsim', service)` 注册包含方法查询、确定性计算与只读检查委托的服务，具备正确卸载清理行为，不新增运行时依赖（`R-003`），且 `tests/contracts/host-exports.spec.ts` 保持全绿（`R-008`）。
- `AC4`：Wave 1 的源码生成扩展目录自动同步输出已注册方法列表；补充方法注册表负例测试（未知 method fail-closed、重复方法 ID 拒绝）与 `ctx.bizsim` 生命周期注册/卸载测试，`pnpm test`、`pnpm verify`、`pnpm typecheck` 与 `pnpm openspec:check` 全绿。

## Change map

- change_count: 1
- changes: simulation-method-registry-and-host-service
- why_this_many: 1 protected change atomically establishes the 3-layer SimulationMethod registry, state.json v12 method declaration, and zero-dep ctx.bizsim host service with what-if wrapped as Method 1
- not_split_because: The method interface, state.json method declaration, and ctx.bizsim service boundary share one atomic contract; splitting would ship an unconsumed registry or untyped state field
- landing_order: Wave 2 of 4 (after 2026-12-13-customization-legibility-and-formula-single-source; class: protected requiring human approval; prerequisite for Waves 3 and 4)

## 落地关联

- change: `simulation-method-registry-and-host-service` (archived 2026-12-13)
