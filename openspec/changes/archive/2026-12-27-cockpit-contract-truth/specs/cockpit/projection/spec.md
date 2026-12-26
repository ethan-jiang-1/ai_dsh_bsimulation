# Spec Delta

## MODIFIED Requirements

### Requirement: Single host projection store stays read-only and race-safe

The `/bizsim/*` read routes SHALL be read-only (`405` on other verbs), accept only absolute local run bundles or workspaces on `run`, degrade unreadable `runs` batches per row, and keep unbound sessions empty without polling after unsubscribe. `/bizsim/projection` and `/bizsim/final` SHALL also serve validated, redacted bundled `?specimen=<id>` runs without listing them in `Cases`. `detail` SHALL be `process`, `studio`, or absent; any other value SHALL answer `400 {code: 'invalid-detail'}`.

#### Scenario: Empty session, unrelated single run, unsubscribe, and file-change invalidation

- **WHEN** a session has no bound case (even in a single-run workspace), subscribers unsubscribe, or workspace files change
- **THEN** unbound sessions project empty (not an error or unrelated run), late responses do not rearm polling after unsubscribe, and workspace file events invalidate cached projections cleanly

#### Scenario: Read routes accept local run bundles outside the registry and reject non-run paths

- **WHEN** `/bizsim/projection` or `/bizsim/final` receives an unregistered local `isRunDir` bundle versus a relative path or a plain local directory missing `RUN_RECORD.md` or `state.json`
- **THEN** the unregistered valid run bundle reads read-only (`200`), while relative paths and non-bundle directories are refused with `404` (`not-a-run`)

#### Scenario: Relative and workspace-shaped run values

- **WHEN** `run` is relative (including a `..`-shaped value that resolves to a real run), or absolute and points at a workspace with one linked run
- **THEN** the relative value answers `404 {code: 'not-a-run'}`, and the workspace-shaped value answers the single run's projection

#### Scenario: One unreadable workspace in a cases batch

- **WHEN** one of several posted workspaces has an unreadable `runs` directory
- **THEN** the route answers `200` with every readable workspace's rows plus one row whose `error` is `runs directory is unreadable`, and no errno is used as a `code`

#### Scenario: Bundled specimen serves validated read-only projections and refuses escapes

- **WHEN** `/bizsim/projection?specimen=cafe-payback` (including `detail=studio`/`process`) or `/bizsim/final?specimen=cafe-payback` is requested versus traversal, symlink, tampered, non-null `session_id`, missing, or combined `specimen` + `run`/`session` queries
- **THEN** valid specimens return `200` with `run.path` redacted to `specimen:cafe-payback`, `specimen: { id: 'cafe-payback', readonly: true }`, and `pack_compat.status === 'matched'`; invalid/combined/symlinked/tampered specimens return `400` (`invalid-specimen` / `symlink-specimen`), missing slugs return `404` (`specimen-not-found`), non-GET verbs return `405`, and `/bizsim/cases` never lists bundled specimens

#### Scenario: An unknown detail value is refused

- **WHEN** `GET /bizsim/projection?detail=bogus` names a `detail` value other than absent, `process`, or `studio`
- **THEN** the route answers `400` with `{code: 'invalid-detail'}` and builds no projection, while absent, `process`, and `studio` detail keep their documented responses

### Requirement: Run settings validate, serialize, persist per workspace, and resolve to posture

Workspace run settings SHALL persist in one `_run-settings.json` file per workspace, validate POST payloads before normalizing (refusing unknown enums without mutating disk), reject symlinks or non-object JSON as `settings-unreadable`, serialize concurrent read-modify-write updates under a workspace-level lock (delayed locale writes cannot overwrite later user saves), preserve locale, and resolve every option to one canonical posture vocabulary surfaced in the Composer pace entry.

#### Scenario: Strict POST validation, symlink/non-object refusal, and serialized saves

- **WHEN** a settings POST carries an unknown enum, `_run-settings.json` is a symlink/`null`/array, or a delayed locale write races a later user save
- **THEN** invalid POSTs and symlinks/non-objects fail closed leaving disk unchanged, and serialized writes preserve the later user save

#### Scenario: Concurrent settings writers do not lose updates

- **WHEN** two writers read and merge the same workspace settings before either commits
- **THEN** each read-modify-write runs under the same workspace-level lock beside `_run-settings.json`, so the final file contains both updates instead of one writer's stale snapshot

#### Scenario: The settings lock is per workspace, not per run

- **WHEN** one writer holds the workspace settings lock while another holds a run lock
- **THEN** the workspace settings write proceeds independently of the run lock and a run write is not blocked by the settings lock

## ADDED Requirements

### Requirement: Cockpit client JSON responses are narrowed at the wire boundary

The Cockpit client SHALL narrow every HTTP JSON response through one zero-dependency runtime guard before using it as a typed payload. A JSON body that is not an object, or that lacks the top-level shape its endpoint requires, SHALL fail closed through the existing request error path and MUST NOT store or render a partially typed payload.

#### Scenario: Well-formed responses still reach the client

- **WHEN** the projection, process detail, studio detail, run-settings, cases, workspace, workspace activation, create-case, accept-pack, or intake responses carry their documented JSON
- **THEN** the client narrows and uses them exactly as before, with no field loss

#### Scenario: A malformed JSON shape fails through the existing error path

- **WHEN** a response JSON body is `null`, an array, or an object missing the endpoint's required top-level shape (for example a projection with neither `run` nor `code`, a process detail without `phases`, or a studio detail without `basis`)
- **THEN** the request rejects into that surface's existing error state, no partially typed payload is stored or rendered, and no unhandled rejection escapes
