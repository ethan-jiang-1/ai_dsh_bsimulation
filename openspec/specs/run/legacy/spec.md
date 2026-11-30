# run/legacy Specification

## Purpose

Preserve explicit read/evaluation compatibility without in-place migration for supported historical run schemas (`v7` and `v8`) and unversioned legacy runs. Excludes current schema gates (`run/gates`) and retired pre-v7 contracts.

## Requirements

### Requirement: Unversioned legacy runs keep filtered gates without migration

A run without `run_schema_version` SHALL run only gates whose `min_schema` does not exceed its version (printing skipped gates as `LEGACY`, never `PASS`), omit `RUN_RECORD.md` and `plan` at `validated`, delegate public research, and refuse `bsim rerun` pointing to a new run without migrating files. Across all schemas, missing latest `frame_run confirm` SHALL keep the question H0-pending and block `framed`.

#### Scenario: Unversioned legacy run skips newer gates, refuses rerun, and keeps H0 confirm boundary

- **WHEN** an unversioned legacy run checks `record`, advances to `validated`, calls `web_fetch`, requests `bsim rerun`, or attempts `advance --to framed` without `frame_run confirm`
- **THEN** newer gates print `LEGACY`, `plan` is omitted at `validated`, research delegates, `rerun` fails pointing to a new run, missing H0 confirm blocks `framed`, and no files are migrated

### Requirement: v8 runs keep phase-aware structure without brief artifacts

A `v8` run's `structure` gate SHALL require only the real outputs at or before the current phase (respecting `quick_review` vs `stress_test`/`decision_review` exceptions and keeping state/record/freeze/FINAL checks) without requiring `DECISION.json` or brief artifacts. Blank required artifacts SHALL still fail their content gates.

#### Scenario: v8 structure gate tracks current phase and omits brief requirements

- **WHEN** a `v8` run checks `structure` at `intake`, `simulated`, or `reviewed` without `assessment/DECISION.json`
- **THEN** only phase-applicable real artifacts are required and missing `DECISION.json` does not fail the `v8` structure gate

### Requirement: v8 runs keep their frame and on-demand artifact boundaries

A `v8` case initialized at `intake` SHALL create L0 files, `frame/GOAL.md`, run-wide ledgers, and scaffolds without pre-creating later-phase real artifacts (`BASIS.md`, `SCENARIOS.md`, `ASSESSMENT.md`, `RUBRIC.md`, `brief.md`, `research/`). Its `frame` gate SHALL fail when `RUN.md ## Decision question` is missing or still `(H0 pending)` and SHALL pass once H0 writes the exact question and records `frame_run confirm`.

#### Scenario: v8 intake omits later-phase artifacts and frame gate enforces H0 question

- **WHEN** a `v8` case is checked at `intake` and at `framed` (with `(H0 pending)` versus confirmed question)
- **THEN** later-phase real artifacts are absent at `intake`, pending placeholders fail `frame`, and a confirmed question passes

### Requirement: v7 runs keep their 19-file structure gate and root shims

A `v7` run SHALL retain its 19-file `structure` gate and root shims (`NODES.md`, `method-library.md`, `question-patterns.md`) without rewriting or migrating the case, while new runs keep both the root shims and `reference/` files.

#### Scenario: v7 structure gate accepts its 19-file layout and root shims

- **WHEN** a `v7` run is checked with `bsim check --gate structure`
- **THEN** the 19-file list and root shims pass without migration

### Requirement: v8 runs keep the twelve-section FINAL contract

A `v8` run SHALL keep the twelve-section `FINAL.md` contract without requiring `## Decision brief` or `assessment/DECISION.json`.

#### Scenario: v8 FINAL passes without brief region

- **WHEN** a `v8` run provides its twelve-section `FINAL.md` and no `DECISION.json`
- **THEN** the `v8` final gate passes unchanged
