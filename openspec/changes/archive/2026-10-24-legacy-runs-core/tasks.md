# Tasks

## 1. Open: the three blocks

- [x] 1.1 Extract the three headline blocks from `openspec/specs/run-protocol/spec.md` and write the `legacy-runs` ADDED delta and the `run-protocol` REMOVED delta; verify the text and scenarios are byte-identical.
- [x] 1.2 Run `openspec validate legacy-runs-core --strict` and `pnpm openspec:check`; verify the 2-capability / 3-requirement envelope and the declared-vs-delta match.

## 2. Land: prove the move

- [x] 2.1 Run `pnpm verify` and `pnpm test` with the delta still active; verify the existing three spec-trace tests still pass and no main spec changed yet.
- [x] 2.2 Re-read the two deltas against the card's five headline names; verify the frame pair and the five embedded clauses are not in this change.

## 3. Archive: main spec + trace

- [x] 3.1 Archive `legacy-runs-core`; verify `openspec/specs/legacy-runs/spec.md` exists with the Purpose and the three blocks, and `run-protocol` no longer has them.
- [x] 3.2 Add the `legacy-runs` row to the method Step 2 table and move the three `docs/spec-trace.md` rows; verify the process gate and the `spec-trace` guard.
- [x] 3.3 Run `pnpm openspec:index`, `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; fill the Delivery Record with the real results.

## 4. Closeout

- [x] 4.1 Update the `run-protocol-split` card's `## 落地关联` with the archived core change; leave `毕业门: 未过` until `legacy-runs-frame` exists.
- [x] 4.2 Commit the archive/closeout with the generated spec, method row, trace rows, and index.

## Delivery Record

- 外部行为: moves three v7/v8 headline requirements from `run-protocol` to the new `legacy-runs` capability; no gate, command, test, or run behavior changes.
- 影响面: `openspec/specs/run-protocol/spec.md`, the new `openspec/specs/legacy-runs/spec.md`, `docs/spec-trace.md`, the method Step 2 table, and `openspec/changes/archive/INDEX.md`.
- 实际跑了什么: `openspec validate legacy-runs-core --strict` valid; `openspec archive legacy-runs-core --yes` applied 3 added / 3 removed; `pnpm openspec:index` wrote the index; `pnpm openspec:check` PASS; `pnpm verify` PASS (9 gates); `pnpm test` 359/359 pass.
- 未执行的检查: no real DSH session, no product `bsim` run, and no `pnpm test:coverage`; the move is spec/trace only.

## Deviation Register

- none: no deviation; the change followed open → land → archive commits, and the three requirements moved verbatim.
