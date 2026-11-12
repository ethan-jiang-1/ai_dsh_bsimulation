# Tasks

## 1. Empty input is a failure

- [x] 1.1 Red test first: `checkStaticShapes(root, { files: [] })` returns
      `ok: false` and the message names both discovery roots.
- [x] 1.2 Change the empty-list early return to that failure; keep the
      missing-`tsc` and spawn errors as they are.
- [x] 1.3 Correct `product-files.mjs`: a missing source dir is not an error for
      the walker, but an empty list is no longer "vacuously green".
- [x] 1.4 Write the rule in `checks/README.md` next to "a gate must be able to go
      red": `missing` / `empty` / `present`, only `present` is green, and a
      changed predicate ships a fixture that proves it can go red.

## 2. Verification

- [x] 2.1 `node --test tests/checks/static-shapes.test.mjs`
- [x] 2.2 `pnpm typecheck`
- [x] 2.3 `pnpm verify:fast`
- [x] 2.4 `pnpm openspec:check`

## Delivery Record

- 外部行为: `static-shapes` fails when the product file list is empty, naming
  both discovery roots, instead of reporting a green gate over nothing; the
  authoring rule (`missing` / `empty` / `present`, only `present` is green, a
  changed predicate ships a negative fixture) is written in `checks/README.md`.
- 影响面: `checks/gates/static-shapes.mjs`, `checks/gates/product-files.mjs`,
  `checks/README.md`, `tests/checks/static-shapes.test.mjs`.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/checks/static-shapes.test.mjs` (7 pass, 0
  fail); mutation spot-check — restoring the vacuous `ok: true` early return
  turns the new fixture red (`not ok 6`) and reverting it turns it green;
  `pnpm typecheck` PASS; `pnpm verify:fast` (15 gates PASS);
  `pnpm openspec:check` PASS.
- 未执行的检查: none for this change's face. The pack gates were not run —
  `verify:fast` skips them and this change touches no pack file.

## Deviation Register

- none: one predicate and one rule; doctor stays as fixed and is cited, not
  re-touched.
