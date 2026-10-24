# Issue: run-protocol-slim — 清掉五条混合的 v7/v8/legacy 条款

> 立卡: 2026-10-24 | 状态: 推敲中 | 类型: Task | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

`legacy-runs` 已经搬走五条 headline 兼容 requirement，但 `run-protocol` 里仍有
五条 requirement 把当前行为与 v7/v8/legacy 子句混在一起：

1. `A run carries a write-once identity record`（legacy 例外 + scenario）
2. `The validated phase requires the candidate plan gate`（v7 + legacy set）
3. `A rerun is a material iteration`（legacy rerun scenario）
4. `Research is one approved, frozen batch`（legacy delegate）
5. `A v9 case requires the decision brief`（v7/v8 fallback）

它们不能用 REMOVED + ADDED 原文搬家，只能用 MODIFIED 把兼容子句拆出去。目标是
`run-protocol` 不再含任何 v7/v8/legacy 子句，兼容行为归 `legacy-runs`，当前行为
留在原 capability。

## 方案与取舍

- 逐条用 MODIFIED 保留当前行为的 header 和 scenario，把兼容子句拆成 `legacy-runs`
  的 ADDED requirement，或删除并在 Migration 指向新位置。
- 每条先确定“当前行为”和“兼容行为”的边界；不把整条 requirement 搬走。
- 一个 change 最多 4 条 added/modified；五条可能需要 2 个 change（3+2）或按
  capability 边界拆。
- 不碰 `legacy-runs` 的五条 headline requirement；不重新搬 `run-gates` /
  `case-artifacts`。

## Change map

- change_count: 0
- changes: none
- why_this_many: 待逐条判断；预计 2 个 change（3+2）
- not_split_because: 五条共享一个“清掉混合子句”的目标，但每条边界不同
- landing_order: 未定；先逐条列兼容子句

## 验收标准

- `run-protocol` 的 requirement 文本和 scenario 不再出现 v7/v8/legacy 子句；
  `legacy-runs` 承载对应的兼容行为。
- `docs/spec-trace.md` 一 requirement 一行；`pnpm openspec:check`、`pnpm test`、
  `pnpm verify` 绿。
- 不改当前 v9 行为；`tests/lib/run-record.test.mjs`、`candidate-plan.test.mjs`、
  `failure-rerun.test.mjs`、`research.test.mjs`、`brief.test.mjs` 仍通过。
