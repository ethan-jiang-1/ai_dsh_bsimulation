# Tasks

## 1. Harness

- [x] 1.1 Red test first: `tests/contracts/client-harness.test.mjs` asserts the
      five client contract files import the shared helper and define no local
      `function loadBundle` / `function textOf`; appending a local `textOf` to
      the surface suite turns it red (1 fail), restoring turns it green.
- [x] 1.2 `tests/helpers/client-bundle.mjs`: `elementReact`, `hookedReact`,
      `loadClientBundle({ react, assertReactId })`, and
      `textOf(node, { separator, props })`.
- [x] 1.3 Four client contract files call the shared loader/extractor; the
      settings suite uses the shared `textOf`; `client-hooks` delegates its
      loader to the shared one. Behavior assertions unchanged.
- [x] 1.4 `tests/README.md`: cost classes (U/I/C/D/E), the D-class rule, and the
      `client-hooks` classification; `client-hooks` header says data-flow, not
      rendering proof.

## 2. Sighting

- [x] 2.1 Real entry: `pnpm test` — 1,126 pass, 29.7s; the five client suites —
      65 pass; `pnpm test:bilingual` — 80 pass; `pnpm test:coverage` — coverage
      gate PASS (two runs: 97.17/86.04 and 97.07/85.84).
- [x] 2.2 Falsifier: append `function textOf(node) { return String(node); }` to
      `tests/contracts/cockpit-surface.test.mjs`; `client-harness.test.mjs` fails
      with that file named; restore and it passes (2 pass).

## 3. Verification

- [x] 3.1 `pnpm test`
- [x] 3.2 `pnpm test:coverage`
- [x] 3.3 `pnpm test:bilingual`
- [x] 3.4 `pnpm verify:fast`
- [x] 3.5 `pnpm openspec:check`

## Delivery Record

- 外部行为: the five client contract suites share one browser-loader evaluation
  and one text extractor; a static fence fails when a local
  `loadBundle`/`textOf` returns; `tests/README` carries the U/I/C/D/E classes and
  the D-class rule; the fake hooks runtime is labeled
  `accepted-contract consistency`. No product behavior or assertion text changes.
- 影响面: `tests/helpers/client-bundle.mjs`,
  `tests/helpers/client-hooks.mjs`, `tests/contracts/client-harness.test.mjs`,
  `tests/contracts/cockpit-{client,documents,shell,surface,settings-client}.test.mjs`,
  `tests/README.md`.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` — 1,126 pass, 29.7s; the five client suites — 65
  pass; `pnpm test:coverage` — 1,126 pass, coverage gate PASS (run 1:
  97.17/86.04; run 2: 97.07/85.84; the branch floor is 85); `pnpm
  test:bilingual` — 80 pass, 2.4s; `pnpm verify:fast` — 15 gates PASS;
  `pnpm openspec:check` PASS. The fence was proved red with a local `textOf`
  appended to the surface suite (1 fail) and green after restore (2 pass).
- 证据坐标: `runtime/reports/test/junit.xml`, `runtime/reports/test/lcov.info`,
  `runtime/reports/verify/latest.json`; commands above.
- 先红检查: append `function textOf(node) { return String(node); }` to
  `tests/contracts/cockpit-surface.test.mjs`; `node --test
  tests/contracts/client-harness.test.mjs` fails with the surface file named;
  restore from the backup and the same test passes.
- 未执行的检查: the optional timer conversion was not run (see Deviation
  Register); no live page/model run is needed for a pure test-harness change.

## Deviation Register

- timer conversion deferred: five real waits (~2.9s) remain in
  `cockpit-settings-client`; the proposal made this optional and `mock.timers`
  would change promise/timer settling and risk weaker assertions. Basis: the
  two trace cases this release removed were 105–142s each, so 2.9s is not the
  binding cost. Landing place: a follow-up card if these tests flake or the
  suite's budget tightens.
