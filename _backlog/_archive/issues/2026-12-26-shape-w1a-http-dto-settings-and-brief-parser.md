---
status: 已结
opened: 2026-12-26
type: Task
review: skipped
reviewed: 2026-12-26
review_note: 2026-12-27 合并关闭：整张内容进 2026-12-27-shape-runtime-contracts，未实施、无独立 change。 AC1: merged — see _backlog/issues/2026-12-27-shape-runtime-contracts.md; AC2: merged — see _backlog/issues/2026-12-27-shape-runtime-contracts.md; AC3: merged — see _backlog/issues/2026-12-27-shape-runtime-contracts.md;
---

# Issue: Wave 1A: 统一 Host↔Client HTTP DTO、_run-settings 单源加锁与 DECISION.json 边界解析
> 2026-12-27 合并进 [`2026-12-27-shape-runtime-contracts`](../../issues/2026-12-27-shape-runtime-contracts.md)；本卡保留原文，仅作重定向。


## 问题与期望结果

源自已归档调研 [shape-data-and-evals-borrowing.md](../research/2026-12-26-shape-data-and-evals-borrowing/shape-data-and-evals-borrowing.md)（Track A，[证据台账](../research/2026-12-26-shape-data-and-evals-borrowing/2026-12-26-repo-evidence-ledger.md) D7/D8）：

1. Host (`src/cockpit/{process,studio,cases}.ts`) 与 Client (`src/client/contract/types.ts`) 存在平行 HTTP DTO 漂移（`ProcessGateEntry.last`、`conditions`、`StudioBasisItem.route`、`confidence` 空值类型等），且客户端 14 处 `response.json() as T` 零运行期窄化。
2. `_run-settings.json` 存在 3 套漂移类型（含零调用 `RunSettingsDto`），且 `writeRunSettings()` 读改写无锁，并发自动 `locale` 同步与手动保存可能丢更新。
3. `DECISION.json` 当前 `readBrief()`/`validateBrief()` 叶子全为 `unknown` + `[key: string]: unknown`，导致 `brief-*` / `executive-brief-export` 重复手写 57+ 处 `Record<string, unknown>` 过滤。
4. `routes.ts:608` 匿名读路由 `casesRoute` 仍保留独立 `isRecord(payload) ? payload : {}` 兜底，且 `?detail=bogus` 静默回退默认投影。

期望收敛至零依赖单源 DTO（`src/shared/contracts.ts`）、客户端 `.json()` 运行期轻量窄化、`_run-settings.json` 加锁写入，以及 Parse-don't-validate 的强类型 `ValidatedBrief`。

## 当前情况

- Wave 0 已先行修复 `readPostJsonObject()` 非对象 JSON 返回 400（`BUG-1208`）与 `mutateStateWithAudit` `expect` 顺序（`BUG-1209`）。
- 尚未进入 `待落地`：需先补齐 DTO 迁移清单与 `v7..v14` 兼容回归测试矩阵。

## 未决问题

- `RunProjection`/`ProjectionData` 拆为 `NoRunProjection | ActiveRunProjection` 后，全部客户端调用点与 `dsh-whole-client-*.vitest.ts` 测试桩的改动面评估。
- `writeRunSettings()` 工作区级锁与现有 `withLock`（同步 `Atomics.wait` 最长 2s）是否需要异步退避，避免阻塞宿主 HTTP 事件循环。
- `ValidatedBrief` 对 `v7..v12` 旧版 `DECISION.json` 字段别名（`dissent`/`criterion`/`ask.recommended`）的只读兼容策略。

## 下一步

1. 在本卡内补齐 Host↔Client 字段 diff 表、`_run-settings` 并发复现测试方案、`ValidatedBrief` 边界矩阵（覆盖 `v7..v14`）。
2. 完成 `## OpenSpec 落点` 与 `## Change map` 拆分（预期 1–2 个变更）后推至 `待落地`。

## 方案与取舍

- 遵循 [R-003](../../openspec/rejected/platform.md#r-003)（零第三方运行时依赖）：**不引入 Zod/Valibot**，统一用零依赖内部组合校验器与 `src/shared/contracts.ts` 单源派生。
- 遵循 [R-028](../../openspec/rejected/run.md#r-028)（保留 `v7..v14` 外部旧案兼容）：旧案只读兼容、不静默改写。
- 遵循 [R-030](../../openspec/rejected/repo.md#r-030)：静态 TS 不替代磁盘 JSON / HTTP 载荷运行期校验。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/projection`, `openspec/specs/run/gates`（待最终定界）
- 入口: `GET /bizsim/projection`, `POST /bizsim/cases`, `POST /bizsim/run-settings`, `bsim brief`
- 看到: Host↔Client 共享单一 DTO 契约；客户端非法/缺字段 JSON 载荷 fail-closed；并发设置写不丢更新；`ValidatedBrief` 单源解析 `DECISION.json`
- 反例: 任一 DTO 漂移、无锁并发覆盖 `_run-settings.json` 或非法 `.json()` 载荷穿透使新回归测试转红
- 证据面: `tests/lib/cockpit/`, `tests/contracts/dsh-whole-client-*.vitest.ts`, `tests/lib/gates/`
- 明确不做: 不引入外部 schema 库，不修改 `vendor/dsh/`，不改动 `state.json` schema 版本

## Change map

- change_count: 0
- changes: none
- why_this_many: direct: 已被 2026-12-27-shape-runtime-contracts 整张吸收（合并），不单独落 change
- not_split_because: none: 内容已整张被 2026-12-27-shape-runtime-contracts 吸收，本卡只作旧重定向
- landing_order: none: 不单独落地——见 2026-12-27-shape-runtime-contracts

## 验收标准

- AC1（草案）: `src/shared/contracts.ts` 单源定义 `ProjectionData`、`ProcessDetail`、`StudioData`、`CaseRunRow`、`RunSettings`，且客户端全部 14 处 `response.json()` 经运行期窄化校验。
- AC2（草案）: `_run-settings.json` 删除零调用平行 DTO 并通过并发写测试不丢更新。
- AC3（草案）: `DECISION.json` 由单一 `ValidatedBrief` 解析器输出强类型对象，`v7..v14` 既有样本与契约测试保持全绿。

## 落地关联

- change: none (direct: 已被 2026-12-27-shape-runtime-contracts 整张吸收（合并），不单独落 change)
