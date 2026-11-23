## ADDED Requirements

### Requirement: Cockpit cases reader refuses unreadable runs directories consistently with bsim list

`readCases` and `POST /bizsim/cases` SHALL propagate unreadable-directory errors (`EACCES`) from `readRunSetEntries(runsDir)` and return an HTTP `400` refusal rather than collapsing the workspace into `{ isWorkspace: false, runs: [] }`.

#### Scenario: Workspace runs/ with 000 permissions is refused by readCases and /bizsim/cases

- **WHEN** a workspace has an existing `runs/` directory with `chmod 000` (`EACCES`)
- **THEN** `readCases([ws])` throws `EACCES` and `POST /bizsim/cases` returns HTTP `400`, matching `bsim list`
