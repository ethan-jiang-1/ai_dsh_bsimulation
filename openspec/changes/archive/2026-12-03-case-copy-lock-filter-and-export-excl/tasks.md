# Tasks: case-copy-lock-filter-and-export-excl

## 1. RED Regressions & Implementation

- [x] 1.1 Add RED regressions in `tests/lib/case/adopt.spec.mjs` (`BUG-390`) and `tests/cli/export.e2e.mjs` (`BUG-391`) and confirm both fail RED before implementation.
- [x] 1.2 Add `isTransientLockName` and exclusion support in `countRegularTree`/`copyCaseFiltered`, plus `exclusive` (`linkSync`) support in `writeAtomicOutput`/`withExternalCaseOutput` (`packages/bizsim-pack/src/lib/case-ops.mjs`).
- [x] 1.3 Wire `isTransientLockName` into `case-adopt.mjs` and `case-export.mjs`; extract `buildTar` in `case-tar.mjs` and write exported archives via `withExternalCaseOutput`'s atomic `write` helper.

## 2. Sighting & Closeout

- [x] 2.1 Verify `adopt.spec.mjs`, `case-export.spec.mjs`, `case-tar.spec.mjs`, `tests/cli/adopt.e2e.mjs`, `tests/cli/export.e2e.mjs`, and `tests/lib/delivery/pack.e2e.mjs` pass GREEN (67/67); refresh `checks/test/suite-census.json`.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on `BUG-390` and `BUG-391`, move both to `已落修`, and prepare for `prove-red` and independent review.

## Delivery Record

- 外部行为: `bsim adopt` 与 `bsim export` 统一忽略 `.bsim.lock` 及 `.bsim.lock.*`（reclaim/stale/tmp）瞬态锁文件，持锁源案件不再误报 `copy verification failed`，也不再泄漏锁残留；无 `--force` 的并发 `bsim export --out <same>` 改用原子 `linkSync` 发布，恰好 1 个成功、其余可读拒绝 `export target exists`。
- 影响面: `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/case-adopt.mjs`, `packages/bizsim-pack/src/lib/case-export.mjs`, `packages/bizsim-pack/src/lib/case-tar.mjs`, `tests/lib/case/adopt.spec.mjs`, `tests/cli/adopt.e2e.mjs`, `tests/cli/export.e2e.mjs`, `checks/test/suite-census.json`
- 验收面: L2
- 证据等级: deterministic test
- 失败类: protocol / case copy filter & exclusive external output
- 选层理由: `tests/lib/case/adopt.spec.mjs` 在库边界直接验证 `adopt`+`export` 对 4 类瞬态锁文件的排除，`tests/cli/export.e2e.mjs` 用确定性 TOCTOU 钩子 + 6 进程并发 `bsim export` 验证原子排他发布。
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/case/adopt.spec.mjs tests/lib/case/case-export.spec.mjs tests/lib/case/case-tar.spec.mjs tests/cli/adopt.e2e.mjs tests/cli/export.e2e.mjs tests/lib/delivery/pack.e2e.mjs` (67/67 pass); `node checks/test/census.mjs --write` (228 suites); `pnpm backlog:prove-red` on `BUG-390` and `BUG-391` (2/2 RED then GREEN); independent review (`subagent:ffe3b405-d618-459d-b526-7323196f27a1` PASS); `pnpm verify:fast` (PASS)
- 证据坐标: `tests/lib/case/adopt.spec.mjs :: adopt and export exclude transient lock and reclaim files without failing copy verification`, `tests/cli/export.e2e.mjs :: concurrent export without --force succeeds once and refuses overwrites atomically`
- 先红检查: `node --test --test-name-pattern="adopt and export exclude transient lock|concurrent export without --force" tests/lib/case/adopt.spec.mjs tests/cli/export.e2e.mjs` -> 2/2 FAIL (`copy verification failed (5/74 -> 4/61)` and `Missing expected exception (/export target exists/)`)
- 未执行的检查: Cluster C1 full `pnpm test` + `pnpm verify` (run immediately upon Cluster C1 close)

## Deviation Register

- `tests/cli/adopt.e2e.mjs :: a failed adopt leaves a fresh workspace without runs` previously dropped `.bsim.lock` solely as a trigger to make `copyCaseInto` throw after `ensureRunsDir` (relying on the `BUG-390` bug). Switched the failure trigger to a source symlink (which `copyCaseInto::assertNoSymlinks` rejects after `ensureRunsDir`), preserving the exact `runs/` rollback and `--move` keep-source assertions without depending on `BUG-390`.
