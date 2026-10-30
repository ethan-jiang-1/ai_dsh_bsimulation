## MODIFIED Requirements

### Requirement: A case entry and discovery are relocatable

`bin/bsim` SHALL resolve `BSIM_PACK`, then `bsim` on `PATH`, then the repository
fallback, and SHALL NOT contain an absolute path to the creating machine. `bsim
list` and `bsim index` SHALL resolve the case root as `deployment` specifies:
explicit root, `BSIM_CASES`, setup record, then `./runs`. Any path written into
the case SHALL be relative to the case.

#### Scenario: A moved case

- **WHEN** a case is copied to another directory and `BSIM_PACK` points at a
  compatible pack
- **THEN** `bin/bsim status` runs without editing the wrapper

#### Scenario: A missing pack

- **WHEN** no `BSIM_PACK`, `bsim` on `PATH`, or repository fallback resolves
- **THEN** `bin/bsim` exits non-zero and names the install/`BSIM_PACK` action

#### Scenario: A configured data root

- **WHEN** `BSIM_CASES` names a directory with two cases and no positional root
  is given
- **THEN** `bsim list` reports those two cases

#### Scenario: No absolute path

- **WHEN** a case is initialized and advanced
- **THEN** no file under the case contains the creating machine's absolute path

### Requirement: The H0 question is the cover question

`bsim init` SHALL seed `RUN.md` with the submitted question or a pending placeholder. Only a `frame_run confirm` at `intake` SHALL record the exact decision question. `CURRENT.md` and `bsim list` SHALL read `RUN.md` `## Decision question` and SHALL show `(H0 pending)` only while the field is empty, a placeholder, or unconfirmed.

#### Scenario: Before H0

- **WHEN** a fresh case is listed
- **THEN** its question is `(H0 pending)`

#### Scenario: A submitted question before H0

- **WHEN** `bsim init` receives a proposed question but no `frame_run confirm` exists
- **THEN** `CURRENT.md` and `bsim list` still show `(H0 pending)`

#### Scenario: After H0

- **WHEN** H0 confirms the exact question in `RUN.md`
- **THEN** `CURRENT.md` and `bsim list` show that question
