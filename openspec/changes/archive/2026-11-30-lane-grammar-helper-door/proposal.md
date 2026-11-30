# Proposal: lane-grammar-helper-door

## Why

The keyless replay driver was extracted from `tests/evidence/recorded-turn-replay.e2e.mjs` into `tests/helpers/snapshot-replay.mjs` (`bootAndReplay`). The e2e lane grammar recognises "spawns the product through a helper" only through its static door list, which named `bsim`, `initViaCli`, `advanceViaCli`, and `seedReviewed` — not the new driver. Both replay suites stopped reading as e2e, and `node checks/test/run.mjs` now refuses to start any lane (`exit 2`: "does not spawn the product" ×2). The check-lane test that owns that rule is red on HEAD. Source card: `_backlog/bugs/BUG-323-lane-grammar-helper-door.md`.

## 可观察断言

- 入口: `pnpm test`（`node checks/test/run.mjs --lane e2e`）。
- 看到: 车道文法接受两个回放套件，e2e 车道正常跑完，`suite-discovery` 的 live-tree 断言绿。
- 反例: 从 `SPAWN_DOOR` 去掉 `bootAndReplay` → `node --test tests/checks/test/suite-discovery.test.mjs` 的 `every suite file lands in a lane, and no spec suite spawns` 红；spec 调用 `bootAndReplay()` 也必须判 `calls bootAndReplay()`。

## What Changes

- `checks/test/lanes.mjs`：`SPAWN_DOOR` 增加 `bootAndReplay`，注释说明"门的注册表跟随驱动它的产品，而非持有 `spawn` 的文件"。
- `tests/checks/test/suite-discovery.test.mjs`：两条边界断言——spec 调用该门判违规，e2e 经该门合法。
- 明确不做：不解析 import 图、不改车道语义、不动 `tests/` 里任何用例或场景资产。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: tests/tooling only; `skip_specs: true`.

## Impact

- Owner files: `checks/test/lanes.mjs`, `tests/checks/test/suite-discovery.test.mjs`
- Compatibility: 未来任何新的 spawn-door helper 必须在同一清单注册，否则 e2e 车道红（失败方向安全：宁可拒绝启动，不静默降级）。
- Acceptance: `node checks/test/run.mjs --lane e2e` 从 exit 2 变为正常跑完；spec + checks 车道 exit 0；`pnpm backlog:prove-red BUG-323` 显示 RED→GREEN。

## Decomposition

- source_issue: `BUG-323-lane-grammar-helper-door`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one rule in one owner — the e2e door registry and its live-tree assertion.
- not_split_because: the registry entry and the boundary assertions can only fail or pass together; neither is independently observable.
- landing_order: single change.

## Change Focus

- primary owner: `checks/test/lanes.mjs`
- seam: config
- bounded question: 一个把真 Host 拉进测试的共享 helper，如何让车道文法仍然按"它驱动的产品"归类？
- adjacent contracts: `tests/helpers/snapshot-replay.mjs`（门的实现）、`tests/evidence/snapshot-scenarios.e2e.mjs`（门的调用方）、`checks/test/run.mjs`（拒绝启动的入口）
- evidence seam: `tests/checks/test/suite-discovery.test.mjs`
- not in scope: import-graph 解析、车道语义、场景资产
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/test/lanes.mjs` (`SPAWN_DOOR`)
- discovery entry: `tests/checks/test/suite-discovery.test.mjs` → lane grammar tests
- earliest capture layer: `pnpm test`（`checks` 车道，毫秒级静态断言）
