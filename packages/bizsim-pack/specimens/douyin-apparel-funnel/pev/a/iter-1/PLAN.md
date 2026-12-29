# PLAN

- source_iteration: 1
- source_basis_digest: e8877c396501977611ee159a74256cf3c9051222178c9bd0b471a958c96ccbf8
- validated_by: validator

## Hooks

| hook_id | check | required evidence | pass condition |
|---|---|---|---|
| H-001 | 确定性引擎守恒与重算一致 | scenarios/funnel-cohort.json 与 scenarios/SCENARIOS.md | 全部策略输出与守恒律通过 scenario 门禁 |
