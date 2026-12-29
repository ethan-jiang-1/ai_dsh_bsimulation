---
status: 待落地
opened: 2026-12-29
type: Feature
---

# Issue: 推演引擎开闭骨架、20 处泄漏清零与自说明发现机制（Phase 0A）

> 来源研究：[2026-12-29-simulation-engine-architecture](../research/2026-12-29-simulation-engine-architecture/README.md)（[三路独立对抗审计台账](../research/2026-12-29-simulation-engine-architecture/adversarial-audit-and-hardening.md) · [引擎规范与五引擎设计](../research/2026-12-29-simulation-engine-architecture/engine-manifest-and-five-engines.md)）

## 问题与期望结果

当前 BizSim 仅内置 2 个模拟引擎（`what-if`、`multi-period-cashflow`），但代码库中散布 **20 处 2 引擎硬编码泄漏**，且引擎缺少显性自说明元数据与受控改选机制：
- 新增第 3 个引擎（如 `funnel-cohort`）必须手动改动 `navigation`、`scenario-render`、`brief-crosscheck`、`panel-render`、`iteration-diff`、`pack`、`gate-hints`、`artifact-schemas`、`workspace` 等核心管线，违背开闭原则并触发 `pnpm dup` 重复代码告警；
- `packages/bizsim-pack/src/shared/what-if.ts` 的单位校验器将天数 `days` 误当成周期速率且缺少 `click`/`return`/`buyer`/`份` 等计数分母，直接阻断新引擎的 `R-033` 合法单位；
- Lead 选型依赖 `presets/lead/skills/start/SKILL.md` 手写硬编码，既未把引擎能力边界自说明化，也不允许在 `basis` 抽完真实数据后、经人确认前改选引擎，且 `bsim rerun` 跨迭代换引擎时缺少 `state.json` 快照与泛化 `IterationMetricChange.source`。

**期望结果（Phase 0A 底座）**：
1. 一次性清零全部 Node/CLI/协议/宿主层 2 引擎硬编码泄漏，抽出 `NodeSimulationMethod` v2、共享 `method-kit.ts`（拟置于 `packages/bizsim-pack/src/lib/methods/`）与共享 `primitives.ts`（拟置于 `packages/bizsim-pack/src/shared/methods/`，拆清期间速率与时长标量、补全计数词表、统一 `roundHalfAway`/`ceilExact`/`resolvePayback`）；
2. 为每个引擎引入显性 ID + 类 SKILL 的 `ENGINE.md` 自说明单一事实源，并建设确定性生成器 `method-manifests.ts --check`（拟置于 `tools/build/`，接入 `checks/gates/pack.ts`、`tools/build/pack.ts` 与 `checks/gates/surface-source.ts`），分别产出轻量同构元数据 `manifests.generated.ts`（拟置于 `packages/bizsim-pack/src/shared/methods/`，绝不把 SOP 塞进浏览器包）与 Node 侧完整 SOP 指南 `guides.generated.ts`（拟置于 `packages/bizsim-pack/src/lib/methods/`），同时暴露 `bsim methods` CLI；
3. 落地带审批硬锁的 `bsim method set <run> --method <id>`（与 `bizsim_case({ action: 'method_set' })`）：允许在 `phase ∈ {intake, framed, basis}` 且 `basis_digest === null` 且 `checkAuthorize(runDir).ok === false` 且无冲突情景工件时零 `ask_receipt` 改选引擎（调 `mutateStateWithAudit` 同步 `CURRENT.md` 与 `journal.md`，`RUN_SCHEMA_VERSION` 保持 `14` 不升版），彻底封死“人类点完 `basis_authorize approve` 后 Agent 偷换引擎”的漏洞；
4. 落地强化版 S1 发现链路：退役 `packages/bizsim-pack/presets/lead/skills/multi-period-cashflow/SKILL.md`（`-179 B`），新增生成器防漂移的 Lead 专属静态 `sim-engines` Skill（`SKILL.md` 拟置于 `packages/bizsim-pack/presets/lead/skills/sim-engines/`，净增约 `+21 B`，守住 `R-015` `2,200 B` 字节上限），并新增第 8 个只读进程内工具 `bizsim_methods({ action: 'list' | 'describe', method? })`（Lead 预建案与案中均可用，严格对子代理与 view 会话拒绝）；
5. 补齐跨引擎 `bsim rerun`（快照 `state.json`）与 `bsim diff`（`IterationMetricChange.source` 放宽为 `string`），提升 `case-anchor.ts` 中 `method=<id>` 的截断保留优先级，透传 `gate-hints.ts` 的 `methodId`，并在 `openspec/triggers.md` 登记外部伴生插件触发器 `T-038`。

## 当前情况

