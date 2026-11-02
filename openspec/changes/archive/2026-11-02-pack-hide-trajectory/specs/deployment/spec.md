## ADDED Requirements

### Requirement: A dedicated profile hides the host Trajectory tab

`bsim setup` SHALL, for a dedicated profile only, write `- id: ui-trajectory`
with `disabled: true` into the profile patch, keeping any row the profile already
carries. A shared profile SHALL be left with the host default. `bsim uninstall`
SHALL remove that row while its text is unchanged, like the other product rows.

#### Scenario: Dedicated setup disables the tab

- **WHEN** `bsim setup --profile bizsim` completes
- **THEN** `dsh --profile bizsim --dump-config` shows `id: ui-trajectory` with
  `disabled: true`, and the other product rows are unchanged

#### Scenario: A shared profile keeps the host default

- **WHEN** `bsim setup` targets a shared profile
- **THEN** the profile patch gains no `ui-trajectory` row and the host default
  stands

#### Scenario: Uninstall takes the row back

- **WHEN** `bsim uninstall --profile bizsim` runs after a dedicated setup
- **THEN** the `ui-trajectory` row is removed with the others, and a second run
  changes nothing

#### Scenario: A user-edited row is kept

- **WHEN** the user changed that row after setup
- **THEN** uninstall leaves it in place and names it
