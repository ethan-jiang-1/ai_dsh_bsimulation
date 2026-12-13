# Delta for artifacts/decision-brief

## MODIFIED Requirements

### Requirement: The brief carries the required depth by run type

`DECISION.json` SHALL carry `call`, `criteria`, `crux`, `change`, `against`, `gaps`, `instrument`, `ask`, and `provenance` with depth by run type: `quick_review` MAY use `not_declared` where allowed; `stress_test` SHALL carry a falsifier or verification step; `decision_review` SHALL carry `refs`, a registered `verified` `formula_ref`, or `owner+route` per crux, dissent/red-team kill criteria, and a review date. Any `crux[].formula_ref` SHALL resolve in the shared formula registry.

#### Scenario: Run-type depth validates quick_review through decision_review

- **WHEN** a `decision_review` brief omits the review date, leaves a crux without `refs`, registered `verified` `formula_ref`, or `owner+route`, or cites an unregistered `formula_ref` (such as `cf.hallucinated.v99`)
- **THEN** `bsim check --gate brief` fails naming the missing or unregistered field, while a `verified` crux citing a registered `formula_ref` (e.g. `cf.min_cash.v1` or `calc.runway.v1`) passes consistently across `quick_review`, `stress_test`, and `decision_review`
