# Proposal: test-hermetic-home

## Why

`pnpm test` inherits the developer's `DSH_HOME`. On a machine whose shell exports
`DSH_HOME=~/.dsh`, `traceFacts` / `writeTrace` / `bsim trace` scan every session
log under that home: 43 groups, 3,926 logs, 3.6 GB on the reported machine. Two
tests become 105–142s each and the suite is 3–5× slower than the same suite under
an empty temp home (122.9–157.3s vs 32.4–39.3s, 1,122 pass both). CI usually has
no such home, so CI green hides both the cost and the portability issue, against
the repo rule "assume no `~/.dsh`". The fix is to pin a fresh temp home per test
file and to make the dangerous state fail loud.

## 可观察断言

- 入口: `pnpm test` run from a shell whose `DSH_HOME` points at a populated home
  (for example `~/.dsh`).
- 看到: the suite finishes in about the empty-home time (the two named cases each
  under 1s), and a guard test fails with the offending home when `DSH_HOME` is the
  developer's global home and the runner marker is absent.
- 反例: drop `--import ./checks/test/preload.mjs` from the `test` script (or run
  the guard directly with `DSH_HOME=$HOME/.dsh`); the guard goes red and the two
  cases return to minutes; restore and the suite is fast and green.

## What Changes

- `checks/test/home.mjs`: pure `isAmbientHome(home, homedir)` + the runner marker
  name.
- `checks/test/preload.mjs`: create one empty temp `DSH_HOME` per test process,
  set `DSH_HOME` and `BSIM_TEST_HOME`, clean up on exit.
- `package.json`: `test`, `test:coverage`, `test:bilingual` run through the preload.
- `tests/checks/test-home.test.mjs`: a red-capable guard (pure negative fixture +
  the live assertion).
- `tests/README.md`: one paragraph on the hermetic home and why direct `node
  --test` with a real home is refused.
- 明确不做：does not change product code; does not optimize the product-side scan
  (separate card); does not change reporters, coverage scope, or the test file set.

## Capabilities

### New Capabilities

- none: the change shapes the test harness; no product capability moves.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `checks/test/home.mjs`, `checks/test/preload.mjs`, `package.json`,
  `tests/checks/test-home.test.mjs`, `tests/README.md`.
- Compatibility: `BSIM_TEST_HOME` is a new test-only env var; a test that needs an
  explicit home still passes `withHome` / `DSH_HOME` and wins over the preload.
  Reporters, JUnit/lcov destinations, and exit codes are unchanged.
- Acceptance: with a populated `DSH_HOME`, `pnpm test` is within 1.5× the
  empty-home wall and the two named cases are under 1s; removing the preload or
  setting the global home makes the guard red.

## Decomposition

- source_issue: `2026-11-13-test-hermetic-home`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one test-harness surface (preload + guard + script wiring); no
  product contract and no second owner.
- not_split_because: the preload without the guard is silent, and the guard without
  the preload fails every run; they must land together.
- landing_order: `test-hermetic-home`

## Change Focus

- primary owner: `checks/test/preload.mjs`
- seam: gate
- bounded question: can the keyless suite run without reading the developer's DSH
  home, and does the dangerous state fail loud?
- adjacent contracts: `package.json` scripts; `tests/README` run contract; the
  `docs/evaluation.md` evidence rule (this change only changes the harness).
- evidence seam: `tests/checks/test-home.test.mjs`
- not in scope: product trace/close scan; CLI down-shift; timer refactor.
- triggered policies: none: tooling change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/test/preload.mjs`
- discovery entry: the guard's failure message and `pnpm test` output
- earliest capture layer: the guard test, before any session scan
