# cockpit/projection Specification

## Purpose

Define the host-side read-only HTTP projection surface for BizSim Cockpit: unified projection store (`/bizsim/projection`), bounded process detail (`detail=process`), bounded Studio visuals (`detail=studio`), workspace run-settings read/write persistence (`_run-settings.json`), contained `FINAL.md` delivery route, and default BizSim workspace settings handling. Excludes browser UI rendering and client state management (`cockpit/workspace-ui`, `cockpit/live-ui`, `cockpit/decision-ui`).

## Requirements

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

### Requirement: Process projection narrates phases, gate state, and child subagents read-only

`detail=process` SHALL return a bounded read-only process document over eight phases, clearing `check:trace` on `advance:closed PASS`, keeping historical closed delivered runs as `done`, exempting terminal `pev` fail exceptions, degrading unreadable artifacts without throwing, counting `owner: 'human'` alongside `'user'` in `scopeOf`, and preferring live `ctx.sessionQuery.traceSession`.

#### Scenario: Process detail degrades unreadable artifacts, clears superseded failures, and discovers bare-UUID children

- **WHEN** `detail=process` inspects a closed run with earlier superseded `check:brief FAIL`, an unreadable/directory artifact, a blocked active phase, or bare-UUID child subagents
- **THEN** closed delivered runs do not render blocked, blocked exceptions bind only to the active phase, unreadable artifacts degrade without throwing, and bare-UUID subagent sessions are discovered

#### Scenario: Online process route prefers ctx.sessionQuery.traceSession and degrades cleanly

- **WHEN** `/bizsim/projection?detail=process` serves a run whose session has live/persisted descendants in `ctx.sessionQuery.traceSession`, versus when `sessionQuery` is absent or throws/times out
- **THEN** online `detail=process` surfaces bounded flattened subagents from `traceSession` (keeping `buildProcessDetail` synchronous), and falls back to `listChildSubagents` with a `bizsim:cockpit` warning on failure

#### Scenario: Historical closed runs clear check:trace and ignore external FAIL noise and terminal PEV failures

- **WHEN** `detail=process` inspects a `v11` closed `accepted_working_view` run with later external `FAIL` rows or `pev.verdict === 'fail'`, versus a current `v14` closed run with post-publish `check:brief FAIL`
- **THEN** the `v11` closed run stays `done` with `exception: null`, `advance:closed PASS` clears prior `check:trace FAIL`, and the `v14` post-publish tamper still reports `blocked`

#### Scenario: v14 human decisions count accurately in scopeOf

- **WHEN** `detail=process` builds `scope` for a run containing HITL rows owned by `human` (alone or mixed with `operator`)
- **THEN** `scope.kind` resolves to `human` (or `mixed` when combined with `operator`) and `scope.counts.human` reflects the exact human row count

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

### Requirement: FINAL route and native document previews stay contained and consistent

The `FINAL` read route SHALL serve only a regular file contained inside the case (refusing escaping symlinks and non-GET methods), every `FINAL` consumer (`FINAL` route, process projection, brief projection, and native document preview) SHALL agree on availability, and missing or symlink-blocked `FINAL` deliverables SHALL be omitted from DSH native document preview (`openResource`) rather than handed to the host previewer.

#### Scenario: Symlinked or missing FINAL is refused consistently across route, projections, and preview

- **WHEN** `deliverables/FINAL.md` is a symlink escaping the case or missing, or a non-GET request hits the `FINAL` route
- **THEN** the route refuses, process/brief projections agree with the route, and native preview does not open the blocked deliverable

### Requirement: Default BizSim workspace supports settings while generic default workspace offers one-click switch

The configured default BizSim workspace (`default-bsim-workspace` or profile-configured `directoryName`) SHALL support full run-settings and locale synchronization, while DSH's generic internal `default-workspace` (and directories carrying `.desk/state.json`) SHALL NOT surface a spurious run-settings read failure and SHALL offer a one-click switch button reflecting the profile-configured `defaultWorkspaceName`.

#### Scenario: Default workspace settings and configured switch button copy

- **WHEN** the user opens `default-bsim-workspace` (or configured custom leaf) versus DSH's generic `default-workspace`
- **THEN** the BizSim workspace persists run settings cleanly, while `default-workspace` shows no read error and renders a one-click switch naming `defaultWorkspaceName`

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

