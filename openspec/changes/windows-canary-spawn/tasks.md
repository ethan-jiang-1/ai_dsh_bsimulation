# Tasks

## 1. 修复与守卫

- [x] 1.1 `tests/checks/release/windows-canary-spawn.test.ts`：先写源码级守卫，在旧 spawn 上跑红
- [x] 1.2 `checks/release/windows-canary.ts`：两处 spawn 改为 `process.execPath` + 脚本路径
- [x] 1.3 `checks/test/suite-census.json`：登记新 suite（`pnpm test:census`）

## 2. Sighting

- [x] 2.1 Real entry: 缺陷观察自 CI 日志（run 48558368383 与 48710475079 的 `windows-latest` job 报 `EFTYPE`）；修复后的 Windows 绿由下一次 `release-canary` 提供，本次未取得（见未执行的检查）
- [x] 2.2 Falsifier: 把 spawn 改回 `execFileSync(dsh, …)` → 守卫变红；已实测

## Delivery Record

- 外部行为: Windows canary 不再在 spawn 阶段失败
- 影响面: `checks/release/windows-canary.ts`, `tests/checks/release/windows-canary-spawn.test.ts`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 平台可执行性 / CI 探针启动
- 选层理由: 该缺陷只在 win32 暴露且探针在其它平台 SKIP，源码级断言是唯一能在本机红的确定面；行为面由 Windows job 提供
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run tests/checks/release/windows-canary-spawn.test.ts`（先红 1 failed → 后绿 1 passed）; `pnpm test:census`
- 证据坐标: 见上一条命令输出
- 先红检查: `AssertionError: the canary must not execute the generated .mjs directly (Windows reports EFTYPE)`
- 未执行的检查: `pnpm verify`（完整）、Windows job 的绿（需下一次 CI）

## Deviation Register

- none
