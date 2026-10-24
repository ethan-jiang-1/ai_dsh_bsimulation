# Issue: run-gates — 从 run-protocol 拆出执行门

> 立卡: 2026-10-24 | 状态: 推敲中 | 类型: Task

## 问题与期望结果

`run-protocol` 拆出 legacy 之后仍有 37 条 requirement，其中 `check` / `advance` /
`audit` / `publish` 的 gate 行为与 phase/state/writer 混在一起。目标是新增
`run-gates` capability，只承载“阶段推进时哪些 gate 适用、检查失败如何落账、
publish 需要什么证据”，`run-protocol` 只留 phase/state/writer。

这是 `run-protocol-split` 的后续三段之一；本卡只做能力边界和 change set，不执行。

## 方案与取舍

- 先读 `run-protocol` 现有 37 条，按“gate 适用性 / 失败落账 / publish 证据”分组。
- 新增 `run-gates` 的 Purpose 和 requirement 清单；`run-protocol` 用 REMOVED +
  Migration 搬家，原文和 scenario 不动。
- 不按 CLI 子命令机械拆；只按 gate 合同的 landing 边界。
- 不搬 `legacy-runs` 已有五条，也不碰 `run-protocol-slim` 的混合条款。

## Change map

- change_count: pending
- changes: none
- why_this_many: the gate capability boundary and change set are not decided; this card only scopes the future run-gates capability.
- not_split_because: not applicable until the capability boundary and change set are decided.
- landing_order: not applicable until the change set is decided.

## 验收标准

- `openspec/specs/run-gates/spec.md` 有 Purpose 和 gate 相关 requirement；`run-protocol`
  不再承载这些 requirement。
- `docs/spec-trace.md` 一 requirement 一行；`pnpm openspec:check`、`pnpm test`、
  `pnpm verify` 绿。
- 不改 gate 行为；现有 `tests/lib/*gate*` 和 `tests/cli/*` 仍通过。
