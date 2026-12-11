# Tasks

## 1. 接线修复

- [x] 1.1 `tests/checks/release/canary-job-prerequisites.test.ts`：先写守卫，对 HEAD 工作流跑红（2 用例全红）
- [x] 1.2 `.github/workflows/release-canary.yml`：`dom-smoke` 补 vendored install + 构建；三个 job 的 root install 移到收尾
- [x] 1.3 `checks/test/suite-census.json`：登记新 suite（`pnpm test:census`）
- [x] 1.4 复现确认（BUG-715）：同一条命令在 root 接线 42/42、在 vendor 接线 23 failed，与 CI 同栈

## 2. Sighting

- [ ] 2.1 Real entry: 推送 `fix/ci-canary-determinism` 后，`release-canary` 的 `keyless`/`dom-smoke`/`whole-client` 三个 job success，`dom-smoke` 上传 `dom-replay` artifact
- [x] 2.2 Falsifier: 把 root install 移回 vendored install 之前 → `canary-job-prerequisites.test.ts` 必须红；已实测旧工作流 2 用例全红，恢复后全绿

## Delivery Record

- 外部行为: canary 的三个 required job 在干净 checkout 上能跑到各自命令并通过；测试树只有一份 React
- 影响面: `.github/workflows/release-canary.yml`, `tests/checks/release/canary-job-prerequisites.test.ts`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CI 接线 / 依赖接线（安装顺序导致模块双份）
- 选层理由: 守卫是文本级顺序断言，在 `checks` lane 最便宜；比它更低的一层（无守卫）对「步骤被改动」完全盲
- 台阶: n/a（非 pack 产品路径）
- 实际跑了什么: `pnpm verify:fast`（29 gates，node 24）; `pnpm exec vitest run tests/checks/release/canary-job-prerequisites.test.ts`（先红 2 failed → 后绿 2 passed）; `pnpm test:client:whole`（root 接线 42/42；vendor 接线 23 failed / 19 passed，CI 同栈）; `pnpm test:census`
- 证据坐标: `runtime/reports/verify/2026-12-11T01-11-33-453Z.json`
- 先红检查: 旧工作流下 `BUG-714`（`dom-smoke` 缺 vendored install）与 `BUG-715`（`keyless` root 先于 vendored）两条断言分别红
- 未执行的检查: `pnpm verify`（完整，含 pack-install/pack-artifact）、`pnpm test`（全 lane）、`pnpm test:coverage`、`pnpm test:mutants`、`pnpm test:page`

## Deviation Register

- none
