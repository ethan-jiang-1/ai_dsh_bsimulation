## MODIFIED Requirements

### Requirement: Case lifecycle moves, identity transfers, and external outputs use shared operation skeletons

`archive`, `restore`, `adopt`, `migrate-case`, and `import` SHALL enforce source/target real-directory containment, empty-target `lstat` checks, and rollback via shared `case-ops.mjs` skeletons. `import` and `migrate-case` SHALL strip foreign `session_id` via `transferCaseIdentity`, and `export` and `pack --out` SHALL write atomically outside the case via `withExternalCaseOutput`, refusing a symlinked leaf or target parent.

#### Scenario: adopt refuses a symlinked workspace or runs parent

- **WHEN** `bsim adopt <case> --workspace <dir>` targets a workspace whose `runs` directory or parent resolves through a symlink
- **THEN** `bsim adopt` refuses before creating or copying anything and leaves the source intact

#### Scenario: pack --out and export refuse a symlinked target parent

- **WHEN** `bsim pack --out <linkDir>/out.md` or `bsim export --out <linkDir>/out.tar` targets a path whose immediate parent directory is a symlink
- **THEN** the command refuses without writing through the symlink

#### Scenario: migrate-case and import transfer identity identically

- **WHEN** `bsim migrate-case` or `bsim import` materializes a case carrying a foreign `session_id`
- **THEN** the resulting `state.json` sets `session_id: null` and records `migrated_from` via `transferCaseIdentity`

#### Scenario: import refuses a symlinked workspace parent

- **WHEN** `bsim import <archive> <link-ws>/runs/<case>` targets a `<workspace>` parent directory that is a symlink
- **THEN** `bsim import` refuses before creating any directories or files inside the symlink target
