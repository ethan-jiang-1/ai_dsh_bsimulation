---
status: 已结
opened: 2026-12-27
type: Task
review: agent
reviewed: 2026-12-27
reviewer: subagent:38740d9f-9a8d-42e6-812d-c3701bbd6ff4
review_note: AC1: packages/bizsim-pack/src/shared/contracts.ts + src/client/contract/wire.ts + tests/contracts/cockpit-wire-narrowing.spec.ts + tests/contracts/cockpit-surface-parity.spec.ts (cockpit-contract-truth); AC2: packages/bizsim-pack/src/lib/run-settings.ts + src/lib/state.ts#withFileLock + tests/lib/run/run-settings.spec.ts (cockpit-contract-truth); AC3: packages/bizsim-pack/src/lib/brief-core.ts#parseValidatedBrief + tests/lib/gates/brief-parser.spec.ts (cockpit-contract-truth); AC4: packages/bizsim-pack/src/host/host-services.ts + tests/contracts/state-truthful-types.spec.ts (state-truthful-types) + packages/bizsim-pack/src/lib/setup-record.ts + src/lib/ingest.ts + tests/lib/run/write-path-atomicity.e2e.ts (write-path-atomicity); AC5: packages/bizsim-pack/src/lib/shell.ts#shellTouchesPath + src/hitl/egress.ts + tests/hitl/shell-parser-edge-cases.spec.ts + tests/hitl/round8-shell-guard.spec.ts (shell-touch-seam)
---

# Issue: 运行态契约真源：Host↔Client DTO、settings、DECISION.json、构造式类型与 shell seam

> 2026-12-27 合并自 3 张 `推敲中` 旧卡（已归档，见 `## 吸收`）：
> [w1a](./2026-12-26-shape-w1a-http-dto-settings-and-brief-parser.md)、[w1b](./2026-12-26-shape-w1b-constructive-types-dead-api-and-locks.md)、[shell seam](./2026-12-26-deepen-shell-touch-seam.md)。
> 研究：[2026-12-26-shape-issue-consolidation-audit](../../research/2026-12-26-shape-issue-consolidation-audit/README.md) · Design：[runtime-contracts design](../../research/2026-12-26-shape-issue-consolidation-audit/2026-12-27-shape-runtime-contracts-design.md)。

## 问题与期望结果

四类「同一个运行态事实有 2–3 份形状」的同一问题：

1. **Host↔Client DTO**：`src/cockpit/{process,studio,cases}.ts` 与 `src/client/contract/types.ts` 的投影/进度/工作台 DTO 平行漂移（`ProcessGateEntry.last` 为 `string | null` vs `string`、`conditions` 幽灵字段、`StudioBasisItem.route` 缺、`confidence` 空值类型等）。客户端 **12 处** `response.json() as T` 无运行期窄化；`?detail=bogus` 静默回退；`routes.ts:612` 还留着旧 `isRecord(payload) ? payload : {}` 兜底。
2. **`_run-settings.json`**：3 套漂移类型（含 0 调用 `RunSettingsDto`）；`writeRunSettings()` 读改写无锁（唯一 caller 是 `cockpit/routes.ts:898`）。
3. **`DECISION.json`**：`DecisionBrief` 叶子全 `unknown` + `[key: string]: unknown`；`brief-*` / `executive-brief-export` 重复 57+ 处 `Record<string, unknown>` 过滤；缺单一 `ValidatedBrief`。
4. **构造式类型 / 死 API**：`ArtifactSink` expando、`Number.MAX_SAFE_INTEGER` 哨兵与若干布尔/可选大杂烩；重复 `assertNever` / 硬编码 error code / 缺 `getHostService()`；`deriveCurrent` 等零生产调用死 API。
5. **并发与原子性尾项**：`setup.json` 锁、`assertContainedInbox` 未调 `validateIngestManifestShape()`、`_inbox-*`/`view-sessions`/`reset-sessions` 非原子、`rerun` 与 `present`/`ask` 追加竞态、`retry-breaker` 的 `mtimeMs` 指纹。
6. **Shell 触碰判定 seam**：`shell.ts` 29 个语法 export 被 `hitl/egress.ts` import 18 个（17 个生产侧只被 egress 消费）；`shellCommandTouchesProtected` 的 traversal 却住在 `egress.ts:1229-1321`，heredoc/statement 下标跨两文件。2026-12-01 以来 16 个 commit 同触 `shell.ts`/`egress.ts`。

期望：上述事实各只有一份真源 / 一个 interface；`v7..v14` 旧案读取行为不变；非法输入 fail closed 而不是静默成空对象。

## 当前情况

- 合并前 3 张旧卡均为 `推敲中`（change map pending）；现整张归档、内容由本卡承接。
- **已撤回的旧断言**（2026-12-26 复查）：`.json() as` 现在是 **12** 处（旧文 14）；`isSupportedSchemaVersion('abc') === true` 不可达——`readState → validateState` 先拒非整数，`true` 是 unversioned legacy 的既有语义，**不修**；`< v7` **不是死分支**（9 个测试文件 / 10 处仍设 `run_schema_version` 1..6，含 M11 变异体杀手 `tests/lib/gates/iteration-binding.e2e.ts:127`）→ 本轮**移出范围**。
- 仍成立的复核：DTO 漂移、`RunSettingsDto` 0 调用、`deriveCurrent` 4 个测试文件 + `module-surface` pin 依赖、`writeRunSettings` 无锁、shell seam 18/29 与 16 共同 commit。

