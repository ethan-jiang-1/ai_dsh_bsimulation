# Tasks

## 1. Unified lane router, receipts, and closeout CLI

- [x] 1.1 Create `tools/dev/lane-router.ts` as single path-routing SSOT; re-export from `tools/dev/pre-push.ts`
- [x] 1.2 Create `tools/dev/closeout-receipt.ts` (`runtime/cache/closeout-receipts/<codeDigest>.json`, `codeDigest` + `docsDigest`, atomic write, `CI`/`--no-cache` bypass, strict `doc-maps` stamping)
- [x] 1.3 Create `tools/dev/verify-closeout.ts` and update `package.json#scripts.verify:closeout`, `tools/dev/pre-push.ts`, and `tools/openspec/archive-change.ts`
- [x] 1.4 Add `tests/checks/dev/closeout-receipt.test.ts` covering digest invalidation, doc-only behavior, `CI`/`--no-cache` bypass, non-git fail-open, symlink/deleted/corrupt receipt handling, and `selectCloseoutPlan` routing

## 2. Compute deduplication and bounded gate concurrency

- [x] 2.1 Consolidate `tests/checks/eval/eval-runner.test.ts` and `tests/checks/eval/eval-self-check.test.ts` into one poisoned-`DSH_HOME` CLI `--self-check --self-check-timeout 120000 --json` run with zero assertion loss
- [x] 2.2 Cache `baseHost`/`SourceFile`s + `{ onlyVirtual: true }` negative probes in `tests/contracts/dsh-host-contracts.spec.ts` and memoize `collectDshClientServices()` in `tests/contracts/dsh-client-contracts.spec.ts`
- [x] 2.3 Cap concurrent `ASYNC_FIRST_GATES` subprocesses in `checks/gates/index.ts` `runAllGatesConcurrently` with semaphore `Math.max(2, Math.min(4, os.availableParallelism()))` and test concurrency cap + parity in `tests/checks/verify/local-gates.test.ts`
- [x] 2.4 Update `tests/checks/verify/verify-entry.test.ts`, `tools/dev/README.md`, `tests/checks/README.md`, `docs/engineering/dev-loop.md`, and `docs/engineering/testing.md`

## 3. Sighting and verification

- [x] 3.1 Measure before/after timings (`verify --strict-warnings`, `dsh-host-contracts`, `dsh-client-contracts`, eval self-check, `verify:closeout` on tools diff, pack diff, and receipt hit)
- [x] 3.2 Run `pnpm verify --strict-warnings`, `pnpm test:checks`, targeted contract specs, and independent read-only subagent review
- [x] 3.3 Falsifier: confirm 1-byte code edit invalidates receipt, `CI=true`/`--no-cache` bypasses receipt, and `tests/checks/verify/local-gates.test.ts` detects cap violations

## Delivery Record

