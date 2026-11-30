# Tasks

## 1. 红测试先行（e2e 车道）

- [x] 1.1 `tests/cli/concurrency.e2e.mjs`：新增"预算宽于持锁仍恰好一个所有者"（持锁 2500ms、`BSIM_LOCK_WAIT_MS=8000`）——实现前必红（两个写者都 `run is locked`）。
- [x] 1.2 `tests/cli/concurrency.e2e.mjs`：新增"非法预算 fail-closed"（`BSIM_LOCK_WAIT_MS=soon` 非零退出、stderr 点名变量）——实现前必红（变量被忽略）。

## 2. 实现

- [x] 2.1 `packages/bizsim-pack/src/lib/state.mjs`：`lockWaitMs()`（缺省 2000；`/^[1-9][0-9]{0,6}$/` 之外抛错并点名变量）；`withLock` 的 `deadline` 改读它。
- [x] 2.2 `run-protocol` delta：一条需求、三个场景（宽预算仍单所有者 / 非法预算拒绝 / 缺省保持 fail-fast 与死锁立即回收）。

## 3. 卡与本变更过门

- [x] 3.1 BUG-322 卡填根因、编组、修好判据、红绿证据、修复关联；`pnpm backlog:prove-red` 红→绿。
- [x] 3.2 本 `tasks.md` Delivery Record 三字段（失败类/选层理由/台阶）；`pnpm openspec:check` 绿。

## Sighting

- [x] 4.1 Real entry: `bsim session <run> --id <id>`（真实 CLI 写者）；`pnpm test` 的 `tests/cli/concurrency.e2e.mjs`。
- [x] 4.2 Falsifier: 把 `deadline` 改回常量 2000 → 宽预算用例红（实跑：两个 `run is locked`）；删掉格式校验 → 非法预算用例红。

## Delivery Record

- 失败类: 可用性契约（健康持锁方超过固定预算 ⇒ 零所有者）；部署可调项缺失；非法配置静默
- 选层理由: 必须跨进程真实竞争锁，spec 车道无法表达进程间时序；但比 tarball/浏览器便宜，且是既有用例的家
- 台阶: 2（行为 spec 的进程外形态：真实 CLI 子进程 + 锁文件）
- 外部行为: `BSIM_LOCK_WAIT_MS` 为 1–9999999 的十进制整数时写者按该预算等待；缺省仍 2000ms（fail-fast 不变）；非法值在等待前退出并点名变量；持锁方死掉仍立即回收
- 影响面: `packages/bizsim-pack/src/lib/state.mjs`, `tests/cli/concurrency.e2e.mjs`, `_backlog/bugs/BUG-322-concurrent-bind-writers-flake-under-load.md`, `tests/contracts/module-surface.spec.mjs`, `checks/release/artifact-manifest.json`, `checks/mutants/baseline.json`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/cli/concurrency.e2e.mjs`（实现前 2/4，实现后 4/4）、`pnpm backlog:prove-red BUG-322-…`、`pnpm verify`、`pnpm test`
- 证据坐标: `tests/cli/concurrency.e2e.mjs` 两条新用例；`packages/bizsim-pack/src/lib/state.mjs` 的 `lockWaitMs()`
- 先红检查: 实现前 `not ok 3`（`exactly one writer must own the run: [{status:2, run is locked…},{status:2, …}]`）与 `not ok 4`（变量被忽略）；实现后 4/4 绿
- 未执行的检查: 无

## Deviation Register

- none: 范围与卡一致；唯一调整是 `skip_specs` 改为 `run-protocol` delta（门禁禁止对 `src/` 运行时改动跳过 spec，且该需求本应写进契约）
