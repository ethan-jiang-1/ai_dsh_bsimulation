## MODIFIED Requirements

### Requirement: Single host projection store stays read-only and race-safe

The `/bizsim/*` read routes SHALL be read-only (`405` on non-served verbs), accept only local absolute run bundles or workspaces on `run`, degrade unreadable `runs` batches per row, and keep unbound sessions empty without polling after unsubscribe. Existing `/bizsim/projection` and `/bizsim/final` routes SHALL also serve validated, redacted bundled `?specimen=<id>` runs read-only without listing them in `Cases`.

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

### Requirement: Studio projection serves bounded read-only visuals with readable labels

`/bizsim/projection` SHALL stay bounded and read-only while exposing `run.question` and `run.phase`, and `detail=studio` SHALL return bounded decision visuals with readable labels on Basis items, `model.derived` metrics, optional validated `model.drivers` lever bounds, Markdown-stripped scenario names, and `sources[].readiness` preserved for the client.

#### Scenario: Studio projection bounds payload and cleans basis/scenario labels

- **WHEN** `detail=studio` builds visuals for a case whose Basis items lack explicit labels or whose scenario names contain Markdown formatting
- **THEN** bounded visuals are returned alongside readable fallback labels with Markdown syntax stripped

#### Scenario: Projection exposes question and phase while studio cleans derived-metric labels

- **WHEN** `/bizsim/projection` reads a run bundle and `detail=studio` builds visuals for a case whose `model.derived` entries supply or omit explicit labels
- **THEN** `/bizsim/projection` includes read-only `run.question` and `run.phase`, and `detail=studio` populates non-empty readable `label` fields on every `model.derived` entry while keeping `metric_id` and `formula_ref` intact

#### Scenario: Studio projection preserves source readiness for client display

- **WHEN** `basis/sources.json` declares `readiness` on case sources and the client consumes `StudioSourceItem`
- **THEN** both host `StudioDetail` and client `StudioSourceItem` retain `readiness` without stripping it

#### Scenario: Studio projection validates optional declared drivers

- **WHEN** `scenarios/model.json` supplies valid or invalid `drivers` entries
- **THEN** valid `drivers` aligned to `numericBasis`, step grid, and domain rules populate `model.drivers`, and invalid driver entries fail closed without crashing
