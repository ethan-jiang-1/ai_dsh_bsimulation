## MODIFIED Requirements

### Requirement: A command validates its flags and paths before acting

Every registered `bsim` command (and subcommand) SHALL declare its own flag schema
(boolean, valued, or removed) enforced by one shared parser before acting: boolean flags
SHALL NOT consume positionals, valueless valued flags and unknown flags SHALL exit 2
without coercing or side effects, and required positionals SHALL be present. Write targets
SHALL be judged by their own path, refusing symlinks with exit 2 and no filesystem change.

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
