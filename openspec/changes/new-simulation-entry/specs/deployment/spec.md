## ADDED Requirements

### Requirement: The new-case route writes only under the configured case root

`POST /bizsim/cases/new` SHALL resolve the case root from the setup record or `BSIM_CASES`, SHALL reject a missing root, an invalid or occupied slug, and a BP over the size bound, and SHALL leave no partial case directory on failure. It SHALL write `input/BP.md`, run `bsim init`, and return `{ casePath, runId }`.

#### Scenario: A valid create

- **WHEN** the root exists, the slug is free, and the BP is under the bound
- **THEN** the directory contains `state.json`, `RUN_RECORD.md`, and `input/BP.md`

#### Scenario: A taken slug

- **WHEN** `case-<slug>` already exists
- **THEN** the route rejects and does not modify the existing directory

#### Scenario: A missing root

- **WHEN** no setup record or `BSIM_CASES` resolves
- **THEN** the route rejects with an actionable message and writes nothing
