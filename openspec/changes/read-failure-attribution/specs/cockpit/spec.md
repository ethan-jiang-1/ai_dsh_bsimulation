# Spec Delta — cockpit

## MODIFIED Requirements

### Requirement: Run settings persist as one workspace file

The page SHALL read/write `<workspace>/runs/_run-settings.json` through
`GET/POST /bizsim/run-settings`, and the route SHALL validate the workspace. A `POST`
requires a plain `settings` object; a bad payload or a failed write leaves the previous
file. Labels exist in both locales; no CJK outside `zh`. The file MAY carry `locale`; no
save may drop it. A failed save SHALL NOT starve a pending locale handoff, and a read a
save superseded SHALL NOT apply.

#### Scenario: Both locales carry the copy

- **WHEN** the locale is `zh` or `en`
- **THEN** every page label resolves from that dictionary and key parity holds

#### Scenario: The file stays in the run set

- **WHEN** the page saves a value
- **THEN** only `<workspace>/runs/_run-settings.json` changes; no run file is
  touched

#### Scenario: A malformed payload changes nothing

- **WHEN** a POST omits `settings`, or sends `null`, an array, or a scalar
- **THEN** the route answers 400 with a readable code, and the previous file
  bytes and directory listing are unchanged

#### Scenario: A failed write leaves no residue

- **WHEN** the atomic rename cannot complete (for example the target path is
  occupied by a directory)
- **THEN** the route answers 400, the previous file is unchanged, and no `.tmp`
  file remains in `runs/`

#### Scenario: The client records the interface locale

- **WHEN** the active interface locale is `en` and the stored file has no
  `locale` (or `zh`)
- **THEN** the client writes `locale: en` through the settings route, with no
  language control on the page

#### Scenario: A settings save preserves the locale

- **WHEN** a POST writes the three groups and omits `locale`
- **THEN** the stored `locale` is unchanged

#### Scenario: A failed save with a pending locale

- **WHEN** a pace save is in flight, the interface locale changes, and the save fails
- **THEN** the locale handoff is still attempted and writes the active locale

#### Scenario: A read superseded by a save

- **WHEN** a settings read is in flight and a save completes before it
- **THEN** the read's outcome does not replace the saved form

#### Scenario: An unreadable file is a read failure

- **WHEN** the file exists but cannot be read or parsed
- **THEN** the `GET` answers a read failure with a code, the file bytes are
  unchanged, and no automatic write replaces it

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

#### Scenario: A read failure at page load

- **WHEN** the first settings read fails and the entry has no prior snapshot
- **THEN** it renders the unread fallback, never a pace

### Requirement: An unreadable brief is named as unreadable

When `assessment/DECISION.json` exists but cannot be parsed, or parses to a value
that is not a brief object, the projection SHALL return `not_ready` with `brief:
null` and `errors[]`, and readiness SHALL carry `completeness: unreadable:brief`
with a `why` that names the read/parse failure, distinct from the absent-file
why. The Brief SHALL render the read failure, not instruct the user to write a
file that exists.

#### Scenario: A truncated brief

- **WHEN** `assessment/DECISION.json` is truncated
- **THEN** readiness is `unreadable:brief`, the `why` names the parse failure, and the Brief shows the read failure

#### Scenario: A non-object brief

- **WHEN** the JSON parses to `null`, an array, or a scalar
- **THEN** readiness is `unreadable:brief`, the `why` names the required JSON
  object, and the Brief shows the read failure

#### Scenario: An absent brief

- **WHEN** `assessment/DECISION.json` does not exist
- **THEN** readiness stays `missing:brief` with the `not written` why

#### Scenario: A field-invalid brief

- **WHEN** the JSON parses but a required field is invalid
- **THEN** the existing field-level `missing`/`errors` path is used, not the unreadable branch
