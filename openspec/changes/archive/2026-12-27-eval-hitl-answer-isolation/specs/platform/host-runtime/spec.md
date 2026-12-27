## ADDED Requirements

### Requirement: Host-only H0 answer file is explicit and fail-closed

The `bizsim-hitl-answerer` host row SHALL accept an optional `headlessAnswerFile` string in its validated `Config`. The value SHALL be an absolute host path, SHALL stay outside the active run, and SHALL be used only for H0 intake/framed headless answers; an invalid path or later-phase request SHALL fail closed. The file format SHALL remain the schema-1 operator answer batch. Setting the option SHALL not make the file model-visible or change the default run-scoped `human/ANSWERS.json` behavior.

#### Scenario: Valid host-only answer file is accepted and an inside-run path is refused

- **WHEN** the host Config receives an absolute `headlessAnswerFile` outside the run with a schema-1 operator batch, versus a path inside the run or a later-phase request
- **THEN** the outside-run H0 request resolves the matching batch and the inside-run or later-phase request fails closed
