# Spec Delta

## ADDED Requirements

### Requirement: The setup record is a per-profile registry

`$DSH_HOME/bizsim/setup.json` SHALL store one record per profile under a
`schema: 2` registry (`profiles: {<name>: record}`). `bsim setup` and `bsim
doctor` SHALL read and write only the selected profile's entry. A schema-1
record SHALL remain readable when its `profile` matches; a setup or clean write
SHALL upgrade the file to schema 2 and keep every existing entry. `bsim doctor`
SHALL report a missing entry for the selected profile rather than using another
profile's record.

#### Scenario: Two profiles in one home

- **WHEN** setup runs for `bizsim` and then for `bizsim-dev` in the same home
- **THEN** the registry holds both entries and neither overwrites the other

#### Scenario: A legacy record

- **WHEN** a schema-1 record names `bizsim` and doctor selects `bizsim`
- **THEN** doctor reads it and the next setup writes a schema-2 registry

#### Scenario: Another profile's record

- **WHEN** a schema-1 record names `bizsim` and doctor selects `bizsim-dev`
- **THEN** doctor reports the legacy record as belonging to a different profile

#### Scenario: Clean one profile

- **WHEN** `bsim clean --home <home> --profile bizsim --yes` runs
- **THEN** the `bizsim` entry is removed and `bizsim-dev` remains
