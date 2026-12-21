# Tasks

## 1. Submit-time verification hardening

- [x] 1.1 `tests/contracts/dsh-client-contracts.spec.ts`: 实现真实 `vendor/dsh` AST 客户端与 `remote.*` 服务发现（全树严格限定 `/src/client/`），校验 `src/client/` 的 `ctx.get` / `export const inject` / `ctx.inject` 与 whole-client / `dsh-slot-runtime` 测试 fake `.provide` / `get` 分支 + 负向对照测试
- [x] 1.2 `tests/lib/run/state-sequence-invariants.spec.ts`: 引入固定种子 `seed: 20261221` 的 `fast-check` 故障注入状态序列 PBT（外提模板 + `cachedPack` 消除重复哈希超时）
- [x] 1.3 `tests/helpers/guard-contract.ts` + `tests/hitl/guard-contract.spec.ts`: 实现可执行 Guard Contract Harness 并覆盖 4 个真实生产守卫（含拒绝分支 `snapshot`）与 fail-open 负向对照，同步更新 `tests/lib/README.md` 与 `tests/helpers/README.md`
- [x] 1.4 `package.json`、`tests/checks/verify/verify-entry.test.ts`、`docs/engineering/{testing,dev-loop}.md`、`openspec/schemas/bizsim/templates/tasks.md`、`openspec/methods/bug-fix.md`、`probes/analyze/defect-families.json`: `verify:closeout` 并入 `test:checks`，补齐构造期三问、耦合 cluster 最小共享 reverse patch 说明与 3 个 `round3-*` 家族元数据

## 2. Sighting

- [x] 2.1 Real entry: `pnpm verify:closeout` 运行 `verify` + `test:spec` + `test:e2e` + `test:checks` 全绿；`pnpm probe:escape-rate -- --families` 展示 3 个 `round3-*` 为 `status=covered`
- [x] 2.2 Falsifier: 负向对照验证 `ctx.get('inputActions')` / `ctx.inject(['sessionController'])` / fake `provide` / fail-open 守卫均触发断言失败

## Delivery Record

- 外部行为: 无对外产品行为变化（`--no-spec`）；强化提交期验证底座、`verify:closeout` 覆盖面与治理元数据
- 影响面: `tests/contracts/dsh-client-contracts.spec.ts`, `tests/lib/run/state-sequence-invariants.spec.ts`, `tests/helpers/guard-contract.ts`, `tests/hitl/guard-contract.spec.ts`, `tests/checks/verify/verify-entry.test.ts`, `tests/lib/README.md`, `tests/helpers/README.md`, `package.json`, `docs/engineering/testing.md`, `docs/engineering/dev-loop.md`, `openspec/schemas/bizsim/templates/tasks.md`, `openspec/methods/bug-fix.md`, `probes/analyze/defect-families.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 假 DSH 服务 mock 漂移、故障序列下状态/证据失真、守卫 fail-open、`verify:closeout` 漏跑工具链测试、缺陷家族归因悬空
- 选层理由: `spec` 直接验证 AST 边界/状态机/守卫矩阵，`checks` 验证 `verify:closeout` 入口契约，无需升级为慢速浏览器 E2E
- 台阶: n/a
- 实际跑了什么: `pnpm verify:closeout` (`verify` PASS 32 gates, `test:spec` 170 files / 1653 cases, `test:e2e` 68 files / 644 cases, `test:checks` 106 files / 878 cases), `pnpm test:client:whole` (6 files / 46 tests), `pnpm probe:escape-rate -- --families` (3 个 `round3-*` 均为 `open=0 status=covered`)
- 证据坐标: `tests/contracts/dsh-client-contracts.spec.ts`, `tests/lib/run/state-sequence-invariants.spec.ts`, `tests/helpers/guard-contract.ts`, `tests/hitl/guard-contract.spec.ts`, `tests/checks/verify/verify-entry.test.ts`, `probes/analyze/defect-families.json`
- 先红检查: `dsh-client-contracts.spec.ts` 与 `guard-contract.spec.ts` 均含负向对照；独立复审 `subagent:ab2d2569-6c79-4f9d-b270-6eacabe95d7f` 首轮指出 `collectDshClientServices()` 混入 21 个 host 侧服务且漏扫 8 个跨目录 `/src/client/` 服务，修复并补齐 `ctx.inject`/`dsh-slot-runtime`/`snapshot` 后复审返回 `APPROVE`
- 未执行的检查: none

## Deviation Register

- none: 全部 4 项加固均按设计落地、零生产代码与 `vendor/dsh` 改动，并通过独立复审
