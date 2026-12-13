---
status: 已结
opened: 2026-12-13
type: Feature
review: user
reviewed: 2026-12-13
reviewer: human:user
review_note: AC1: packages/bizsim-pack/src/host/typed-tools.ts registers bizsim_calc/bizsim_state/bizsim_check with DSH JSON Schemas verified by tests/lib/host/host-typed-tools.spec.ts; AC2: dual R-014 isolation (when + ctx.tools.guard() returning BIZSIM_TOOL_ROLE_DENIED) verified by tests/lib/host/host-typed-tools.spec.ts and tests/contracts/tool-parity.spec.ts; AC3: multi-method execution across what-if and multi-period-cashflow without mutating state.json verified by tests/lib/host/host-typed-tools.spec.ts; AC4: pnpm build:pack, pnpm test:coverage, tests/contracts/host-exports.spec.ts, tests/evidence/snapshot-scenarios.e2e.ts, and pnpm verify --strict-warnings pass green
---

# Issue: 为模拟内循环暴露条件挂载、Lead 专用的 DSH Typed Tools（bizsim_calc / bizsim_state / bizsim_check）

> 来源研究：[面向后续演进的 BizSim 柔韧扩展框架与 Fresh Agent 显性化设计](../research/2026-12-13-extensible-bizsim-framework-and-agent-legibility/README.md)（架构总论：[extensible-bizsim-framework-and-agent-legibility.md](../research/2026-12-13-extensible-bizsim-framework-and-agent-legibility/extensible-bizsim-framework-and-agent-legibility.md)；源码验真与 Blueprint：[2026-12-13-technical-seam-and-issue-blueprint.md](../research/2026-12-13-extensible-bizsim-framework-and-agent-legibility/2026-12-13-technical-seam-and-issue-blueprint.md)）

## 问题与期望结果

### 问题

1. **模拟内循环过度依赖 `bash` 文本拼装**：当前 Lead 每次执行 `bsim calc`、`bsim status` 与 `bsim check` 都需经过 shell 命令字符串拼装与文本输出解析，无法享受 DSH Typed Tool 的 JSON Schema 参数校验与结构化返回，也容易触发反复试错CLI语法或读取源码猜测门禁规则的问题（参见 `openspec/triggers.md` `T-034`）。
2. **宿主直接全局注册工具会破坏 Worker 最小权限隔离（`R-014`）**：若直接在宿主插件注册工具而无严格条件过滤与执行守卫，DSH 会将其遗传给 `analyst` / `critic` / `panelist` / `validator` 子代理会话，违背 `R-014` 且膨胀常规非 BizSim 会话的工具上下文。

### 期望结果

在 [Wave 2（已结）](./2026-12-13-simulation-method-registry-and-host-service.md) `ctx.bizsim` 服务与 [Wave 3（已结）](./2026-12-13-multi-period-cashflow-simulation-method.md) 多方法验证完成后，在宿主插件为 Lead 模拟内循环暴露最小、Thin Adapter 形态的 3 个 DSH Typed Tools：
1. **`bizsim_calc`、`bizsim_state`、`bizsim_check` 三个结构化工具**：通过零依赖 `ctx.tools.register(rawDef, { when })` 注册，100% 委托给 `ctx.bizsim`（保证与 `bsim` CLI 同构单源逻辑、零商业逻辑分叉），结构化 JSON Schema 同时兼容 `what-if` 与 `multi-period-cashflow` 两种方法。
2. **条件挂载 + 单调防御纵深隔离（严格守卫 `R-014`）**：
   - 可见性 predicate `when`：仅当会话归属预设为 `lead` 且当前工作区存在活跃 BizSim 案例时才暴露上述 3 个工具（普通问答或其它工作区零污染）；
   - 执行层单调守卫 `ctx.tools.guard()`：再次校验调用者预设确为 `lead`，显式拒绝任何 worker 预设直接或间接调用。
3. **保留 CLI 唯一全量权威**：`init` / `advance` / `publish` / `export` / `doctor` 等外循环生命周期命令与 headless/CI 入口仍归 `bsim` CLI 唯一负责，不镜像多余子命令以免工具集膨胀（`R-015`）。
4. **真宿主组合契约与负例测试**：更新 `tests/contracts/tool-parity.spec.ts`，并新增基于真实 DSH `ToolsService` + `AgentPresetRegistry` 组合的负例契约测试，证明非 Lead 角色不可见且不可调用上述工具、非案例工作区零挂载，且 `tests/contracts/host-exports.spec.ts` 保持全绿（`R-008`）。

### 明确不做

- 本卡**绝不导入或挂载** `vendor/dsh/packages/experimental/<pkg>`（如 Python PTC 运行时，`checks/gates/host-boundary.ts` 与 `checks/gates/pack.ts` 硬禁止）。
- 本卡**不向** worker 预设（`analyst`、`critic`、`panelist`、`validator`）挂载任何 BizSim/写/shell 工具（`R-014`）。
- 本卡**不引入**第三方运行时 npm 依赖（`R-003`），**不向** DSH session log 追加自定义 telemetry 事件（`R-006`）。
- 本卡**不在未有实测瓶颈前**提前挂载 `dsh-ptc-runtime` 或 `dsh-tool-workflow`。

## 当前情况