### Requirement: The pending decision a projection reports is one the writer accepts

The projection SHALL offer a pending decision (`ask.hitl`) only when the state writer would accept at least one option of that type at the run's current phase and status, and SHALL NOT invent a phase window the writer refuses. `process.refusals` SHALL name only requests the decision ledger has not yet resolved.

#### Scenario: A decision the writer refuses is never offered

- **WHEN** a `decision_review` run stands at `reviewed` on the candidates route, or a run was disposed `superseded`, or its phase is `closed`
- **THEN** the projection offers no `candidate_disposition` before `validated`, offers no answerable decision on a superseded or closed run, and reports no block request the ledger already resolved

#### Scenario: The accepted path still offers its decision

- **WHEN** a `finalize`-route run stands at `reviewed` with no recorded H2, or an unblocked run stands at a phase whose decision is unrecorded
- **THEN** the projection offers that decision with its full option set

#### Scenario: A blocked run reports the block, not the decision that would leave it

- **WHEN** a run is `status: blocked`, with or without an exhausted candidate route
- **THEN** the projection reports `hitl.blocked` with the retry-cap wording when the cap applies and the resume guidance otherwise, even though the writer would accept `block_disposition resume|supersede` — leaving the block is not the next decision to take

### Requirement: Write routes require the host's authenticated caller

Every `/bizsim/*` route that creates or modifies product or host state SHALL apply the host's own caller admission decision (its trust fence and cookie/Peer authentication) before reading input or taking effect, and SHALL answer with that decision's status. Read routes SHALL remain readable without caller credentials under the documented single-user localhost deployment.

#### Scenario: An unauthenticated write is rejected and writes nothing

- **WHEN** a request without a valid cookie reaches `POST /bizsim/cases/new`, `POST /bizsim/run-settings`, `POST /bizsim/workspace/default`, `POST /bizsim/session/enter`, or `POST /bizsim/intake/import`
- **THEN** the route answers 401 and creates no case, no settings file, no workspace registration, no session binding, and no workspace inbox

#### Scenario: An authenticated caller keeps today's behaviour

- **WHEN** the same write routes receive a caller the host accepts
- **THEN** they return their documented 200/201 responses and perform their effect exactly as before

#### Scenario: Read routes stay readable without caller credentials

- **WHEN** a read request without a caller credential reaches `/bizsim/projection`, `/bizsim/final`, `/bizsim/cases`, `/bizsim/workspace`, or `GET /bizsim/run-settings`
- **THEN** the route answers with its documented read response instead of demanding authentication

### Requirement: Host intake import route stages external sources into a workspace inbox

`POST /bizsim/intake/import` SHALL require POST and the host's authenticated caller, validate the workspace (refusing DSH defaults and protected roots), stage external sources into `<workspace>/runs/_inbox-<id>/`, and return bounded workspace-relative metadata (`inboxRel`, `manifestRel`, `bpRel`, counts, warnings) without document bodies or host absolute paths.

#### Scenario: Authenticated import stages an external directory and returns workspace-relative summary

- **WHEN** an authenticated `POST /bizsim/intake/import` submits a valid BizSim workspace and an external directory containing business documents
- **THEN** the route answers `201` with workspace-relative `inboxRel`, `manifestRel`, `bpRel`, file conversion counts, and warning details while leaving the source directory untouched

#### Scenario: Invalid method, bad payload, DSH default workspace, or unsafe source fails closed

- **WHEN** `POST /bizsim/intake/import` receives a non-POST method, malformed JSON, DSH `default-workspace`, standalone `.xlsx`, or a protected/missing source path
- **THEN** the route answers `405` or `400` with a machine-readable `code` and creates no inbox directory

#### Scenario: A directory import

- **WHEN** a folder is imported
- **THEN** `files[]` in the `201` response and in `manifest.json` carry no
  `markdown` key, and `extracted/*.md` keeps the full text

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

### Requirement: Projection separates unreadable artifacts from content-gate errors

`/bizsim/projection` SHALL report `readErrors` as the subset of `errors` caused by an
artifact that could not be read, while `errors` SHALL remain the union of read
failures and content/gate complaints. A projection whose only problem is a content
gate SHALL report an empty `readErrors`, so a view can name the failure truthfully.

#### Scenario: A gate-only projection reports no read failure

