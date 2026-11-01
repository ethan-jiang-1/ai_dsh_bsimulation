## ADDED Requirements

### Requirement: The run-local resolvers agree on one branch

A run carries two resolvers: the POSIX `bin/bsim` shell wrapper and the
cross-platform `bin/bsim.mjs` that `bin/bsim.cmd` calls. Both SHALL try
`BSIM_PACK`, then `PATH`, then the repository fallback, in that order, and SHALL
report the branch they used (`BSIM_PACK`, `PATH`, `REPO_FALLBACK`) when asked
with `--which`.

#### Scenario: Both resolvers pick PATH

- **WHEN** a run sits inside a tree that also holds `packages/bizsim-pack` and a
  `bsim` is on `PATH`
- **THEN** `./bin/bsim --which` and `node bin/bsim.mjs --which` both name `PATH`
  and the same file

#### Scenario: The repository fallback is last

- **WHEN** nothing is on `PATH` and no `BSIM_PACK` is set, and the run is inside
  such a tree
- **THEN** both resolvers name `REPO_FALLBACK`

#### Scenario: BSIM_PACK wins

- **WHEN** `BSIM_PACK` names a pack directory
- **THEN** both resolvers name `BSIM_PACK` regardless of `PATH`

### Requirement: bsim names the branch it resolved

`bsim --which` SHALL print one line `bsim: branch=<name> cli=<absolute path>`
and exit 0 without reading a run. The pack CLI itself SHALL answer the same line
with `branch=DIRECT` when it is invoked without a resolver.

#### Scenario: A branch is visible

- **WHEN** any resolver or the CLI runs with `--which`
- **THEN** it prints exactly one line naming the branch and the absolute CLI path,
  and exits 0

#### Scenario: Which is not a run command

- **WHEN** `--which` is passed
- **THEN** no run is read, created, or required, and no other command runs