1. Round 2 已逐行检查 `vendor/dsh` 工具注册源码，确认 `ctx.tools.register(rawDef, { when })` 原生接受纯 JSON Schema 对象定义，无需新增 `@deepseek-ai/dsh-tools` 运行时依赖；同时 `agentPresets.presetForSession(agent.session)` 可精确识别调用会话的预设 ID，用于同时构筑 `when` 与 `ctx.tools.guard()` 防线。
2. 若将来确实出现多方法批量参数扫描或专家并发编排瓶颈，可在已稳定包 `dsh-ptc-runtime`（Node 版）或 `dsh-tool-workflow` 之间按实测证据再单开后续评估，前提是同步更新 `peerDependencies` 与 `tests/contracts/tool-parity.spec.ts`（且绝不碰 `experimental/*`）。
3. 本卡作为 4 波次演进的收官阶段（Wave 4），依赖 Wave 2（`ctx.bizsim` 服务）与 Wave 3（多方法结构验证）。

## 未决问题

（无——已全部定案：Wave 2 `ctx.bizsim` 与 Wave 3 `multi-period-cashflow` 已归档；`bizsim_calc` 默认无副作用试算预览 `write: false`，仅在显式 `write: true` 时经 `ctx.bizsim.runCaseCalc(runDir, { write: true })` 写回 `scenarios/` 下推导产物并严守 `R-019` 绝不写 `state.json`；继续保持 `dsh-ptc-runtime` 与 `dsh-tool-workflow` 延后、`R-014` `when` + `ctx.tools.guard()` 双重隔离。）

## 下一步

Wave 2 与 Wave 3 已归档，`bizsim_calc` 读写契约及 3 个 Thin Adapter JSON Schema 已定稿；将本卡推进至 `待落地` 并发起 OpenSpec 变更 `dsh-typed-tools-for-simulation-loop` 实施落地。

## 方案与取舍

> 已核查禁区与挂起条件：`openspec/rejected/agent.md`（`R-014`、`R-015`、`R-018`）、`openspec/rejected/platform.md`（`R-001`、`R-003`、`R-006`、`R-008`）、`openspec/rejected/run.md`（`R-019`、`R-021`、`R-023`、`R-026`）、`openspec/triggers.md`（`T-001`、`T-027`、`T-034`）。

1. **只暴露 3 个高频内循环 Thin Adapter 工具，拒绝把 `bsim` CLI 全部子命令镜像为 Tools**：
   - 原因：镜像 `init` / `advance` / `publish` / `export` 会膨胀每轮工具 schema 体积（违反 `R-015` 低上下文开销原则）且稀释 `bsim` CLI 在人工/CI/headless 场景下的一致性；高频内循环只剩 `calc` / `state` / `check` 三个热点。
2. **`when` + `ctx.tools.guard()` 双重防线与真实 `ToolsService` 负例测试**：
   - 原因：`ctx.tools.register` 是宿主全局行为，单靠 prompt 嘱咐或仅靠 UI 隐藏无法阻止 worker 会话在模型层意外看见或调用工具；双重机械守卫并在真 DSH 容器中用负例回归锁死 `R-014`。
3. **显式排除 `vendor/dsh/packages/experimental/<pkg>`**：
   - 原因：`checks/gates/host-boundary.ts` 与 `checks/gates/pack.ts` 对实验性包一票红灯否决，维护成本与上游漂移风险过高。

## 验收标准

- `AC1`：在零新增第三方运行时依赖（`R-003`）前提下，通过 `ctx.tools.register` 注册 `bizsim_calc`、`bizsim_state`、`bizsim_check` 三个 Thin Adapter Typed Tools，全部委托给 `ctx.bizsim`，与 `bsim` CLI 共享同一计算/门禁内核，且输入输出覆盖 `what-if` 与 `multi-period-cashflow`。
- `AC2`：三个工具同时配置条件挂载 `when`（仅 `lead` 预设且当前工作区存在活跃 BizSim 案例时可见）与单调执行守卫 `ctx.tools.guard()`（拒绝非 `lead` 会话执行），严格守卫 `R-014` 不向 worker 泄露工具且不污染非 BizSim 会话。
- `AC3`：新增基于真实 DSH `ToolsService` + `AgentPresetRegistry` 组合的契约与负例测试（证明 `analyst`/`critic`/`panelist`/`validator` 不可见且不可调、非案例目录不挂载），并同步更新 `tests/contracts/tool-parity.spec.ts` 与保持 `tests/contracts/host-exports.spec.ts`（`R-008`）全绿。
- `AC4`：不引入任何 `vendor/dsh/packages/experimental/<pkg>` 依赖，不向 DSH session log 写入自定义事件（`R-006`），运行 `pnpm test`、`pnpm verify`、`pnpm typecheck` 与 `pnpm openspec:check` 全绿。

## Change map

- change_count: 1
- changes: dsh-typed-tools-for-simulation-loop
- why_this_many: 1 contract change delivers the minimal 3-tool Lead-only Typed Tool adapter over ctx.bizsim with dual R-014 isolation guards and ToolsService verification
- not_split_because: All three inner-loop tools share one host registration, when/guard policy, and ToolsService + AgentPresetRegistry parity test harness
- landing_order: Wave 4 of 4 (after 2026-12-13-simulation-method-registry-and-host-service and 2026-12-13-multi-period-cashflow-simulation-method)

## 落地关联

- change: `dsh-typed-tools-for-simulation-loop` (archived 2026-12-13)
