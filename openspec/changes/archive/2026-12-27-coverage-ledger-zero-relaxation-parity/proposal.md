# Proposal: coverage-ledger-zero-relaxation-parity

## Why

Prior to Wave 3b, `pnpm test:coverage` reported 34 host errors and 12 client errors against `checks/quality/coverage-baseline.json` (last updated `0cecc6d7`, 2026-12-14): 17 new host modules and 7 new client modules were unregistered (with 6 host and 2 client new modules exceeding `NEW_FILE_MAX_UNCOVERED`), and 18 existing host files plus 5 existing client files had drifted above their original `maxUncovered` ceilings. Relaxing baselines (`BSIM_ALLOW_BASELINE_RELAX`) would mask coverage regressions; zero-relaxation behavioral tests bring every existing and new file cleanly within existing ceilings.

## 可观察断言

- 入口: `pnpm test:coverage` / `checks/quality/coverage-baseline.json` / `pnpm check:baseline-guard`
- 看到: `coverage: PASS (host, ...)` 与 `coverage: PASS (client, 55 file(s))` 均通过，`baseline-guard: PASS`（零抬高既有上限、零降低下限）。
- 反例: 若任一既有文件 `maxUncovered` 被抬高或任一新增文件超出 `NEW_FILE_MAX_UNCOVERED`（host `8`、client `12`），`pnpm check:baseline-guard` 或 `checks/verify/coverage.ts` 必红。

## What Changes

- 新增行为测试覆盖全部漂移宿主模块与新增模块边界/错误路径：`tests/lib/gates/render-and-diff-coverage.spec.ts`、`tests/lib/gates/drifted-host-coverage.spec.ts`、`tests/lib/cockpit/routes-fault-injection.spec.ts`（均登记于 `tests/lib/README.md`）。
- 扩充客户端真实组件渲染与状态测试 `tests/contracts/defensive-coverage-client.spec.ts`，覆盖 `viewer-lock.ts`、`cashflow-lab.tsx`、`tool-views.tsx`、`quickstart.tsx`、`brief.tsx`（含 `BindFailedBanner` 自动重连失败/重试/成功与 `QuickstartDock` 同步切换报错/回执截断）。
- 仅向 `checks/quality/coverage-baseline.json` 排序登记 17 个新增宿主文件与 7 个新增客户端文件的实测 `maxUncovered`（宿主均 `<= 8`，客户端均 `<= 12`）；零改动任何既有条目、零降低任何下限。
- 明确不做：不修改 `vendor/dsh/`、不修改任何生产源码、不在 CI 启用 `test:coverage`（`R-053`）、不使用 `BSIM_ALLOW_BASELINE_RELAX`。

## Capabilities

### New Capabilities

- none: test coverage ledger parity without baseline relaxation

### Modified Capabilities

- none: contract verification only (`--no-spec`)

## Impact

- Owner files: `checks/quality/coverage-baseline.json`, `tests/contracts/defensive-coverage-client.spec.ts`, `tests/lib/README.md`, `tests/lib/cockpit/routes-fault-injection.spec.ts`, `tests/lib/gates/drifted-host-coverage.spec.ts`, `tests/lib/gates/render-and-diff-coverage.spec.ts`
- Compatibility: zero runtime change; strictly tightens coverage ledger to include 24 previously untracked product modules.
- Acceptance: `pnpm test:coverage` (host + client PASS), `pnpm check:baseline-guard -- --base HEAD`, `pnpm verify --strict-warnings` (32/32 PASS).

## Decomposition

- source_issue: `2026-12-27-coverage-ledger-zero-relaxation-parity`
- change_count: 1
- this_change: `coverage-ledger-zero-relaxation-parity`
- carried_issues: none
- why_this_many: Single `seam: gate` change closing the entire post-Wave-3 coverage ledger with zero relaxation.
- not_split_because: One `coverage-baseline.json` update verified by one full `pnpm test:coverage` run avoids repeated expensive full-coverage cycles.
- landing_order: 4

## Change Focus

- primary owner: `checks/quality/coverage-baseline.json`
- seam: gate
- bounded question: Can all post-Wave-3 host and client coverage gaps be closed to 0 errors with zero baseline relaxation?
- adjacent contracts: `checks/verify/coverage.ts`, `checks/quality/baseline-guard.ts`, `tests/contracts/doc-structure.spec.ts`
- evidence seam: `pnpm test:coverage`, `pnpm check:baseline-guard -- --base HEAD`, `pnpm verify --strict-warnings`
- not in scope: CI pipeline changes (`R-053`), production behavior changes, `vendor/dsh`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/quality/coverage-baseline.json`
- discovery entry: `pnpm test:coverage`
- earliest capture layer: `checks/verify/coverage.ts`
