---
status: 已结
opened: 2026-12-26
type: Task
review: skipped
reviewed: 2026-12-26
review_note: 2026-12-27 合并关闭：整张内容进 2026-12-27-shape-runtime-contracts，未实施、无独立 change。 AC1: merged — see _backlog/issues/2026-12-27-shape-runtime-contracts.md; AC2: merged — see _backlog/issues/2026-12-27-shape-runtime-contracts.md; AC3: merged — see _backlog/issues/2026-12-27-shape-runtime-contracts.md;
---

# Issue: Wave 1B: 构造式类型收口、清理零调用死 API 与 <v7 不可达分支及并发尾项
> 2026-12-27 合并进 [`2026-12-27-shape-runtime-contracts`](../../issues/2026-12-27-shape-runtime-contracts.md)；本卡保留原文，仅作重定向。


## 问题与期望结果

源自已归档调研 [shape-data-and-evals-borrowing.md](../research/2026-12-26-shape-data-and-evals-borrowing/shape-data-and-evals-borrowing.md)（Track A，[证据台账](../research/2026-12-26-shape-data-and-evals-borrowing/2026-12-26-repo-evidence-ledger.md)）：

1. 隐藏 side-channel 与布尔/可选大杂烩：`ArtifactSink`（`string[]` 挂 `.gate` expando）、`WorkspaceCasesRow`、`ProjectionPublishState`、`CashflowPeriodInput`、`CashflowStrategySummary`、`ResolveRunResult`、`EnterSessionResult`、`CliCommand`、`RunGateResult.legacy`（`boolean | string[]`）及 `ask-receipt.ts` `Number.MAX_SAFE_INTEGER` 哨兵。
2. 重复 `assertNever` 与散落硬编码错误码：`egress.ts` 14 个 `BIZSIM_WEB_*` 硬编码字符串未收入 `BIZSIM_ERROR_CODES`；`value.ts`/`process.ts`/`stage-spine.ts` 缺穷尽检查；`host/workspace.ts` 与 `cockpit/routes.ts` 约 40 处 `as` 断言缺类型化 `getHostService()`。
3. 零调用内部死 API 与 `< v7` 不可达分支：`deriveCurrent()` / `NEXT_ACTION`、`invalidatePresentEvidence()`、`state.parent_run`、`CaseRootPath`/`WorkspaceRootPath`/`IngestFileStatus`、`src/lib/compat.ts`、9 个文件中的 `v1..v6` 死分支、`isSupportedSchemaVersion(unknown)` 非数字放行漏洞、`state.ts:363` 硬编码 `v10` 文案。
4. 并发与原子性尾项：`setup.json` 跨进程锁、`assertContainedInbox()` 调用 `validateIngestManifestShape()`、`_inbox-*`/`view-sessions`/`reset-sessions` 原子落盘、`rerun` 与 `present`/`ask` 追加竞态、`retry-breaker` 去除 `mtimeMs` 指纹。

## 当前情况

- 前置：`Wave 1A`（`2026-12-26-shape-w1a-http-dto-settings-and-brief-parser`）完成后推进更稳妥；当前停在 `推敲中`。

## 未决问题

- 删除 `deriveCurrent()` 前需核清 4 个依赖测试文件与外部文档引用。
- `< SUPPORTED_SCHEMA_MIN`（`v1..v6`）死分支折叠前需确认无任何测试夹具显式依赖 `v1..v6`。
- `setup.json` 加锁与 `_inbox-*` 原子落盘的跨平台（macOS/Windows）测试设计。

## 下一步

1. 在全仓 grep 确认每一项死 API 与 `v1..v6` 分支的零外部消费者清单。
2. 补齐构造式联合类型迁移顺序与并发故障注入测试方案，确定 `## Change map` 后推至 `待落地`。

## 方案与取舍

- 遵循 [R-028](../../openspec/rejected/run.md#r-028)：**严禁删除 `v7..v14` 外部旧案兼容逻辑**，仅删除零调用内部死 API 与 `< v7` 不可达死分支。
- 遵循 [R-003](../../openspec/rejected/platform.md#r-003)（零新依赖）与 [R-030](../../openspec/rejected/repo.md#r-030)（运行期校验保留）。

## OpenSpec 落点

- capability: `openspec/specs/run/protocol`, `openspec/specs/run/gates`, `openspec/specs/platform/host-boundary`（待定界）
- 入口: `isSupportedSchemaVersion`, `getHostService`, `assertContainedInbox`, `bsim` 各 CLI 写命令
- 看到: 可辨识联合替代 expando/哨兵；统一 `assertNever` 与 `BIZSIM_ERROR_CODES`；死 API 清零；`isSupportedSchemaVersion` 拒绝非数字输入；`_inbox-*`/会话写原子化
- 反例: `isSupportedSchemaVersion('abc')` 返回 `true`、或并发/畸形 manifest 穿透写入非原子文件
- 证据面: `tests/lib/run/`, `tests/lib/pack/`, `tests/contracts/`, `checks/mutants/run.ts`（注意同步变异体位点）
- 明确不做: 不删除 `v7..v14` 兼容分支，不修改 `vendor/dsh/`

## Change map

- change_count: 0
- changes: none
- why_this_many: direct: 已被 2026-12-27-shape-runtime-contracts 整张吸收（合并），不单独落 change
- not_split_because: none: 内容已整张被 2026-12-27-shape-runtime-contracts 吸收，本卡只作旧重定向
- landing_order: none: 不单独落地——见 2026-12-27-shape-runtime-contracts

## 验收标准

- AC1（草案）: `ArtifactSink`、`Number.MAX_SAFE_INTEGER` 哨兵及上述零调用内部死 API 移除且全量测试与变异体全绿。
- AC2（草案）: `isSupportedSchemaVersion` 对非整数/非法值返回 `false`，`< v7` 不可达死分支折叠且 `v7..v14` 样本兼容不受影响。
- AC3（草案）: `assertContainedInbox`、`setup.json`、`_inbox-*` 及 `retry-breaker` 具备对应故障注入与并发回归测试。

## 落地关联

- change: none (direct: 已被 2026-12-27-shape-runtime-contracts 整张吸收（合并），不单独落 change)
