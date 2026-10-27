# Tasks

## 1. Test tree

- [x] 1.1 Move the 43 `tests/lib/*.test.mjs` files into the seven concern directories.
- [x] 1.2 Update relative imports (`../../packages` -> `../../../packages`, `../helpers` -> `../../helpers`).
- [x] 1.3 Update the test/coverage globs to `tests/lib/*/*.test.mjs`.

## 2. Helper split

- [x] 2.1 Add `tests/helpers/bundle/{env,basis,assessment,panel,candidate,final,frame,advance}.mjs`.
- [x] 2.2 Keep `tests/helpers/run.mjs` as a barrel re-export; do not change test imports.
- [x] 2.3 Add `tests/helpers/README.md` with the module map.

## 3. Proofs and guards

- [x] 3.1 Update `docs/spec-trace.md` lib proof paths.
- [x] 3.2 Update `tests/README.md` and `tests/lib/README.md` for the directory map.
- [x] 3.3 Add a layout guard: no flat lib test, every suite in a group, helper map complete.

## 4. Delivery

- [x] 4.1 Run `pnpm test` (585) and `pnpm verify` (13 gates).
- [x] 4.2 Record the delivery and archive the change, then close the card.

## Delivery Record

- 外部行为: test-only structure; no product behavior change.
- 影响面: tests tree, helper modules, proof paths, test globs, docs maps.
- 实际跑了什么: `pnpm test` 585/585; `pnpm verify` 13 gates; `spec-trace` 1:1; layout and helper-map guards green.
- 未执行的检查: coverage uplift (Phase 2), real page gate (Phase 3); no product/case behavior was run because none changed.

## Deviation Register

- none: the move and barrel are the planned landing; test names and assertions are unchanged.
