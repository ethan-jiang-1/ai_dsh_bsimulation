# Tasks

## 1. Canonicalize withLock directory key

- [x] 1.1 Add failing regression test in `tests/lib/run/lock-internals.spec.mjs` (`withLock re-enters through a symlink alias without self-deadlock`), observed RED.
- [x] 1.2 Reuse `canonicalPath(runDir)` from `lib/paths.mjs` inside `withLock` (`packages/bizsim-pack/src/lib/state.mjs`).
- [x] 1.3 Complete `BUG-511` card (`已落修` + exact reverse patch), OpenSpec change docs, and `suite-census.json`.

## 2. Sighting

- [x] 2.1 Real entry: `withLock(realDir, () => withLock(linkDir, ...))` verified in `tests/lib/run/lock-internals.spec.mjs`.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-511-state-with-lock-symlink-reentry-self-deadlocks` reproduces RED and returns GREEN.

## Delivery Record

- 外部行为: `withLock` 通过符号链接或 `/tmp` 别名重入同一物理案件目录时不再自死锁。
- 影响面: `packages/bizsim-pack/src/lib/state.mjs`, `tests/lib/run/lock-internals.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: state locking / process self-deadlock
- 选层理由: `.spec.mjs` tests `withLock` re-entry directly across real and symlinked directories in-process.
- 台阶: 2
- 实际跑了什么: `lock-internals.spec.mjs` + `state.e2e.mjs` + `defensive-coverage.spec.mjs` (39/39), `pnpm typecheck`, `pnpm verify:fast`, `pnpm backlog:prove-red`.
- 证据坐标: `tests/lib/run/lock-internals.spec.mjs :: withLock re-enters through a symlink alias without self-deadlock`
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="withLock re-enters through a symlink alias" tests/lib/run/lock-internals.spec.mjs` -> failed (`run is locked by another bsim process`).
- 未执行的检查: full `pnpm test`, `pnpm test:coverage`, and `pnpm test:mutants` deferred to final settlement.

## Deviation Register

- none: single state-lock re-entry bug verified at the `.spec.mjs` seam and via `prove-red`.
