---
topic: 2026-12-26-case-format-version-and-example-upgrade
intent: 盘点各类运行例子、随包样本与兼容夹具的 schema/pack 版本现状及现有迁移机制缺口，列出待共同敲定的格式演进与升级议题
---

# 例子与输出格式版本演进及升级计划 — 现状盘点与待定议题

## 1. 当前版本现状盘点（2026-12-26 实测）

- **当前运行契约**：`RUN_SCHEMA_VERSION = 14`，`SUPPORTED_SCHEMA_MIN = 7`（见 [state.ts](../../../../packages/bizsim-pack/src/lib/state.ts)），当前 pack 版本为 `0.7.3`。
- **随包只读标杆样本**：[cafe-payback/state.json](../../../../packages/bizsim-pack/specimens/cafe-payback/state.json) 为 `v12`（`0.7.3`，`stress_test` / `what-if` / `closed_unpublished`），跳过 `v13` 四向交叉校验与 `v14` 反锚定/口径护栏。
- **本地开发隔离区运行例子（`runtime/default-bsim-workspace/runs/`，共 6 个）**：全部为 `v11`（`0.6.0`–`0.6.2` 产物：`case-coffee-pilot-c2c3`、`case-community-coffee-rollout`、`case-fde-training-chengdu`、`case-game-agent-park`、`case-mindsleap-5m`、`case-opc-support`），均缺 `simulation` 声明及 `v12–v14` 字段，当前打开时触发 `agent pack mismatch`。
- **E2E 沙盒夹具（`runtime/workspaces/e2e-sandbox/fixtures/`）**：1 个 `v8`（`cockpit-smoke`）+ 4 个 `v11`（`0.5.6`）。
- **仓库回归夹具与快照**：`tests/fixtures/legacy-homes/v7-case`（`v7`）、`tests/fixtures/consistency-known-bad`（`v11` + 损坏 JSON）、`snapshots/session/lead-bsim-init`（`v14`）。

## 2. 现有机制与真实缺口

- `bsim accept-pack`（[pack-accept.ts](../../../../packages/bizsim-pack/src/lib/pack-accept.ts)）：仅处理同 schema 下的 pack 变更确认。
- `bsim migrate-case`（[case-ops.ts](../../../../packages/bizsim-pack/src/lib/case-ops.ts) 中 `transferCaseIdentity`）：拷出新副本、刷新 `agent_pack` / `run_id` 并写入 `migrated_from`，但**明确保留原 `run_schema_version` 不变**——目前尚无 `v11 → v14` / `v12 → v14` 的 schema 升级机制。
- **既有硬边界**：[R-028](../../../../openspec/rejected/run.md#r-028) 禁止静默原地自动迁移或破坏历史案件审计性；[triggers.md](../../../../openspec/triggers.md) 中的 `T-011`、`T-018`、`T-028` 分别控制重开、清理与 schema 基线巡检。
- **防漂移缺口**：目前缺少「提升 `RUN_SCHEMA_VERSION` 或发布时校核随包标杆样本版本」的约束，导致 `v14` 时代新建的随包样本停留在 `v12`。

## 3. 已定性结论（Q1–Q4，2026-12-27）

1. **Q1 四类资产分级定位**：
   - 随包标杆样本（`packages/bizsim-pack/specimens/*`）：必须追平当前 `RUN_SCHEMA_VERSION`（`v14`），保持 `session_id: null` 并通过全部 14 项 `SPECIMEN_GATES`。
   - 仓库兼容夹具（`tests/fixtures/legacy-homes/v7-case`、`tests/fixtures/consistency-known-bad`）：刻意冻结在 `v7`/`v11`，用于证明 `SUPPORTED_SCHEMA_MIN = 7` 与 `R-028`。
   - 仓库录制会话快照（`snapshots/session/lead-bsim-init`）：随当前 `RUN_SCHEMA_VERSION` 演进。
   - 本地 gitignored `runtime/` 运行例子（`runtime/default-bsim-workspace/runs/` 6× `v11`、`runtime/workspaces/e2e-sandbox/fixtures/` `v8`/`v11`）及用户真实历史案件：严禁静默原地自动迁移（`R-028`）。
2. **Q2 三层版本治理**：`run_schema_version`（`v7..v14`）为硬兼容单元（退场由 `T-028` 门控）；结构化子 schema（`decision-brief/1`、`bizsim-studio/1`、`method_version: 1`）在向后兼容增量字段上保持主版本不变，破坏性变更时同步提升 `run_schema_version`；`agent_pack`（`version` + `behaviorDigest` + `assetsDigest`）维持正交（经 `bsim accept-pack` 确认）。
3. **Q3 存量例子升级路径与边界**：`bsim migrate-case` 保持诚实 copy-forward（刷新 `run_id`/`agent_pack`、清空 `session_id`、保留原 `run_schema_version`），绝不伪造语义证据（如 `v13` `crossCheck` 引用或 `v14` verdict `basis_refs`/回执）；旧案实质性升级需从原始 BP 重开 `v14` 新案。`packages/bizsim-pack/specimens/cafe-payback` 已具备完整 `v13`+`v14` 内容（在临时副本将 `run_schema_version` 升至 `14` 并重算 `CURRENT.md` 后实测全部 14 项门禁与 `crossCheckBrief` 全绿）。
4. **Q4 防漂移门禁（零新增门禁）**：在既有 `checks/gates/pack.ts`（`checkPackStatic`）中直接复用 `RUN_SCHEMA_VERSION` 与 `resolveBundledSpecimen` 强制校验所有随包标杆样本版本等于 `RUN_SCHEMA_VERSION` 且通过 14 项门禁（`GATE_LIST` 维持 `32`），并在 `tests/contracts/doc-contract.spec.ts` 增加架构文档 `SUPPORTED_SCHEMA_MIN..RUN_SCHEMA_VERSION` 一致性断言。

## 4. 下一步

已定性并产出 issue：[2026-12-27-specimen-schema-parity-and-version-governance](../../issues/2026-12-27-specimen-schema-parity-and-version-governance.md)，经 OpenSpec change `specimen-schema-parity-and-version-governance` 落地并同步归档。
