# Design

## Context

在 BizSim 推演协议中，`stress_test` 与 `decision_review` 都必须在 `reviewed` 与 `closed` 前通过 `panel` 与 `pev`（PEV-A）门禁（`openspec/specs/run-gates/spec.md` 第 67 行），且 `packages/bizsim-pack/src/lib/gates/pev.mjs` 的 `checkValidatorEvidence` 要求会话日志中存在至少一个 `agentPreset === 'validator'` 的可读子会话。然而 `packages/bizsim-pack/src/lib/gates/trace.mjs` 在 D115 落地时把 `stress_test` 的 `required` 数组写成了 `['analyst', 'critic', 'panelist']`，遗漏了 `'validator'`，造成 `trace` 门禁与 `pev` 门禁在 `stress_test` 角色拓扑上不一致。

## Goals / Non-Goals

- **Goals**:
  - 使 `checkTrace` 在 `stress_test` 与 `decision_review` 下一致要求 `['analyst', 'critic', 'panelist', 'validator']`。
  - 同步 `openspec/specs/run-gates/spec.md` 的 `The trace gate reports child session evidence` 条款与场景。
  - 通过 `pnpm backlog:prove-red BUG-310-trace-gate-stress-validator` 提供可重放反向变异红绿证明。
- **Non-Goals**:
  - 不变更 `quick_review` 的 `['analyst', 'critic']` 角色要求。
  - 不引入 `run_schema_version` 分支（D115 固定 subagent 角色集本身是当前 trace 角色门禁的统一契约，且全仓历史夹具无任何 `stress_test` 无 `validator` 的 `trace` 正向断言）。

## Decisions

1. **合并 `decision_review` 与 `stress_test` 的 `required` 角色集**：在 `trace.mjs` 中将 `state?.run_type === 'decision_review' || state?.run_type === 'stress_test'` 统一映射至 `['analyst', 'critic', 'panelist', 'validator']`，消除三目嵌套并直接对齐 `phaseGates` 中 `stress_test` / `decision_review` 共享 `panel + pev` 的结构。

## Alternatives

- 按 `run_schema_version >= 11` 门控 `stress_test` 的 `validator` 要求：因 `trace` 的固定角色集检查本身由 D115 引入且不按 schema 分支，增加版本特判只会制造新的死分支与不对称，故不采用。

## Risks / Trade-offs

- 若外部存在手工构造、未跑 `pev` 门禁却单独跑 `--gate trace` 的不完整 `stress_test` 会话，现在会如实报告 `full run missing validator child`——这正是门禁应有的真实裁决。

## Migration Plan

- 无需数据迁移。
