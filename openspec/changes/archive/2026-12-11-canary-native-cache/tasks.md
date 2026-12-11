# Tasks

## 1. 缓存与守卫

- [x] 1.1 `tests/checks/release/canary-job-prerequisites.test.ts`：新增缓存内容与键版本断言，先在旧配置上跑红
- [x] 1.2 `.github/workflows/release-canary.yml`：三处缓存补 `vendor/dsh/native/system/packages/*/bin`，键升 `vendor-build-v2-`
- [x] 1.3 `checks/test/suite-census.json`：`pnpm test:census`

## 2. Sighting

- [x] 2.1 Real entry: `keyless` job 的 `test:coverage` 日志（run 48710475079 attempt 2）记录了真实入口上的
  `Cannot find module …/darwin-arm64/bin/system.node`，即本卡的复现观测
- [x] 2.2 Falsifier: 去掉缓存路径里的 `packages/*/bin` → 守卫变红；已实测

## Delivery Record

- 外部行为: 缓存命中时 vendored 宿主仍可启动；`keyless` 的失败从 22 降到 7（addon 报错消失）
- 影响面: `.github/workflows/release-canary.yml`, `tests/checks/release/canary-job-prerequisites.test.ts`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CI 缓存内容 / 原生 addon 可用性
- 选层理由: 文本级断言能在本机确定性变红；真实宿主启动只能由 `keyless` 提供
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run tests/checks/release/canary-job-prerequisites.test.ts`（旧配置 1 failed → 新配置 4 passed）; `pnpm test:census`
- 证据坐标: 见上一条命令输出；远端 run 48710475079 attempt 2 的 keyless 日志
- 先红检查: `AssertionError: each of the three vendored-build caches must carry packages/*/bin`
- 未执行的检查: `pnpm verify`（完整）；`keyless` 的完全绿（剩余 7 条与覆盖率门槛见 BUG-719）

## Deviation Register

- none
