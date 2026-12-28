---
status: 已结
opened: 2026-12-28
type: Task
review: user
reviewed: 2026-12-28
reviewer: human:bowhead
review_note: AC1: tests/lib/run/schema-corpus.spec.ts + tests/cli/cross-consumer-dirty-home.e2e.ts; AC2: checks/gates/openspec.ts + pnpm openspec:check; AC3: openspec/specs/run/legacy/spec.md + docs/reference/spec-trace.md + tests/contracts/doc-contract.spec.ts; AC4: falsifier FALSIFIER_EXIT=1 + 3-lane sweep (checks 126/126, spec 188/199->all 11 fixed, e2e 68/77->all 9 fixed) + targeted 21 suites green + pnpm verify --strict-warnings 32/32
---

# Issue: T-028 滑动窗口退场：将 SUPPORTED_SCHEMA_MIN 从 v7 提升至 v11

> 来源调研：[_backlog/_archive/research/2026-12-28-output-schema-compat-and-legacy-audit/README.md](../research/2026-12-28-output-schema-compat-and-legacy-audit/README.md)

## 问题与期望结果

按照已批准的 Pre-MVP 滑动窗口治理策略与 `T-028`（`openspec/triggers.md`），Wave 1–4 已完成协议兼容、写安全守卫、统一产物 Schema 注册表与 Cockpit 只读降噪。现在将 `SUPPORTED_SCHEMA_MIN` 从 `7` 提升至 `11`，正式退场 `v7..v10`，同时确保：
1. 所有存量有价值的 `v11` 真例继续保持受支持、零原地改盘、正常只读展示；
2. 已退场的 `v7..v10` 在 `checkAgentPack` / `mutateState` / `accept-pack` / `migrate-case` 明确 fail-closed 报错并投影为只读 `incompatible`；
3. `checks/gates/openspec.ts` 的 `supportedSchemaMin()` 优先读取真源 `packages/bizsim-pack/src/lib/state.ts`，不再静默跌回硬编码 `7`；
4. `openspec/specs/run/legacy/spec.md` 与 `docs/reference/spec-trace.md`、`docs/architecture/{data-and-storage,run-state}.md`、`openspec/rejected/run.md`、`openspec/CAPABILITIES.md` 同步清理退场 `v7`/`v8` 契约。

## 当前情况

- `packages/bizsim-pack/src/lib/state.ts:56` 仍为 `SUPPORTED_SCHEMA_MIN = 7`。
- `checks/gates/openspec.ts:104-116` 读取 `packages/bizsim-pack/src/lib/compat.ts`（不包含 `SUPPORTED_SCHEMA_MIN` 定义），导致始终回落到默认值 `7`。
- `openspec/specs/run/legacy/spec.md` 仍保留 4 条已退场的 `v7`/`v8` 条目；`docs/reference/spec-trace.md:160-163` 仍指向这 4 条。

## 未决问题

无；人类负责人 `human: bowhead` 已于 `2026-12-28` 批准 Pre-MVP 滑动窗口方案（保活 `v11`、提窗退场 `v7..v10`）。

## 下一步

通过单变更 `raise-supported-schema-min-to-v11`（`class: protected`, `approver: human: bowhead`, `date: 2026-12-28`）完成代码、门禁真源、主 spec、文档与测试更新，归档后收口整条调研线。

## 方案与取舍

- 命中 `R-028`：继续禁止静默原地改盘迁移与基于 `behaviorDigest` 的硬不兼容判定；通过受控 `T-028` 提窗（`v7..v14` → `v11..v14`）退场旧窗口。
- 保留 `run/legacy` 中 `Unversioned legacy runs keep filtered gates without migration` 一条，仅用 `## REMOVED Requirements` 移除 4 条 `v7`/`v8` 条目（不触发 `retire_capabilities: true`）。
- 保留 `tests/fixtures/legacy-homes/v7-case` 与 `tests/fixtures/schema-corpus/v7` 原盘冻结不改，仅将其断言更新为退场 `< SUPPORTED_SCHEMA_MIN` fail-closed 行为。

## OpenSpec 落点

- capability: `openspec/specs/run/protocol`, `openspec/specs/run/legacy`
- 入口: `checkAgentPack`, `mutateState`, `bsim accept-pack`, `bsim migrate-case`, `buildProjection`, `pnpm openspec:check`
- 看到: `SUPPORTED_SCHEMA_MIN === 11`（范围 `v11..v14`），`v7..v10` 在写入口/兼容门禁 fail-closed 并只读投影为 `incompatible`，`v11..v14` 全绿，`run/legacy` 清除 4 条 `v7`/`v8` 条目
- 反例: 将 `SUPPORTED_SCHEMA_MIN` 改回 `7` 后，`tests/lib/run/schema-corpus.spec.ts` 与 `tests/contracts/doc-contract.spec.ts` 立即变红（`FALSIFIER_EXIT=1`）
- 证据面: `tests/lib/run/schema-corpus.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/cli/cross-consumer-dirty-home.e2e.ts`, `pnpm verify:closeout`
- 明确不做: 不原地改盘 `runtime/default-bsim-workspace/runs/`、不改冻结语料或 `v7-case` 磁盘文件、不修改 `vendor/dsh/`、不新增第 33 道门禁

## 验收标准

- AC1: `packages/bizsim-pack/src/lib/state.ts` 导出 `SUPPORTED_SCHEMA_MIN = 11`；`v7..v10` 在 `checkAgentPack` / `mutateState` / `accept-pack` / `migrate-case` fail-closed 并在 `buildProjection` 只读投影为 `incompatible`，`v11..v14` 保持受支持。
- AC2: `checks/gates/openspec.ts` 的 `supportedSchemaMin()` 优先读取 `packages/bizsim-pack/src/lib/state.ts`（保留 `compat.ts` 兜底），`pnpm openspec:check` 在 `minSchemaVersion = 11` 下零错误。
- AC3: `openspec/specs/run/legacy/spec.md` 移除 4 条 `v7`/`v8` 条目（保留 unversioned legacy），`docs/reference/spec-trace.md`、`docs/architecture/{data-and-storage,run-state}.md`、`openspec/rejected/run.md` 与 `openspec/CAPABILITIES.md` 同步为 `v11..v14`。
- AC4: 反证（回退 `SUPPORTED_SCHEMA_MIN = 7`）变红且全量 `pnpm verify:closeout` 与 6 个 `v11` 真例只读复检全部通过。

## Change map

- change_count: 1
- changes: raise-supported-schema-min-to-v11
- why_this_many: 单一受保护契约变更（`T-028` 滑动窗口退场 `v7 -> v11`），触达 `run/protocol` 与 `run/legacy` 2 个 capability（1 MODIFIED + 4 REMOVED = 5 个 delta 块）
- not_split_because: 代码常量、门禁真源、主 spec 退场、文档契约与测试预期必须原子切换，拆开会产生 `doc-contract` 与 `openspec` 中间红灯
- landing_order: 1. raise-supported-schema-min-to-v11

## 落地关联

- change: `raise-supported-schema-min-to-v11` (archived 2026-12-28)
