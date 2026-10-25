# Issue: case-artifacts — identity / evidence / index / brief 归位

> 立卡: 2026-10-24 | 状态: 已结 | 类型: Task

## 问题与期望结果

`run-protocol` 里还混着 case 产物的合同：`RUN_RECORD` 身份、`CURRENT` 导航、
`INDEX` 派生、FINAL/Decision brief 的边界。目标是新增 `case-artifacts` capability，
让 `run-protocol` 只留 phase/state/writer；产物身份、证据、索引、brief 各自有 owner。

这是 `run-protocol-split` 的后续三段之一；本卡只做能力边界和 change set，不执行。

## 方案与取舍

- 先盘点 `run-protocol` 的 37 条，标出 identity / evidence / index / brief 四组。
- 新增 `case-artifacts` Purpose；`run-protocol` 用 REMOVED + Migration 搬家。
- 不把 `decision-brief` 去重：FINAL 的交付合同仍归 `decision-brief`；本卡只搬
  run-protocol 里的 case 产物身份/导航/索引部分。
- 不搬 `legacy-runs` 已有的 12 条，也不碰 `run-protocol-slim` 的混合条款。

## Change map

- change_count: 0
- changes: none
- why_this_many: the remaining groups are either already owned (`decision-brief` owns FINAL) or too interleaved with phase/state to move without a 4+ change programme; a split with no observable behavior does not earn four review cycles.
- not_split_because: not applicable; no change is opened. The resume condition is trigger T-017.
- landing_order: none.

## 验收标准

- `openspec/specs/case-artifacts/spec.md` 有 Purpose 和四组 requirement；`run-protocol`
  不再承载这些 requirement。
- `docs/spec-trace.md` 一 requirement 一行；`pnpm openspec:check`、`pnpm test`、
  `pnpm verify` 绿。
- 不改 `bsim` 行为；现有 navigation / run-record / brief 测试仍通过。

## 落地关联

- change: none (covered by `decision-brief` + `run-protocol`; a 4+ change split with no observable behavior does not earn the review cost; resume per T-017)