- **WHEN** a case's `human/FEEDBACK.md` fails G12 (a table without a delimiter row)
  and every evidence artifact is readable
- **THEN** `errors` names the gate line and `readErrors` is empty

#### Scenario: An unreadable artifact lands in readErrors

- **WHEN** `deliverables/FINAL.md` or an evidence document cannot be read
- **THEN** the same line appears in both `errors` and `readErrors`

### Requirement: Read-only projection exposes middle-state lifecycle, compatibility, blockers, decisions, and breaker metadata

`buildProjection(runDir)` and `GET /bizsim/projection` SHALL stay read-only emitting middle-state fields (`observed_at`, `pack_compat`, `blockers[]`, `candidates`, `research`, `publish`, `lineage`, `decisions[]`, `feedback_notes`, `breaker`, `reliability.validation`, `materials`). Future schemas (`> RUN_SCHEMA_VERSION`) SHALL report `schema_compat: 'future'` and `legacy: false`, and `buildStudioDetail` SHALL degrade unsupported schemas/methods cleanly instead of throwing.

#### Scenario: Expanded v9 projection captures middle states and active breaker without writing disk

- **WHEN** `buildProjection()` and `GET /bizsim/projection?run=...&session=...` inspect drifted packs, candidate retries, approved research batches, `FEEDBACK.md` rows, `DECISIONS.md` `call_id` rows, or an active retry breaker
- **THEN** all v9 fields populate deterministically and read-only without mutating case files or elevating `FEEDBACK.md` prose into approvals

#### Scenario: Materials readability receipt projects manifest signals fail-closed and enriches studio sources

- **WHEN** `input/materials/manifest.json` is valid (with `raw_only`, image-only PDF pages, or `bpTruncated`), absent, malformed, or a symlink
- **THEN** valid manifests populate bounded `projection.materials` (omitting `rawRel`) and match `readability`/`notices` onto `StudioSourceItem`, absent manifests return `materials: null` with no errors, malformed subfields land in `errors` (not `readErrors`), and corrupt JSON or symlinks fail closed in `readErrors` with `materials: null`

#### Scenario: Validation reliability exposes hook and finding counts without extra disk reads

- **WHEN** `VALIDATE.md` contains `## Hook results` and `## Findings` (empty or populated), versus absent tables or grammar errors
- **THEN** `reliability.validation` populates `hooks_passed`, `hooks_total`, and `findings_by_severity` read-only, degrading cleanly to `null` (or zeroes for an empty `## Findings` table) without discarding `verdict`

#### Scenario: Terminal runs suppress compatible_drift blockers and mark drift non-recoverable

- **WHEN** `buildProjection()` inspects a `closed` or `superseded` case whose `agent_pack` drifted within supported schema
- **THEN** `pack_compat.recoverable` is `false` and `blockers[]` omits the `compatible_drift` entry

#### Scenario: Future schema reports non-legacy compatibility and bounded studio degradation

- **WHEN** `buildProjection()` and `buildStudioDetail()` inspect a case with `run_schema_version > RUN_SCHEMA_VERSION` (such as `v15-future`) or an unknown simulation method
- **THEN** `buildProjection()` sets `schema_compat: 'future'` and `legacy: false` while keeping `pack_compat.status === 'incompatible'`, and `buildStudioDetail()` returns a bounded empty `StudioDetail` with an error message rather than throwing HTTP 400

### Requirement: Cockpit client JSON responses are narrowed at the wire boundary

The Cockpit client SHALL narrow every HTTP JSON response through one zero-dependency runtime guard before using it as a typed payload. A JSON body that is not an object, or that lacks the top-level shape its endpoint requires, SHALL fail closed through the existing request error path and MUST NOT store or render a partially typed payload.

#### Scenario: Well-formed responses still reach the client

- **WHEN** the projection, process detail, studio detail, run-settings, cases, workspace, workspace activation, create-case, accept-pack, or intake responses carry their documented JSON
- **THEN** the client narrows and uses them exactly as before, with no field loss

#### Scenario: A malformed JSON shape fails through the existing error path

- **WHEN** a response JSON body is `null`, an array, or an object missing the endpoint's required top-level shape (for example a projection with neither `run` nor `code`, a process detail without `phases`, or a studio detail without `basis`)
- **THEN** the request rejects into that surface's existing error state, no partially typed payload is stored or rendered, and no unhandled rejection escapes
