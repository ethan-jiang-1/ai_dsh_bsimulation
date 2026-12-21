# Proposal: submit-time-verification-hardening

## Why

Round 3 的 46 张缺陷卡暴露出提交期验证底座的四项盲区与卫生缺口：`tests/contracts/dsh-client-contracts.spec.ts` 未从真实 `vendor/dsh` 源码发现全部客户端与 `remote.*` 服务来拦截虚假 `ctx.get('<svc>')` / fake `.provide`（`BUG-893`）；`tests/lib/run/state-sequence-invariants.spec.ts` 缺少含故障动作的确定性 `fast-check` 状态序列 PBT；Guard 六格决策表缺少可执行代码夹具直接对生产守卫跑对抗矩阵；`verify:closeout` 漏掉 `pnpm test:checks`（`BUG-923..927`），`openspec/methods/bug-fix.md` 缺少构造期三问与耦合 cluster 共享最小 reverse patch 规范，`probes/analyze/defect-families.json` 缺少 3 个 `round3-*` 家族元数据。

## 可观察断言

- 入口: `pnpm verify:closeout` 与 `pnpm probe:escape-rate -- --families`
- 看到: `verify:closeout` 依次跑完 `verify`、`test:spec`（含真实 `vendor/dsh` 服务发现、故障注入 `fast-check` PBT、可执行 `guard-contract.spec.ts`）、`test:e2e` 与 `test:checks` 全绿；`probe:escape-rate -- --families` 中 3 个 `round3-*` 家族均显示 `status=covered`
- 反例: 向合成客户端源码注入 `ctx.get('inputActions')` 或在测试夹具中伪造 `makeMinimalPluginCtx({ get: n => n === 'inputActions' ? {} : undefined })` 时 `dsh-client-contracts.spec.ts` 变红；把 fails-open 守卫传入 `assertGuardContract` 时 `guard-contract.spec.ts` 变红

## What Changes

- `tests/contracts/dsh-client-contracts.spec.ts`: 从只读 `vendor/dsh` AST 自动发现客户端服务与 `remote.*` 命名空间，校验 `src/client/` 的 `ctx.get('<svc>')`、`export const inject` 以及 `dsh-whole-client-*.vitest.ts` / `whole-client-harness.ts` 中的 fake `.provide` / `get` 映射，并附负向对照测试。
- `tests/lib/run/state-sequence-invariants.spec.ts`: 复用 `vendor/dsh` 内置 `fast-check`（固定 `seed: 20261221`），新增含故障动作的状态序列 PBT（`present_fresh`、`rerun_normal`、`rerun_unreadable_home`、`corrupt_invalidation_marker`、`pack_mismatch_refusal`、`attempt_publish`、`research_approve`、`research_reject`、`research_block`）。
- `tests/helpers/guard-contract.ts` + `tests/hitl/guard-contract.spec.ts`: 新增可执行 Guard Contract Harness（6 标准格 + `symlink` + `unreadable`）并接入 `answersWriteDecision`、`webEgressDecision`、`checkAgentPack`、`presentEvidenceInvalidation` 及 fail-open 负向对照；同步 `tests/lib/README.md` 与 `tests/helpers/README.md`。
- `package.json`、`tests/checks/verify/verify-entry.test.ts`、`docs/engineering/{testing,dev-loop}.md`、`openspec/schemas/bizsim/templates/tasks.md`、`openspec/methods/bug-fix.md`、`probes/analyze/defect-families.json`: 将 `test:checks` 并入 `verify:closeout`，补齐方法文档与 3 个 `round3-*` 家族元数据。
- 明确不做：不改产品生产代码、不改 `vendor/dsh`、不在 `pre-push` 增设手工逐 guard mutant 或常设 owner-pair 登记表门禁、不用 `openspec:check` 正则检 Markdown 表格。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tests/contracts/dsh-client-contracts.spec.ts`, `tests/lib/run/state-sequence-invariants.spec.ts`, `tests/helpers/guard-contract.ts`, `tests/hitl/guard-contract.spec.ts`, `tests/checks/verify/verify-entry.test.ts`, `tests/lib/README.md`, `tests/helpers/README.md`, `package.json`, `docs/engineering/testing.md`, `docs/engineering/dev-loop.md`, `openspec/schemas/bizsim/templates/tasks.md`, `openspec/methods/bug-fix.md`, `probes/analyze/defect-families.json`
- Compatibility: 完全向后兼容；`verify:closeout` 新增 `test:checks` 子步骤，其余均为测试底座与治理文档更新。
- Acceptance: `pnpm verify:closeout`, `pnpm test:client:whole`, `pnpm probe:escape-rate -- --families` 全绿，独立 reviewer 复审通过。

## Decomposition

- source_issue: `2026-12-21-submit-time-verification-hardening`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 全部为测试底座、closeout 入口与治理元数据加固（`--no-spec`），零对外产品行为变更。
- not_split_because: 同一预防目标（Track 3 提交期验证强化与收口卫生），共享一次 `verify:closeout` 验收。
- landing_order: 1/1

## Change Focus

- primary owner: `tests/contracts/dsh-client-contracts.spec.ts`
- seam: gate
- bounded question: 如何以零影子清单、零新依赖的方式在提交期拦截假 DSH 服务、故障状态序列失真与 fail-open 守卫，并消除 `verify:closeout` 工具链盲区？
- adjacent contracts: `docs/engineering/testing.md`, `docs/engineering/dev-loop.md`, `openspec/methods/bug-fix.md`
- evidence seam: `spec` + `checks` + `wholeClient` + `probe:escape-rate`
- not in scope: 生产逻辑修改、`vendor/dsh` 改动、常设 owner-pair gate、手工逐 guard mutant
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/contracts/dsh-client-contracts.spec.ts` / `tests/helpers/guard-contract.ts` / `package.json`
- discovery entry: `pnpm verify:closeout`
- earliest capture layer: `spec` / `checks`
