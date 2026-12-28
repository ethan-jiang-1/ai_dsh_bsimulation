## MODIFIED Requirements

### Requirement: The brief carries the required depth by run type

`DECISION.json` SHALL carry `call`, `criteria`, `crux`, `change`, `against`, `gaps`, `instrument`, `ask`, and `provenance` with run-type depth (`quick_review` allows `not_declared`; `stress_test` adds falsifiers; `decision_review` adds refs/verified `formula_ref`/owner+route, kill criteria, and review date). On `v12+`, `formula_ref` SHALL resolve in the closed registry; `v9–v11` allows free-text refs. `gaps[].basis_ref` matches `B-*`.

#### Scenario: Run-type depth validates quick_review through decision_review

- **WHEN** a `decision_review` brief omits the review date, leaves a crux without `refs`, registered `verified` `formula_ref`, or `owner+route`, or cites an unregistered `formula_ref` (such as `cf.hallucinated.v99`)
- **THEN** `bsim check --gate brief` fails naming the missing or unregistered field, while a `verified` crux citing a registered `formula_ref` (e.g. `cf.min_cash.v1` or `calc.runway.v1`) passes consistently across `quick_review`, `stress_test`, and `decision_review`

#### Scenario: v9-v11 briefs accept free-text formula_ref while v12+ enforces closed registry

- **WHEN** a `v11` brief cites a non-empty free-text `crux[].formula_ref` versus a `v12+` brief citing the same string
- **THEN** `v11` passes brief validation and readiness, while `v12+` fails naming `formula_ref`

### Requirement: The region digest covers the rendered inputs

The rendered `## Decision brief` region SHALL carry a digest over `DECISION.json` (excluding `brief_digest`) and the latest `candidate_disposition` row, and `FINAL.md` verification SHALL require brief schema `decision-brief/1`. Current-schema runs also match the rendered region body byte-for-byte; historical `v9–v13` runs bind by digest, markers, and placeholder checks without cosmetic body diffs failing.

#### Scenario: Post-H2 decision without re-render fails on stale digest

- **WHEN** `candidate_disposition` changes after the last `bsim brief --write`
- **THEN** the `brief` and `final` gates fail naming the stale digest

#### Scenario: Historical v9-v13 regions bind by digest while FINAL rejects non-v1 brief schema

- **WHEN** a `v11` `ASSESSMENT.md` brief region carries a matching `brief_digest` with minor formatting drift, or a `v14` `DECISION.json` claims `schema: "decision-brief/2"`
- **THEN** `v11` passes digest binding, and `v14` fails `final` naming `schema`
