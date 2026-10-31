# Spec Delta — deployment

## MODIFIED Requirements

### Requirement: Setup creates an isolated home and web profile

`bsim setup` SHALL resolve the home through *Setup resolves the host home and
validates data roots*, refuse the user's `~/.dsh` unless `--allow-global` is
passed, create a `web` profile if absent, install the pack there, record the
workspace resolved by *Setup resolves the default workspace*, write `setup.json`
under the home, and print the start command. `--create` SHALL create a missing
workspace directory; without it a missing workspace SHALL fail. It SHALL NOT
start a server, bind a port, write the pack tree, or copy provider credentials.

#### Scenario: A copied pack

- **WHEN** `bsim setup --home /tmp/home --profile bizsim --workspace /tmp/project`
  runs from a copied pack with `dsh` available
- **THEN** it creates the profile, installs the pack, writes `setup.json`, and
  prints a start command; the pack directory is unchanged

#### Scenario: Global home

- **WHEN** the resolved home is the user's `~/.dsh` and `--allow-global` is
  absent
- **THEN** setup exits non-zero before writing and names the condition

#### Scenario: Data root inside the pack

- **WHEN** `--workspace` resolves inside the pack root
- **THEN** setup exits non-zero and names the code/data separation rule

#### Scenario: Existing profile

- **WHEN** the profile exists with other bundles
- **THEN** setup adds the pack without resetting the profile and reports the
  existing bundle list

### Requirement: Setup resolves the host home and validates data roots

`bsim setup` and `bsim doctor` SHALL resolve the home with DSH's precedence and
normalization: explicit home, `BSIM_HOME`, `DSH_HOME`, then `~/.dsh`; blank
environment values are unset; `~` expands; relative values resolve against the
cwd. Setup SHALL refuse a workspace inside the pack, the profile tree, the
session state, the deployment metadata, the workspace documents, or the home
itself before writing.

#### Scenario: Blank environment

- **WHEN** `DSH_HOME` is empty or whitespace and no `--home`/`BSIM_HOME` is given
- **THEN** the resolved home is `~/.dsh`, and setup refuses it without
  `--allow-global` instead of writing the cwd

#### Scenario: Tilde home

- **WHEN** `DSH_HOME='~/bizsim-home'` is passed
- **THEN** setup and doctor use the expanded OS-home path, not a literal `~`
  directory

#### Scenario: Root inside the profile

- **WHEN** `--workspace` resolves under `<home>/profiles/<profile>/node_modules`
- **THEN** setup exits non-zero and names the profile/data separation rule; no
  profile, pack install, or setup record is written

#### Scenario: Root inside session state

- **WHEN** `--workspace` resolves under `<home>/sessions` or `<home>/bizsim`
- **THEN** setup exits non-zero before writing

### Requirement: The new-case route writes only under the configured case root

`POST /bizsim/cases/new` SHALL require a `workspace` field naming an existing
directory outside the pack, the home, and every DSH-owned root, and SHALL write
only under `<workspace>/runs/`. It SHALL require a non-empty question and a
supported payload, and reject a missing or invalid workspace, an invalid or
occupied slug, an unreadable/empty/oversized BP, or an unsupported run type. It
SHALL claim the target exclusively before initialization and clean up only its
own reservation or staging on failure. It SHALL return `{ casePath, runId }`
only after successful initialization.

#### Scenario: A valid create

- **WHEN** the workspace exists, the slug is free, the question is non-empty, and
  the BP is readable and under the bound
- **THEN** exactly one case is created under `<workspace>/runs/` with
  `state.json`, `RUN_RECORD.md`, `RUN.md`, and `input/BP.md`, and the submitted
  question reaches the protocol initializer

#### Scenario: Concurrent requests use the same slug

- **WHEN** two create requests concurrently reserve the same `case-<slug>` target
- **THEN** exactly one request succeeds and the other fails without deleting or
  changing the successful case

#### Scenario: Initialization fails after reservation

- **WHEN** `bsim init` fails after this request acquired the target reservation
- **THEN** this request removes only its own reservation/staging data and leaves
  no partial case directory

#### Scenario: A taken slug

- **WHEN** `case-<slug>` already exists before the request
- **THEN** the route rejects and does not modify the existing directory

#### Scenario: A missing root

- **WHEN** the request names no workspace or a workspace that does not exist
- **THEN** the route rejects with an actionable message and writes nothing

#### Scenario: Invalid entry payload

- **WHEN** the question is blank, the BP is unreadable/empty/oversized, or the run
  type is unsupported
- **THEN** the route returns an actionable error and writes no case data
