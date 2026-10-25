# Spec Delta

## ADDED Requirements

### Requirement: Setup can install a release tarball

`bsim setup --from-tarball <tgz>` SHALL validate that the file exists, install
`file:<absolute tgz>`, compute and record the installed pack identity in
`setup.json`, and remain verifiable with `bsim doctor`. It SHALL refuse
`--from-tarball` together with `--link`, and SHALL refuse a missing or non-file
tarball before writing.

#### Scenario: A clean tarball setup

- **WHEN** `bsim setup --from-tarball ./dsh-bizsim-pack-0.1.0.tgz` runs in a
  temporary home
- **THEN** the profile contains the installed pack, `setup.json#pack` names the
  installed version/digest, and `bsim doctor` passes

#### Scenario: Missing tarball

- **WHEN** the named tarball does not exist
- **THEN** setup exits non-zero before creating the profile

#### Scenario: Link conflict

- **WHEN** `--from-tarball` and `--link` are both passed
- **THEN** setup exits non-zero and names the conflict

#### Scenario: Existing source-directory setup

- **WHEN** `bsim setup` runs without `--from-tarball`
- **THEN** the existing `file:<packRoot>` behavior is unchanged
