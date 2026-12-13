# Delta for run/gates

## MODIFIED Requirements

### Requirement: A current-schema case requires the decision brief

A case at the current schema SHALL require `assessment/DECISION.json` at `simulated` and later phases, and the final gate SHALL require `## Decision brief`. New runs SHALL use the current `run_schema_version` (v12). An existing brief that fails to parse or does not parse to a JSON object SHALL fail as unreadable, never as missing.

#### Scenario: Current-schema brief presence and unreadable-vs-missing distinction

- **WHEN** a `v12` (or supported `v10`/`v11`) run reaches `simulated`/`reviewed` without `assessment/DECISION.json`, or carries `null`/malformed JSON in `DECISION.json`
- **THEN** absence fails `structure` naming the missing brief, and corrupt/non-object JSON fails `brief` as unreadable

## ADDED Requirements

### Requirement: Simulation methods register isomorphically and declare case method in v12 state

Simulation methods SHALL register across shared metadata, Node runtime, and Cockpit `STUDIO_LABS` (with `what-if` v1 default), failing closed on duplicate or unknown IDs. New v12 cases SHALL record `simulation: { method, method_version }` while `v7..v11` runs resolve read-only to `what-if` v1 without mutation, and `calc`, `scenario`/`structure`, and Studio SHALL dispatch by method.

#### Scenario: Registered method dispatch, fail-closed rejection, and read-only v7-v11 compatibility

- **WHEN** a v12 case initializes with `--method what-if` versus an unknown method, a duplicate method ID is registered, or a `v7..v11` run without `simulation` undergoes `calc` or `scenario` gate checks
- **THEN** unknown or duplicate methods fail closed before writing, v12 records `simulation`, and `v7..v11` runs evaluate cleanly as `what-if` without mutating `state.json`
