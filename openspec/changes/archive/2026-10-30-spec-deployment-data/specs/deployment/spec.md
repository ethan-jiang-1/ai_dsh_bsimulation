## MODIFIED Requirements

### Requirement: Setup creates an isolated home and web profile

`bsim setup` SHALL resolve the home through the precedence owned by *Setup resolves the host home and validates data roots*, refuse a home resolving to the user's `~/.dsh` unless `--allow-global` is passed, create a `web` profile if absent, install the pack there, choose a case root outside the pack root, write `setup.json` under the home, and print the start command. It SHALL NOT start a server, bind a port, write the pack tree, or copy provider credentials.

#### Scenario: A copied pack

- **WHEN** `bsim setup --home /tmp/home --profile bizsim --data /tmp/cases`
  runs from a copied pack with `dsh` available
- **THEN** it creates the profile, installs the pack, writes `setup.json`, and
  prints a start command; the pack directory is unchanged

#### Scenario: Global home

- **WHEN** the resolved home is the user's `~/.dsh` and `--allow-global` is
  absent
- **THEN** setup exits non-zero before writing and names the condition

#### Scenario: Data root inside the pack

- **WHEN** `--data` resolves inside the pack root
- **THEN** setup exits non-zero and names the code/data separation rule

#### Scenario: Existing profile

- **WHEN** the profile exists with other bundles
- **THEN** setup adds the pack without resetting the profile and reports the
  existing bundle list

### Requirement: Case data stays outside the pack

The standalone layout SHALL place the case root outside the pack root. Setup SHALL record the chosen root in `setup.json` and SHALL refuse a root inside the pack. Reinstalling or removing the pack SHALL NOT delete a case.

#### Scenario: Setup default

- **WHEN** setup runs without `--data`
- **THEN** the case root is `<home>/../BizSim/cases`, outside the pack

#### Scenario: Environment override

- **WHEN** `BSIM_CASES` names a directory and no positional root is given
- **THEN** `bsim list` reports cases under that directory

#### Scenario: Pack reinstall

- **WHEN** the pack is removed and reinstalled in the profile
- **THEN** the configured case root and its cases still exist

### Requirement: Setup can install a release tarball

`bsim setup --from-tarball <tgz>` SHALL validate that the file exists, install
`file:<absolute tgz>`, compute and record the installed pack identity in
`setup.json`, and remain verifiable with `bsim doctor`. It SHALL refuse
`--from-tarball` together with `--link`, and SHALL refuse a missing or non-file
tarball before writing.

#### Scenario: A clean tarball setup

- **WHEN** `bsim setup --from-tarball ./dsh-bizsim-pack-<version>.tgz` runs in a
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
