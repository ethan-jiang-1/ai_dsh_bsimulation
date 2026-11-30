# Proposal: comparison-set-budget

## Why

`pnpm test` 全量下 `tests/lib/run/comparison-set.e2e.mjs :: concurrent set answers on one run stay serialized to exactly one row` 偶发双 code 2（两个并发 `decide` 写者都 `run is locked`）：该套件的并发对从未采纳 BUG-322 引入的 `BSIM_LOCK_WAIT_MS` 可部署预算，默认 2000ms 在负载下被持锁时长越过。单跑 9/9 绿——BUG-322 先例：单跑才绿是缺陷。源卡：`_backlog/bugs/BUG-330-comparison-set-lock-budget-flake.md`。

## 可观察断言

- 入口: `bsim decide --type candidate_selection`（真实 CLI 写者）与 `pnpm test` 全量。
- 看到: 持锁 2500ms、预算 20000ms 时写者落账成功且恰一行；并发对带宽预算后全量负载下恰一 code 0。
- 反例: 删掉用例内的宽预算 env → 写者按默认 2000ms 对 2500ms 持锁超时（`run is locked`），用例红（已实测）。

## What Changes

- `tests/lib/run/comparison-set.e2e.mjs`：并发对传 `BSIM_LOCK_WAIT_MS: '20000'`；新增确定性用例 "a decide writer with a lock-wait budget wider than the hold still lands exactly one row"（lock-holder 持锁 2500ms + 宽预算写者 → 恰一行）。
- 明确不做：不动 `src/`（预算机制已由 BUG-322 落地）；不动 concurrency.e2e 既有用例；不改默认 2000ms。

## Capabilities

### New Capabilities
- none
### Modified Capabilities
- none: test-infrastructure only（`skip_specs`）

## Impact

- Owner files: `tests/lib/run/comparison-set.e2e.mjs`, `checks/test/suite-census.json`, `_backlog/bugs/BUG-330-comparison-set-lock-budget-flake.md`
- Compatibility: 序列化语义与默认 fail-fast 契约不变。
- Acceptance: 新用例红（去 env 实测）→绿；`pnpm backlog:prove-red BUG-330-…` 红→绿；套件全绿。

## Decomposition

- source_issue: `BUG-330-comparison-set-lock-budget-flake`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one flake class, one suite, one landing
- not_split_because: 预算 env 采纳 + 确定性回归是同一次测试加固
- landing_order: 1/1

## Change Focus

- primary owner: `tests/lib/run/comparison-set.e2e.mjs`
- seam: config
- bounded question: 并发 decide 用例在负载下的等待预算由谁声明？
- adjacent contracts: 默认 2000ms fail-fast（不变）；`BSIM_LOCK_WAIT_MS` 校验（不变）
- evidence seam: `tests/lib/run/comparison-set.e2e.mjs`
- not in scope: src 变更、其他套件清扫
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
- single home: `tests/lib/run/comparison-set.e2e.mjs`
- discovery entry: BUG-330 卡 → fix change；`pnpm test` 全量
- earliest capture layer: e2e 车道（真实 CLI 子进程 + 真锁文件）
