# Spec Delta

## ADDED Requirements

### Requirement: Persisted case evidence carries portable paths

Text that `bsim` writes into a case as evidence SHALL use the case root as `.`
and the DSH home as `$DSH_HOME` (or `~` when the home is unresolved), never the
absolute path of the case, the DSH home, or the OS home. This covers
`logs/checks.md` rows from any producer, including `bsim check` and
`bsim publish`, and the derived `TRACE.md`. Errors printed to the operator
SHALL keep the real path.

#### Scenario: A failure row names the case, not the machine

- **WHEN** `bsim publish` appends a FAIL row naming the receipt under the case
- **THEN** the row shows `./logs/present.jsonl` and no absolute case path

#### Scenario: A check row names the home as a token

- **WHEN** `bsim check --gate trace` fails and names the searched sessions root
- **THEN** the row shows `$DSH_HOME/sessions`, not the absolute home

#### Scenario: A derived trace names the home, not the machine

- **WHEN** `bsim trace --write` resolves a session log under `$DSH_HOME`
- **THEN** `TRACE.md` names `$DSH_HOME/sessions/…` and contains no absolute home
  path

#### Scenario: An unset home falls back to the token

- **WHEN** `DSH_HOME` is unset while the trace is written
- **THEN** `TRACE.md` uses `~` or `DSH_HOME unset`, never the expanded home path

#### Scenario: The operator still sees the real path

- **WHEN** a command fails and names the receipt or log file
- **THEN** the thrown error keeps the absolute path while the persisted row uses
  the portable form
