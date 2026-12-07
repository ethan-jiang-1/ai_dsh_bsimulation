---
status: 已结
opened: 2026-12-07
type: Task
review: agent
reviewed: 2026-12-07
reviewer: subagent:b5083f54-b844-4bd7-acce-00f3238750f9
review_note: AC1: checks/types/dsh-host-bridge.d.ts + tests/contracts/dsh-host-contracts.spec.mjs + tests/contracts/dsh-client-contracts.spec.mjs + tests/entry/pack-install.entry.mjs; AC2: tests/helpers/in-memory-host-fetch.mjs + tests/contracts/dsh-slot-runtime.vitest.ts (pnpm test:client:whole 41/41); AC3: probes/e2e/cdp-harness.mjs + probes/e2e/inspector-dump.mjs + probes/analyze/dev-incident.mjs + tests/contracts/cockpit-surface-parity.spec.mjs + probes/e2e/dom-replay.mjs (pnpm test:page 8/8); AC4: tests/helpers/snapshot-replay.mjs + tests/evidence/subagent-replay.e2e.mjs + tests/evidence/llm-fault-recovery.e2e.mjs + tests/lib/evidence/trajectory-diagnose.spec.mjs + tests/contracts/cockpit-client.spec.mjs; AC5: packages/bizsim-pack/src/hitl/egress.mjs + packages/bizsim-pack/src/index.js + packages/bizsim-pack/src/host/trace-log.mjs + packages/bizsim-pack/src/lib/trajectory-diagnose.mjs + tests/lib/host/dsh-agent-loop-host.spec.mjs + pnpm coverage:gate + pnpm export-dist + pnpm test:mutants --record-baseline
---

# Issue: 落地 DSH 0.2.2 第二轮契约桥、跨端内存联调、探针排雷、多角色回放与结构化拒绝码

## 问题与期望结果

结合第二轮 DSH `dsh-v0.2.2-rc.5`（`9c2670d3bc`）与第一轮已落地能力，对照 [`2026-12-07-round2-gap-audit.md`](../research/2026-12-07-dsh-0-2-2-tooling-round2/2026-12-07-round2-gap-audit.md) 与历史 632 张退修/缺陷账本，存在五类尚未闭环但高收益、原生可借力的工程缺口：

1. **宿主侧静默飘移缺口**：Client 已有 `checks/types/dsh-client-bridge.d.ts` 与 `SlotTestRuntime`，但 `packages/bizsim-pack/src/index.js` / `src/host/` 的 DSH 宿主契约（`Context` / `Session` / `tools/pre-execute` `PreToolDecision` / `workspace-controller` / `inspector.publish`）缺少同类 TS 编译器虚拟探针；`dsh-client-contracts.spec.mjs` 未递归遍历 `SlotMap` 全槽位；`pack-install` 未运行原生 `--dump-config-schema`。
2. **Client–Host 跨端真路由联调缺口**：Web Client 契约测试仅使用静态 `makeBizSimFetchStub`，未在内存中串联真实 `registerCockpitRoutes`，也未用上游已提供的 `SlotTestRuntime` / `fast-check` 多属性验证状态机与 HTTP 参数校验。
3. **探针与浏览器/DOM 排雷缺口**：`probes/e2e/cdp-harness.mjs` 使用两步选口有竞态且仅记录 `>= 500` 网络响应；`probes/e2e/inspector-dump.mjs` 未拉取网络事件；`probes/analyze/dev-incident.mjs` 未串接 inspector 快照；`cockpit-surface-parity.spec.mjs` 缺少 ARIA 无障碍断言；`probes/e2e/dom-replay.mjs` 缺少 `Alert/Error` 可见性、嵌套交互与 `anchoredPanels` 压力 + 暗色/触控媒体回归。
4. **多角色子代理回放与 i18n AST 守卫缺口**：`tests/helpers/snapshot-replay.mjs` 已支持 `childFiles` 但全仓 0 调用方且缺 `paceMs`；`llm-fault-recovery.e2e.mjs` 未串接 `summarizeSessionLog`/`diagnoseRun`；`tests/contracts/cockpit-client.spec.mjs` 未对硬编码英文 UI 字面量与全状态枚举做 AST/字典闭环检查。
5. **Host 结构化拒绝码与 Inspector 镜像缺口**：`src/hitl/egress.mjs` 与 `src/index.js` 共 23 处 `kind: 'deny'` 未带 DSH `PreToolDecision.info`（`ToolErrorInfo { name, code }`），`trace-log.mjs` 也未将脱敏后的 `bizsim:*` 诊断事件镜像发布到可选 `ctx.get('inspector')?.publish` 并写入结构化 `errorCode` 供轨迹诊断提取。

