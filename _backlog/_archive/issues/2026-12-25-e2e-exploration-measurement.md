---
status: 已结
opened: 2026-12-25
type: Task
review: agent
reviewed: 2026-12-25
reviewer: agent
review_note: 自审 + 测试：escape-rate sources 显示 e2e:2；fixture-freshness mismatch 拒绝有 checks test；strict-context matrix 2 passed；pnpm verify:fast 30 gates PASS。AC1–AC4 见落地关联。
---

# Issue: E2E 探索的计量与新鲜度：escape-rate by-source、journey fixture pack 守卫、strict-context 规则

## 问题与期望结果

第一轮 Story Charter E2E 探索（research `2026-12-25-user-story-e2e-exploration`）的结论留了三条未落的工具/门禁缺口：

1. `pnpm probe:escape-rate` 不读 bug 卡的 `source`，回答不了「e2e 探索值不值得继续投」——1179 张归档 bug 里 97.8% 有永久回归，但热窗口 130 张卡的 `source` 没有一张 e2e（本轮之后是 2 张）。
2. `probes/e2e/journey.ts` 的 fixture 是 0.5.6 时代生成的，当前 pack 0.7.3 上 19 条里 13 条假红（页面显示「包版本适配」）；journey 跑之前不检查 fixture 的 pack 身份。
3. BUG-1200 的漏网原因：whole-client 的 resume 用例把 `ctx.get(name)` 直接委派给真实 ctx，没有用会抛 `without inject` 的 strict Cordis proxy 跑 client action。

期望：escape-rate 的汇总/JSON 有 `sources`（by-source 分布）；journey 在 fixture pack 身份不一致时先拒绝并提示重建；`docs/engineering/testing.md` 写明 strict-context 矩阵规则，并把矩阵扩到 composer lock。

## 当前情况

- `tools/backlog/archive-ledger.ts` 的 `EscapeBucketCounts` 已有 byLane/byBarrier/byPrefix，没有 bySource；`escape-stats.json` 旧桶没有该字段。
- `probes/e2e/journey.ts` 直接跑 19 条 journey，不检查 `state.json` 的 `agent_pack`；`pack-id.ts` 的 `compareAgentPack`/`packIdentity` 已经能给出 identity 比较。
- `tests/contracts/client-strict-context-matrix.spec.ts` 已有 `resumePendingCaseInChat` 的 strict proxy 行（BUG-1200 的下沉），`installReadOnlyViewerComposerLock` 的 conversation 读法还没有行。

## 未决问题

无。

## 下一步

按 `## Change map` 开 1 个 `e2e-exploration-measurement` OpenSpec change（`skip_specs: true`），一起改 escape-rate 聚合、journey 守卫与 testing.md 规则。

## 方案与取舍

- 已查 `openspec/rejected/cockpit.md`：R-043..R-046 都不涉及（不改 bundle 形式、不改 route、不把 Chrome 塞进 `pnpm test`）。
- escape-rate 是只读 show：新增 `bySource`/`sources`；`validateBucket` 只在字段存在时校验，旧 `escape-stats.json` 无该字段仍可读；GC 后的 ledger 补上 `bySource`。
- journey 守卫放在 `--fixtures` 处理之后、journey 运行之前：用 `compareAgentPack(state.agent_pack, packIdentity(), state.pack_accept)`，`mismatch` 即 exit 2 并提示 `--fixtures-from` 重建；`unpinned`（legacy 无 identity）不拦。
- testing.md 加一段 strict-context 矩阵规则；矩阵扩一行 composer lock。
- 明确不做：不改产品行为、不改 `vendor/dsh/`、不新增 ledger/阈值门禁。

## OpenSpec 落点

- capability: none: repo tooling/docs，`skip_specs: true`
- 入口: `pnpm probe:escape-rate --json`、`tsx probes/e2e/journey.ts`、`docs/engineering/testing.md`
- 看到: JSON 汇总有 `sources`；journey 对旧 pack fixture 在运行前 exit 2；testing.md 有 strict-context 规则，矩阵多一行 composer lock
- 反例: 删掉 `bySource` 合并或 journey 守卫，对应 test 变红
- 证据面: `tests/checks/analyze/escape-rate.test.ts`、`tests/checks/e2e/fixture-freshness.test.ts`、`tests/contracts/client-strict-context-matrix.spec.ts`
- 明确不做: 不改产品 specs；不改 vendor；不新增决策台账；不新增阈值门禁

## 验收标准

- AC1: `probe:escape-rate` 的 `all.sources`/`recent.sources` 给出 by-source 分布；旧 `escape-stats.json`（无 bySource）仍可读；GC 模拟测试通过。
- AC2: `journey.ts` 在 fixture 的 `agent_pack` 与当前 pack 不一致时，跑 journey 前 exit 2 并提示 `--fixtures-from` 重建；accepted / legacy / current 三种状态不误伤；有 checks test。
- AC3: `docs/engineering/testing.md` 写明 client action 的 strict Cordis context 矩阵规则；`client-strict-context-matrix.spec.ts` 多一行 composer lock 的 strict 读取。
- AC4: 相关测试与 `pnpm verify:fast` 通过。

## Change map

- change_count: 1
- changes: e2e-exploration-measurement
- why_this_many: 同一族——E2E 探索资产的计量与新鲜度（tooling/docs）
- not_split_because: 都是「探索的账与守卫」，都在 tooling/docs 且 skip_specs
- landing_order: e2e-exploration-measurement

## 落地关联

- change: `e2e-exploration-measurement` (archived 2026-12-25)
- AC1: `probes/analyze/escape-rate.ts` (`sources`), `tools/backlog/archive-ledger.ts` (`bySource`), `tests/checks/analyze/escape-rate.test.ts`
- AC2: `probes/e2e/fixture-freshness.ts`, `probes/e2e/journey.ts`, `tests/checks/e2e/fixture-freshness.test.ts`
- AC3: `docs/engineering/testing.md`, `tests/contracts/client-strict-context-matrix.spec.ts`
- AC4: `pnpm verify:fast` PASS (30 gates); escape-rate / fixture-freshness / strict-context tests pass