- 研究题 [2026-12-29-simulation-engine-architecture](../research/2026-12-29-simulation-engine-architecture/README.md) 已完成红蓝对抗、五页离线原型与三路独立冷启动源码审计并经用户拍板定案。
- 三路审计核实的 20 处硬编码泄漏与 `A-03`、`A-06`、`P-03`、`P-04`、`P-07`、`M-05` 全部具备源码级行号证据与验证方案（详见 [adversarial-audit-and-hardening.md](../research/2026-12-29-simulation-engine-architecture/adversarial-audit-and-hardening.md)）。
- 现有两套引擎（`what-if`、`multi-period-cashflow`）与 `RUN_SCHEMA_VERSION = 14` 保持 100% 向后兼容；`vendor/dsh/` 保持零修改。

## 未决问题

无阻塞性未决问题。全部 5 项架构拍板点（方案 A+ 单包同构、强化版 S1 发现、审批硬锁两段式绑定、Phase 0A/0B/1/2 节奏、单主引擎+辅视角）均已由用户拍板确认。

## 下一步

1. 按 `## Change map` 依次开启并归档 3 个 OpenSpec Change（严格一次仅活跃 1 个 Change）：
   - `1/3`：`engine-open-closed-spine-and-manifests`
   - `2/3`：`engine-method-set-and-lead-discovery`
   - `3/3`：`lead-sim-engines-skill-and-routing`
2. Change `3/3` 归档时同步关闭本卡，随后进入 Phase 0B（[2026-12-29-ux-v10-engine-showcase-and-settings](2026-12-29-ux-v10-engine-showcase-and-settings.md)）。

## 方案与取舍

核查 `openspec/rejected/`（`platform.md`、`agent.md`、`run.md`、`artifacts.md`）与 `openspec/triggers.md`：
- **严守 `R-001`（`vendor/dsh` 只读）、`R-002`（单发布包）、`R-003`（零运行时 npm 依赖）、`R-011`（`behaviorDigest` 可复现）**：放弃多 tarball 伴生包拆分（方案 B）与 PTC/MCP 算账（方案 C），所有核心引擎保留单包同构；将“外部伴生引擎插件包”登记为可观察触发器 **`T-038`**。
- **严守 `R-014`（子代理工具与知识隔离）与 `R-015`（Prompt/Skill 字节预算）**：经源码实测 `ctx.skills.registerProvider` 会向全局层注入并泄漏给全部 4 个子代理且绕过 `surface.ts` 计量，因此**明确放弃全局 Skill Provider**，采用强化版 S1（Lead 专属单静态 `sim-engines` Skill + Lead 专属只读工具 `bizsim_methods`）。
- **严守 `R-019`（`bsim` 单一 `state.json` 写者）与 `R-023`（人类审批所有权）**：`bsim method set` 走 `mutateStateWithAudit` 并以 `!checkAuthorize(runDir).ok` 硬拦截“批卡后偷换引擎”，`RUN_SCHEMA_VERSION` 稳守 `14`。
- **严守 `R-032` / `R-033` / `R-060`**：拒绝 LLM 生成的 JSON 公式图 DSL（防自评与 Greenspun 陷阱），通过 `primitives.ts` 统一区分时长标量（`days`/`天`）与周期速率（`/month`），绝不做静默单位换算。
- **关联触发器**：`T-034`（引擎 SOP 与最小 JSON 骨架通过 `bizsim_methods(describe)` 一次性可读，无需读包源码）、`T-038`（新登记外部伴生插件触发器）。

## OpenSpec 落点

- capability: `openspec/specs/artifacts/scenarios`, `openspec/specs/run/lifecycle`, `openspec/specs/run/protocol`, `openspec/specs/platform/host-runtime`, `openspec/specs/agent/orchestration`
- 入口: `bsim methods`、`bsim method set <run> --method <id>`、`bsim rerun` / `bsim diff`、Lead 工具 `bizsim_methods` 与 `bizsim_case({ action: 'method_set' })`、Lead Skill `sim-engines`、`pnpm verify`
- 看到: 两套现有引擎具备标准 `ENGINE.md` 与生成器同步产出的同构元数据/Node SOP；Node/CLI 核心管线零 2 引擎硬编码分支；`bsim method set` 在未授权 `basis` 前安全改选、授权后硬拒绝；Lead 预建案与案中均可调用 `bizsim_methods` 发现引擎而子代理被拒；`sim-engines` 替代 `multi-period-cashflow` 且 `skillCatalogBytes` 与 `totalPatchBytes` 仍在红线内
- 反例: `ENGINE.md` 与生成文件漂移时 `pack` 门禁未变红；`basis_authorize approve` 之后 `bsim method set` 仍允许改引擎；子代理或 view 会话能调用 `bizsim_methods`；长 slug 下 `case-anchor` 裁掉 `method=<id>`；`primitives.ts` 仍把 `days` 当成 `period: 'day'` 拒掉合法周/月账期；跨引擎 `bsim rerun` 后 `bsim diff` 崩溃或漏报指标
- 证据面: `tests/lib/method/simulation-methods.spec.ts`、`tests/lib/method/calc.spec.ts`、`tests/lib/method/multi-period-cashflow.spec.ts`、`tests/lib/run/failure-rerun.e2e.ts`、`tests/cli/calc.e2e.ts`、`tests/contracts/artifact-schema-registry.spec.ts`、`tests/contracts/carrier-consistency.spec.ts`、`tests/contracts/preset-instruction-truth.spec.ts`、`tests/contracts/tool-parity.spec.ts`、`pnpm verify:closeout`
- 明确不做: 不修改 `vendor/dsh/`；不新增前端 UX v10 页面/样例（归 Phase 0B）；不实现引擎 #3/#4/#5 业务计算内核（归 Phase 1/2）；不引入全局 `ctx.skills.registerProvider` 或外部动态插件加载；不升 `RUN_SCHEMA_VERSION`

