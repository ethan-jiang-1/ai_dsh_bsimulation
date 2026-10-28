# Tasks

## 1. Contract

- [x] 1.1 Write `specs/run-protocol/spec.md` with the serialization clause and
  two scenarios; `pnpm openspec:check` passes.
- [x] 1.2 The source card's Change map names this change; `pnpm openspec:check`
  passes.

## 2. Proofs

- [x] 2.1 Add `tests/fixtures/lock-holder.mjs` and
  `tests/cli/concurrency.test.mjs`: a held lock fails a `bsim session` writer
  closed with the lock named, state unchanged; after release the same command
  succeeds and `revision` is +1.
- [x] 2.2 The behavior exists, so the test is expected green on first run; the
  proof gap was the missing test, not a missing feature. Confirmed by running it.
- [x] 2.3 Add the home-diff test to `tests/cli/setup-data.test.mjs`: every path
  setup adds is under `profiles/`, `bizsim/`, or `workspace-documents/`.
- [x] 2.4 `node --test tests/cli/concurrency.test.mjs tests/cli/setup-data.test.mjs`
  is green.

## 3. Docs

- [x] 3.1 Add the two proofs to `docs/guides/67-dsh-pack-conformance.md` and the
  single-writer bullet to `docs/design/80-case-data.md`.
- [x] 3.2 Point the `docs/spec-trace.md` row at the concurrency test.

## 4. Integration

- [x] 4.1 `pnpm verify`, `pnpm test`, and `pnpm openspec:check` are green.

## Delivery Record

- 外部行为: 无产品行为变化；把"并发写者等待后 fail closed、revision 恰好 +1"与
  "setup 只写声明的 home 根"变成可执行证明，并写进 run-protocol。
- 影响面: `tests/cli/concurrency.test.mjs`、`tests/fixtures/lock-holder.mjs`、
  `tests/cli/setup-data.test.mjs`、`run-protocol` delta、`67`、`80`、`spec-trace`。
- 实际跑了什么: `node --test tests/cli/concurrency.test.mjs tests/cli/setup-data.test.mjs` 16/16；`pnpm test` 660/660；`pnpm verify` 13 gates PASS；`pnpm openspec:check` PASS。
- 未执行的检查: 真 `dsh` 的 setup home diff（本测试用 fake dsh）；release smoke 未重跑。

## Workflow follow-up

- After the archive merge, run `pnpm test` so the trace contract sees the updated
  proof row (the requirement text is unchanged; only its scenario set grows).

## Deviation Register

- none: 行为已存在，本 change 只补证明与契约措辞；没有代码改动。
