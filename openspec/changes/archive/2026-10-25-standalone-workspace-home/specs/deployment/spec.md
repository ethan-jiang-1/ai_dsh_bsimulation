# Spec Delta

## ADDED Requirements

### Requirement: Setup confines the first-use workspace to the standalone home

`bsim setup` SHALL ensure the profile's `workspace-controller` row sets
`documentsDirectory` to `<home>/workspace-documents` when the profile patch does
not already name that row, create the directory, and record
`workspaceDocuments` in `setup.json`. `bsim doctor` SHALL check the recorded
directory is writable. The row SHALL quote the path and SHALL NOT override a
user-authored `workspace-controller` row.

#### Scenario: A fresh setup

- **WHEN** `bsim setup --home <home>` creates a web profile
- **THEN** the profile patch has a `workspace-controller` row with
  `documentsDirectory` under `<home>`, the directory exists, and
  `setup.json#workspaceDocuments` names it

#### Scenario: An existing user row

- **WHEN** the profile patch already has a `workspace-controller` row
- **THEN** setup leaves it unchanged and reports that it did not add another

#### Scenario: Doctor checks the documents root

- **WHEN** the recorded workspace-documents directory is missing or not
  writable
- **THEN** `bsim doctor` exits non-zero and names the path

#### Scenario: The first-use path

- **WHEN** DSH initializes its first-use workspace for this profile
- **THEN** it resolves under the home's workspace-documents directory, not the
  OS Documents directory
