# Issue: run-protocol-slim — 清掉五条混合的 v7/v8/legacy 条款

> 立卡: 2026-10-24 | 状态: 已结 | 类型: Task | 毕业门: 已过 | 可关闭: 是

## 问题与期望结果

`legacy-runs` 已经搬走五条 headline 兼容 requirement，但 `run-protocol` 里仍有
五条 requirement 把当前行为与 v7/v8/legacy 子句混在一起：

1. `A run carries a write-once identity record`（legacy 例外 + scenario）
2. `The validated phase requires the candidate plan gate`（v7 + legacy set）
3. `A rerun is a material iteration`（legacy rerun scenario）
4. `Research is one approved, frozen batch`（legacy delegate）
5. `A v9 case requires the decision brief`（v7/v8 fallback）

每条用 MODIFIED 保留当前行为的 header 和 scenario，把兼容子句拆成 `legacy-runs`
的 ADDED requirement。拆出的兼容 requirement 共七条：

- `A legacy run has no identity-record obligation`
- `A legacy rerun fails and points to a new run`
- `A legacy run keeps the pre-v7 validated gate set`
- `A legacy run delegates research`
- `A v7 case keeps the 19-file structure gate`
- `A v8 case keeps its pre-v9 structure set`
- `A v8 case keeps its pre-v9 FINAL`

目标是 `run-protocol` 不再含任何 v7/v8/legacy 子句；兼容行为归 `legacy-runs`，
当前行为留在 `run-protocol`。不改 v9 行为。

## 方案与取舍

- OpenSpec 不接受会丢 scenario 的 MODIFIED，也不接受同名 REMOVED+ADDED：当前
  requirement 用当前-only 新名字（identity/rerun 已用 `current` 前缀）REMOVED +
  ADDED，正文和 scenario 保持；兼容子句用新名字进 `legacy-runs`。这不是名称
  美化，是 OpenSpec 的硬约束。
- 每条拆出的兼容行为进 `legacy-runs` 的 ADDED；文本和 scenario 从原 requirement
  搬出并保持语义不变。
- 兼容 requirement 是 7 条，不是 5 条：v9 那条同时含 v7 structure、v8 structure、
  v8 FINAL 三个兼容子句，拆成三条才不会被一个 narrow test 代表。
- envelope 是 4 条 added/modified，而每对“当前 MODIFIED + 兼容 ADDED”占 2 条：
  两个 pair 就是 4 条。因此必须三个 change（2+2+1 pair；最后一个 1+3=4 条）。
- 不碰 `legacy-runs` 已有的五条 headline requirement；不重新搬 `run-gates` /
  `case-artifacts`。

## Change map

- change_count: 3
- changes: `run-protocol-slim-state`, `run-protocol-slim-gates`, `run-protocol-slim-brief`
- why_this_many: the envelope is 4 added/modified; each current/compatibility pair costs 2, so two pairs per change; the v9 pair splits into three compatibility requirements
- not_split_because: they share one target (no v7/v8/legacy clause in run-protocol) and the same spec-trace/legacy-runs capability; splitting per requirement would make a change factory
- landing_order: state (identity + rerun) → gates (validated + research) → brief (v9 + v7/v8 structure/FINAL)

## 验收标准

- `run-protocol` 的 requirement 文本和 scenario 不再出现 v7/v8/legacy 子句；
  `legacy-runs` 承载对应的七条兼容 requirement。
- `docs/spec-trace.md` 一 requirement 一行；`pnpm openspec:check`、`pnpm test`、
  `pnpm verify` 绿。
- 不改当前 v9 行为；`tests/lib/run-record.test.mjs`、`candidate-plan.test.mjs`、
  `failure-rerun.test.mjs`、`research.test.mjs`、`brief.test.mjs` 仍通过。
- 三个 change 都走 open → land → archive；card 在三个 change 都存在后
  `毕业门: 已过`，archive 后关闭。

## 落地关联

- change: `2026-10-24-run-protocol-slim-state` (archived 2026-10-24)
- change: `2026-10-25-run-protocol-slim-gates` (archived 2026-10-25)
- change: `2026-10-25-run-protocol-slim-brief` (archived 2026-10-25)

## Trigger scan (closeout 2026-10-25)

None fired; this is a spec/capability move, not a run, page, BP, or model behavior.

- T-001 Finance preset: not fired — no Finance calculator need.
- T-003 Monte Carlo: not fired — no distribution request.
- T-005 model-free replay: not fired — no page regression.
- T-006 project baseline: not fired — no second question or corrected BP.
- T-007 advisory mode: not fired — no real advisory request.
- T-008 execution/retro: not fired — no adopted FINAL or execution request.
- T-009 non-BP input: not fired — no real non-BP request.
- T-010 operator profile: not fired — no ≥3-run repeated preference.
- T-011 reopen closed case: not fired — no closed case needs a second round.
- T-012 compass refresh: not fired — no fresh-agent probe showing stale CURRENT.
- T-014 case tree map: not fired — no fresh-agent probe scanning the tree.

