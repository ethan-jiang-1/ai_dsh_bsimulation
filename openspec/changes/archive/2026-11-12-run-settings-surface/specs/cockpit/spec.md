# Spec Delta

## ADDED Requirements

### Requirement: The run settings page is a right-sidebar page

The client SHALL register a right-sidebar page with three groups: pace
(`auto`, `fast`, `medium`, `slow`, `custom`), evidence and delivery. Each group
SHALL default to `auto`, list its options, and accept a free-text value. The page
SHALL NOT offer a language control. A composer entry SHALL open it in the right
sidebar, not a popup.

#### Scenario: The page opens from the composer

- **WHEN** the human activates the composer settings entry
- **THEN** the right sidebar shows the run-settings page

#### Scenario: Defaults are auto

- **WHEN** no settings file exists
- **THEN** all three groups read `auto`

#### Scenario: A custom value is kept

- **WHEN** the human types a custom pace and saves
- **THEN** the file stores the custom text and the group shows it

#### Scenario: No language control

- **WHEN** the page renders
- **THEN** it offers no language selector

### Requirement: Run settings persist as one workspace file

The page SHALL read and write `<workspace>/runs/_run-settings.json` through
`GET/POST /bizsim/run-settings`; the route SHALL validate the workspace and write
only that file. Every label SHALL exist in both `zh` and `en`, with no CJK
literal outside the `zh` dictionary.

#### Scenario: Both locales carry the copy

- **WHEN** the locale is `zh` or `en`
- **THEN** every page label resolves from that dictionary and key parity holds

#### Scenario: The file stays in the run set

- **WHEN** the page saves a value
- **THEN** only `<workspace>/runs/_run-settings.json` changes; no run file is
  touched
