# Proposal: lock-primitive-atomic-claim

## Why

In `packages/bizsim-pack/src/lib/state.mjs`, `withLock` (`writeFileSync(lock, token, { flag: 'wx' })`) and `reclaimStaleLock` (`openSync(claim, 'wx')` followed by `writeSync(pid)`) both create a 0-byte file at `.bsim.lock` / `.bsim.lock.reclaim` before writing the PID token. Because `isStaleToken("")` returned `true` immediately, any concurrent `bsim` process invoking `clearStaleClaim` or `reclaimStaleLock` during that 0-byte window unlinked the live peer's claim or lock, enabling two independent OS processes to enter `withLock` simultaneously (split-brain, `BUG-385`). In addition, `reclaimStaleLock` wrote bare PIDs without a nonce and unlinked `claim` in `finally` without checking ownership.

## 可观察断言

- 入口: `packages/bizsim-pack/src/lib/state.mjs::withLock`（所有 `bsim` CLI 写入与归档共用的互斥锁原语）
- 看到: 新建 0 字节 `.bsim.lock` 或 `.bsim.lock.reclaim` 在宽限期内绝不会被对端误判为 stale 而删除；真实锁与 reclaim claim 通过私有临时文件预写 token 后 `linkSync` 原子发布，目标路径永远不出现 0 字节窗口；超宽限期孤儿 0 字节锁与死 PID 锁仍能正常自愈回收
- 反例: 撤回 `publishExclusiveToken` 与 `isStaleLockFile` 的 0 字节宽限守卫，`tests/lib/run/lock-internals.spec.mjs :: fresh 0-byte claim or lock is never unlinked as stale and never exposes a 0-byte window` 立即因新鲜 0 字节 claim 被删除且锁被抢占而变红

## What Changes

- Add `publishExclusiveToken(target, token)` in `packages/bizsim-pack/src/lib/state.mjs` to write the full `pid:nonce` token to a private temp file and publish it atomically at `.bsim.lock` / `.bsim.lock.reclaim` via `fs.linkSync` (cleaning up the staging file in `finally`), eliminating the 0-byte window.
- Add `isStaleLockFile(file, token)` with a `2000ms` empty-token grace window so freshly created 0-byte files from peers or older binaries are never unlinked as stale while aged 0-byte orphans still self-heal.
- Reuse `removeVerifiedStaleFile(file, expectedToken)` for both `clearStaleClaim` and `reclaimStaleLock`, stamp reclaim claims with a unique `pid:nonce` token, re-verify claim ownership before moving the lock, and only unlink `claim` in `finally` if it still holds its own token.
- Add regression test `fresh 0-byte claim or lock is never unlinked as stale and never exposes a 0-byte window` in `tests/lib/run/lock-internals.spec.mjs`, align the 4 fs-hook stubs in that file to the atomic `linkSync` publication seam, and refresh `checks/test/suite-census.json`.
- 明确不做：本 change 只修锁原语底座（`BUG-385`），不改 `case-archive.mjs` / `write.mjs` / CLI 命令调用点（留给紧随其后的 C1b/C1c 簇）。

## Capabilities

### New Capabilities

- none: conforms to existing `run/protocol::state.json has one atomic writer with bounded lock wait`

### Modified Capabilities

- none: contract-conforming bug fix (`x-conforms-to: run/protocol::state.json has one atomic writer with bounded lock wait`)

## Impact

- Owner files: `packages/bizsim-pack/src/lib/state.mjs`, `tests/lib/run/lock-internals.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: eliminates cross-process 0-byte split-brain while preserving dead-PID and aged-orphan lock self-healing, single-process re-entrancy (`heldLocks`), and `BSIM_LOCK_WAIT_MS` semantics
- Acceptance: `tests/lib/run/lock-internals.spec.mjs`, `tests/cli/concurrency.e2e.mjs`, `pnpm backlog:prove-red BUG-385-withlock-reclaim-empty-file-split-brain`, `pnpm verify:fast`

## Decomposition

- source_issue: `BUG-385-withlock-reclaim-empty-file-split-brain`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: foundational lock-primitive mutual-exclusion bug (`state.mjs::withLock`) that must land and be proved before caller-level lock fixes (C1b/C1c).
- not_split_because: one module (`state.mjs`) and one unit-test suite (`lock-internals.spec.mjs`).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/state.mjs`
- seam: state
- bounded question: How does `withLock` publish and reclaim `.bsim.lock` / `.bsim.lock.reclaim` without exposing a 0-byte window or unlinking a live peer's claim?
- adjacent contracts: `run/protocol::A case move joins the writer lock`
- evidence seam: `tests/lib/run/lock-internals.spec.mjs` + `tests/cli/concurrency.e2e.mjs`
- not in scope: `restore`/`purge` lock wrapping (`BUG-358`/`360`), archive ENOENT refusal (`BUG-359`), ghost-dir prevention (`BUG-387`), or CLI writer lock gaps (`BUG-384`/`386`/`388`/`389`)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/state.mjs`
- discovery entry: `tests/lib/run/lock-internals.spec.mjs`
- earliest capture layer: `tests/lib/run/` (spec lane) + `tests/cli/concurrency.e2e.mjs`