期望结果：上述 5 类能力按「仓侧纯契约/探针/回放（零包代码改动）」与「Host 结构化拒绝码 + Inspector 镜像（含覆盖率与变异基线收口）」两步垂直落地，不改 `vendor/dsh/`、不引入第三方依赖，全部现有及新增门禁全绿。

## 当前情况

- 第一轮调研与落地已引入客户端类型桥、`dsh-llm-replay`、基础 `SlotRegistry` 契约和 `cdp-harness` / `inspector-dump` / `dom-replay` 骨架，但上述 5 个断点明确存在：
  - `egress.mjs` 22 处拒绝 + `index.js` 1 处 fail-closed 拒绝均无 `info: { name, code }`。
  - `trace-log.mjs` 仅写 `ctx.logger`，未向可选 `inspector` 服务发轻量诊断快照。
  - `snapshot-replay.mjs` 有 `childFiles` 参数但无 `paceMs`，且无真实多角色子代理回放夹具/测试。
  - `probes/e2e/cdp-harness.mjs` 使用 `allocateFreePort()` 后再传 `--remote-debugging-port=${port}`，网络告警仅计 `status >= 500`。

## 未决问题

无；经调研与盘上验证确认：`vendor/dsh` 对应 `.d.ts`、`SlotTestRuntime`、`dsh-tool-testkit`、`dsh-llm-replay` (`childFiles`/`paceMs`)、`fast-check` 与 `--dump-config-schema` 均已就绪；`packages/bizsim-pack/src/client/` 文件均控制在 400 行内（Change 1 不改包源码）；覆盖率基线与变异基线将在 Change 2  cleanly 结算。

## 下一步

1. 在 `已落地前` 先以 Change 1（`dsh-022-round2-contracts-oracles-and-replay`）落地仓侧 TS Host 契约桥、全 `SlotMap` 巡检、`--dump-config-schema` 观察、内存真 Host `SlotTestRuntime` + `fast-check`、探针与 DOM/a11y 加强、多角色回放与 i18n AST 守卫。
2. 归档 Change 1 后，以 Change 2（`host-structured-deny-codes-and-inspector-mirror`）为 Host 添加零依赖 `BizSimPolicyError` 拒绝码、可选 `ctx.get('inspector')?.publish` 镜像与轨迹诊断关联，补齐 100% 覆盖测试、完成 `export-dist` 与 `test:mutants --record-baseline` 收口并闭环本卡。

## 方案与取舍

已核查 `pnpm openspec:rejected` 与 `openspec/triggers.md`：
- **遵守 `R-001`（`vendor/dsh` 绝对只读）**：所有契约桥与 `TestRuntime` 仅消费 `vendor/dsh` 已构建导出与 `.d.ts`，零修改 `vendor/dsh/`。
- **遵守 `R-002` / `R-003`（单发布包与零运行时第三方依赖）**：Change 1 完全不触及 `packages/bizsim-pack/**`；Change 2 仅用纯 JS 字面量 `ToolErrorInfo` 和可选 `ctx.get('inspector')` 读取，不增加任何 `package.json` 依赖，也遵守 `R-041`（绝不把可选 `inspector` 放进顶层 `inject`）。
- **遵守 `R-006`（不伪造会话日志事件 / 不改写工具返回值）**：Trace 镜像严格保留在 `ctx.logger`（`bizsim-host.jsonl`）与可选 `inspector` 观察通道，绝不向 `Session.append` 写自定义事件。
- **遵守 `R-016`（有限 `ask_user_question` 超时护栏）**：`askTimeoutDecision` 保留行为不变，仅附加 `info: { name: 'BizSimPolicyError', code: 'BIZSIM_ASK_UNBOUNDED_DENY' }`，受 `T-030` 触发退役条件仍适用。
- **遵守 `R-018` / `R-042`（单真源枚举与双语字典闭环）**：状态枚举与 UI 字面量守卫复用包内真实导出与 `dictionaries-{zh,en}*.mjs`，不维护第二套手写 Allowlist。
- **遵守 `R-046` / `R-054`（最低确定性接缝 & 复用 DSH 原生能力）**：全浏览器外测保持在 `tests/` 内存运行与 `dsh-llm-replay` / `dsh-tool-testkit`，仅用 `pnpm test:page` 与 `probes/e2e/` 承载真实 DOM/CDP；`T-027` 仅因仍待人类持真实密钥录 `recording: live` 而保持 `active`（不冒充 live 录制）。

