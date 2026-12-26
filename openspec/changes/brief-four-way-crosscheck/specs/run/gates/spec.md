## MODIFIED Requirements

### Requirement: A current-schema case requires the decision brief

A current-schema case SHALL require `assessment/DECISION.json` from `simulated` onward and `## Decision brief` at `final` (new runs use v13; unreadable/non-object JSON fails as unreadable). On `v13+` runs, `checkBrief` SHALL also emit a four-way `crossCheck` against `basis.json`, `model.json`/`timeseries.json` (by `effect_kind`), `panel/verdicts/*.json` (`oppose`/`strong_oppose`), and newest `VALIDATE.md`/`DISPOSITION.md` deferred `CRITICAL`/`MAJOR` findings; `v9–v12` stay exempt.

#### Scenario: Current-schema brief presence and unreadable-vs-missing distinction

- **WHEN** a `v13` (or supported `v10`/`v11`/`v12`) run reaches `simulated`/`reviewed` without `assessment/DECISION.json`, or carries `null`/malformed JSON in `DECISION.json`
- **THEN** absence fails `structure` naming the missing brief, and corrupt/non-object JSON fails `brief` as unreadable

#### Scenario: v13 four-way cross-check catches ledger drift while v9-v12 stays exempt

- **WHEN** a `v13` run omits a `decision_critical` `missing`/`conflicting` Basis gap, cites an unknown `B-*` or uncomputed `formula_ref`, mismatches `change[].current`/scenario `level` or `delta`, drops an `oppose` panelist, or omits/weakens a deferred `CRITICAL`/`MAJOR` finding versus a `v12` run
- **THEN** `v13` fails `bsim check --gate brief` naming the offending dimension and item (`quick_review` exempts Panel/PEV), while `v12` returns `crossCheck.applied: false` and passes
