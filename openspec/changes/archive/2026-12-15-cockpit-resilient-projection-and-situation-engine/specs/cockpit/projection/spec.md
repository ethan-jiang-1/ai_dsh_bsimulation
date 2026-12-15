# Delta Specification: cockpit/projection

## MODIFIED Requirements

### Requirement: Studio projection serves bounded read-only visuals with readable labels

`/bizsim/projection` SHALL stay bounded and read-only while exposing `run.question` and `run.phase`, and `detail=studio` SHALL return bounded decision visuals with readable labels on Basis items, `model.derived` metrics, Markdown-stripped scenario names, and `sources[].readiness` preserved for the client.

#### Scenario: Studio projection bounds payload and cleans basis/scenario labels

- **WHEN** `detail=studio` builds visuals for a case whose Basis items lack explicit labels or whose scenario names contain Markdown formatting
- **THEN** bounded visuals are returned alongside readable fallback labels with Markdown syntax stripped

#### Scenario: Projection exposes question and phase while studio cleans derived-metric labels

- **WHEN** `/bizsim/projection` reads a run bundle and `detail=studio` builds visuals for a case whose `model.derived` entries supply or omit explicit labels
- **THEN** `/bizsim/projection` includes read-only `run.question` and `run.phase`, and `detail=studio` populates non-empty readable `label` fields on every `model.derived` entry while keeping `metric_id` and `formula_ref` intact

#### Scenario: Studio projection preserves source readiness for client display

- **WHEN** `basis/sources.json` declares `readiness` on case sources and the client consumes `StudioSourceItem`
- **THEN** both host `StudioDetail` and client `StudioSourceItem` retain `readiness` without stripping it

## ADDED Requirements

### Requirement: Read-only projection exposes middle-state lifecycle, compatibility, blockers, decisions, and breaker metadata

`buildProjection(runDir)` and `GET /bizsim/projection` SHALL remain strictly read-only while emitting `observed_at`, `run.status`, `run.revision`, `simulation.method`, `pack_compat`, `blockers[]`, `candidates`, `research`, `publish`, `lineage`, `decisions[]` (with `call_id`), `feedback_notes`, and optional active session `breaker` state.

#### Scenario: Expanded v9 projection captures middle states and active breaker without writing disk

- **WHEN** `buildProjection()` and `GET /bizsim/projection?run=...&session=...` inspect drifted packs, candidate retries, approved research batches, `FEEDBACK.md` rows, `DECISIONS.md` `call_id` rows, or an active retry breaker
- **THEN** all v9 fields populate deterministically and read-only without mutating case files or elevating `FEEDBACK.md` prose into approvals
