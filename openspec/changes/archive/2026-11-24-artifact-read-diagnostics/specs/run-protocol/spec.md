## ADDED Requirements

### Requirement: A command names a missing or unreadable artifact

`bsim digest`, `bsim calc`, and `bsim status` SHALL name the artifact (case-relative) when it is missing or not a regular file, and SHALL exit non-zero without printing a kernel errno.

#### Scenario: digest before the basis phase

- **WHEN** `bsim digest` runs before `basis/BASIS.md` exists
- **THEN** it names `basis/BASIS.md` as missing and exits non-zero

#### Scenario: status with a directory ledger

- **WHEN** `decisions/DECISIONS.md` is a directory
- **THEN** `bsim status` names it and exits 2
