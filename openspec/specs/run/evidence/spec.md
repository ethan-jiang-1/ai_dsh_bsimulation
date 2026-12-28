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

Advancing to `closed` SHALL set `closed_unpublished` until `bsim publish` verifies `FINAL.md` presentation via a readable session log or contained `logs/present.jsonl` receipt. When a readable session log exists, `bsim publish` SHALL reconcile the receipt against the log, and on `v14+` non-`quick_review` runs SHALL also require `checkPev(runDir).validator_provenance === 'session_verified'`. When no log is readable (including unset `DSH_HOME`), a matching receipt SHALL suffice (`R-021`).

#### Scenario: Closed run stays unpublished until verified log or reconciled receipt

- **WHEN** a run closes, publishes with a valid receipt, or presents a receipt whose `seq` disagrees with a readable session log
- **THEN** closure enters `closed_unpublished`, valid evidence publishes `accepted_working_view`, and log/receipt disagreement fails closed naming both paths

#### Scenario: v14 publish requires session_verified only when a session log is readable

- **WHEN** a `v14+` non-`quick_review` run calls `bsim publish` with a readable log lacking `session_verified` versus with unset `DSH_HOME` and a valid `logs/present.jsonl` receipt
- **THEN** the readable-log run fails naming `validator provenance`, while the offline receipt-only run succeeds (`R-021`)

### Requirement: Session-log adapter reads supported generations safely and skips corrupt JSONL rows

Session-log access SHALL use one adapter supporting DSH generation `v4`, selecting the numerically highest canonical generation per directory and failing closed naming `v4` whenever that highest generation is unsupported (e.g. `v3`-only, `v5`). Streaming readers (`forEachSessionEvent`, `firstSessionEvent`) SHALL skip non-object JSONL rows (`null`, scalars, arrays) toward `skippedLines` without crashing.

#### Scenario: Unknown generation fails explicitly while non-object JSONL rows skip safely

- **WHEN** a session directory contains only `session.v3.jsonl`, `session.v5.jsonl`, or `{v4, v5}`, or a DSH-migrated `{v3, v4}` directory exists, or a valid `v4` log mixes `null`/`123`/`[]` JSONL lines among event objects
- **THEN** unsupported highest generations fail naming `v4`, `{v3, v4}` resolves `v4` cleanly, and non-object lines are counted as skipped without throwing `TypeError`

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

Multi-role trajectory diagnosis (`diagnoseRun` / `diagnoseExportZip`) SHALL inspect a run's session tree read-only from its isolated bucket or export ZIP, reporting per-role ledgers, behavioral smells, projection drift, and redacted host logs. Shell output and fd-duplication redirects SHALL NOT trigger `outside-case-read`, while input redirects and genuine out-of-case reads SHALL remain flagged.

#### Scenario: Read-only bucket and ZIP diagnosis isolates workspace and correlates host logs

- **WHEN** `diagnoseRun` or `diagnoseExportZip` runs against a multi-role case bucket or export ZIP
- **THEN** it isolates the workspace bucket, produces per-role ledgers, smells, drift findings, and correlated host logs with zero filesystem writes

#### Scenario: Host-home searches are flagged, pack-internal reads are clean, and predicates are shared

- **WHEN** the diagnosis inspects a recorded Lead turn, and the runtime observer inspects the same command shapes live
- **THEN** a shell search rooted in the host home tree outside the known roots (workspace, run, attachment/DSH home, the pack itself) is reported as `host-home-fishing`, a read of the pack's own shipped files under `node_modules/dsh-bizsim-pack` (outside its `src/`) is not source-tree fishing, and both surfaces answer through one shared predicate set

#### Scenario: Out-of-case reads and zh tool-description drift are flagged without false positives or double-reporting

- **WHEN** diagnosis inspects known-bad v4 fixtures for `outside-case-read` (`T-035`) and `tool-desc-language-drift` (`T-036`) alongside valid `bsim` CLI calls, allowlisted workspace/inbox/attachment/pack reads, shell output/fd-duplication redirects (`2>/dev/null`, `2>&1`, `&>/dev/null`), fishing smells, and English-locale runs, and `probe:eval -- --self-check` validates the 3 high-risk slices
- **THEN** both smells fire on their known-bad fixtures, `outside-case-read` exempts `BSIM_CLI_INVOCATION_RE`, allowlisted roots, and output/fd-duplication redirects without suppressing `</etc/passwd` or `cat /etc/passwd 2>/dev/null`, and without duplicating `source-tree-fishing`/`host-home-fishing`, `tool-desc-language-drift` fires only on `zh` Lead sessions, and all 3 high-risk L3.5 slices pass `--self-check`

### Requirement: Child-session discovery is strictly bound to the parent v4 catalog

Session-log child discovery SHALL take its candidate set strictly from the parent v4 log's `subagent/catalog` events and SHALL NOT enumerate the parent's workspace bucket or the sessions home. Zero `subagent/catalog` events, a corrupt parent log, a retired generation, or an absent/logless parent SHALL yield no discovered children without scanning sibling directories.

#### Scenario: Catalogue-bound discovery ignores the rest of the home

- **WHEN** a home holds one parent whose catalog names one child, plus a matching uncatalogued sibling and a matching child in another bucket
- **THEN** only the catalogued child is listed, and an unrelated bucket that cannot be read does not fail the discovery

#### Scenario: A childless, corrupt, or retired-generation parent opens zero sibling logs

- **WHEN** a DSH v4 parent carries no `subagent/catalog` events, has a corrupt log, or only carries a retired `session.v3.jsonl` inside a workspace bucket containing many sibling sessions
- **THEN** child discovery returns no candidates and opens zero sibling logs across trace, subagent listing, and trajectory diagnosis

#### Scenario: A catalogued child in another bucket is found by id

- **WHEN** the parent catalogues a child whose session directory sits in a bucket other than the parent's
- **THEN** discovery lists that child, with its preset and depth, because the catalog id is resolved rather than the parent's bucket enumerated

#### Scenario: A parent outside this home discovers nothing

- **WHEN** the case's session id is not present in the current home while matching child logs are
- **THEN** discovery returns no children even though those matching logs exist

### Requirement: Standalone worker eval runs execute with live write scope and isolated context

The L3.5 DSH Web eval runner SHALL create standalone non-Lead worker sessions (`validator`, `analyst`, `critic`, `panelist`) directly on `cwd: runDir` without marking them read-only via `mode: 'view'`, SHALL disable `harness-dev-context` in the generated eval profile patch, and SHALL default live trial timeouts to `180_000` ms while preserving Lead `workspaceId` + `bind` and worker blind-read fences (`BIZSIM_VALIDATOR_BLIND_READ`).

#### Scenario: Validator eval session writes its artifact while blind reads stay denied

- **WHEN** a standalone `validator` session runs inside `runWebProfileTurn` on a materialized case
- **THEN** it is not marked as a read-only view session, can invoke `skill` and write `pev/a/iter-1/VALIDATE.md`, remains denied on `read("pev/a/iter-1/EXECUTE.md")` with `BIZSIM_VALIDATOR_BLIND_READ`, and receives no `harness-dev-context` checkout path reminder
