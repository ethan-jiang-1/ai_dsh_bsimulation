# run-protocol Specification

## ADDED Requirements

### Requirement: A failed standalone check is audited

A failing standalone `bsim check <run> --gate <gate>` SHALL append exactly one
FAIL row to `logs/checks.md` naming the requested gate and its errors. A
passing check SHALL append nothing. `bsim check` SHALL NOT modify `state.json`
or `CURRENT.md` under any outcome.

#### Scenario: Failing check appends a row

- **WHEN** `bsim check <run> --gate panel` fails with named errors
- **THEN** `logs/checks.md` gains one `check:panel` FAIL row carrying those
  errors, and `state.json` and `CURRENT.md` are byte-identical

#### Scenario: Passing check stays silent

- **WHEN** `bsim check <run> --gate structure` passes on the same bundle
- **THEN** `logs/checks.md` is unchanged
