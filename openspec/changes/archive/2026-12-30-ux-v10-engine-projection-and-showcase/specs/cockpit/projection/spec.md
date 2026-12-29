# Delta for cockpit/projection

## MODIFIED Requirements

### Requirement: Single host projection store stays read-only and race-safe

The `/bizsim/*` read routes SHALL be read-only (`405` on other verbs), accept only absolute local run bundles or workspaces, degrade unreadable `runs` batches per row, and keep unbound sessions empty. `GET /bizsim/methods` and `GET /bizsim/specimens` SHALL serve engine manifests and 5 validated 14-gate specimens via `hasStudioModelData(studio)` without listing them in `Cases`. Invalid `detail` SHALL answer `400 {code: 'invalid-detail'}`.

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

#### Scenario: Read-only methods and specimens routes expose all five engines and validated 14-gate specimens

- **WHEN** `GET /bizsim/methods`, `GET /bizsim/specimens`, and `GET /bizsim/projection?specimen=<id>&detail=studio` are requested across `cafe-payback`, `chain-expansion-cashflow`, `douyin-apparel-funnel`, `seasonal-goods-inventory`, and `meituan-promo-mix` versus non-GET verbs or symlinked/tampered specimens
- **THEN** `GET /bizsim/methods` returns all 5 registered manifests, `GET /bizsim/specimens` returns all 5 validated specimens with redacted paths and `readonly: true`, every specimen passes 14 `SPECIMEN_GATES` and `hasStudioModelData(studio)` without leaking host paths or entering `/bizsim/cases`, and non-GET requests return `405`

### Requirement: Run settings validate, serialize, persist per workspace, and resolve to posture

Workspace run settings SHALL persist in `v: 1` `_run-settings.json`, validate POST payloads before normalizing (refusing unknown enums and `simulation_method: 'custom'`), refuse symlinks or non-objects as `settings-unreadable`, serialize concurrent writes under a workspace lock, preserve locale, resolve posture from `SETTINGS_FIELDS`, and feed optional `simulation_method` (`'auto'` or a registered ID) to `bsim init` and `createCase`.

#### Scenario: Strict POST validation, symlink/non-object refusal, and serialized saves

- **WHEN** a settings POST carries an unknown enum, `_run-settings.json` is a symlink/`null`/array, or a delayed locale write races a later user save
- **THEN** invalid POSTs and symlinks/non-objects fail closed leaving disk unchanged, and serialized writes preserve the later user save

#### Scenario: Concurrent settings writers do not lose updates

- **WHEN** two writers read and merge the same workspace settings before either commits
- **THEN** each read-modify-write runs under the same workspace-level lock beside `_run-settings.json`, so the final file contains both updates instead of one writer's stale snapshot

#### Scenario: The settings lock is per workspace, not per run

- **WHEN** one writer holds the workspace settings lock while another holds a run lock
- **THEN** the workspace settings write proceeds independently of the run lock and a run write is not blocked by the settings lock

#### Scenario: Workspace simulation_method persists cleanly, rejects custom, and wires into init and createCase

- **WHEN** `_run-settings.json` stores `simulation_method` set to `'auto'` or any registered engine ID versus `'custom'` or an unknown ID, and `bsim init` or `createCase` runs with or without an explicit method override
- **THEN** valid values persist without touching `SETTINGS_FIELDS` or `POSTURE_MAP`, `'custom'` and unknown IDs fail closed with `invalid-settings-value` leaving disk untouched, and `bsim init` / `createCase` inherit non-`'auto'` workspace `simulation_method` unless explicitly overridden

### Requirement: Studio projection serves bounded read-only visuals with readable labels

`/bizsim/projection` SHALL stay bounded and read-only exposing `run.question` and `run.phase`; `detail=studio` SHALL return readable Basis/`model.derived` labels, validated `model.drivers`, bounded 5-engine `model` payloads, `sources[].readiness`, cross-engine `conditional_refs`, `model.scenarios[]`, unique `verdicts[].subagent_session_id` (`null` offline/specimen/ambiguous), `iterationDiff`, and effective `posture`.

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

#### Scenario: Studio projection surfaces scenarios, conditional refs, panelist session id, iteration diff, and posture

- **WHEN** `detail=studio` inspects a case with `model.scenarios[]`, conditional Basis refs, a matched panelist child session, `iteration >= 2` history, and `frame/GOAL.md` posture versus bundled `cafe-payback`
- **THEN** all five read-only fields populate cleanly without mutating disk, while `cafe-payback` returns `session_id: null` and `subagent_session_id: null`

#### Scenario: Studio projection forwards all five engine payloads and enriches cross-engine conditional refs

- **WHEN** `buildStudioDetail` inspects runs using `funnel-cohort`, `inventory-working-capital`, or `pricing-channel-mix` whose strategies cite `conditional` Basis items
- **THEN** `studio.model` carries the corresponding bounded method payload (`funnelCohort`, `inventoryWorkingCapital`, or `pricingChannelMix`), `hasStudioModelData(studio)` returns `true`, and `studio.conditional_refs` includes every referenced conditional `B-*` ID
