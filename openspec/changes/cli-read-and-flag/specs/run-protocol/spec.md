## ADDED Requirements

### Requirement: A CLI command refuses a malformed flag or a wrong-kind artifact by name

`bsim index` SHALL refuse an `INDEX.md` that is not a regular file, naming the path and the kind, and `bsim trace` SHALL refuse a `--tail` that is not a small positive integer (the renderer treats it as a count), naming the flag.

#### Scenario: INDEX.md is a directory

- **WHEN** `runs/INDEX.md` is a directory
- **THEN** `bsim index` exits non-zero with `INDEX.md is a directory, not a file`

#### Scenario: A non-numeric tail

- **WHEN** `bsim trace --tail abc`
- **THEN** the command exits 2 naming `--tail`
