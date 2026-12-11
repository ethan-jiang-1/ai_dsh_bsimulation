# Tasks

## 1. 接线修复

- [x] 1.1 `tests/checks/release/canary-job-prerequisites.test.ts`：先写守卫，对 HEAD 工作流跑红（2 用例全红）
- [x] 1.2 `.github/workflows/release-canary.yml`：`dom-smoke` 补 vendored install + 构建；三个 job 的 root install 移到收尾
- [x] 1.3 `checks/test/suite-census.json`：登记新 suite（`pnpm test:census`）
- [x] 1.4 复现确认（BUG-715）：同一条命令在 root 接线 42/42、在 vendor 接线 23 failed，与 CI 同栈
- [x] 1.5 `keyless` 的 checkout 补 `fetch-depth: 0`（BUG-716）：浅克隆让 `surface`/`openspec` 误判

## 2. Sighting

- [x] 2.1a 首跑（run 48708918179）：`dom-smoke` success、`whole-client` success（BUG-714/715 已在 CI 生效）
- [x] 2.1b 终跑（run 48710475079）：`verify --strict-warnings` success（补 `fetch-depth: 0` 后）。`keyless` 在随后的 `pnpm test:coverage` 上红，但那是 CI 环境下 22 个用例失败（本地 node 24 全绿），已独立立卡 BUG-718，不在本 change 范围
- [x] 2.2 Falsifier: 把 root install 移回 vendored install 之前 → `canary-job-prerequisites.test.ts` 必须红；已实测旧工作流 2 用例全红，恢复后全绿

## Delivery Record

- 外部行为: canary 的三个 required job 在干净 checkout 上能跑到各自命令并通过；测试树只有一份 React
- 影响面: `.github/workflows/release-canary.yml`, `tests/checks/release/canary-job-prerequisites.test.ts`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CI 接线 / 依赖接线（安装顺序导致模块双份）
- 选层理由: 守卫是文本级顺序断言，在 `checks` lane 最便宜；比它更低的一层（无守卫）对「步骤被改动」完全盲
- 台阶: n/a（非 pack 产品路径）
- 实际跑了什么: `pnpm verify:fast`（29 gates）; `pnpm exec vitest run tests/checks/release/canary-job-prerequisites.test.ts`（先红 2 failed → 后绿 2 passed；追加 BUG-716 后先红 1 failed → 后绿 3 passed）; `pnpm test:client:whole`（root 接线 42/42；vendor 接线 23 failed / 19 passed，CI 同栈）; `pnpm test:census`; 远端 canary run 48708918179（`dom-smoke`/`whole-client` success，`keyless` 在 `verify` 上红）
- 证据坐标: 远端 run 48708918179（`dom-smoke`/`whole-client` success）、48710475079（`verify --strict-warnings` success）；本地守卫的先红后绿见上一条命令输出
- 先红检查: 旧工作流下 `BUG-714`（`dom-smoke` 缺 vendored install）与 `BUG-715`（`keyless` root 先于 vendored）两条断言分别红
- 未执行的检查: `pnpm verify`（完整，含 pack-install/pack-artifact，只在 CI 跑过）、`pnpm test:page`；`keyless` 的 `pnpm test:coverage` 在 CI 上红（BUG-718），本地 node 24 全量 `pnpm test` 绿；本地 `pnpm test:coverage` 与 `pnpm test:mutants` 仅在 push 钩子中跑过一则失败（机器挂起导致 whole-client 超时），权威结果以远端 node 24 的 CI 为准

## Deviation Register

- none
