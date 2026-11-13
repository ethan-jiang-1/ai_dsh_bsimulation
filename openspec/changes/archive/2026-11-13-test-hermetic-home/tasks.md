# Tasks

## 1. Harness

- [x] 1.1 Red test first: `tests/checks/test-home.test.mjs` — pure `isAmbientHome`
      negative cases plus the live assertion; `DSH_HOME=$HOME/.dsh` direct run
      fails with the named home before the runner exists.
- [x] 1.2 `checks/test/home.mjs` (`isAmbientHome`, `TEST_HOME_ENV`) and
      `checks/test/preload.mjs` (one fresh temp home per test process, marker,
      exit cleanup).
- [x] 1.3 Wire `test`, `test:coverage`, and `test:bilingual` through
      `--import ./checks/test/preload.mjs`; reporters, coverage scope, and exit
      codes unchanged.
- [x] 1.4 `tests/README.md`: the hermetic-home paragraph (why, marker, explicit
      home, direct-run refusal).

## 2. Sighting

- [x] 2.1 Real entry: `DSH_HOME=$HOME/.dsh pnpm test` — 1,124 pass,
      30.1s wall; the two former hotspots are 0.789s and 0.029s (were
      105.7–142.3s); `pnpm test:coverage` PASS at 97.17/86.02; `pnpm
      test:bilingual` 80 pass.
- [x] 2.2 Falsifier: `DSH_HOME=$HOME/.dsh node --test
      tests/checks/test-home.test.mjs` fails (1 fail, message names the home);
      the same guard under `pnpm test` passes.

## 3. Verification

- [x] 3.1 `pnpm test`
- [x] 3.2 `pnpm test:coverage`
- [x] 3.3 `pnpm test:bilingual`
- [x] 3.4 `pnpm verify:fast`
- [x] 3.5 `pnpm openspec:check`

## Delivery Record

- 外部行为: `pnpm test` / `test:coverage` / `test:bilingual` give every test
  process a fresh empty temp `DSH_HOME` and fail loud when a test sees the
  developer's global `~/.dsh`; the two trace cases no longer scan the real home,
  and reporters/coverage/exit codes are unchanged.
- 影响面: `checks/test/home.mjs`, `checks/test/preload.mjs`, `package.json`,
  `tests/checks/test-home.test.mjs`, `tests/README.md`.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` under `DSH_HOME=$HOME/.dsh` — 1,124 pass,
  30.1s wall (three runs: 30.1s / 35.0s / one 70.0s wall where a stale child held
  the pipe but the test process itself was 33.5s); `writeTrace` 0.029s,
  session/trace CLI case 0.789s; `pnpm test:coverage` — 1,124 pass, 40.9s,
  97.17% lines / 86.02% branches, coverage gate PASS; `pnpm test:bilingual` —
  80 pass, 2.4s; `pnpm verify:fast` — 15 gates PASS; `pnpm openspec:check` PASS.
- 证据坐标: `runtime/reports/test/junit.xml`, `runtime/reports/test/lcov.info`,
  `runtime/reports/verify/latest.json`; commands above.
- 先红检查: `DSH_HOME=$HOME/.dsh node --test
  tests/checks/test-home.test.mjs` → 1 fail with
  `DSH_HOME=... is the developer global home`; restoring `pnpm test` (preload
  temp home) → 2 pass.
- 未执行的检查: none for this change's face. The product-side close/trace scan is
  out of scope by design (separate card); no live model/page run was needed for a
  test-harness change.

## Deviation Register

- none: the change touches only the test harness; timers and the product scan were
  non-goals from the proposal.
