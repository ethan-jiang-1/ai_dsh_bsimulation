# Tasks

## 1. Contract

- [x] 1.1 Write `specs/run-protocol/spec.md` with the effective-preset
  requirement; `pnpm openspec:check` passes.
- [x] 1.2 The source card's Change map names this change; `pnpm openspec:check`
  passes.

## 2. Tests

- [x] 2.1 `tests/lib/evidence/replay.test.mjs`: a header `standard` plus a
  selection `lead` reports `lead`; the header alone reports the header.
- [x] 2.2 `tests/lib/evidence/trace.test.mjs`: the same shape passes the trace
  gate; a last selection of `analyst` still fails and names `analyst`.
- [x] 2.3 The tests are green; the real log was the failing case that motivated
  them (`runtime/.../session-71c193a9`).

## 3. Implementation

- [x] 3.1 `summarizeSessionLog` takes the last `agent-preset/selected` value and
  falls back to the header.
- [x] 3.2 The trace gate and `TRACE.md` inherit the value (no gate change).

## 4. Docs

- [x] 4.1 Add the effective-preset rule to `docs/design/80-case-data.md` and the
  proof row to `docs/guides/67-dsh-pack-conformance.md`.

## 5. Integration

- [x] 5.1 `pnpm verify`, `pnpm test`, and `pnpm openspec:check` are green.

## Workflow follow-up

- After the archive merge, add the `docs/spec-trace.md` row for "The effective
  agent preset is the last selection event", then run `pnpm test`.

## Delivery Record

- 外部行为: summary/TRACE/trace gate 使用最后一条 `agent-preset/selected`，没有
  选择事件时回退 session header。
- 影响面: `src/lib/session-log.mjs`、两个 evidence 测试、`80`、`67`、`spec-trace`。
- 实际跑了什么: `node --test tests/lib/evidence/replay.test.mjs tests/lib/evidence/trace.test.mjs` 20/20；`pnpm test` 666/666；`pnpm verify` 13 gates PASS；`pnpm openspec:check` PASS。
- 未执行的检查: 没有重跑真实模型 turn（本 change 由那次 turn 的证据驱动）；release smoke 未重跑。

## Deviation Register

- none: 真实日志先暴露问题，单测随后固化；实现与 design 一致。
