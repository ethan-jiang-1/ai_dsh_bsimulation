# Spec Delta — cockpit

## ADDED Requirements

### Requirement: The composer settings entry names the current pace

The composer entry SHALL render `<settings entry> · <pace>` from the same
workspace run-settings state the page writes, in the active locale, without a
page refresh. The five pace values SHALL resolve from the dictionary. While
loading, after a read failure, after a save failure, or with no workspace, the
entry SHALL NOT claim a pace; it SHALL render a deterministic fallback.

#### Scenario: The default entry names auto

- **WHEN** no settings file exists and the entry has loaded
- **THEN** it reads `设置 · 自动` in zh and `Settings · Auto` in en

#### Scenario: A saved pace follows

- **WHEN** the human saves `fast` on the right-sidebar page
- **THEN** the entry reads `设置 · 快` (zh) or `Settings · Fast` (en) without a
  refresh or a remount

#### Scenario: Every pace resolves

- **WHEN** the pace is `auto`, `fast`, `medium`, `slow`, or `custom`
- **THEN** the entry's pace word resolves from the active dictionary and no raw
  token or hard-coded CJK text is rendered

#### Scenario: A stale value is not claimed

- **WHEN** the settings read fails, the last save failed, or there is no
  workspace
- **THEN** the entry shows its deterministic fallback instead of a pace

#### Scenario: The H0 source is untouched

- **WHEN** the entry renders a label
- **THEN** it writes no file, and the `start` skill still reads
  `runs/_run-settings.json` for the pace
