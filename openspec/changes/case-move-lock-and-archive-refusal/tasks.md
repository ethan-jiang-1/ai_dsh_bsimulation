# Tasks

## 1. Unified Case-Move Lock, Exception-Safe Lock Cleanup, Readable Archive Refusal & Ghost-Dir Guard

- [x] 1.1 Add red regression test for `BUG-358` (`tests/cli/concurrency.e2e.mjs :: restore and purge wait for a live writer lock`).
- [x] 1.2 Add red regression test for `BUG-359` (`tests/cli/concurrency.e2e.mjs :: a writer whose bundle was archived gets a readable refusal, not ENOENT`).
- [x] 1.3 Add red regression test for `BUG-360` (`tests/lib/case/case-archive.spec.mjs :: a throwing carried-lock removal still leaves no lock in the archive`).
- [x] 1.4 Add red regression test for `BUG-387` (`tests/cli/concurrency.e2e.mjs :: unlocked and post-lock writers never recreate a ghost directory after archive`).
- [x] 1.5 Move source locking into `case-ops.mjs::withCaseMove({ lockSource: true })` and enable it on `archiveCase`, `restoreCase`, and `purgeCase` (`case-archive.mjs`), with `removeCarriedLock(target)` in `finally` and optional `deps` seam on `archiveCase`.
- [x] 1.6 Add `paths.mjs::archivedReplacementHint` and wire it into `state.mjs` (`readState`, `withLock`), `case-ops.mjs` (`withCaseMove`), and `write.mjs` (`assertExistingRootDir`).
- [x] 1.7 Guard `writeAtomic`, `writeTransaction`, and `appendContained` (`write.mjs`) against recreating missing/archived case root directories, and wrap `trace.mjs::writeTrace` in `withLock`.
- [x] 1.8 Refresh `checks/test/suite-census.json` and run concurrency, archive, paths, lock-internals, trace, and `verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim archive`/`restore`/`purge` wait for live writer locks, never leave carried locks even on post-rename throw, late writers receive readable `.archive` refusals without recreating ghost directories, and `bsim restore` succeeds (`tests/cli/concurrency.e2e.mjs` + `tests/lib/case/case-archive.spec.mjs`, 79/79 across 5 suites).
- [x] 2.2 Falsifier: each of the 4 cards' minimal reverse patches independently fails its own named test via `pnpm backlog:prove-red`.

## Delivery Record

- 外部行为: `bsim archive`/`restore`/`purge` 统一经 `withCaseMove` 加入写锁，移包后携带的 `.bsim.lock` 在 `finally` 中必清；对已归档路径的后发写入或重复归档返回指向 `.archive` 的可读拒绝且绝不重建幽灵目录。
- 影响面: `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/state.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/case-archive.mjs`, `packages/bizsim-pack/src/lib/write.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `tests/cli/concurrency.e2e.mjs`, `tests/lib/case/case-archive.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: protocol / state / case-move concurrency & ghost-directory corruption
- 选层理由: `tests/cli/concurrency.e2e.mjs` 用真实独立 OS 进程持锁并调真实 `bsim` CLI 验证 `restore`/`purge`/并发归档拒绝/无幽灵目录恢复，`tests/lib/case/case-archive.spec.mjs` 通过 `deps` seam 确定性注入 rename 后抛错，均为能观察该失败类的最低确定性层。
- 台阶: 2
- 实际跑了什么: `node --test tests/cli/concurrency.e2e.mjs tests/lib/case/case-archive.spec.mjs tests/lib/run/paths.spec.mjs tests/lib/run/lock-internals.spec.mjs tests/lib/evidence/trace.spec.mjs` (79/79 pass); `pnpm test:census`; `pnpm backlog:prove-red` on `BUG-358`, `BUG-359`, `BUG-360`, `BUG-387` (all 4 RED then GREEN); `pnpm verify:fast` (PASS)
- 证据坐标: `tests/cli/concurrency.e2e.mjs :: restore and purge wait for a live writer lock`; `tests/cli/concurrency.e2e.mjs :: a writer whose bundle was archived gets a readable refusal, not ENOENT`; `tests/lib/case/case-archive.spec.mjs :: a throwing carried-lock removal still leaves no lock in the archive`; `tests/cli/concurrency.e2e.mjs :: unlocked and post-lock writers never recreate a ghost directory after archive`
- 先红检查: `node --test --test-name-pattern="restore and purge wait|a writer whose bundle was archived|unlocked and post-lock writers|a throwing carried-lock removal" tests/cli/concurrency.e2e.mjs tests/lib/case/case-archive.spec.mjs` -> 4/4 FAIL (`BUG-358`: restore exited 0 while locked; `BUG-359`: `state.json missing` without `.archive`; `BUG-387`: `appendCheckLog` recreated ghost dir without throwing; `BUG-360`: missing exception / lock residue)
- 未执行的检查: `pnpm test` (full suite deferred to cluster C1 completion), `pnpm verify` (pack-artifact/pack-install skipped in `verify:fast`, deferred to cluster C1 completion)

## Deviation Register

- none: landed as scoped with one `MODIFIED Requirements` spec delta on `run/protocol::A case move joins the writer lock` and zero `vendor/dsh` edits.
