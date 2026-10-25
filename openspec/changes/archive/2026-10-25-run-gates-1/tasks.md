# Tasks

## 1. Move the contract

- [x] 1.1 Extract the three gate requirements and their scenarios verbatim.
- [x] 1.2 Write the `run-gates` Purpose and ADDED block.
- [x] 1.3 Write the `run-protocol` REMOVED block with Reason and Migration.

## 2. Registration

- [x] 2.1 Add the `run-gates` row to the Step 2 capability table.
- [x] 2.2 Move the three `docs/spec-trace.md` rows to `run-gates`.
- [x] 2.3 Archive; `pnpm openspec:index`; `pnpm verify`, `pnpm test`,
      `pnpm openspec:check`.

## Delivery Record

- 外部行为: 无行为变化；三条 gate requirement 从 `run-protocol` 原样搬到新的 `run-gates` capability。
- 影响面: `openspec/specs/run-gates/spec.md`（新建）、`openspec/specs/run-protocol/spec.md`（REMOVED 3）、Step 2 能力表、`docs/spec-trace.md`；无代码、无测试改动。
- 实际跑了什么: `pnpm openspec:check`、`pnpm verify`（10 gates）、`pnpm test`（409 pass）、`pnpm openspec:index`；归档后三条 requirement 只在 `run-gates` 下存在。
- 未执行的检查: 无（spec-only change；现有 gate 测试未改动，全部通过）。

## Deviation Register

- none: 无偏差。
