# Tasks

## 1. 环境与地图

- [x] 1.1 `tests/checks/README.md`：补 `windows-canary-spawn` 地图行
- [x] 1.2 `.github/workflows/release-canary.yml`：`keyless` 安装 pinned `dsh`、设置 git committer identity
- [x] 1.3 `tests/checks/release/canary-job-prerequisites.test.ts`：新增 `BUG-719` 守卫
- [x] 1.4 `checks/test/suite-census.json`：`pnpm test:census`

## 2. Sighting

- [x] 2.1 Real entry: `keyless` job 的日志（run 48718939629）记录了 `dsh not found` 与空的反向补丁输出，即本卡的复现观测
- [x] 2.2 Falsifier: 去掉 dsh 安装或身份步骤 → 守卫变红

## Delivery Record

- 外部行为: `keyless` 显式提供宿主二进制与提交身份；新增 suite 进入目录地图
- 影响面: `.github/workflows/release-canary.yml`, `tests/checks/README.md`, `tests/checks/release/canary-job-prerequisites.test.ts`, `checks/test/suite-census.json`, `checks/test/child-coverage.ts`, `tools/backlog/prove-red.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CI 环境缺失依赖 / 目录地图漂移
- 选层理由: 守卫能在本机确定性变红；行为面由 `keyless` 提供
- 台阶: n/a
- 实际跑了什么: `GITHUB_ACTIONS=true CI=true pnpm exec vitest run tests/checks/backlog/prove-red.test.ts tests/checks/release/canary-job-prerequisites.test.ts`（12 passed）; `pnpm test:census`
- 证据坐标: 见上一条命令输出；远端 run 48718939629 的 keyless 日志
- 先红检查: 旧 job 上 `keyless` must install the pinned host binary 变红
- 未执行的检查: `pnpm verify`（完整）；修复后的 `keyless` 全绿（需下一次 CI）

## Deviation Register

- none
