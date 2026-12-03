# run/evidence Specification

## Purpose

Define execution provenance and evidence projection: iteration and Basis-digest binding across assessments and PEV, confirmed-set PEV tracking, closed-unpublished → present → publish transitions, supported-generation session-log adaptation, Lead/child trace projection with portable paths, frozen closed-run trace summaries, and read-only trajectory diagnosis. Excludes gate pass/fail logic (`run/gates`).

## Requirements

### Requirement: Evidence and PEV bind the active iteration and Basis digest

`assessment/ASSESSMENT.md`, PEV-A `PLAN.md`/`VALIDATE.md`, and active candidate `PLAN.md` SHALL carry `source_iteration` and `source_basis_digest` matching current `state.json`, and PEV-C SHALL additionally bind the active candidate `PLAN.md`'s `plan_digest`. Any mismatch SHALL fail the assessment or PEV gate naming both expected and recorded values.

#### Scenario: Stale iteration or Basis digest fails assessment and PEV gates

- **WHEN** `ASSESSMENT.md` or PEV-A/PEV-C carries a stale `source_iteration`, `source_basis_digest`, or `plan_digest`
- **THEN** the assessment or PEV gate fails naming both values

### Requirement: PEV follows the active confirmed candidate set

PEV-C SHALL evaluate every confirmed comparison-set member in the current round with append-only iteration history rather than tracking only a single active candidate.

#### Scenario: Multi-member comparison set aggregates per confirmed member

- **WHEN** a `decision_review` confirms a multi-member candidate set and runs PEV-C
- **THEN** the PEV gate aggregates every confirmed member in the current round

### Requirement: Closed runs publish only after present via log or portable receipt

Advancing to `closed` SHALL set status `closed_unpublished` until `bsim publish` verifies `FINAL.md` presentation via either a readable session log `deliverables/presented` event or a contained `logs/present.jsonl` receipt. When a readable session log is present alongside a receipt, `bsim publish` SHALL reconcile them and fail closed naming both paths if the receipt disagrees with the log; when no log is readable (including unset `DSH_HOME`), a matching receipt SHALL suffice.

#### Scenario: Closed run stays unpublished until verified log or reconciled receipt

- **WHEN** a run closes, publishes with a valid receipt, or presents a receipt whose `seq` disagrees with a readable session log
- **THEN** closure enters `closed_unpublished`, valid evidence publishes `accepted_working_view`, and log/receipt disagreement fails closed naming both paths

### Requirement: Session-log adapter reads supported generations safely and skips corrupt JSONL rows

Session-log access SHALL use one adapter supporting the declared DSH session-log generations (`v3`/`v4`), failing explicitly naming supported generations on unknown generations (such as `session.v5.jsonl`). Streaming readers (`forEachSessionEvent`, `firstSessionEvent`) SHALL skip valid-JSON non-object rows (`null`, booleans, numbers, strings, arrays) toward `skippedLines` without crashing summary, timeline, or lookup callers.

#### Scenario: Unknown generation fails explicitly while non-object JSONL rows skip safely

- **WHEN** a session directory contains only `session.v5.jsonl`, or a valid log mixes `null`/`123`/`[]` JSONL lines among event objects
- **THEN** unsupported generations fail naming `v3`/`v4`, while non-object lines are counted as skipped without throwing `TypeError`

### Requirement: Trace projection identifies Lead preset and child sessions with portable paths

Trace projection SHALL identify the Lead run from its latest effective preset selection event and tool face without relying on prompt prose, report child sessions with `agentPreset`, depth, and label, and rewrite host home paths into portable tokens so persisted trace evidence never leaks machine-specific paths.

#### Scenario: Prose-free Lead detection, last preset selection, child listing, and portable paths

- **WHEN** trace projection inspects a Lead session without prose persona markers, a later preset switch, child sessions, and host home paths
- **THEN** it identifies the Lead via its last selection event, lists children with preset and depth, and emits machine-portable paths

### Requirement: A closed run keeps a frozen trace summary

Closing a run SHALL persist a frozen trace summary inside the case so the case retains its trace projection even after the original DSH home or session logs are no longer available.

#### Scenario: Closed run keeps trace projection when DSH home is absent

- **WHEN** a closed run is inspected after its original DSH home is removed
- **THEN** the frozen trace summary serves the projection without failing

### Requirement: Trajectory diagnosis analyzes a run's session tree read-only

Multi-role trajectory diagnosis (`diagnoseRun` / `diagnoseExportZip`) SHALL analyze a run's session tree read-only from its isolated workspace bucket or a DSH export ZIP (`session.v4.jsonl` + `subagents/<id>/session.v4.jsonl`), computing per-role ledgers, detecting behavioral smells and projection drift, and correlating redacted host logs without mutating any case or session file.

#### Scenario: Read-only bucket and ZIP diagnosis isolates workspace and correlates host logs

- **WHEN** `diagnoseRun` or `diagnoseExportZip` runs against a multi-role case bucket or export ZIP
- **THEN** it isolates the workspace bucket, produces per-role ledgers, smells, drift findings, and correlated host logs with zero filesystem writes

#### Scenario: Host-home searches are flagged, pack-internal reads are clean, and predicates are shared

- **WHEN** the diagnosis inspects a recorded Lead turn, and the runtime observer inspects the same command shapes live
- **THEN** a shell search rooted in the host home tree outside the known roots (workspace, run, attachment/DSH home, the pack itself) is reported as `host-home-fishing`, a read of the pack's own shipped files under `node_modules/dsh-bizsim-pack` (outside its `src/`) is not source-tree fishing, and both surfaces answer through one shared predicate set

### Requirement: Child-session discovery is bounded by the parent session

Session-log child discovery SHALL take its candidate set from the parent session's own record and SHALL NOT enumerate the sessions home. On DSH format v4 parent logs, `subagent/catalog` events SHALL be authoritative (zero catalog events yields no candidates without scanning the parent's workspace bucket). Only pre-catalog legacy DSH v3 logs carrying no catalog events MAY fall back to the parent's workspace bucket. An absent or logless parent SHALL yield no discovered children.

#### Scenario: Catalogue-bound discovery ignores the rest of the home

- **WHEN** a home holds one parent whose catalog names one child, plus a matching uncatalogued sibling and a matching child in another bucket
- **THEN** only the catalogued child is listed, and an unrelated bucket that cannot be read does not fail the discovery

#### Scenario: A childless DSH v4 parent opens zero sibling logs in its workspace bucket

- **WHEN** a DSH v4 parent session carries no `subagent/catalog` events inside a workspace bucket containing many sibling sessions
- **THEN** child discovery returns no candidates and opens zero sibling logs in the bucket across trace, subagent listing, and trajectory diagnosis

#### Scenario: A pre-catalog legacy DSH v3 parent retains single-bucket fallback

- **WHEN** a legacy DSH v3 parent session carries no `subagent/catalog` events alongside a v3 child session in the same workspace bucket
- **THEN** child discovery falls back to the parent's single workspace bucket and finds that v3 child without scanning unrelated buckets

#### Scenario: A catalogued child in another bucket is found by id

- **WHEN** the parent catalogues a child whose session directory sits in a bucket other than the parent's
- **THEN** discovery lists that child, with its preset and depth, because the catalog id is resolved rather than the parent's bucket enumerated

#### Scenario: A parent outside this home discovers nothing

- **WHEN** the case's session id is not present in the current home while matching child logs are
- **THEN** discovery returns no children even though those matching logs exist
