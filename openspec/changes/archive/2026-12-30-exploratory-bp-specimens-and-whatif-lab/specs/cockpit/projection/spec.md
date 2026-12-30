## MODIFIED Requirements

### Requirement: Single host projection store stays read-only and race-safe

The `/bizsim/*` read routes SHALL be read-only (`405` on other verbs), accept only absolute local run bundles or workspaces, degrade unreadable `runs` batches per row, and keep unbound sessions empty. `GET /bizsim/methods` and `GET /bizsim/specimens` SHALL serve every registered engine manifest and every validated 14-gate bundled specimen via `hasStudioModelData(studio)` without listing them in `Cases`. Invalid `detail` SHALL answer `400 {code: 'invalid-detail'}`.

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

- **WHEN** `GET /bizsim/methods`, `GET /bizsim/specimens`, and `GET /bizsim/projection?specimen=<id>&detail=studio` are requested across registered methods and validated bundled specimens (including `bp-chain-expansion`, `bp-ai-saas-launch`, and `bp-hardtech-mfg`) versus non-GET verbs or symlinked/tampered specimens
- **THEN** `GET /bizsim/methods` returns all registered manifests, `GET /bizsim/specimens` returns every validated specimen with redacted paths and `readonly: true`, every specimen passes 14 `SPECIMEN_GATES` and `hasStudioModelData(studio)` without leaking host paths or entering `/bizsim/cases`, and non-GET requests return `405`

### Requirement: Studio projection serves bounded read-only visuals with readable labels

`/bizsim/projection` SHALL stay bounded and read-only exposing `run.question` and `run.phase`; `detail=studio` SHALL return readable Basis/`model.derived` labels, validated `model.drivers`, bounded registered-method `model` payloads (including optional `model.causal` for `bizsim-causal-what-if/2`), `sources[].readiness`, `conditional_refs`, `model.scenarios[]`, unique `verdicts[].subagent_session_id`, `iterationDiff`, and effective `posture`.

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

#### Scenario: Studio projection forwards causal what-if v2 payloads without altering legacy v1 wire snapshots

- **WHEN** `buildStudioDetail` inspects a `bizsim-causal-what-if/2` case versus a legacy v1 `what-if` case, and `decodeStudioData` narrows `model.causal`
- **THEN** v2 emits hydrated `model.causal` (`goal_seeks_config` separate from `goal_seeks`) with propagated `conditional_refs` and `hasStudioModelData(studio) === true`, v1 omits `causal` completely keeping wire snapshots byte-identical, and malformed `model.causal` fails closed at `wire.ts`
