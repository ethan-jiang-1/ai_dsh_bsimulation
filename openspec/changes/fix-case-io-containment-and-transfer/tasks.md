# Tasks

## 1. Containment, adopt manifest preservation, and tar uniqueness

- [x] 1.1 Write RED regression tests in `tests/lib/run/paths.spec.mjs`, `tests/lib/case/adopt.spec.mjs`, and `tests/lib/case/case-export.spec.mjs`.
- [x] 1.2 Fix `paths.mjs`, `case-adopt.mjs`, `case-ops.mjs`, and `case-tar.mjs`.
- [x] 1.3 Verify GREEN across paths, case, adopt/export E2E, and defensive coverage tests plus `pnpm verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: Case I/O channel (`readTextResult`/`writeAtomic`), `bsim adopt`, and `bsim import` (`readTar`/`importCase`).
- [x] 2.2 Falsifier: `pnpm backlog:prove-red` on `BUG-529`, `BUG-524`, and `BUG-527` reproduces RED and restores GREEN.

## Delivery Record

- 外部行为: Case I/O containment rejects backslash and external symlinks (`G17`/`G18`); `bsim adopt` preserves `input/materials/manifest.json`; `readTar`/`importCase` reject case-insensitive duplicate paths.
- 影响面: `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/case-adopt.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/case-tar.mjs`, `checks/test/suite-census.json`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: `G17`/`G18` containment bypass (`BUG-529`), ingestion manifest loss on `adopt --move` (`BUG-524`), state forgery via case-insensitive tar overwrite (`BUG-527`).
- 选层理由: `paths.spec.mjs`, `adopt.spec.mjs`, and `case-export.spec.mjs` test the exact I/O and archive entrypoints directly.
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/run/paths.spec.mjs tests/lib/case/*.spec.mjs tests/cli/adopt.e2e.mjs tests/cli/export.e2e.mjs tests/contracts/defensive-coverage.spec.mjs`, `pnpm verify:fast`.
- 证据坐标: `tests/lib/run/paths.spec.mjs`, `tests/lib/case/adopt.spec.mjs`, `tests/lib/case/case-export.spec.mjs`.
- 先红检查: All three regression tests failed RED prior to the production fixes.
- 未执行的检查: full suite deferred to final settlement.

## Deviation Register

- none: conforms to existing `run/lifecycle` containment and archive transfer contracts without spec delta.
