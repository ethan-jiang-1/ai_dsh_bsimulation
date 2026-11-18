## MODIFIED Requirements

### Requirement: The cockpit has a cases home

The cockpit SHALL list project workspaces and the runs inside each, read through the
host projection only. It SHALL treat a run directory as a run, never as a project
workspace, and SHALL NOT scan a runs root in the browser. Each run is identified by its
path; only the opened run is busy, and the current row is the session's bound run. A
workspace-list revision SHALL refetch the rows even when the path set is unchanged, and a
failed refresh SHALL keep the last good rows and name the failure.

#### Scenario: Cases list

- **WHEN** a registered project workspace holds two runs, and the registry also
  holds a row whose path is a run
- **THEN** the home lists the project and both runs with their phase and question,
  and does not treat the run row as a project

#### Scenario: Open a case

- **WHEN** the manager opens a run
- **THEN** the client creates a session on that project workspace, calls
  `POST /bizsim/session/enter`, and the projection reads that run

#### Scenario: Two runs in one workspace

- **WHEN** a project workspace holds two runs
- **THEN** the Cases home renders two distinct cards, opening one marks only that
  run busy, and each card carries its own run path

#### Scenario: The current run

- **WHEN** the session is bound to one of the workspace's runs
- **THEN** that run is marked current and sorted first; the project workspace path
  alone does not mark another run current

#### Scenario: No root scan

- **WHEN** no project workspace is known
- **THEN** the home shows the picker and reads no directory

#### Scenario: A list revision

- **WHEN** the workspace list notifies with the same paths and a changed run phase
- **THEN** the cases rows are fetched again and the new phase renders

#### Scenario: A failed refresh

- **WHEN** a refresh answers 500 after a row was shown
- **THEN** the row stays on the page and the failure is named with a retry

### Requirement: Run settings persist as one workspace file

The page SHALL read/write `<workspace>/runs/_run-settings.json` via
`GET/POST /bizsim/run-settings`; the route SHALL validate the workspace and write
only it. A `POST` SHALL require a plain `settings` object; a missing or
non-object payload SHALL be refused without changing the file, and a failed
write SHALL leave the previous file and no temporary file. Labels SHALL exist in both
locales; no CJK outside `zh`. The file MAY carry `locale` (`zh`|`en`);
no page control, and no save may drop it. A failed save SHALL NOT starve a pending
interface-locale handoff, and a read that a save superseded SHALL NOT apply.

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
