## ADDED Requirements

### Requirement: Setup claims a profile only when it is the product's own

`bsim setup` SHALL treat a profile as dedicated only when `--profile-mode
dedicated` is passed, when the profile name is the product default (`bizsim`), or
when that profile's setup record already records dedicated mode. Any other
profile SHALL be shared: setup SHALL NOT append or change `agent-preset-registry`,
`locale`, or `workspace-controller` rows there unless `--confine-workspace` is
passed. An empty profile patch SHALL NOT imply ownership.

#### Scenario: A shipped profile is left alone

- **WHEN** `bsim setup --profile web` runs against a freshly initialized shipped
  `web` profile without `--profile-mode`
- **THEN** the profile patch is byte-identical afterwards, no
  `agent-preset-registry`, `locale`, or `workspace-controller` row is added, and
  `setup.json` records shared mode

#### Scenario: The product profile gets its defaults

- **WHEN** `bsim setup --profile bizsim` runs without `--profile-mode`
- **THEN** the patch gains the dedicated `workspace-controller`,
  `agent-preset-registry`, and `locale` rows and `setup.json` records dedicated

#### Scenario: An explicit mode wins over the name

- **WHEN** `--profile-mode dedicated` is passed with a custom profile name, or
  `--profile-mode shared` is passed with `bizsim`
- **THEN** the requested mode decides, and shared writes no product row

#### Scenario: A recorded mode is stable

- **WHEN** a profile whose setup record already says dedicated is set up again
  without `--profile-mode`
- **THEN** it stays dedicated and setup does not rewrite the existing rows

### Requirement: Uninstall removes the product's profile rows and record

`bsim uninstall --profile <p>` SHALL remove only rows the product writes whose
block text still matches the values setup writes for that home, SHALL leave any
edited or user-owned row in place and name it, SHALL delete that profile's setup
record, and SHALL print the `dsh plugin` removal command. It SHALL NOT delete
workspace, run, or session data and SHALL be idempotent.

#### Scenario: The rows setup wrote are removed

- **WHEN** setup wrote the three dedicated rows and `bsim uninstall --profile
  bizsim` runs
- **THEN** those rows and their setup record are gone, the patch keeps its header
  comments, and the command to remove the package is printed

#### Scenario: An edited row is kept

- **WHEN** the user changed `documentsDirectory` or the default preset after setup
- **THEN** uninstall leaves that row untouched and reports it instead of deleting
  a user-owned value

#### Scenario: Uninstall is idempotent

- **WHEN** `bsim uninstall --profile bizsim` runs twice
- **THEN** the second run exits 0, changes no file, and still prints the removal
  command

#### Scenario: Data survives

- **WHEN** the workspace already holds `runs/case-<slug>/`
- **THEN** uninstall removes no file under the workspace and the run still reads
  after the package is removed
