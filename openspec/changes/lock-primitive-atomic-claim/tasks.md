# Tasks

## 1. Atomic Lock & Claim Publication

- [x] 1.1 Add red regression test (`tests/lib/run/lock-internals.spec.mjs :: fresh 0-byte claim or lock is never unlinked as stale and never exposes a 0-byte window`) proving 0-byte claim/lock protection, zero 0-byte publication window, and aged-orphan self-healing.
- [x] 1.2 Implement `publishExclusiveToken`, `isStaleLockFile` (`EMPTY_TOKEN_GRACE_MS = 2000`), `removeVerifiedStaleFile`, and unique `pid:nonce` owner-checked reclaim claim cleanup in `packages/bizsim-pack/src/lib/state.mjs`.
- [x] 1.3 Align existing fs-hook unit tests in `tests/lib/run/lock-internals.spec.mjs` to the atomic `linkSync` publication seam, refresh `checks/test/suite-census.json`, and verify `lock-internals.spec.mjs`, `concurrency.e2e.mjs`, and `pnpm verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: `withLock` protects fresh 0-byte claims/locks, publishes `.bsim.lock` and `.bsim.lock.reclaim` atomically via pre-populated `linkSync`, and still self-heals dead-PID and aged 0-byte locks (`tests/lib/run/lock-internals.spec.mjs` + `tests/cli/concurrency.e2e.mjs`, 16/16 pass).
- [x] 2.2 Falsifier: reverse patch reverting `state.mjs` to direct `openSync('wx')`/`writeFileSync('wx')` and immediate `isStaleToken("") === true` fails the named test (`pnpm backlog:prove-red BUG-385-withlock-reclaim-empty-file-split-brain`).

## Delivery Record

- 外部行为: `withLock` 及其死锁回收不再暴露 0 字节 `.bsim.lock`/`.bsim.lock.reclaim` 窗口，也不再将宽限期内的新建 0 字节锁/claim 误删，彻底消除 0 字节 claim 导致的双进程 split-brain；超宽限期孤儿 0 字节锁与死 PID 锁仍正常回收。
- 影响面: `packages/bizsim-pack/src/lib/state.mjs`, `tests/lib/run/lock-internals.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: state / cross-process mutual-exclusion lock primitive
- 选层理由: `tests/lib/run/lock-internals.spec.mjs` 直接在 `withLock` 边界构造 0 字节文件与 fs 观察点（<300ms），并辅以 `tests/cli/concurrency.e2e.mjs` 真实多进程并发回归，是能稳定捕获 0 字节竞态的最低确定性层。
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/run/lock-internals.spec.mjs tests/cli/concurrency.e2e.mjs` (16/16 pass); `pnpm test:census`; `pnpm backlog:prove-red BUG-385-withlock-reclaim-empty-file-split-brain` (RED then GREEN); `pnpm verify:fast` (PASS)
- 证据坐标: `tests/lib/run/lock-internals.spec.mjs :: fresh 0-byte claim or lock is never unlinked as stale and never exposes a 0-byte window`
- 先红检查: `node --test --test-name-pattern="fresh 0-byte claim or lock" tests/lib/run/lock-internals.spec.mjs` -> FAIL (`AssertionError: Missing expected exception` — `withLock` unlinked the fresh 0-byte claim and entered the critical section)
- 未执行的检查: `pnpm test` (full suite deferred to cluster C1 completion), `pnpm verify` (pack-artifact/pack-install skipped in `verify:fast`, deferred to cluster C1 completion)

## Deviation Register

- none: landed as scoped without changing the `state.mjs` exported surface or `vendor/dsh`.
