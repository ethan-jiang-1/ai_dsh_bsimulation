# Spec Delta — deployment

## ADDED Requirements

### Requirement: The setup registry preserves every profile record

`bsim setup` SHALL store a profile record as an own entry of the schema-2
registry for every profile name the writer accepts, including names that collide
with `Object.prototype` keys. Reading the registry SHALL return that record, and
removing it SHALL remove only that entry. When `setup.json` exists but holds
zero profile records, `bsim doctor` SHALL fail the `setup-record` check; a
registry that holds another profile SHALL keep the existing unselected-profile
warning.

#### Scenario: A prototype-key profile

- **WHEN** `bsim setup --profile __proto__` records an installed deployment
- **THEN** `$DSH_HOME/bizsim/setup.json` holds that profile's record and doctor
  reads it as the selected deployment

#### Scenario: Removing a prototype-key record

- **WHEN** `removeSetup` runs for a prototype-key profile that the registry holds
- **THEN** only that record is deleted and the other records remain

#### Scenario: An empty registry

- **WHEN** `setup.json` exists with `schema: 2` and `profiles: {}`
- **THEN** doctor exits non-zero with `FAIL setup-record` instead of PASS
