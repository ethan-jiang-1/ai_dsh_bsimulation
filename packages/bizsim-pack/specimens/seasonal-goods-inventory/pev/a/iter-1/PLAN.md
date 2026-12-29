# PLAN

- source_iteration: 1
- source_basis_digest: 55dab13f4f9c5d57e0aff5998888ba27154fc6bdb55a0f39ad65e2f3459c837f
- validated_by: validator

## Hooks

| hook_id | check | required evidence | pass condition |
|---|---|---|---|
| H-001 | 确定性引擎守恒与重算一致 | scenarios/inventory-wc.json 与 scenarios/SCENARIOS.md | 全部策略输出与守恒律通过 scenario 门禁 |
