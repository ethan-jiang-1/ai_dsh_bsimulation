# Tasks

## 1. 对齐 stress_test 的 trace 子会话角色门禁

- [x] 1.1 在 `tests/lib/evidence/trace.spec.mjs` 新增永久回归测试 `trace gate requires a validator child in a stress_test run`，先运行观察其以 `AssertionError: stress_test without validator child must fail trace gate` 报红
- [x] 1.2 修改 `packages/bizsim-pack/src/lib/gates/trace.mjs`，将 `stress_test` 纳入 `['analyst', 'critic', 'panelist', 'validator']` 必检集合，并更新 `checks/test/suite-census.json`
- [x] 1.3 编写 `openspec/changes/trace-gate-stress-validator/specs/run-gates/spec.md` delta spec，对齐 `docs/architecture/roles-and-pev.md` 角色表

## 2. Sighting

- [x] 2.1 Real entry: 通过 `runGate(runDir, 'trace')` 在 `stress_test` 推演包上验证缺 `validator` 时返回 `full run missing validator child`、补齐后返回 `ok: true`
- [x] 2.2 Falsifier: 提交修复并通过 `pnpm backlog:prove-red BUG-310-trace-gate-stress-validator` 自动在独立 worktree 应用反向补丁复现 RED、在干净主树复现 GREEN

## Delivery Record

- 外部行为: `bsim check <run> --gate trace` 对缺少 `validator` 子会话的 `stress_test` 推演包返回失败（`full run missing validator child`），与 `pev` 门禁完全对称
- 影响面: `packages/bizsim-pack/src/lib/gates/trace.mjs`, `checks/test/suite-census.json`
- 验收面: L0, L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test --test-name-pattern="trace gate requires a validator child in a stress_test run" tests/lib/evidence/trace.spec.mjs`, `pnpm test:census`, `node --import ./checks/test/preload.mjs --test tests/lib/evidence/trace.spec.mjs`, `pnpm openspec:check`, `pnpm typecheck`, `pnpm backlog:prove-red BUG-310-trace-gate-stress-validator`
- 证据坐标: `tests/lib/evidence/trace.spec.mjs` :: `trace gate requires a validator child in a stress_test run`
- 先红检查: 修改 `trace.mjs` 前运行 `node --test --test-name-pattern="trace gate requires a validator child in a stress_test run" tests/lib/evidence/trace.spec.mjs` 报红（`AssertionError: stress_test without validator child must fail trace gate: true !== false`）；合入 `trace.mjs` 后转绿，并经 `pnpm backlog:prove-red BUG-310-trace-gate-stress-validator` 反向补丁二次验证 RED/GREEN
- 未执行的检查: 全量 `pnpm export-dist`、`pnpm test:mutants --record-baseline`、`pnpm verify` 与 `pnpm test` 在归档提交后紧接执行

## Deviation Register

- none: 按既定修复范围执行，无偏离
