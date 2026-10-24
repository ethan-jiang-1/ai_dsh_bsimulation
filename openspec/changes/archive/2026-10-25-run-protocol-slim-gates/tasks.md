# Tasks

## 1. Open: the validated/research pair

- [x] 1.1 Write the `run-protocol` REMOVED blocks for the old validated/research names and the ADDED current blocks under current-only names.
- [x] 1.2 Write the `legacy-runs` ADDED blocks for `A legacy run keeps the pre-v7 validated gate set` and `A legacy run delegates research`.
- [x] 1.3 Add `a legacy decision_review keeps the pre-v7 validated set` to `tests/lib/run-record.test.mjs`.
- [x] 1.4 Run `openspec validate run-protocol-slim-gates --strict` and `pnpm openspec:check`; verify 2 capabilities / 4 added-modified.

## 2. Land: prove the old gate set and the delegate

- [x] 2.1 Run `pnpm test`; verify the new legacy validated test and the egress `a legacy run delegates` test pass.
- [x] 2.2 Run `pnpm verify`; verify the process and docs gates.

## 3. Archive: main specs + trace

- [x] 3.1 Archive `run-protocol-slim-gates`; verify the current names replace the old names and `legacy-runs` gains two requirements.
- [x] 3.2 Rename the two spec-trace rows and add the two legacy rows; verify the `spec-trace` guard.
- [x] 3.3 Run `pnpm openspec:index`, `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; fill the Delivery Record.

## 4. Closeout

- [x] 4.1 Add the archived change to the `run-protocol-slim` card's `## 落地关联`; keep `毕业门: 未过` until the brief change exists.
- [x] 4.2 Commit the archive/closeout.

## Delivery Record

- 外部行为: moves the legacy validated gate set and the legacy research delegate from `run-protocol` to `legacy-runs`; current v7+/v2+ behavior is unchanged.
- 影响面: `openspec/specs/run-protocol/spec.md`, `openspec/specs/legacy-runs/spec.md`, `docs/spec-trace.md`, `tests/lib/run-record.test.mjs`, the `run-protocol-slim` card.
- 实际跑了什么: `openspec validate run-protocol-slim-gates --strict` valid; `openspec archive` applied +2 legacy / +2 current / -2 old; `pnpm openspec:index` current; `pnpm openspec:check` PASS; `pnpm verify` 9/9; `pnpm test` 360/360.
- 未执行的检查: no real DSH session, no product `bsim` run, and no `pnpm test:coverage`; the move is spec/trace/test only.

## Deviation Register

- requirement-name: OpenSpec rejects a MODIFIED block that drops a scenario and rejects REMOVED+ADDED of the same name; the two current requirements were re-added under current-only names (`The current validated phase requires the candidate plan gate`, `Current research is one approved, frozen batch`). Basis: `openspec validate --strict`; Landing: the current text/scenarios/tests are unchanged and the two spec-trace rows follow the new names.
- open-land-combined: the change's open and land states share the first commit because the shape gate requires a delta from birth; the archive commit is the second. Basis: `pnpm verify` on the delta-less open state; Landing: this note.
