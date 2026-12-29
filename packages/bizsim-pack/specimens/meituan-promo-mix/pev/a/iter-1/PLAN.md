# PLAN

- source_iteration: 1
- source_basis_digest: cb1ed51e34cc3a8cb6f17867204cd4653c6e9cac0b97f59acc222be82d296bd2
- validated_by: validator

## Hooks

| hook_id | check | required evidence | pass condition |
|---|---|---|---|
| H-001 | 确定性引擎守恒与重算一致 | scenarios/pricing-mix.json 与 scenarios/SCENARIOS.md | 全部策略输出与守恒律通过 scenario 门禁 |
