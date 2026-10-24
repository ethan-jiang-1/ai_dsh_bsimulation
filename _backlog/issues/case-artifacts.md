# Issue: case-artifacts — identity / evidence / index / brief 归位

> 立卡: 2026-10-24 | 状态: 推敲中 | 类型: Task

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
- 不搬 `legacy-runs` 已有五条，也不碰 `run-protocol-slim` 的混合条款。

## Change map

- change_count: pending
- changes: none
- why_this_many: the capability boundary and change set are not decided; this card only scopes the future case-artifacts capability.
- not_split_because: not applicable until the capability boundary and change set are decided.
- landing_order: not applicable until the change set is decided.

## 验收标准

- `openspec/specs/case-artifacts/spec.md` 有 Purpose 和四组 requirement；`run-protocol`
  不再承载这些 requirement。
- `docs/spec-trace.md` 一 requirement 一行；`pnpm openspec:check`、`pnpm test`、
  `pnpm verify` 绿。
- 不改 `bsim` 行为；现有 navigation / run-record / brief 测试仍通过。
