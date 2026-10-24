# Tasks

## 1. Open/land: the v9 pair

- [x] 1.1 Write the `run-protocol` REMOVED block for the old v9 name and the ADDED current block under the current-only name.
- [x] 1.2 Write the `legacy-runs` ADDED blocks for the v7 structure, v8 structure, and v8 FINAL requirements.
- [x] 1.3 Run `openspec validate run-protocol-slim-brief --strict` and `pnpm openspec:check`; verify 2 capabilities / 4 added-modified.
- [x] 1.4 Run `pnpm verify` and `pnpm test`; verify the v9, v7 structure, v8 structure, and v8 FINAL tests still pass.

## 2. Archive: main specs + trace + card

- [x] 2.1 Archive `run-protocol-slim-brief`; verify `run-protocol` has no v7/v8/legacy and `legacy-runs` has 12 requirements.
- [x] 2.2 Rename the v9 spec-trace row and add the three legacy rows; verify the `spec-trace` guard.
- [x] 2.3 Regenerate the index; flip the `run-protocol-slim` card's `毕业门: 已过`, list all three changes, close/archive it.
- [x] 2.4 Run `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; fill the Delivery Record.

## 3. Closeout

- [x] 3.1 Record the trigger scan in the archived card.
- [x] 3.2 Commit the archive/closeout.

## Delivery Record

- 外部行为: moves the v7 19-file structure, v8 structure set, and v8 twelve-section FINAL to `legacy-runs`; the current v9 brief behavior is unchanged.
- 影响面: `openspec/specs/run-protocol/spec.md`, `openspec/specs/legacy-runs/spec.md`, `docs/spec-trace.md`, the `run-protocol-slim` card, and the archive index.
- 实际跑了什么: `openspec validate run-protocol-slim-brief --strict` valid; `openspec archive` applied +3 legacy / +1 current / -1 old; `pnpm openspec:index` current; `pnpm openspec:check` PASS; `pnpm verify` 9/9; `pnpm test` 360/360.
- 未执行的检查: no real DSH session, no product `bsim` run, and no `pnpm test:coverage`; the move is spec/trace only.

## Deviation Register

- requirement-name: OpenSpec rejects a MODIFIED block that drops a scenario and rejects REMOVED+ADDED of the same name; the current v9 requirement was re-added as `A case at the current schema requires the decision brief`. Basis: `openspec validate --strict`; Landing: the current v9 text/scenarios/test are unchanged and the spec-trace row follows.
- open-land-combined: the change's open and land states share the first commit because the shape gate requires a delta from birth; the archive commit is the second. Basis: `pnpm verify` on the delta-less open state; Landing: this note.
