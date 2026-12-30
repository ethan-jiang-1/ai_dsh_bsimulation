# PLAN

- source_iteration: 1
- source_basis_digest: 356f4f1f737a38590246e9e0f6a92c3796cf4d1317a3393d480c2a6e02c512b1
- validated_by: validator

## Hooks

| hook_id | check | required evidence | pass condition |
|---|---|---|---|
| H-001 | 统一因果模型确定性重算与中文算式表一致 | scenarios/model.json 与 scenarios/SCENARIOS.md | 汇总指标、情景输出、敏感排行、反算与风险区间全部核验通过 |
