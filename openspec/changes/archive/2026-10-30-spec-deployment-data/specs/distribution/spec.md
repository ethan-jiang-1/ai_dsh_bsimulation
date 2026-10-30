## REMOVED Requirements

### Requirement: Installation into an existing profile is explicit

## ADDED Requirements

### Requirement: An existing profile installs the pack explicitly

Installing the pack into an existing profile SHALL be explicit: `dsh plugin --profile <p> add file:<tarball>` SHALL install it without a global install, and install, upgrade, and uninstall SHALL be documented. Uninstall SHALL NOT delete a case.

#### Scenario: An existing profile

- **WHEN** the plugin add command runs on a profile with other bundles
- **THEN** only that profile gains the pack and the global home is unchanged

#### Scenario: Uninstall keeps cases

- **WHEN** the pack is removed from the profile
- **THEN** the profile rows disappear and an existing case directory still
  opens read-only with `bsim status`