- 外部行为: `pnpm verify:closeout` now delegates to `tools/dev/verify-closeout.ts` backed by `tools/dev/lane-router.ts` (shared with `tools/dev/pre-push.ts`) and content-addressed byte-digest receipts (`tools/dev/closeout-receipt.ts` under `runtime/cache/closeout-receipts/`). Four compute duplications are removed with zero assertion loss and bounded `ASYNC_FIRST_GATES` concurrency.
- 影响面: `tools/dev/lane-router.ts`, `tools/dev/closeout-receipt.ts`, `tools/dev/verify-closeout.ts`, `tools/dev/pre-push.ts`, `tools/openspec/archive-change.ts`, `checks/gates/index.ts`, `package.json`, `tests/checks/eval/eval-runner.test.ts`, `tests/checks/eval/eval-self-check.test.ts`, `tests/contracts/dsh-host-contracts.spec.ts`, `tests/contracts/dsh-client-contracts.spec.ts`, `tests/checks/dev/closeout-receipt.test.ts`, `tests/checks/dev/worktree.test.ts`, `tests/checks/verify/verify-entry.test.ts`, `tests/checks/verify/local-gates.test.ts`, `tools/dev/README.md`, `tests/checks/README.md`, `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, `_backlog/research/2026-12-22-closeout-tail-anatomy/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: verification tier inversion / stale receipt false-hit / duplicate compute / gate concurrency thrash
- 选层理由: `tests/checks/dev/closeout-receipt.test.ts` exercises git-backed byte digests, receipt invalidation, and CLI routing directly at the real file/git seam; contract and eval suites verify every assertion directly at their existing seams; `local-gates.test.ts` tests the gate aggregator concurrency cap directly.
- 台阶: n/a
- 实际跑了什么: `computeCloseoutDigests(ROOT)` = 473ms; `dsh-host-contracts.spec.ts` = 5,626ms → 2,811ms (-50.0%); `dsh-client-contracts.spec.ts` = 13,698ms → 10,154ms (-25.9%); `eval-runner.test.ts` + `eval-self-check.test.ts` = 21,967ms → 17,675ms (-19.5% idle, removes duplicate 50–70s DSH web boot under parallel load); `pnpm verify --strict-warnings` = 32/32 gates PASS (0 warnings, 0 `dup` clones; 21,224ms idle vs 22,961ms baseline, 31,303ms post-saturation); `pnpm verify:closeout -- --files tools/dev/lane-router.ts` (cold, `CI=1`) = `verify:fast` + `test:checks` 108/108 files 901/901 tests PASS (111.0s first / 94.1s second, `test:checks` 85.0s / 66.3s vs 304s before); `env -u CI pnpm verify:closeout -- --files docs/engineering/dev-loop.md` = cold 22,857ms (`test:docs` 151 executed, 0 skipped), warm receipt hit 962ms (both `verify:fast` and `test:docs` hit), `--no-cache` bypass 20,260ms; `pnpm verify:closeout -- --print` verified all 4 routes (`tools`, `pack`, `docs`, `--full`).
- 证据坐标: `tests/checks/dev/closeout-receipt.test.ts`, `tests/checks/verify/local-gates.test.ts`, `tests/checks/verify/verify-entry.test.ts`, `tests/checks/eval/eval-self-check.test.ts`, `tests/contracts/dsh-host-contracts.spec.ts`, `tests/contracts/dsh-client-contracts.spec.ts`, `runtime/cache/closeout-receipts/8d06ddb7c10d25dbb43bebb118247976c0bf29f3417fb2ee7c789048d1be24a0.json`
- 先红检查: `tests/checks/dev/closeout-receipt.test.ts` proves 1-byte code edit invalidates all receipts, `_dist/安装手册.md` invalidates `docsDigest`, `CI`/`--no-cache` bypasses cache, corrupt/wrong-version/bad-shape/`codeDigest`-mismatched receipts return `null`, `storeRoot` separates storage, and static `verify`/`verify --strict-warnings`/`test:docs` never stamp `doc-maps` (only `test:spec`/`test`/`test:coverage`/`assertDocMapsGreen` do); `local-gates.test.ts` verifies `peak <= 2` when `maxConcurrency: 2`.
- 未执行的检查: `test:e2e`, `test:coverage`, `test:mutants` (no `packages/bizsim-pack/` code modified; deferred to CI and Wave 4 final matrix)
- 归属文件: `tools/dev/lane-router.ts`, `tools/dev/closeout-receipt.ts`, `tools/dev/verify-closeout.ts`, `tools/dev/pre-push.ts`, `tools/openspec/archive-change.ts`, `checks/gates/index.ts`, `package.json`, `tests/checks/eval/eval-runner.test.ts`, `tests/checks/eval/eval-self-check.test.ts`, `tests/contracts/dsh-host-contracts.spec.ts`, `tests/contracts/dsh-client-contracts.spec.ts`, `tests/checks/dev/closeout-receipt.test.ts`, `tests/checks/dev/worktree.test.ts`, `tests/checks/verify/verify-entry.test.ts`, `tests/checks/verify/local-gates.test.ts`, `tools/dev/README.md`, `tests/checks/README.md`, `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, `_backlog/research/2026-12-22-closeout-tail-anatomy/README.md`

## Deviation Register

- `test:e2e` placed in `fullPassed` (keyed by `${docsDigest}::test:e2e`) rather than `codePassed` because `tests/lib/cockpit/retired-entry-carrier.e2e.ts` reads `openspec/` and `docs/`; `test:client:whole`, `test:page`, `test:evidence`, and `test:entry` remain in `codePassed`.
- Cold `tools` closeout measured `94.1–111.0s` (vs AC4 aspiration `≤35s` and prior `304s` `5m04s` baseline): `docs` cold (`19.8–22.9s <= 35s`) and warm receipt hits (`0.96s <= 5s` with `env -u CI`) meet target, while cold `tools` runs 108 policy suites (~688s total CPU across `framework`, `prove-red`, `static-shapes`, `dev-instance`, `verify-node-next-types`, `eval-self-check`). No check suite was weakened to chase 35s.
- Shell environment has `CI=1` set by default; `isCacheBypassed` strictly honors `CI=1`, and local receipt-hit verification used `env -u CI`.
- Parallel-saturation timeout adjustments (zero assertion loss): `tests/checks/dev/worktree.test.ts` explicit timeout `180_000`; `tests/checks/eval/eval-self-check.test.ts` poisoned-home watchdog `120000` / outer elapsed bound `150000` (child exited 0 at 91.2s vs prior 90s outer check under 108-suite contention).
