# PLAN

- source_iteration: 1
- source_basis_digest: ec1f282e7cbad16cbe87fb6e4aa4b3aecf7b2741f663e1cff43837bb648d6003
- validated_by: validator

## Hooks

| hook_id | check | required evidence | pass condition |
|---|---|---|---|
| H-001 | 单店闭式公式重算一致 | scenarios/model.json 与 scenarios/SCENARIOS.md | 4 项指标数值与确定性公式一致 |
