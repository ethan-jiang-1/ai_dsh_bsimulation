# Spec Delta

## ADDED Requirements

### Requirement: Export writes a verifiable case package

`bsim export <case> [--out <file>] [--no-history] [--force] [--json]` SHALL
write one USTAR tar whose first entry is a schema-1 `manifest.json`. The
manifest SHALL name the case run id/schema/type, the pack identity and digests,
and every included file's relative path, bytes, and SHA-256. The export SHALL
exclude `.bsim.lock`, `*.tmp`, `*.tar`, `*.tgz`, `.git/`, `node_modules/`, and
(with `--no-history`) `history/`, and SHALL NOT include a DSH session log.

#### Scenario: A default export

- **WHEN** `bsim export <case>` runs on a case with FINAL, a receipt, and a history iteration
- **THEN** the tar contains `manifest.json` first, the receipt, and the history files, and every manifest hash matches

#### Scenario: A lean export

- **WHEN** `--no-history` is passed
- **THEN** the history entries are absent and the manifest files list matches the tar

#### Scenario: An unsafe output

- **WHEN** `--out` points inside the case or an existing file without `--force`
- **THEN** the command fails and leaves the case unchanged

#### Scenario: A symlink in the case

- **WHEN** the case contains a symlink
- **THEN** export refuses it instead of packaging an escaping path

### Requirement: Import verifies a package and creates a new case

`bsim import <archive.tar> <new-dir>` SHALL read the manifest, reject an
absolute or `..` path, verify every file's bytes and SHA-256, require
`state.json` and `RUN_RECORD.md`, and create the case in a staging directory
before the final rename. It SHALL refuse a missing or non-empty target and SHALL
NOT overwrite an existing case.

#### Scenario: A roundtrip

- **WHEN** a case is exported and imported into a new directory
- **THEN** `bsim status` reads the new case, the source is unchanged, and the manifest files are present

#### Scenario: A hash mismatch

- **WHEN** an archive file's bytes do not match the manifest
- **THEN** import fails, writes no case, and names the file

#### Scenario: A traversal path

- **WHEN** an archive entry is `../escape` or an absolute path
- **THEN** import rejects it before writing outside the target

#### Scenario: An existing target

- **WHEN** the target directory is non-empty
- **THEN** import fails and leaves the target untouched
