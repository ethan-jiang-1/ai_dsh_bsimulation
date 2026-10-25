# Issue: run-gates — 从 run-protocol 拆出执行门

> 立卡: 2026-10-24 | 状态: 已结 | 类型: Task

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
- 不搬 `legacy-runs` 已有的 12 条，也不碰 `run-protocol-slim` 的混合条款。


## Mapping (2026-10-25)

Move to `run-gates`:

| # | Requirement | Batch |
|---|---|---|
| 1 | PEV gate requires a passing verdict | R1 |
| 2 | Advance enforces the phase acceptance gates | R1 |
| 3 | bsim check evaluates one named gate | R1 |
| 4 | A failed standalone check is audited | R2 |
| 5 | The trace gate requires a completed turn with provable provenance | R2 |
| 6 | Publishing requires a present record | R2 |
| 7 | The current validated phase requires the candidate plan gate | R3 |
| 8 | A case at the current schema requires the decision brief | R3 |

Hold in `run-protocol` (not gate applicability): `Phases advance only through
bsim`, `state.json has exactly one writer`, `BP and Basis are frozen`, the HITL
requirements (`Headless HITL`, `The review route is a human decision`, `A block
is a human-routed control state`), and the PEV/candidate process requirements.

The split is one capability, landed as three batches because moving a
requirement costs one REMOVED block plus one ADDED block (D54 envelope:
`A+M ≤ 4`, `A+M+R ≤ 6`). Three changes, not one.

## Change map

- change_count: 3
- changes: `run-gates-1`, `run-gates-2`, `run-gates-3`
- why_this_many: eight requirements move out of `run-protocol`; each move is one REMOVED plus one ADDED block, and the D54 envelope caps a change at six blocks, so the capability needs three landing batches (3/3/2).
- not_split_because: the three changes are batches of one capability contract, not separate features; each batch is independently landable and reviewable, and a half-split would leave two owners for the gate contract.
- landing_order: `run-gates-1` → `run-gates-2` → `run-gates-3`, after `cockpit-process`; the last change closes this card.

## 验收标准

- `openspec/specs/run-gates/spec.md` 有 Purpose 和 gate 相关 requirement；`run-protocol`
  不再承载这些 requirement。
- `docs/spec-trace.md` 一 requirement 一行；`pnpm openspec:check`、`pnpm test`、
  `pnpm verify` 绿。
- 不改 gate 行为；现有 `tests/lib/*gate*` 和 `tests/cli/*` 仍通过。

## 落地关联

- change: `run-gates-1` (archived 2026-10-25)
- change: `run-gates-2` (archived 2026-10-25)
- change: `run-gates-3` (archived 2026-10-25)
