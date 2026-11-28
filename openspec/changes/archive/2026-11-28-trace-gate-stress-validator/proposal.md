# Proposal: trace-gate-stress-validator

## Why

`stress_test` 推演包在 `advance --to reviewed` 与 `closed` 时均强制要求通过 `pev` 门禁（PEV-A），而 `packages/bizsim-pack/src/lib/gates/pev.mjs`（`checkValidatorEvidence`）要求必须存在独立的 `agentPreset: 'validator'` 子会话；然而 `packages/bizsim-pack/src/lib/gates/trace.mjs`（`checkTrace`）与 `openspec/specs/run-gates/spec.md`（`The trace gate reports child session evidence`）仅对 `decision_review` 要求 `validator` 子会话，对 `stress_test` 只检查 `['analyst', 'critic', 'panelist']`，导致同一 `stress_test` 推演包在缺少 `validator` 子会话时 `trace` 门禁误判 PASS、与 `pev` 门禁不对称（`BUG-310`）。

## 可观察断言

- 入口: 对绑定了会话但缺少 `validator` 子会话的 `stress_test` 推演包执行 `bsim check <run> --gate trace`（或 `runGate(runDir, 'trace')`）
- 看到: `checkTrace` 返回 `ok: false` 并在 `errors` 中明确指出 `full run missing validator child`；补齐 `validator` 子会话后返回 `ok: true`
- 反例: 执行 `pnpm backlog:prove-red BUG-310-trace-gate-stress-validator` 将 `trace.mjs` 的 `stress_test` 分支回退为不含 `'validator'`，永久回归测试 `tests/lib/evidence/trace.spec.mjs :: trace gate requires a validator child in a stress_test run` 立即报红

## What Changes

- 修改 `packages/bizsim-pack/src/lib/gates/trace.mjs`，使 `stress_test` 与 `decision_review` 一样要求 `['analyst', 'critic', 'panelist', 'validator']` 四类子会话角色齐全，与 `pev.mjs` 的 `validator` 子会话要求严格对称。
- 修订 `openspec/specs/run-gates/spec.md` 中 `The trace gate reports child session evidence` 要求与缺失角色场景，明确 `stress_test` 与 `decision_review` 均须具备 `panelist` 与 `validator` 子会话。
- 在 `tests/lib/evidence/trace.spec.mjs` 新增永久回归测试并刷新 `checks/test/suite-census.json`。
- 明确不做：不改变 `quick_review` 的子角色要求（仍仅需 `analyst` + `critic`），不修改 `pev` 或 `panel` 门禁逻辑。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: 更新 `The trace gate reports child session evidence`，使 `stress_test` 与 `decision_review` 对齐要求 `panelist` 与 `validator` 子会话。

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/trace.mjs`, `openspec/specs/run-gates/spec.md`, `tests/lib/evidence/trace.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: 全量既有测试套件（含所有历史夹具与生命周期测试）中无任何缺少 `validator` 却断言 `stress_test` 通过 `trace` 门禁的旧夹具，无需额外 schema 分支即可平滑生效。
- Acceptance: `pnpm backlog:prove-red BUG-310-trace-gate-stress-validator` 真红→真绿通过，`tests/lib/evidence/trace.spec.mjs`、`pnpm openspec:check` 与独立 `subagent` 审查通过。

## Decomposition

- source_issue: `BUG-310-trace-gate-stress-validator`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 单一门禁谓词（`checkTrace` 子角色集合）与其所属 `run-gates` 规范条目的同源对称修复。
- not_split_because: 规范与门禁实现不可分离落地。
- landing_order: 1/1 `trace-gate-stress-validator`

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/trace.mjs`
- seam: gate
- bounded question: `bsim check --gate trace` 在 `stress_test` 下是否应与 `pev` 门禁一致要求 `validator` 子会话？
- adjacent contracts: `run-gates`（`PEV pass requires disposition, identity, and attempt cap`、`Advance enforces the phase acceptance gates`）
- evidence seam: `tests/lib/evidence/trace.spec.mjs`
- not in scope: `pev.mjs`、`panel.mjs`、`quick_review` 角色集
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/trace.mjs`
- discovery entry: `openspec/specs/run-gates/spec.md`
- earliest capture layer: `tests/lib/evidence/trace.spec.mjs`
