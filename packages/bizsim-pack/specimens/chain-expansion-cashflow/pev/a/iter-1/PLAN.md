# PLAN

- source_iteration: 1
- source_basis_digest: a04c57e59e48c915e3bbfca50412fa2de977ef266f2b19d2d63c121d1e2bad13
- validated_by: validator

## Hooks

| hook_id | check | required evidence | pass condition |
|---|---|---|---|
| H-001 | 确定性引擎守恒与重算一致 | scenarios/timeseries.json 与 scenarios/SCENARIOS.md | 全部策略输出与守恒律通过 scenario 门禁 |
