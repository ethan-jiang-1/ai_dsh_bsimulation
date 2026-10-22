# candidate-plan Specification

## Purpose

Define the candidate plan content, its level matrix, and the structural gate that
prevents a thin prose plan from reaching validated.

## Requirements

### Requirement: Candidate plans declare a level and its minimum rows

A v7+ candidate PLAN SHALL declare `plan_level` and contain the sections required at that level: the common sections; `draft` adds workstreams/KPI/risks; `candidate` adds validation/readiness/objective/main-bets/cadence/dependencies. Required cells SHALL be concrete; placeholders (`TBD`, `TODO`, `as needed`, `pending`, `-`, `n/a`) fail; `unknown` needs `owner:` and `route:`. The `plan` gate SHALL name the failing section/row.

#### Scenario: A draft plan

- **WHEN** a plan declares `draft` and fills the draft sections with concrete values
- **THEN** the `plan` gate passes

#### Scenario: A placeholder owner

- **WHEN** a workstream owner is `TBD`
- **THEN** the `plan` gate fails naming the row

#### Scenario: A candidate-level plan without main bets

- **WHEN** a plan declares `candidate` and has no Main Bets section
- **THEN** the `plan` gate fails

#### Scenario: An unknown with a route

- **WHEN** a KPI cell says `unknown — owner: founder; route: PEV-C`
- **THEN** the `plan` gate accepts it
