---
topic: 2026-12-26-case-format-version-and-example-upgrade
intent: 盘点各类运行例子、随包样本与兼容夹具的 schema/pack 版本现状及现有迁移机制缺口，列出待共同敲定的格式演进与升级议题
---

# 例子与输出格式版本演进及升级计划 — 现状盘点与待定议题

## 1. 当前版本现状盘点（2026-12-26 实测）

- **当前运行契约**：`RUN_SCHEMA_VERSION = 14`，`SUPPORTED_SCHEMA_MIN = 7`（见 [state.ts](../../../packages/bizsim-pack/src/lib/state.ts)），当前 pack 版本为 `0.7.3`。
- **随包只读标杆样本**：[cafe-payback/state.json](../../../packages/bizsim-pack/specimens/cafe-payback/state.json) 为 `v12`（`0.7.3`，`stress_test` / `what-if` / `closed_unpublished`），跳过 `v13` 四向交叉校验与 `v14` 反锚定/口径护栏。
- **本地开发隔离区运行例子（`runtime/default-bsim-workspace/runs/`，共 6 个）**：全部为 `v11`（`0.6.0`–`0.6.2` 产物：`case-coffee-pilot-c2c3`、`case-community-coffee-rollout`、`case-fde-training-chengdu`、`case-game-agent-park`、`case-mindsleap-5m`、`case-opc-support`），均缺 `simulation` 声明及 `v12–v14` 字段，当前打开时触发 `agent pack mismatch`。
- **E2E 沙盒夹具（`runtime/workspaces/e2e-sandbox/fixtures/`）**：1 个 `v8`（`cockpit-smoke`）+ 4 个 `v11`（`0.5.6`）。
- **仓库回归夹具与快照**：`tests/fixtures/legacy-homes/v7-case`（`v7`）、`tests/fixtures/consistency-known-bad`（`v11` + 损坏 JSON）、`snapshots/session/lead-bsim-init`（`v14`）。

## 2. 现有机制与真实缺口

- `bsim accept-pack`（[pack-accept.ts](../../../packages/bizsim-pack/src/lib/pack-accept.ts)）：仅处理同 schema 下的 pack 变更确认。
- `bsim migrate-case`（[case-ops.ts](../../../packages/bizsim-pack/src/lib/case-ops.ts) 中 `transferCaseIdentity`）：拷出新副本、刷新 `agent_pack` / `run_id` 并写入 `migrated_from`，但**明确保留原 `run_schema_version` 不变**——目前尚无 `v11 → v14` / `v12 → v14` 的 schema 升级机制。
- **既有硬边界**：[R-028](../../../openspec/rejected/run.md#r-028) 禁止静默原地自动迁移或破坏历史案件审计性；[triggers.md](../../../openspec/triggers.md) 中的 `T-011`、`T-018`、`T-028` 分别控制重开、清理与 schema 基线巡检。
- **防漂移缺口**：目前缺少「提升 `RUN_SCHEMA_VERSION` 或发布时校核随包标杆样本版本」的约束，导致 `v14` 时代新建的随包样本停留在 `v12`。

## 3. 待共同琢磨的 4 个核心决策问题

1. **Q1 例子分级与版本定位**：四类资产（随包标杆样本 `specimens/`、开发演示库、回归旧版兼容夹具、用户真实历史案件）分别该「强制追最新 schema」「按需拷贝升级」还是「刻意冻结旧版」？
2. **Q2 今后输出格式与版本治理计划**：`state.json`、`DECISION.json`、`FINAL.md`、`scenarios/` 在后续迭代中如何管理破坏性/增量变更？是否区分「内部门禁 schema 版本」与「对外交付物/示例格式版本」并明确兼容窗口？
3. **Q3 存量例子的升级路径与边界**：对于 `v11 → v14` / `v12 → v14`，哪些结构字段适合做显式拷贝升级（扩展 `migrate-case` 或新建升版命令），哪些新增语义门禁字段（如 `v13` `gaps[].basis_ref` / `scenarios[]`、`v14` `basis_refs` / `bp_only`）无法机械捏造、必须重跑或人工补齐？本地演示库 6 个 `v11` 案子怎么处置？
4. **Q4 防止未来再次掉队的机制**：每次 bump `RUN_SCHEMA_VERSION` 时，如何用门禁或发布清单保证随包示例与文档同步更新，不再出现版本倒挂？

## 4. 下一步

与 Owner 逐一对齐 Q1–Q4，收束结论后拆成明确的 issue / OpenSpec change；本研究题本身不授权直接改代码或动存量案件。
