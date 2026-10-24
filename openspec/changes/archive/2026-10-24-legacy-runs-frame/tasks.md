# Tasks

## 1. Open: the frame pair

- [x] 1.1 Extract the two frame/init blocks from `openspec/specs/run-protocol/spec.md` and write the `legacy-runs` ADDED delta and the `run-protocol` REMOVED delta; verify the text and scenarios are byte-identical.
- [x] 1.2 Run `openspec validate legacy-runs-frame --strict` and `pnpm openspec:check`; verify the 2-capability / 2-requirement envelope and the declared-vs-delta match.

## 2. Land: prove the move

- [x] 2.1 Run `pnpm verify` and `pnpm test` with the delta still active; verify the existing two spec-trace tests still pass and no main spec changed yet.
- [x] 2.2 Re-read the deltas against the card's five headline names; verify the core three and the five embedded clauses are not in this change.

## 3. Archive: main spec + trace + card

- [x] 3.1 Archive `legacy-runs-frame`; verify `legacy-runs` has the five headline requirements and `run-protocol` no longer has the two.
- [x] 3.2 Move the two `docs/spec-trace.md` rows to `legacy-runs`; verify the `spec-trace` guard and the process gate.
- [x] 3.3 Flip the `run-protocol-split` card's `毕业门: 已过`, add both dated changes to `## 落地关联`, and close/archive the card after the five headline requirements are checked.
- [x] 3.4 Run `pnpm openspec:index`, `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; fill the Delivery Record with the real results.

## 4. Follow-up cards

- [x] 4.1 Write `_backlog/issues/run-gates.md`, `case-artifacts.md`, and `run-protocol-slim.md`; `run-protocol-slim` names the five embedded clauses.
- [x] 4.2 Commit the archive/closeout and the follow-up cards.

## Delivery Record

- 外部行为: moves the last two v7/v8 headline requirements (v8 init artifact set and v8 frame H0 question) from `run-protocol` to `legacy-runs`; no gate, command, test, or run behavior changes.
- 影响面: `openspec/specs/run-protocol/spec.md`, `openspec/specs/legacy-runs/spec.md`, `docs/spec-trace.md`, the `run-protocol-split` card, and the archive index.
- 实际跑了什么: `openspec validate legacy-runs-frame --strict` valid; `openspec archive legacy-runs-frame --yes` applied 2 added / 2 removed; `pnpm openspec:index` wrote the index; `pnpm openspec:check` PASS; `pnpm verify` PASS (9 gates); `pnpm test` 359/359 pass.
- 未执行的检查: no real DSH session, no product `bsim` run, and no `pnpm test:coverage`; the move is spec/trace only.

## Deviation Register

- none: no deviation; the change followed open → land → archive commits, and the two requirements moved verbatim.