## 未决问题

- 设计级无未决（详见 design：DTO 归属 `src/shared/contracts.ts`、`ValidatedBrief` 的 v7..v14 alias 策略、workspace lock 形状、构造式联合边界、shell seam interface）。
- 只剩 owner 拍板：**是否开始按 Change map 落第一个 change**——不是设计问题。

## 下一步

按 `## Change map` 的 `landing_order` 一次一个 active change：`cockpit-contract-truth` → `state-truthful-types` → `write-path-atomicity` → `shell-touch-seam`。每个 change 的 design 已写在 [runtime-contracts design](../../research/2026-12-26-shape-issue-consolidation-audit/2026-12-27-shape-runtime-contracts-design.md)，`openspec:new` 时照填。

## 方案与取舍

- 不引外部 schema 库（R-003）；零依赖内部 validator + `src/shared/contracts.ts` 单源。
- 不改 `v7..v14` 读兼容（R-028）；不迁旧案、不静默改写。
- 静态 TS 不替代磁盘/HTTP 运行期校验（R-030）。
- 不加第 33 道门禁；**不删 `<v7` 旧行为**（移出范围，要动先单独立 `run/legacy` 决策）。
- 不做全仓 no-circular / top-level layering（02 研究另案，见 [02 research](../../research/2026-12-26-deep-modules-and-layout-borrowing/README.md)）。

## OpenSpec 落点

- capability: `cockpit/projection` + `artifacts/decision-brief`（cockpit-contract-truth）；`run/protocol` + `run/gates`（state-truthful-types）；`run/lifecycle` + `run/protocol`（write-path-atomicity）；`platform/host-runtime`（shell-touch-seam）
- 入口: `GET /bizsim/projection?detail=…`、`POST /bizsim/run-settings`、`bsim brief`、`bsim check`、`ctx.tools.guard()`
- 看到: 单一 DTO / 单一 settings 类型 / 单一 `ValidatedBrief`；畸形 JSON fail closed；并发 settings 写不丢；shell 触碰判定只有一个 interface
- 反例: DTO 漂移、非法 `.json()` 穿透、无锁 settings 丢更新、`v7..v14` 样本回放转红
- 证据面: `tests/lib/cockpit/`, `tests/contracts/dsh-whole-client-*.vitest.ts`, `tests/lib/gates/`, `tests/hitl/*shell*`, `tests/hitl/egress.spec.ts`
- 明确不做: 不引 schema 库；不改 `vendor/dsh`；不删 `<v7` 分支；不做全仓层规则

## 验收标准

- AC1: Host↔Client 投影/process/studio/cases DTO 收在 `src/shared/contracts.ts` 一份；客户端 12 处 `.json()` 都有运行期窄化；`?detail=bogus` 400；`cockpit-surface-parity` 手写 mapper 删除、由真实 payload 驱动。
- AC2: `_run-settings` 单一 `RunSettings` 类型 + workspace-level 锁；并发写测试不丢更新；`RunSettingsDto` 重复消失。
- AC3: `ValidatedBrief` 单一解析器（v7..v14 alias 兼容）；`brief-*` 的 `Record<string, unknown>` 重复过滤清零。
- AC4: 构造式联合收口与死 API 删除（含 `module-surface` pin 和 4 个测试文件同步）；`write-path-atomicity` 的故障注入全绿。
- AC5: shell seam 收成「按路径谓词问是否触碰」；29 个 export 收小；`tests/hitl` allow/deny 逐条不变。

## Change map

- change_count: 4
- changes: cockpit-contract-truth, state-truthful-types, write-path-atomicity, shell-touch-seam
- why_this_many: 4 个独立契约面，不能塞进同一 change 的 ≤2 capability / ≤4 requirement envelope：cockpit read contract（`cockpit/projection` + `artifacts/decision-brief`）、run state/gate types（`run/protocol` + `run/gates`）、write-path 原子性（`run/lifecycle` + `run/protocol`）、shell seam（`platform/host-runtime`）
- not_split_because: 同属「运行态契约真源」这个 issue 的四个可证伪面；按 capability/landing 边界拆，不按文件/模块
- landing_order: cockpit-contract-truth → state-truthful-types → write-path-atomicity → shell-touch-seam

## 吸收

- [2026-12-26-shape-w1a-http-dto-settings-and-brief-parser](./2026-12-26-shape-w1a-http-dto-settings-and-brief-parser.md) — Host↔Client DTO、`_run-settings`、`DECISION.json`
- [2026-12-26-shape-w1b-constructive-types-dead-api-and-locks](./2026-12-26-shape-w1b-constructive-types-dead-api-and-locks.md) — 构造式类型、死 API、并发尾项
- [2026-12-26-deepen-shell-touch-seam](./2026-12-26-deepen-shell-touch-seam.md) — shell 触碰判定 seam
（旧卡原文保留在 archive；本卡覆盖范围与它们相同，但不含两条已撤断言 "<v7 死分支删除" 与 "isSupportedSchemaVersion 漏洞"。）

## 落地关联

- change: `cockpit-contract-truth` (archived 2026-12-27)
- change: `state-truthful-types` (archived 2026-12-27)
- change: `write-path-atomicity` (archived 2026-12-27)
- change: `shell-touch-seam` (archived 2026-12-27)
