## MODIFIED Requirements

### Requirement: A command validates its flags and paths before acting

Every registered `bsim` command (and subcommand) SHALL declare its own flag schema
(boolean, valued, or removed) enforced by one shared parser before the handler writes or
deletes: no global boolean-flag list SHALL drift from command definitions, a boolean flag
SHALL NOT consume the next positional, a valued flag passed without a value SHALL fail
with exit 2 rather than coerce to `1` or `"true"` or fall back silently, an unknown flag
SHALL fail with exit 2, and a required positional SHALL be present. A write target SHALL
be judged by its own path, not by a symlink's resolution; a symlink target SHALL be
refused. A refusal SHALL exit 2 and leave the filesystem unchanged.

#### Scenario: A boolean flag before a positional

- **WHEN** `bsim adopt --move <caseDir> --workspace <project>` or `bsim trace --events <runDir>` runs
- **THEN** the positional path is preserved and the boolean flag is true

#### Scenario: A valueless valued flag on any registered command

- **WHEN** any command that declares a valued flag (such as `start --port`, `export <run> --out`, `restore <arch> --to`, `doctor --workspace`, `trace <run> --tail`, or `init --workspace`) is invoked with nothing (or another `--flag`) after that flag
- **THEN** it exits 2 naming the missing value and leaves the filesystem unchanged

#### Scenario: A missing positional

- **WHEN** `bsim adopt --workspace <project>` runs without a case directory
- **THEN** it exits 2 naming the missing argument and deletes nothing

#### Scenario: A symlinked write target

- **WHEN** a write target is a symlink that resolves outside the path being written
- **THEN** the command refuses, leaves the outside file unchanged, and does not replace the link
