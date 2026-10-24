# Tasks

## 1. Open: the identity/rerun pair

- [x] 1.1 Write the `run-protocol` REMOVED blocks for the old identity/rerun names and the ADDED current blocks under current-only names, removing only the legacy sentence/scenario.
- [x] 1.2 Write the `legacy-runs` ADDED blocks for `A legacy run has no identity-record obligation` and `A legacy rerun fails and points to a new run`.
- [x] 1.3 Run `openspec validate run-protocol-slim-state --strict` and `pnpm openspec:check`; verify 2 capabilities / 4 added-modified.

## 2. Land: prove no current behavior changed

- [x] 2.1 Run `pnpm verify` and `pnpm test`; verify the run-record and failure-rerun tests still pass.
- [x] 2.2 Re-read the MODIFIED blocks against the main spec; verify only compatibility text moved.

## 3. Archive: main specs + trace

- [x] 3.1 Archive `run-protocol-slim-state`; verify the current blocks lost the compatibility text and `legacy-runs` gained the two requirements.
- [x] 3.2 Add the two `docs/spec-trace.md` rows for the new legacy requirements; verify the `spec-trace` guard.
- [x] 3.3 Run `pnpm openspec:index`, `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; fill the Delivery Record.

## 4. Closeout

- [x] 4.1 Add the archived change to the `run-protocol-slim` card's `## 落地关联`; keep `毕业门: 未过` until all three changes exist.
- [x] 4.2 Commit the archive/closeout.

## Delivery Record

- 外部行为: moves the legacy identity exception and the legacy rerun behavior from `run-protocol` to `legacy-runs`; current v4+ behavior is unchanged.
- 影响面: `openspec/specs/run-protocol/spec.md`, `openspec/specs/legacy-runs/spec.md`, `docs/spec-trace.md`, the `run-protocol-slim` card.
- 实际跑了什么: `openspec validate run-protocol-slim-state --strict` valid; `openspec archive` applied +2 legacy / +2 current / -2 old; `pnpm openspec:index` current; `pnpm openspec:check` PASS; `pnpm verify` 9/9; `pnpm test` 359/359.
- 未执行的检查: no real DSH session, no product `bsim` run, and no `pnpm test:coverage`; the move is spec/trace only.

## Deviation Register

- requirement-name: OpenSpec rejects a MODIFIED block that drops a scenario and rejects REMOVED+ADDED of the same name; the two current requirements were re-added under current-only names (`A run's identity record is write-once`, `A current run's rerun is a material iteration`). Basis: `openspec validate --strict`; Landing: the current text/scenarios/tests are unchanged, the two spec-trace rows follow the new names, and the card's plan records the rename.
- born-in-git: the change was opened, landed, and archived before its first commit; this archive commit carries all three states. Basis: the session pushed the change to archive before committing. Landing: this note; the archive README grandfathers a missing add-commit.
