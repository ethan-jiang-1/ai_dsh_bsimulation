# Spec Delta — decision-brief

## ADDED Requirements

### Requirement: The brief writer commits all documents or none

`bsim brief --write` SHALL preflight its targets — `assessment/ASSESSMENT.md`,
`deliverables/FINAL.md` when present, and `assessment/DECISION.json` — as
existing regular files with no symlinked component inside the case and with
write access. It SHALL write them through staged temporary files and commit the
documents together with the new `brief_digest`. A failed preflight or commit
SHALL leave ASSESSMENT, FINAL, and DECISION.json byte-identical.

#### Scenario: A read-only FINAL

- **WHEN** `deliverables/FINAL.md` is read-only and the brief would change the
  assessment region
- **THEN** `--write` exits non-zero and ASSESSMENT and DECISION.json are
  unchanged

#### Scenario: A symlinked target

- **WHEN** ASSESSMENT, FINAL, DECISION.json, or a parent directory inside the
  case is a symlink
- **THEN** `--write` refuses before writing and names the path

#### Scenario: A normal write

- **WHEN** all targets are regular, writable files
- **THEN** the region and the digest are updated and no temporary file remains
