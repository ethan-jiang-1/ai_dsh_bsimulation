# Spec Delta — deployment

## ADDED Requirements

### Requirement: Setup verifies the recorded CLI exists

`bsim setup` SHALL require `<profile>/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs`
to resolve to a regular file before it writes the deployment record. A missing
path or a directory at that path SHALL fail setup with the path named, and setup
SHALL NOT write the record. A normal layer with a `cli.mjs` file SHALL record
the same fields as before, and `bsim doctor` SHALL keep its read-only
`pack-cli` check for a deployment that breaks after setup.

#### Scenario: A pack layer without the CLI

- **WHEN** the profile selects `dsh-bizsim-pack` and carries an installed
  manifest, but `scripts/bsim/cli.mjs` is missing
- **THEN** setup exits non-zero, names that path, and writes no setup record

#### Scenario: A directory at the CLI path

- **WHEN** `scripts/bsim/cli.mjs` is a directory
- **THEN** setup exits non-zero before writing and names the path

#### Scenario: A normal layer

- **WHEN** `scripts/bsim/cli.mjs` is a regular file
- **THEN** setup writes the record and doctor passes `pack-cli`
