# Tasks

## 1. Spec and issue record

- [x] 1.1 Write `specs/run-gates/spec.md` and `specs/run-protocol/spec.md` with
  the reconciled evidence rule; `pnpm openspec:check` passes.
- [x] 1.2 Confirm D76 resolves and the source card's Change map names this
  change; `pnpm openspec:check` passes.

## 2. Red tests

- [x] 2.1 Add a test where a readable log and a receipt agree; assert publish
  succeeds and the check-log row names `session log`
  (`tests/lib/gates/publish.test.mjs`).
- [x] 2.2 Add a test where the receipt's `seq` does not match the log; assert
  publish throws, status is unchanged, and the message names both paths.
- [x] 2.3 Add a test where only a receipt exists; assert the row names
  `receipt-only`.
- [x] 2.4 Add a test where the receipt matches a `seq` but the log records the
  pre-move absolute path; assert publish still succeeds.
- [x] 2.5 `node --test tests/lib/gates/publish.test.mjs` is red for the new
  cases and green for the old ones.

## 3. Implementation

- [x] 3.1 Change `publishRun` to read the log first and reconcile the receipt by
  `seq`/`call_id`; keep the receipt-only path for an unreachable log.
- [x] 3.2 Make the check-log detail `session log` / `receipt-only` (plus an
  unsupported generation when present), never the bare `receipt`.
- [x] 3.3 `node --test tests/lib/gates/publish.test.mjs` is green.

## 4. Docs

- [x] 4.1 Update `docs/design/80-case-data.md` (present evidence rows and the
  trust paragraph) and `packages/bizsim-pack/README.md` (Data section).
- [x] 4.2 Update the two `docs/spec-trace.md` rows so each proof names the test
  that would go red; `pnpm test` passes the trace contract.
- [x] 4.3 Point `docs/guides/67-dsh-pack-conformance.md` at the reconciled rule.

## 5. Integration

- [x] 5.1 `pnpm verify`, `pnpm test`, and `pnpm openspec:check` are green.

## Delivery Record

- 外部行为: `publish` 改为可读日志优先；receipt 必须按 `seq`/`call_id` 对账，冲突 fail closed；无日志时 check-log 记 `receipt-only`；`run-gates` 与 `run-protocol` 规则统一。
- 影响面: `src/lib/publish.mjs`、`tests/lib/gates/publish.test.mjs`、`tests/lib/host/host-publish.test.mjs`、`docs/design/80/70/50`、`docs/guides/67`、pack README、case manual、`docs/CONTEXT.md`、`docs/spec-trace.md`（归档后加行）。
- 实际跑了什么: `node --test tests/lib/gates/publish.test.mjs` 21/21；`node --test tests/lib/host/host-publish.test.mjs` 1/1；`pnpm test` 655/655；`pnpm verify` 13 gates PASS；`pnpm openspec:check` PASS。
- 未执行的检查: 真模型 publish turn 与页面探针未跑；`pnpm release:smoke` 未重跑（无安装形状变化）。

## Deviation Register

- none: 实现与 design 一致；无偏离。
