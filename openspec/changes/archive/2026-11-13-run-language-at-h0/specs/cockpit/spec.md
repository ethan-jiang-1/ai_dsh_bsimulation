# Spec Delta — cockpit

## MODIFIED Requirements

### Requirement: Run settings persist as one workspace file

The page SHALL read and write `<workspace>/runs/_run-settings.json` through
`GET/POST /bizsim/run-settings`; the route SHALL validate the workspace and write
only that file. Every label SHALL exist in both `zh` and `en`, with no CJK
literal outside the `zh` dictionary. The same file SHALL carry an optional
`locale` field (`zh` | `en`), the interface locale the client last observed. The
page SHALL NOT expose a language control; the client SHALL record `locale`
through the same route when the active interface locale differs from the stored
one, and a settings save that omits `locale` SHALL preserve the stored value.

#### Scenario: Both locales carry the copy

- **WHEN** the locale is `zh` or `en`
- **THEN** every page label resolves from that dictionary and key parity holds

#### Scenario: The file stays in the run set

- **WHEN** the page saves a value
- **THEN** only `<workspace>/runs/_run-settings.json` changes; no run file is
  touched

#### Scenario: The client records the interface locale

- **WHEN** the active interface locale is `en` and the stored file has no
  `locale` (or `zh`)
- **THEN** the client writes `locale: en` through the settings route, with no
  language control on the page

#### Scenario: A settings save preserves the locale

- **WHEN** a POST writes the three groups and omits `locale`
- **THEN** the stored `locale` is unchanged
