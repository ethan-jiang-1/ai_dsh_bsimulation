# Spec Delta — deployment

## ADDED Requirements

### Requirement: Doctor reports the recorded mode and confinement

`bsim doctor` SHALL report the deployment's recorded `profileMode`, and SHALL
carry a warning (not an error) when a `shared` profile is not workspace-confined.
A missing record SHALL pass with a note.

#### Scenario: The recorded mode

- **WHEN** the setup record carries `profileMode`
- **THEN** a `mode` check names it

#### Scenario: A shared profile without confinement

- **WHEN** `profileMode` is `shared` and `workspaceConfined` is not true
- **THEN** a `confinement` check carries `level: warning` and names the risk

#### Scenario: A dedicated profile

- **WHEN** the profile is dedicated (or its mode is not recorded)
- **THEN** the confinement check passes and no warning is printed
