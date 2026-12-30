# PLAN

- source_iteration: 1
- source_basis_digest: f8e30234b25d2dfa3ad1c1b89a2dbd36947b8e1daa78ec8941a2ff371dc78237
- validated_by: validator

## Hooks

| hook_id | check | required evidence | pass condition |
|---|---|---|---|
| H-001 | 统一因果模型确定性重算与中文算式表一致 | scenarios/model.json 与 scenarios/SCENARIOS.md | 汇总指标、情景输出、敏感排行、反算与风险区间全部核验通过 |
