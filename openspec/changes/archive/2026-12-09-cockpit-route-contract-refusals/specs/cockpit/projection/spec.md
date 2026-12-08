# Spec Delta

## ADDED Requirements

### Requirement: Read-route failures are coded, portable refusals

A `/bizsim/*` read route SHALL NOT answer raw parser text, an OS errno name, or
an absolute host path, and SHALL NOT throw to the host's last-resort handler. A
damaged or unreadable artifact SHALL answer a `code` plus a portable
artifact-named message, with the diagnostic text kept in the host log. A corrupt
settings file SHALL be a user-fixable `settings-unreadable` refusal, not a `5xx`.

#### Scenario: A damaged state.json

- **WHEN** `state.json` is corrupt, a directory, or permission-denied
- **THEN** the projection route answers `400 {code: 'state-unreadable'}` with no
  parser/errno text and no absolute path, and the same for `detail=process` and
  `detail=studio`

#### Scenario: An unreadable deliverables directory or settings file

- **WHEN** `deliverables/` cannot be read, or `_run-settings.json` is invalid
  JSON, a symlink, or a non-regular file
- **THEN** `/bizsim/final` answers JSON `400 {code: 'unreadable-final'}` instead
  of an empty `400` from the host, and the settings GET answers
  `400 {code: 'settings-unreadable'}` with a workspace-relative artifact name

### Requirement: Session enter reports the effect it achieved

`POST /bizsim/session/enter` SHALL answer a coded refusal for `mode=reset` when
the session has no live agent (the same `no live agent` reason `mode=bind` and
`mode=view` already give), and SHALL NOT answer `200` for a reset that did not
move the session.

#### Scenario: A reset against a dormant session

- **WHEN** `mode=reset` names a session with no live agent
- **THEN** the route answers `400` with the `no live agent` reason and does not
  claim the workspace was applied

### Requirement: Intake import answers metadata, not document bodies

The intake import route SHALL answer bounded conversion metadata for each file
(path/format/status/bytes/sha256/raw/extracted) and SHALL NOT return or persist
the converted document text: the text already lives in `extracted/*.md` and
`BP.md`.

#### Scenario: A directory import

- **WHEN** a folder is imported
- **THEN** `files[]` in the `201` response and in `manifest.json` carry no
  `markdown` key, and `extracted/*.md` keeps the full text

## MODIFIED Requirements

### Requirement: Single host projection store stays read-only and race-safe

The `/bizsim/*` read routes SHALL be read-only: a non-served verb answers
`405 method-not-allowed`, and `run` accepts only a local absolute run bundle or
workspace (a relative or non-bundle value is `not-a-run`). A workspace-shaped
`run` resolves its single run, including one bound to another session; the
`cases` route names a run set and degrades an unreadable `runs` directory into
its own row. Unbound sessions read empty and stop polling on unsubscribe.

#### Scenario: Empty session, unrelated single run, unsubscribe, and file-change invalidation

- **WHEN** a session has no bound case (even in a single-run workspace), subscribers unsubscribe, or workspace files change
- **THEN** unbound sessions project empty (not an error or unrelated run), late responses do not rearm polling after unsubscribe, and workspace file events invalidate cached projections cleanly

#### Scenario: Read routes accept local run bundles outside the registry and reject non-run paths

- **WHEN** `/bizsim/projection` or `/bizsim/final` receives an unregistered local `isRunDir` bundle versus a relative path or a plain local directory missing `RUN_RECORD.md` or `state.json`
- **THEN** the unregistered valid run bundle reads read-only (`200`), while relative paths and non-bundle directories are refused with `404` (`not-a-run`)

#### Scenario: Relative and workspace-shaped run values

- **WHEN** `run` is relative (including a `..`-shaped value that resolves to a
  real run), or absolute and points at a workspace with one linked run
- **THEN** the relative value answers `404 {code: 'not-a-run'}`, and the
  workspace-shaped value answers the single run's projection

#### Scenario: One unreadable workspace in a cases batch

- **WHEN** one of several posted workspaces has an unreadable `runs` directory
- **THEN** the route answers `200` with every readable workspace's rows plus one
  row whose `error` is `runs directory is unreadable`, and no errno is used as a
  `code`
