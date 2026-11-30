# artifacts/candidate-plan Specification

## Purpose

Define the candidate plan (`PLAN.md`) level matrix and structural minimum rows that prevent thin prose plans from reaching `validated`. Excludes candidate confirmation and retry decisions (`run/protocol`).

## Requirements

### Requirement: Candidate plans declare a level and its minimum rows

Every candidate `PLAN.md` SHALL declare `plan_level` (`draft` or `candidate`) and contain all required sections for that level. Required cells SHALL be concrete: placeholders (`TBD`, `TODO`, `as needed`, `pending`, `-`, `n/a`) SHALL fail, while `unknown` SHALL be accepted only with `owner:` and `route:`. The `plan` gate SHALL name every failing section or row.

#### Scenario: Concrete draft/candidate plan and routed unknown pass while thin placeholders fail

- **WHEN** a `draft` plan fills common + workstreams/KPI/risks or a `candidate` plan adds validation/readiness/objective/main-bets/cadence/dependencies (using `unknown — owner: <who>; route: <how>` where unknown) versus leaving a `TBD` owner or omitting `Main Bets`
- **THEN** the complete plan passes `bsim check --gate plan`, while placeholders or missing sections fail naming the offending section or row
