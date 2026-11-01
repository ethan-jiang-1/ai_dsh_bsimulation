# PEV PLAN — <lane> / iter-<n>

- lane: `PEV-A` (assessment) | `PEV-C` (candidate)
- validated_artifact: `<path>`
- owner: Planner
- source_iteration: `<n>`
- source_basis_digest: `<64-hex>`

## Hooks

| hook_id | check | required evidence | pass condition |
|---|---|---|---|
| H-001 |  |  |  |

## Output contract

- Validator writes: `VALIDATE.md` only.
- Validator must not read: `EXECUTE.md` reasoning.
- Required verdict values: `pass`, `fail`, `human_review_required`.

## Source set

- `basis/BASIS.md`
- `scenarios/SCENARIOS.md`
- named artifact(s):
