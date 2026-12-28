# run/legacy Specification

## Purpose

Preserve explicit read/evaluation compatibility without in-place migration for supported historical run schemas (`v7` and `v8`) and unversioned legacy runs. Excludes current schema gates (`run/gates`) and retired pre-v7 contracts.

## Requirements

### Requirement: Unversioned legacy runs keep filtered gates without migration

A run without `run_schema_version` SHALL run only gates whose `min_schema` does not exceed its version (printing skipped gates as `LEGACY`, never `PASS`), omit `RUN_RECORD.md` and `plan` at `validated`, delegate public research, and refuse `bsim rerun` pointing to a new run without migrating files. Across all schemas, missing latest `frame_run confirm` SHALL keep the question H0-pending and block `framed`.

#### Scenario: Unversioned legacy run skips newer gates, refuses rerun, and keeps H0 confirm boundary

- **WHEN** an unversioned legacy run checks `record`, advances to `validated`, calls `web_fetch`, requests `bsim rerun`, or attempts `advance --to framed` without `frame_run confirm`
- **THEN** newer gates print `LEGACY`, `plan` is omitted at `validated`, research delegates, `rerun` fails pointing to a new run, missing H0 confirm blocks `framed`, and no files are migrated
