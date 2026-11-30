# Proposal: 2026-11-30-lock-wait-budget

## Why

`withLock` 的等待预算是硬编码常量 2000ms。持锁方存活超过这个预算时，**每个**等待的写者都以 `run is locked by another bsim process` 失败：契约要求"恰好一个所有者"，实际得到零个。确定性复现：持锁 2500ms，两个并发 `bsim session` 都 status 2（4000ms 时同样）。全量测试里 `tests/cli/concurrency.e2e.mjs` 的第二个用例只把持锁设为 600ms、裕度 3.3×，而持锁进程是一个 `Atomics.wait` 阻塞的 node 子进程；55 个 e2e 套件并发时它被调度延迟跨过 2s，两个写者同时超时——即 BUG-322 观察到的双输。源卡：`_backlog/bugs/BUG-322-concurrent-bind-writers-flake-under-load.md`。

安全方向没错（都失败＝不会双写），错在可用性：健康的持锁方还在写，等待方就退出，而操作者无法把预算调宽，因为它是常量。

## 可观察断言

- 入口: `bsim session <run> --id <session>`（真实 CLI），以及 `pnpm test` 的 `tests/cli/concurrency.e2e.mjs`。
- 看到: `BSIM_LOCK_WAIT_MS` 为合法正整数时，写者按该预算等待；持锁 2500ms、预算 8000ms 时两个并发写者**恰好一个**成功、另一个从锁内判据（`already linked to …`）失败；预算为非法值（如 `soon`）时命令 fail-closed 并报出变量名，而不是无限等待。
- 反例: 把 `withLock` 的 deadline 改回常量 2000 → 持锁 2500ms 的用例红（两个都 `run is locked`）；删掉 `lockWaitMs()` 的格式校验 → 非法预算用例红（静默等待）。

## What Changes

- `packages/bizsim-pack/src/lib/state.mjs`：新增 `lockWaitMs()`（读 `BSIM_LOCK_WAIT_MS`，缺省 2000；非 `[1-9][0-9]{0,6}` 抛错并点名变量）；`withLock` 的 `deadline` 改读它。
- `tests/cli/concurrency.e2e.mjs`：新增两条用例——"预算宽于持锁仍恰好一个所有者"（持锁 2500ms、预算 8000ms）与"非法预算 fail-closed"。
- BUG-322 卡：根因、编组、修好判据、红绿证据、修复关联按流程登记。
- 明确不做：不改锁的获取/回收算法；不改 `reclaimStaleLock`；不改默认值 2000（现有 fail-fast 契约不变）；不给非 `bsim` 进程开新配置面。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: 写者的锁等待预算成为部署可调项（`BSIM_LOCK_WAIT_MS`，缺省 2000ms），非法值在等待前 fail-closed；持锁方死掉仍立即回收。

## Impact

- Owner files: `packages/bizsim-pack/src/lib/state.mjs`, `tests/cli/concurrency.e2e.mjs`, `_backlog/bugs/BUG-322-concurrent-bind-writers-flake-under-load.md`
- Compatibility: 缺省值不变（2000ms），因此既有行为与既有用例保持；新变量只放宽上限。
- Acceptance: 两条新用例先红后绿；`pnpm backlog:prove-red` 红→绿；`pnpm verify` + `pnpm test` 绿。

## Decomposition

- source_issue: `BUG-322-concurrent-bind-writers-flake-under-load`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one contract — how long a writer waits for a healthy peer
- not_split_because: the fixture, the budget read, and the two cases prove the same one rule
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/state.mjs`
- seam: config
- bounded question: 写者等待一个**健康**持锁方多久才算合理，谁来决定？
- adjacent contracts: `reclaimStaleLock`（死锁立即回收，不受预算影响）、`mutateState`（唯一调用面）、`tests/cli/concurrency.e2e.mjs`（fail-fast 的既有断言）
- evidence seam: `tests/cli/concurrency.e2e.mjs`
- not in scope: 锁算法、回收、默认值、其它命令的预算
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/state.mjs`
- discovery entry: BUG-322 卡 → fix change；`bsim` CLI 的写者路径
- earliest capture layer: `pnpm test` 的 `tests/cli/concurrency.e2e.mjs`（e2e 车道，真实 CLI）
