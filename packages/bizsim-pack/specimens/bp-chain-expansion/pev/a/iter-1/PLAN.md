# PLAN

- source_iteration: 1
- source_basis_digest: 6bb99692aee9865395404b2cdd435980d6d4030e2fd3d066854db41f545660c8
- validated_by: validator

## Hooks

| hook_id | check | required evidence | pass condition |
|---|---|---|---|
| H-001 | 统一因果模型确定性重算与中文算式表一致 | scenarios/model.json 与 scenarios/SCENARIOS.md | 汇总指标、情景输出、敏感排行、反算与风险区间全部核验通过 |
