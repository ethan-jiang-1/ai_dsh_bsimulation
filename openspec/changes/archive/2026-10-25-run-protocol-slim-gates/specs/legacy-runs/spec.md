# Spec Delta

## ADDED Requirements

### Requirement: A legacy run keeps the pre-v7 validated gate set

A run without `run_schema_version` SHALL keep the pre-v7 `validated` gate set: `structure` and `pev`, without `plan`.

#### Scenario: A legacy validated advance

- **WHEN** a legacy `decision_review` at `candidates` requests `validated`
- **THEN** `plan` is not required and the old gate set decides

### Requirement: A legacy run delegates research

A run without `run_schema_version` SHALL delegate public research to its own workflow; the v2+ approved-plan guard SHALL NOT apply.

#### Scenario: A legacy run delegates

- **WHEN** a legacy run calls `web_fetch`
- **THEN** the v2+ plan guard does not apply and the legacy workflow decides
