# Tasks: cli-writer-lock-and-toctou

## 1. RED Regressions & Implementation

- [x] 1.1 Add 4 concurrency regression tests in `tests/cli/concurrency.e2e.mjs` (covering `BUG-384`, `BUG-386`, `BUG-388`, `BUG-389`) and confirm all 4 fail RED before implementation.
- [x] 1.2 Serialize `plan`, `approve`, `record`, and `accept` under `withLock(runDir, ...)` in `packages/bizsim-pack/scripts/bsim/commands/research.mjs`.
- [x] 1.3 Serialize `advance`'s pre-gate `writeCurrent` under `withLock(runDir, ...)` with revision check and remove the unlocked catch-block `writeCurrent` in `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`.
- [x] 1.4 Serialize `acceptPack` read-check-mutate-log under `withLock(runDir, ...)` in `packages/bizsim-pack/scripts/bsim/commands/compat.mjs`.
- [x] 1.5 Serialize `block` read-check-append under `withLock(runDir, ...)` in `packages/bizsim-pack/scripts/bsim/commands/ledger.mjs`.

## 2. Sighting & Closeout

- [x] 2.1 Confirm all 4 new regressions + `tests/lib/run/state.e2e.mjs` + `tests/lib/method/research.e2e.mjs` + `tests/lib/gates/agent-pack.e2e.mjs` pass GREEN; refresh `checks/test/suite-census.json`.
- [x] 2.2 Record RED/GREEN evidence and reverse patches in `BUG-384`, `BUG-386`, `BUG-388`, `BUG-389` and move all 4 to `已落修`.
- [x] 2.3 Run `pnpm backlog:prove-red` on all 4 cards (4/4 RED → GREEN), pass independent read-only review (`subagent:c8e2e3c7-d366-4003-a0cb-de4362178ad2`), run `pnpm verify:fast`, archive with `--skip-specs`, update `STATUS.md`, and close all 4 cards.

## Delivery Record

- 外部行为: `bsim research <plan|approve|record|accept>`、`bsim advance`、`bsim accept-pack` 与 `bsim block` 的读-判-写临界区全部串行在 `withLock(runDir)` 之下，并发调用不再产生重复 `DEC`/`SRC` ID、`sources.json`/`BASIS.md` 失步、锁外旧快照覆写 `CURRENT.md`、重复 `accept-pack` 提交或已阻塞案件残留 `BLOCK REQUEST`。
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/research.mjs`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`, `packages/bizsim-pack/scripts/bsim/commands/compat.mjs`, `packages/bizsim-pack/scripts/bsim/commands/ledger.mjs`, `tests/cli/concurrency.e2e.mjs`, `checks/test/suite-census.json`
- 验收面: L2
- 证据等级: deterministic test
- 失败类: protocol / concurrent CLI read-check-write TOCTOU
- 选层理由: `tests/cli/concurrency.e2e.mjs` 通过真实 `bsim` 子进程与锁门栅（`lock-holder.mjs`）构造零片状的跨进程并发竞态，是最直接捕获 CLI 写者串行契约的确定性层。
- 台阶: 2
- 实际跑了什么: `node --test tests/cli/concurrency.e2e.mjs tests/lib/run/state.e2e.mjs tests/lib/gates/agent-pack.e2e.mjs tests/lib/method/research.e2e.mjs` (45/45 pass); `node checks/test/census.mjs --write` (228 suites); `pnpm backlog:prove-red` on `BUG-384`, `BUG-386`, `BUG-388`, `BUG-389` (4/4 RED then GREEN); independent review (`subagent:c8e2e3c7-d366-4003-a0cb-de4362178ad2` PASS); `pnpm verify:fast` (PASS)
- 证据坐标: `tests/cli/concurrency.e2e.mjs :: concurrent research approve, record, and accept serialize under withLock without duplicate IDs or desync`, `advance never overwrites CURRENT.md with a stale unlocked snapshot during concurrent decide`, `concurrent accept-pack commits exactly once and rejects duplicates`, `concurrent block and block_disposition never leave a dangling BLOCK REQUEST on a blocked run`
- 先红检查: `node --test --test-name-pattern="concurrent research approve|advance never overwrites CURRENT|concurrent accept-pack|concurrent block and block_disposition" tests/cli/concurrency.e2e.mjs` -> 4/4 FAIL (`research plan` succeeded under lock; `advance` bypassed lock; `accept-pack` committed 4x; `block` succeeded after concurrent `block_disposition block`)
- 未执行的检查: `pnpm test` and full `pnpm verify` (deferred to Cluster C1 completion after C1d)

## Deviation Register

- none: landed as scoped without changing exported module surfaces or `vendor/dsh`.