取舍：拆成 2 个 OpenSpec change 而非 1 个大变更，是因为 Change 1 纯属测试/探针/契约面（零产物/变异影响），先收口可避免把工具增强和 shipped Host 代码变更混在一起；Change 2 集中修改 `packages/bizsim-pack/src/` 并遵循 `platform/host-boundary` 合规声明及干净收尾流程。

## 验收标准

- [x] **AC1（Host/Client/Config 契约闭环）**：在 `checks/types/` 与 `tests/contracts/` 新增 Host TS 契约桥及测试并确认通过；`tests/contracts/dsh-client-contracts.spec.mjs` 递归检查 DSH `SlotMap` 全槽位；`tests/entry/pack-install.entry.mjs` 验证 `dsh --profile bizsim --dump-config-schema` 产出无 BizSim patch 错误。
- [x] **AC2（Client–Host 内存真路由与性质测试）**：在 `tests/helpers/` 新增内存 `registerCockpitRoutes` 适配器，在 `tests/contracts/` 新增基于 `SlotTestRuntime` + `fast-check` 的 Vitest 套件，并通过 `pnpm test:client:whole` 验证真实 HTTP 400 fail-closed 与多属性不变量。
- [x] **AC3（探针排雷与 DOM/a11y 预言机）**：`probes/e2e/cdp-harness.mjs` 改用原子 `--remote-debugging-port=0` 并将 `>= 400` 记入网络失败；`probes/e2e/inspector-dump.mjs` 与 `probes/analyze/dev-incident.mjs` 支持 `--with-network` / `--with-inspector`；`cockpit-surface-parity.spec.mjs` 含无障碍 ARIA 断言；`probes/e2e/dom-replay.mjs` 增加错误提示可见性、交互嵌套、`anchoredPanels` 压力与 dark/coarse-pointer 回放并通过 `pnpm test:page` 及 `tests/checks/e2e/*.test.mjs`。
- [x] **AC4（多角色回放、故障自诊断与 i18n AST 守卫）**：`tests/helpers/snapshot-replay.mjs` 支持 `paceMs` 并接入 `tests/evidence/` 新增的多角色 `childFiles` 回放 `.e2e.mjs` 且通过；`tests/evidence/llm-fault-recovery.e2e.mjs` 与 `tests/lib/evidence/trajectory-diagnose.spec.mjs` 校验工具/子代理故障提取；`tests/contracts/cockpit-client.spec.mjs` 检查双语字典与全状态枚举及英文硬编码 UI 字面量 AST 守卫。
- [x] **AC5（Host 结构化拒绝码、Inspector 镜像与干净结算）**：`egress.mjs` 与 `index.js` 全 23 处拒绝返回稳定 `ToolErrorInfo`（`BizSimPolicyError`, `BIZSIM_*`）；`trace-log.mjs` 向可选 `ctx.get('inspector')?.publish` 镜像发布脱敏事件并记录 `errorCode`；`trajectory-diagnose.mjs` 提取 `errorCode`；新增 `dsh-tool-testkit` 集成测试且 `pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:client:whole && pnpm test:page` 全绿，并完成 `pnpm export-dist` 与 `pnpm test:mutants --record-baseline` 干净结算。

## Change map

- change_count: 2
- changes: `dsh-022-round2-contracts-oracles-and-replay`, `host-structured-deny-codes-and-inspector-mirror`
- carried_by: none
- why_this_many: Change 1 isolates pure repo-side tooling, type-bridges, slot-runtime integration, probes, replay, and AST i18n checks (zero `packages/bizsim-pack/**` edits); Change 2 isolates shipped Host changes (`ToolErrorInfo` deny codes, fail-soft inspector publish mirror, trajectory `errorCode` extraction), coverage-baseline compliance, and clean dist/mutant settlement.
- not_split_because: All Change 1 test/probe enhancements are cohesive verification-infrastructure improvements with zero runtime risk; splitting them into micro-changes would churn docs and verification runs five times without independent rollback value. All Change 2 host trace/deny/diagnostic changes share the same `ToolErrorInfo.code` contract.
- landing_order: `dsh-022-round2-contracts-oracles-and-replay` (1/2) -> `host-structured-deny-codes-and-inspector-mirror` (2/2)

## 落地关联

- change: `dsh-022-round2-contracts-oracles-and-replay` (archived 2026-12-07)
- change: `host-structured-deny-codes-and-inspector-mirror` (archived 2026-12-07)
