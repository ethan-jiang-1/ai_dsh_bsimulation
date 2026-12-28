## MODIFIED Requirements

### Requirement: Advance enforces phase acceptance gates and adoption guards

`bsim advance` SHALL evaluate every gate for the target phase and leave `state.json` unchanged on failure (`structure`/`assessment`/`scenario` before `reviewed`, `panel`/`pev` on long runs, `plan` before `validated`, `structure`/`final` before `closed`). `conditional_go` critical-guard checks SHALL apply unconditionally at H2 `adopt` and only while an active H2 `adopt` disposition is in force during brief/FINAL checks; corrupt `DECISION.json` on `adopt` fails closed.

#### Scenario: Missing phase gates or corrupt DECISION.json on adoption fail closed

- **WHEN** `bsim advance` runs with failing `panel`, `pev`, `plan`, or `final`, or H2 `adopt` runs with an unsatisfied critical guard or corrupt/non-object `DECISION.json`
- **THEN** the command exits non-zero naming the gate or guard and leaves `state.json` unchanged

#### Scenario: Pre-H2 and non-adopt dispositions avoid deadlock while post-adopt tamper still fails

- **WHEN** a `v14` `conditional_go` brief has an open critical guard pre-H2 or under H2 `revise`/`reject` versus after H2 `adopt` is recorded
- **THEN** pre-H2 and `revise`/`reject` succeed in `brief --write`, `brief`, and `final`, whereas H2 `adopt` and post-adopt edits fail naming the open critical guard

### Requirement: A current-schema case requires the decision brief

A current-schema case SHALL require `assessment/DECISION.json` from `simulated` onward and `## Decision brief` at `final` (unreadable/non-object JSON fails as unreadable). On `v13+`, `checkBrief` runs four-way cross-check against `basis.json`, scenarios (`conditional_refs` on `v13+` only), `panel/verdicts/*.json`, and PEV findings. On `v12+`, `required`+`missing` coverage requires dated `revisit: YYYY-MM-DD`; corrupt `state.json` fails `panel` closed.

#### Scenario: Current-schema brief presence and unreadable-vs-missing distinction

- **WHEN** a `v13` (or supported `v10`/`v11`/`v12`) run reaches `simulated`/`reviewed` without `assessment/DECISION.json`, or carries `null`/malformed JSON in `DECISION.json`
- **THEN** absence fails `structure` naming the missing brief, and corrupt/non-object JSON fails `brief` as unreadable

#### Scenario: v13 four-way cross-check catches ledger drift while v9-v12 stays exempt

- **WHEN** a `v13` run omits a `decision_critical` `missing`/`conflicting` Basis gap, cites an unknown `B-*` or uncomputed `formula_ref`, mismatches `change[].current`/scenario `level` or `delta`, drops an `oppose` panelist, or omits/weakens a deferred `CRITICAL`/`MAJOR` finding versus a `v12` run
- **THEN** `v13` fails `bsim check --gate brief` naming the offending dimension and item (`quick_review` exempts Panel/PEV), while `v12` returns `crossCheck.applied: false` and passes

#### Scenario: Pre-v12 revisit routes, v12 scenarios without conditional_refs, and corrupt panel state

- **WHEN** a `v11` run uses `revisit:T+7`, a `v12` run omits `scenarios[].conditional_refs`, or a run with valid `panel/*` has corrupt `state.json`
- **THEN** `v11` `sources` and `v12` `scenario` pass (while `v14` rejects `revisit:T+7`), and `panel` fails closed naming `state:`
