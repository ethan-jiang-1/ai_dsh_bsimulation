# Proposal: e2e-exploration-measurement

## Why

第一轮 Story Charter E2E 探索（research `2026-12-25-user-story-e2e-exploration`）留下三条未落的工具/门禁缺口：`probe:escape-rate` 不读 `source`（回答不了 e2e 探索值不值得继续投）；`probes/e2e/journey.ts` 不检查 fixture 的 pack 身份（0.5.6 fixture 在当前 0.7.3 上 13/19 假红）；BUG-1200 的漏网原因（whole-client 用例用 permissive fake ctx，没有 strict Cordis proxy 矩阵）还没有写成规则。

## 可观察断言

- 入口: `pnpm probe:escape-rate --json`、`tsx probes/e2e/journey.ts`、`docs/engineering/testing.md`
- 看到: 汇总/JSON 有 `sources`；旧 pack 的 fixture 在跑 journey 前 exit 2 并提示 `--fixtures-from` 重建；testing.md 有 strict-context 规则，矩阵多一行 composer lock
- 反例: 删掉 `bySource` 合并或 journey 守卫，对应 test 变红

## What Changes

- `tools/backlog/archive-ledger.ts` + `probes/analyze/escape-rate.ts`: `EscapeBucketCounts` 加 `bySource`；`readBucket`/`mergeEscapeBuckets`/`validateBucket` 兼容旧 `escape-stats.json`（无该字段仍可读）；汇总 JSON 加 `sources`，文本报告加一行 sources。
- `probes/e2e/fixture-freshness.ts`（新）+ `probes/e2e/journey.ts`: 跑 journey 前用 `compareAgentPack(state.agent_pack, packIdentity(), state.pack_accept)` 检查 fixture；mismatch → exit 2 并提示重建；unpinned 不拦。
- `docs/engineering/testing.md`: strict Cordis context 矩阵规则一段；`tests/contracts/client-strict-context-matrix.spec.ts` 多一行 composer lock。
- 明确不做：不改产品行为、不改 `vendor/dsh/`、不新增 ledger/阈值门禁。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: repo tooling/docs，`skip_specs: true`

## Impact

- Owner files: `tools/backlog/archive-ledger.ts`, `probes/analyze/escape-rate.ts`, `probes/e2e/fixture-freshness.ts`, `probes/e2e/journey.ts`, `docs/engineering/testing.md`, `tests/contracts/client-strict-context-matrix.spec.ts`, tests/checks/analyze/escape-rate.test.ts, tests/checks/e2e/fixture-freshness.test.ts
- Compatibility: 旧 escape-stats.json 仍可读；`bySource` 是可选校验字段。
- Acceptance: escape-rate tests, fixture-freshness tests, strict-context matrix, `pnpm verify:fast`.

## Decomposition

- source_issue: `2026-12-25-e2e-exploration-measurement`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 同一族——E2E 探索资产的计量与新鲜度（tooling/docs）
- not_split_because: 都是「探索的账与守卫」，都在 tooling/docs 且 skip_specs
- landing_order: e2e-exploration-measurement

## Change Focus

- primary owner: `probes/analyze/escape-rate.ts`
- seam: tooling
- bounded question: 探索的产出能否计量、旧 fixture 能否在跑之前被拒绝、strict-context 规则能否写下来？
- adjacent contracts: `probes/e2e/journey.ts`, `docs/engineering/testing.md`
- evidence seam: `tests/checks/analyze/escape-rate.test.ts`, `tests/checks/e2e/fixture-freshness.test.ts`, `tests/contracts/client-strict-context-matrix.spec.ts`
- not in scope: product behaviour, `vendor/dsh/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/e2e-exploration-measurement/`
- discovery entry: `_backlog/issues/2026-12-25-e2e-exploration-measurement.md`
- earliest capture layer: checks/spec tests (escape-rate / fixture-freshness / strict-context matrix)
