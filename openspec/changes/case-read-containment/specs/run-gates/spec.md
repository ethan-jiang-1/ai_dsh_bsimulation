# Spec Delta — run-gates

## ADDED Requirements

### Requirement: Every case document read is contained

The product SHALL read case documents through one reader that resolves the target
through realpath and asserts it stays below the canonical case root. A target
outside the case SHALL fail with `G17`; a symlink resolving outside SHALL fail
with `G18` and SHALL NOT be followed. A symlink staying inside the case MAY be
read. A missing document SHALL read as missing, not as a containment error.

#### Scenario: A gate read follows a symlink outside the case

- **WHEN** a gate reads a case document whose leaf or parent directory is a
  symlink resolving outside the case root
- **THEN** the gate fails naming `G18` and reads no outside content

#### Scenario: A brief symlink outside the case

- **WHEN** `assessment/DECISION.json` is a symlink to a file outside the case and
  `bsim check --gate brief` runs
- **THEN** the gate fails naming `G18`

#### Scenario: A basis symlink outside the case

- **WHEN** `basis/BASIS.md` is a symlink to a file outside the case and
  `bsim check --gate basis` runs
- **THEN** the gate fails naming `G18`

#### Scenario: A case-internal symlink still reads

- **WHEN** a case document is a symlink whose target stays inside the case root
- **THEN** the read succeeds and the gate behaves as for the regular file

#### Scenario: A relative path outside the case

- **WHEN** a case document names a path whose `..` segments leave the case root
- **THEN** the read fails naming `G17`

#### Scenario: A missing document is not a containment error

- **WHEN** the document does not exist
- **THEN** the reader reports it missing and no containment rule is named