## Change map

- change_count: 3
- changes: engine-open-closed-spine-and-manifests, engine-method-set-and-lead-discovery, lead-sim-engines-skill-and-routing
- why_this_many: `checks/gates/openspec.ts` 硬限单 Change `MAX_DELTA_CAPABILITIES = 2` 且 `MAX_DELTA_REQUIREMENTS = 4`；Phase 0A 跨越 `artifacts/scenarios`、`run/lifecycle`、`run/protocol`、`platform/host-runtime`、`agent/orchestration` 共 5 个 capability，按「静态开闭骨架与清单生成 → 状态机改选与宿主发现工具 → Lead Skill 目录与路由指引」拆为 3 个严格递进的 Change，每个 Change 仅触及 1–2 个 capability 且可独立红绿验证。
- not_split_because: 每个 Change 内部共享单一契约边界（例如 `bsim method set` 与 `bizsim_case.method_set`、`bizsim_methods` 共同定义运行时改选与发现契约），进一步拆细只会制造半成品中间态。
- landing_order: 1. `engine-open-closed-spine-and-manifests`（`artifacts/scenarios` + `run/lifecycle`） → 2. `engine-method-set-and-lead-discovery`（`run/protocol` + `platform/host-runtime`） → 3. `lead-sim-engines-skill-and-routing`（`agent/orchestration`）

## 验收标准

- AC1: `NodeSimulationMethod` v2、`method-kit.ts` 与 `primitives.ts` 落地，清零 `navigation.ts`、`scenario-render.ts`、`brief-crosscheck.ts`、`panel-render.ts`、`iteration-diff.ts`、`pack.ts`、`artifact-schemas.ts`、`workspace.ts`、`gate-hints.ts` 中全部 Node/CLI 侧 2 引擎硬编码；`primitives.ts` 严格分离时长标量（`days`/`天`）与周期速率并补全 `click`/`return`/`buyer`/`份` 词表与 ISO 币种校验，现有 `what-if` 与 `multi-period-cashflow` 回归全绿。
- AC2: 为 `what-if` 与 `multi-period-cashflow` 落地 `ENGINE.md` 与确定性生成器 `method-manifests.ts --check`（接入 `checks/gates/pack.ts`、`tools/build/pack.ts` 哈希集与 `checks/gates/surface-source.ts`），产出 `manifests.generated.ts`（轻量同构、无 SOP 正文）与 `guides.generated.ts`（Node 侧 SOP+最小 JSON 骨架），并上线 `bsim methods [--json] [--describe <id>]`；篡改 `ENGINE.md` 未重生成时 `pack` 门禁必红。
- AC3: `bsim rerun` 在 `history/iter-<n>/` 一并快照 `state.json`，`IterationMetricChange.source` 放宽为 `string`，`bsim diff` 可跨引擎无损比对迭代变化；`openspec/triggers.md` 新增登记 `T-038`（外部伴生引擎插件触发器）。
- AC4: `bsim method set <run> --method <id>` 与 `bizsim_case({ action: 'method_set' })` 在 `phase ∈ {intake, framed, basis}`、`basis_digest === null`、`!checkAuthorize(runDir).ok` 且无冲突情景工件时经 `mutateStateWithAudit` 更新 `state.json`/`CURRENT.md`/`journal.md` 且不消耗 `ask_receipt`；当已存在匹配摘要的 `basis_authorize approve`、阶段越界或存在冲突情景工件时一律 fail-closed 拒绝；`RUN_SCHEMA_VERSION` 保持 `14`。
- AC5: `ctx.bizsim` 暴露引擎清单查询并注册第 8 个只读进程内工具 `bizsim_methods({ action: 'list' | 'describe', method? })`（Lead 预建案与案中均可调用，子代理与 view 会话严格拒绝）；`case-anchor.ts` 保证长 slug 截断时优先保留 `method=<id>`；`typed-tools.ts` 与 `commands/check.ts` 将 `methodId` 透传至 `deriveGateHints`。
- AC6: 退役 `presets/lead/skills/multi-period-cashflow/SKILL.md`，落地生成器校验的 Lead 专属静态 `sim-engines` Skill（`description` 以 `"Use "` 开头且无未引号冒号），更新 `start`/`basis`/`simulate` 技能指引采用 `bizsim_methods` 与 `basis_authorize` 前改选流程，同步更新 `carrier-consistency.spec.ts`、`preset-instruction-truth.spec.ts`、`artifact-schema-registry.spec.ts` 与相关 README；`R-015` 字节预算与 `pnpm verify:closeout` 全绿。
