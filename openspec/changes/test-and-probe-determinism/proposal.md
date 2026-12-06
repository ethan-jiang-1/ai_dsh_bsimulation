# Proposal: test-and-probe-determinism

## Why

Running the full repository verification matrix on `upgrade/dsh-0.2.2` exposed two determinism defects in the test/probe harness (`BUG-604`, `BUG-605`), both rooted in the same contract family (synchronizing on fixed timers or unregistered default workspace paths instead of explicit process/storage state):
1. **BUG-604 (P2)**: `tests/cli/concurrency.e2e.mjs` held `.bsim.lock` via `tests/fixtures/lock-holder.mjs` with a fixed 1000ms sleep; under parallel `pnpm test:coverage` / `pnpm run release:preflight` load, spawning `bsim purge` took >1000ms and observed the lock already released (`AssertionError: purge must refuse while another process holds the lock`).
2. **BUG-605 (P2)**: `probes/e2e/decision-signedin.mjs` (`pnpm test:page:decision`) defaulted `--workspace` to an unregistered `runtime/workspaces/page-decision/project` instead of reading the target home's `storages/workspace.json`, causing `/bizsim/session/enter` to refuse every bind with HTTP 400 (`outside .../default-bsim-workspace/runs`).
3. **BUG-607 (P2, `0.2.2` Vitest 4 regression)**: `tools/backlog/prove-red.mjs` (`vitestCounts`) matched `/^\s*Tests\s+/` without stripping Vitest `4.1.11` ANSI SGR sequences, causing `pnpm backlog:prove-red` on `*.vitest.ts` regressions to misread `1 passed` as `0 passed`.

## 可观察断言

- 入口: `tests/cli/concurrency.e2e.mjs`（全量并发覆盖率 / `pnpm run release:preflight`）与 `pnpm test:page:decision`
- 看到: `concurrency.e2e.mjs` 在显式释放协议下稳定验证持锁拒绝（不再受 1000ms 定时竞态影响）；`pnpm test:page:decision` 自动解析 dev home 已注册默认工作区并渲染 Decision 文档返回 `ok: true`。
- 反例: 撤销 `tests/fixtures/lock-holder.mjs` 的 `--manual` 分支或撤销 `probes/e2e/decision-signedin.mjs` 的 `resolveSignedInWorkspace` 解析，`pnpm backlog:prove-red` 对 `BUG-604` 与 `BUG-605` 立即转红。

## What Changes

- `tests/fixtures/lock-holder.mjs` & `tests/cli/concurrency.e2e.mjs`: Add explicit `--manual` stdin-release mode to `lock-holder.mjs` (preserving numeric `ms` compatibility for `comparison-set.e2e.mjs` and wait-budget tests) and switch lock-refusal tests to `holdManual()` + deterministic `finally { await holder.release(); }`.
- `probes/e2e/decision-signedin.mjs` & `tests/checks/e2e/e2e-preflight.test.mjs`: Export `resolveSignedInWorkspace(home, explicitWorkspace, root)` reading `<home>/storages/workspace.json` (`defaultWorkspaceId` or first existing registered workspace, falling back to `runtime/workspaces/page-decision/project`) and add unit regression test.
- `tools/backlog/prove-red.mjs` & `tests/checks/backlog/prove-red.test.mjs`: Strip ANSI SGR escape sequences in `vitestCounts` so Vitest 4 summary lines parse accurately, and add unit regression test.
- 明确不做：不改动 `packages/bizsim-pack/**`、不弱化 `/bizsim/session/enter` 跨工作区拒绝护栏、不修改 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tests/fixtures/lock-holder.mjs`, `tests/cli/concurrency.e2e.mjs`, `probes/e2e/decision-signedin.mjs`, `tests/checks/e2e/e2e-preflight.test.mjs`
- Compatibility: `tests/fixtures/lock-holder.mjs` keeps numeric `ms` mode intact for `tests/lib/run/comparison-set.e2e.mjs` and wait-budget tests; `decision-signedin.mjs` honors explicit `--workspace` overrides and cleans only its own `case-fixture`.
- Acceptance: `tests/cli/concurrency.e2e.mjs`, `tests/lib/run/comparison-set.e2e.mjs`, `tests/checks/e2e/e2e-preflight.test.mjs`, live `pnpm test:page:decision` (`ok: true`), and per-card `pnpm backlog:prove-red` RED → GREEN.

## Decomposition

- source_issue: `BUG-604-concurrency-e2e-fixed-sleep-lock-flake`
- change_count: 1
- this_change: none
- carried_issues: `BUG-605-decision-signedin-probe-unregistered-workspace`, `BUG-607-prove-red-vitest4-ansi-counts`
- why_this_many: one contract family (deterministic verification harness, probe, and prove-red parsing in non-pack tooling); 3 cards, 1 `--no-spec` landing
- not_split_because: all three bugs are non-pack test/probe/tooling determinism fixes touching zero product files under `packages/bizsim-pack/`
- landing_order: 1/1

## Change Focus

- primary owner: `tests/cli/concurrency.e2e.mjs`, `probes/e2e/decision-signedin.mjs`
- seam: gate
- bounded question: How do cross-process lock E2E tests and the signed-in page probe synchronize deterministically with real process/storage state?
- adjacent contracts: `docs/engineering/testing.md` (anti-flake iron law), `probes/e2e/README.md`
- evidence seam: `tests/cli/concurrency.e2e.mjs` + `tests/checks/e2e/e2e-preflight.test.mjs` + `pnpm test:page:decision`
- not in scope: `packages/bizsim-pack/**`, `vendor/dsh/**`, or host routes
- triggered policies: Anti-flake iron law (`docs/engineering/testing.md`)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/fixtures/lock-holder.mjs` & `probes/e2e/decision-signedin.mjs`
- discovery entry: `tests/cli/concurrency.e2e.mjs` & `tests/checks/e2e/e2e-preflight.test.mjs`
- earliest capture layer: `tests/checks/e2e/e2e-preflight.test.mjs` (unit) + `tests/cli/concurrency.e2e.mjs` (e2e)
