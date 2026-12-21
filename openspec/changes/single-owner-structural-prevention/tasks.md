# Tasks

## 1. Seven single-owner structural consolidations

- [x] 1.1 `cli-main.ts` 统一 `BSIM_CASES` 分发拦截 + 移除 `start.ts` 重复检查 + 自动枚举 `Object.keys(COMMANDS)` 测试
- [x] 1.2 `trace.ts` 导出 `canRelinkStaleOwner` 并替换 `attachSession`、`host/workspace.ts`、`host/session-link.ts` 三处副本 + parity 测试
- [x] 1.3 `stableStringify` 下沉 `shared/contracts.ts`（`lib/value.ts` re-export），`projectionFingerprint` 改全量规范化序列化 + 未列名字段与键序稳定性测试
- [x] 1.4 `typed-tools.ts` 导出穷尽 `BIZSIM_HOST_TOOL_READONLY` 与 `isReadOnlyBizSimHostTool`，`retry-breaker.ts` 通过单一 `isBreakerExemptToolCall` 复用（现状 observer/guard 均已豁免只读调用，本项为单主人穷尽收口） + 测试
- [x] 1.5 `state.ts` 内置无环 `assertAgentPackCompat` 与 `withGuardedCaseLock`（`mutateState`/`mutateStateWithAudit` 默认强制校验，仅 `pack-accept.ts` 显式传 `allowPackMismatch: true`），迁移 case 写入口 + 测试
- [x] 1.6 `present-receipt.ts` 暴露判别联合 `PresentWatermark`（磁盘 `max_seq` 兼容），`publish.ts` 穷尽 `switch` + `assertNever`
- [x] 1.7 `shared/contracts.ts` 导出 `assertNever` 与 `classifyRunStatus`，`situation.ts` / `stage-spine.ts` 复用 + 完整 `RUN_STATUSES × RUN_PHASES` 矩阵测试

## 2. Sighting

- [x] 2.1 Real entry: `bsim` CLI 拒绝 `BSIM_CASES`、Whole-Client & DOM replay 通过、state 锁内拒绝 mismatch
- [x] 2.2 Falsifier: `tests/cli/agent-pack-writers.e2e.ts`, `tests/cli/command-matrix.spec.ts` 全枚举 `COMMANDS`、`tests/lib/run/lock-internals.spec.ts` 验证默认拒绝 `agent pack mismatch` 与 `allowPackMismatch: true`

## Delivery Record

- 外部行为: 无对外契约变化（`x-conforms-to` 6 条既有 requirement）；完成 7 项单主人结构收口
- 影响面: `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/commands/start.ts`, `packages/bizsim-pack/scripts/bsim/commands/check.ts`, `packages/bizsim-pack/scripts/bsim/commands/brief.ts`, `packages/bizsim-pack/scripts/bsim/commands/research.ts`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/lib/value.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/compat.ts`, `packages/bizsim-pack/src/lib/gates/agent-pack.ts`, `packages/bizsim-pack/src/lib/gates/record.ts`, `packages/bizsim-pack/src/lib/pack-accept.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/lib/present-receipt.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/methods/run-calc.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/session-link.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/client/contract/store.ts`, `packages/bizsim-pack/src/client/contract/situation.ts`, `packages/bizsim-pack/src/client/contract/stage-spine.ts`, `tests/cli/agent-pack-writers.e2e.ts`, `tests/cli/command-matrix.spec.ts`, `tests/contracts/module-surface.spec.ts`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/host/host-session-link.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/cockpit/projection-v9.spec.ts`, `tests/contracts/situation-engine.spec.ts`, `tests/contracts/stage-spine.spec.ts`, `tests/lib/run/lock-internals.spec.ts`, `tests/lib/evidence/present-receipt.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 第二实现漂移、调用方漏调守卫、fail-open 哨兵与非穷尽状态分支
- 选层理由: `spec` / `e2e` 直接验证各单主人契约，`wholeClient` + `dom-replay` 验证客户端 `projectionFingerprint` / `situation` / `stage-spine` 真实集成
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `pnpm verify:closeout` (`verify` PASS 32 gates, `test:spec` 169 files / 1645 cases, `test:e2e` 68 files / 644 cases), `pnpm test:client:whole` (6 files / 46 tests), `pnpm test:page` (exit 0, `problems: []`, `exceptions: []`, `leaked: []`)
- 证据坐标: `tests/cli/agent-pack-writers.e2e.ts`, `tests/cli/command-matrix.spec.ts`, `tests/contracts/module-surface.spec.ts`, `tests/lib/host/host-session-link.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/cockpit/projection-v9.spec.ts`, `tests/contracts/situation-engine.spec.ts`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/run/lock-internals.spec.ts`, `tests/lib/evidence/present-receipt.spec.ts`, `tests/contracts/stage-spine.spec.ts`
- 先红检查: `tests/contracts/module-surface.spec.ts` 精确捕捉到 `state.ts`/`trace.ts` 新增导出面；`tests/lib/cockpit/projection-v9.spec.ts` 与 `tests/lib/host/host-typed-tools.spec.ts` 在 `mutateState` 默认强制校验下先红（已仅调整测试夹具）；独立复审 `subagent:ab4b822e-bde8-4b0a-bbad-3db6a3084e90` 复审全部 3 项阻断修复后返回 `APPROVE`
- 未执行的检查: none

## Deviation Register

- none: 7 项单主人收口均按设计落地并通过独立复审
