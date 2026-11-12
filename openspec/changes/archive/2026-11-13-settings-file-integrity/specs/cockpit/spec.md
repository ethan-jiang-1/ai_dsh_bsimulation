# Spec Delta — cockpit

## MODIFIED Requirements

### Requirement: Run settings persist as one workspace file

The page SHALL read and write `<workspace>/runs/_run-settings.json` through
`GET/POST /bizsim/run-settings`; the route SHALL validate the workspace and write
only that file. A `POST` SHALL require `settings` to be a plain object: a
request that omits it, or sends `null`, an array, or a scalar, SHALL be refused
with a readable error and SHALL NOT change the file. A failed write SHALL leave
the previous file unchanged and SHALL NOT leave a temporary file in the run set.
Every label SHALL exist in both `zh` and `en`, with no CJK literal outside the
`zh` dictionary. The file SHALL also carry an optional `locale` (`zh` | `en`),
the interface locale the client last observed: no page control, and no save may
drop it.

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
