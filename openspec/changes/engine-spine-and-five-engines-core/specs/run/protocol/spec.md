## MODIFIED Requirements

### Requirement: H0 frame confirmation and Basis authorization gate entry into framed and simulated phases

`bsim init` SHALL validate single-line `RUN.md ## Decision question`; advancing to `framed` SHALL require latest `frame_run confirm` at `intake`. `bsim method set` SHALL revise `state.json#simulation` only at `intake|framed|basis` while `basis_digest` is null, `basis_authorize` is unapproved, and no conflicting scenario file exists (keeping v14). Advancing to `simulated` SHALL require `basis_authorize approve` matching `basisDigest`.

#### Scenario: Structural question is validated, confirmed at H0, and read back verbatim

- **WHEN** `bsim init` receives a structure-breaking question versus a valid single-line question later confirmed via `frame_run confirm`
- **THEN** structure-breaking questions fail before creating a case, while valid confirmed questions read back verbatim and allow advancing to `framed`

#### Scenario: Stale or missing Basis authorization blocks simulated advance

- **WHEN** `advance --to simulated` runs with no `basis_authorize`, a non-approve option, or a stale `basis_digest`
- **THEN** advancement is refused and `state.json` remains at `basis`

#### Scenario: Auth-locked bsim method set allows pre-authorization switches and refuses post-approval or conflicting switches

- **WHEN** `bsim method set <run> --method <id>` runs on a v12..v14 case at `intake`, `framed`, or `basis` before `basis_authorize approve` without conflicting scenario artifacts versus after a matching `basis_authorize approve`, at `simulated` or later, on a blocked/legacy run, or with a conflicting scenario JSON artifact on disk
- **THEN** pre-authorization switches atomically update `state.json#simulation`, `CURRENT.md`, `journal.md`, and `logs/checks.md` without consuming an `ask_receipt` or bumping `RUN_SCHEMA_VERSION`, while post-approval, post-basis, blocked, legacy, unknown-method, or conflicting-artifact switches fail closed leaving `state.json` unchanged
