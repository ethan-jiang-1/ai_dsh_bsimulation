# Tasks

## 1. 红测试先行（e2e 车道）

- [x] 1.1 `tests/lib/run/comparison-set.e2e.mjs`：新增 "a decide writer with a lock-wait budget wider than the hold still lands exactly one row"——去 env 实测红（`run is locked by another bsim process`，默认 2000ms < 持锁 2500ms）；带 `BSIM_LOCK_WAIT_MS: '20000'` 绿，恰一行落账。
- [x] 1.2 并发对写者 spawnSync 传 `env: { ...process.env, BSIM_LOCK_WAIT_MS: '20000' }`（负载稳健化）。

## 2. 过门

- [x] 2.1 `pnpm test:census` 记录 +1 用例。
- [x] 2.2 BUG-330 卡 `## 红绿证据` + 反向补丁；`pnpm backlog:prove-red BUG-330-comparison-set-lock-budget-flake` 红→绿。

## Sighting

- [x] 3.1 Real entry: 全量 `pnpm test` 的双 code 2 实录在卡 `## 复现`；修复后同套件 10/10 绿。
- [x] 3.2 Falsifier: 反向补丁删掉新用例的宽预算 env → 写者超时红（实测）；恢复 → 绿。

## Delivery Record

- 失败类: 测试基础设施 flake（负载越过固定等待预算；per-suite 未采纳可部署预算）
- 选层理由: 必须真实 CLI 子进程竞争真锁文件——spec 车道无法表达进程间时序（BUG-322 同判据）；复用 `tests/fixtures/lock-holder.mjs` 使其确定性化
- 台阶: 2（行为 spec 的进程外形态：真实 CLI + 锁文件）
- 外部行为: 该套件并发对在全量负载下恰一 code 0、恰一行落账；其余行为不变
- 影响面: `tests/lib/run/comparison-set.e2e.mjs`, `checks/test/suite-census.json`, `_backlog/bugs/BUG-330-comparison-set-lock-budget-flake.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 去用例 env → `not ok 1`（`run is locked`，实测）；恢复 env → 同套件 10/10 绿；`pnpm test:census`；`pnpm backlog:prove-red BUG-330-…` RED→GREEN
- 证据坐标: `tests/lib/run/comparison-set.e2e.mjs :: a decide writer with a lock-wait budget wider than the hold still lands exactly one row`；BUG-330 卡 `## 红绿证据`
- 先红检查: 去掉宽预算 env 的实测 `not ok 1 - a decide writer with a lock-wait budget wider than the hold still lands exactly one row`（`run is locked by another bsim process`）
- 未执行的检查: 无——纯测试变更，无 shipped surface

## Deviation Register

- none: 范围与卡一致
