## MODIFIED Requirements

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
