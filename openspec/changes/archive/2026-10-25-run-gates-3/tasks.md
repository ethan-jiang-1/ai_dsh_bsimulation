# Tasks

## 1. Move the contract

- [x] 1.1 Extract the two requirements and scenarios verbatim.
- [x] 1.2 Write the `run-gates` ADDED block.
- [x] 1.3 Write the `run-protocol` REMOVED block with Reason and Migration.

## 2. Registration and close

- [x] 2.1 Move the two `docs/spec-trace.md` rows.
- [x] 2.2 Archive with `--close`; `pnpm openspec:index`; `pnpm verify`,
      `pnpm test`, `pnpm openspec:check`.

## Delivery Record

- 外部行为: 无行为变化；最后两条 gate requirement 从 `run-protocol` 原样搬到 `run-gates`，随后关闭卡片。
- 影响面: `openspec/specs/run-gates/spec.md`、`openspec/specs/run-protocol/spec.md`、`docs/spec-trace.md`；`run-protocol` 只剩 phase/state/writer。无代码、无测试改动。
- 实际跑了什么: `pnpm openspec:check`、`pnpm verify`（10 gates）、`pnpm test`、`pnpm openspec:index`、`openspec:archive --close`。
- 未执行的检查: 无（spec-only change；现有 gate 测试未改动）。

## Deviation Register

- none: 无偏差。
